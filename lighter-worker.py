#!/usr/bin/env python3
"""
SnapPerp Persistent Warm Lighter L2 Execution Worker (v6.2.9)
- Keeps `lighter` SDK, native C signer, and asyncio loop permanently warm in RAM.
- Eliminates 2-3s cold-start Python subprocess latency on Close/Execute/Ratchet.
- Resolves real Lighter trade fill price (instead of cross-venue HL mid) and
  runs post-close OCO cancellation asynchronously so Close returns in ~250-500ms.
- NEVER persists user private keys across requests.
"""
import asyncio
import json
import sys
import time
import urllib.request

import lighter
from lighter.signer_client import CreateOrderTxReq

BASE_URL = "https://mainnet.zklighter.elliot.ai"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

_stdout_lock = asyncio.Lock()
# CRITICAL: libsigner.so stores active SignerClient state globally per process keyed by api_key_index!
# Serializing all SignerClient creation & signing prevents concurrent users (or background OCO cancels)
# from overwriting each other's slot and causing Lighter error 21120 ('invalid signature').
_signer_lock = asyncio.Lock()


def is_invalid_sig_err(err):
    low = str(err or "").lower()
    return "21120" in low or "invalid signature" in low or "invalid api key" in low


async def emit(obj):
    line = json.dumps(obj, separators=(",", ":")) + "\n"
    async with _stdout_lock:
        sys.stdout.write(line)
        sys.stdout.flush()


def _http_get_json_sync(url, headers, timeout=4.0):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", "replace"))


async def fetch_actual_fill_px(client, acc_idx, key_idx, mkt_id, tx_hash, fallback_px, since_ms):
    """Best-effort fast lookup of real Lighter fill price (~150-320ms max), falling back cleanly."""
    try:
        auth, err = client.create_auth_token_with_expiry(api_key_index=key_idx)
        if err or not auth:
            return fallback_px, False
        headers = {"Authorization": auth, "User-Agent": UA}
        url = f"{BASE_URL}/api/v1/trades?account_index={acc_idx}&market_id={mkt_id}&limit=5&sort_by=timestamp"
        for delay in (0.14, 0.22):
            await asyncio.sleep(delay)
            try:
                data = await asyncio.to_thread(_http_get_json_sync, url, headers, 1.8)
            except Exception:
                continue
            trades = data.get("trades") or []
            matched = []
            for t in trades:
                th = str(t.get("tx_hash") or "")
                ts = int(t.get("timestamp") or 0)
                if (tx_hash and th and th.lower() == tx_hash.lower()) or (ts >= since_ms - 2500):
                    sz = abs(float(t.get("size") or 0))
                    px = float(t.get("price") or 0)
                    if sz > 0 and px > 0:
                        matched.append((sz, px))
            if matched:
                tot_sz = sum(s for s, _ in matched)
                vwap = sum(s * p for s, p in matched) / tot_sz
                return round(vwap, 6), True
    except Exception:
        pass
    return fallback_px, False


async def cancel_market_orders_bg(acc_idx, key_idx, priv_key, mkt_id):
    """Non-blocking background cleanup of leftover OCO/limit orders after a market close."""
    async with _signer_lock:
        client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
        try:
            auth, err = client.create_auth_token_with_expiry(api_key_index=key_idx)
            if err or not auth:
                return
            url = f"{BASE_URL}/api/v1/accountActiveOrders?account_index={acc_idx}&market_id={mkt_id}"
            data = await asyncio.to_thread(_http_get_json_sync, url, {"Authorization": auth, "User-Agent": UA}, 5.0)
            for o in data.get("orders") or []:
                oid = o.get("order_index")
                if oid is not None:
                    try:
                        await client.cancel_order(market_index=mkt_id, order_index=int(oid), api_key_index=key_idx)
                        await asyncio.sleep(0.08)
                    except Exception:
                        pass
        except Exception:
            pass
        finally:
            try:
                await client.close()
            except Exception:
                pass


def sanitize_err(err, default_msg):
    msg = str(err or "").strip()
    if not msg:
        return default_msg
    low = msg.lower()
    if "21120" in low or "invalid signature" in low:
        return "Your Lighter 1-Tap session key expired or was replaced on another device. Tap once to re-activate (free, 0 gas)."
    if "not enough margin" in low or "21739" in low:
        return "Not enough Lighter margin for this size — lower risk amount or add USDC."
    if "405" in low or "captcha" in low or "cloudfront" in low or "<!doctype" in low:
        return "Lighter RPC temporarily rate-limited — please tap again in a few seconds."
    if len(msg) > 160:
        return msg[:157] + "..."
    return msg


async def handle_execute(p):
    acc_idx = int(p["accIdx"])
    key_idx = int(p["keyIdx"])
    priv_key = str(p["pk"])
    mkt_id = int(p["mktId"])
    lev = int(p["lev"])
    base_amt = int(p["baseAmt"])
    is_short = bool(p["isShort"])
    ref_px = float(p["refPx"])
    sl_px = float(p.get("slPx") or 0)
    tp_px = float(p.get("tpPx") or 0)
    px_scale = int(p["pxScale"])
    sz_scale = int(p["szScale"])
    split_entry = bool(p.get("splitEntry"))
    split_lim_px = float(p.get("splitLimitPx") or 0)

    since_ms = int(time.time() * 1000)
    async with _signer_lock:
        client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
        try:
            try:
                await client.update_leverage(
                    market_index=mkt_id,
                    margin_mode=client.CROSS_MARGIN_MODE,
                    leverage=lev,
                    api_key_index=key_idx,
                )
                await asyncio.sleep(0.18)
            except Exception:
                pass

            coid = int(time.time() * 1000) % 1_900_000_000
            mkt_amt = max(1, base_amt // 2) if split_entry and base_amt >= 2 else base_amt
            lim_amt = base_amt - mkt_amt if split_entry and base_amt >= 2 else 0
            ioc_px = round(ref_px * (0.992 if is_short else 1.008) * px_scale)

            _, resp_mkt, err_mkt = await client.create_order(
                market_index=mkt_id,
                client_order_index=coid,
                base_amount=mkt_amt,
                price=ioc_px,
                is_ask=is_short,
                order_type=client.ORDER_TYPE_MARKET,
                time_in_force=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                reduce_only=False,
                trigger_price=0,
                order_expiry=0,
                api_key_index=key_idx,
            )
            if err_mkt:
                out = {"ok": False, "error": f"Lighter entry failed: {sanitize_err(err_mkt, 'Order rejected')}"}
                if is_invalid_sig_err(err_mkt):
                    out["code"] = "INVALID_API_KEY"
                return out

            entry_tx = getattr(resp_mkt, "tx_hash", "") or ""
            limit_tx = ""
            if lim_amt > 0 and split_lim_px > 0:
                await asyncio.sleep(0.25)
                _, resp_lim, err_lim = await client.create_order(
                    market_index=mkt_id,
                    client_order_index=(coid + 17) % 1_900_000_000,
                    base_amount=lim_amt,
                    price=round(split_lim_px * px_scale),
                    is_ask=is_short,
                    order_type=client.ORDER_TYPE_LIMIT,
                    time_in_force=client.ORDER_TIME_IN_FORCE_GOOD_TILL_TIME,
                    reduce_only=False,
                    trigger_price=0,
                    order_expiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
                    api_key_index=key_idx,
                )
                if not err_lim:
                    limit_tx = getattr(resp_lim, "tx_hash", "") or ""

            oco_tx = ""
            if sl_px > 0 and tp_px > 0:
                await asyncio.sleep(0.28)
                is_ask_close = 0 if is_short else 1
                orders = [
                    CreateOrderTxReq(
                        MarketIndex=mkt_id,
                        ClientOrderIndex=0,
                        BaseAmount=0,
                        Price=round(sl_px * (1.006 if is_short else 0.994) * px_scale),
                        IsAsk=is_ask_close,
                        Type=client.ORDER_TYPE_STOP_LOSS,
                        TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                        ReduceOnly=1,
                        TriggerPrice=round(sl_px * px_scale),
                        OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
                    ),
                    CreateOrderTxReq(
                        MarketIndex=mkt_id,
                        ClientOrderIndex=0,
                        BaseAmount=0,
                        Price=round(tp_px * (1.005 if is_short else 0.995) * px_scale),
                        IsAsk=is_ask_close,
                        Type=client.ORDER_TYPE_TAKE_PROFIT,
                        TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                        ReduceOnly=1,
                        TriggerPrice=round(tp_px * px_scale),
                        OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
                    ),
                ]
                _, resp_oco, err_oco = await client.create_grouped_orders(
                    grouping_type=client.GROUPING_TYPE_ONE_CANCELS_THE_OTHER,
                    orders=orders,
                    api_key_index=key_idx,
                )
                if not err_oco:
                    oco_tx = getattr(resp_oco, "tx_hash", "") or ""

            fill_px, verified = await fetch_actual_fill_px(client, acc_idx, key_idx, mkt_id, entry_tx, ref_px, since_ms)
            return {
                "ok": True,
                "entryTx": entry_tx,
                "limitTx": limit_tx,
                "ocoTx": oco_tx,
                "filledSz": mkt_amt / sz_scale,
                "avgPx": fill_px,
                "fillVerified": verified,
            }
        finally:
            try:
                await client.close()
            except Exception:
                pass


async def handle_close(p):
    acc_idx = int(p["accIdx"])
    key_idx = int(p["keyIdx"])
    priv_key = str(p["pk"])
    mkt_id = int(p["mktId"])
    base_amt = int(p["baseAmt"])
    is_short = bool(p["isShort"])
    is_ask_close = not is_short
    ref_px = float(p["refPx"])
    px_scale = int(p["pxScale"])

    t0 = time.time()
    since_ms = int(t0 * 1000)
    async with _signer_lock:
        client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
        try:
            coid = int(time.time() * 1000) % 1_900_000_000
            ioc_px = round(ref_px * (0.990 if is_ask_close else 1.010) * px_scale)
            _, resp_cls, err_cls = await client.create_order(
                market_index=mkt_id,
                client_order_index=coid,
                base_amount=base_amt,
                price=ioc_px,
                is_ask=is_ask_close,
                order_type=client.ORDER_TYPE_MARKET,
                time_in_force=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                reduce_only=True,
                trigger_price=0,
                order_expiry=0,
                api_key_index=key_idx,
            )
            if err_cls:
                out = {"ok": False, "error": f"Lighter close failed: {sanitize_err(err_cls, 'Close rejected')}"}
                if is_invalid_sig_err(err_cls):
                    out["code"] = "INVALID_API_KEY"
                return out

            tx_hash = getattr(resp_cls, "tx_hash", "") or ""
            fill_px, verified = await fetch_actual_fill_px(client, acc_idx, key_idx, mkt_id, tx_hash, ref_px, since_ms)
            asyncio.create_task(cancel_market_orders_bg(acc_idx, key_idx, priv_key, mkt_id))
            return {
                "ok": True,
                "txHash": tx_hash,
                "exitPx": fill_px,
                "fillVerified": verified,
                "latencyMs": int((time.time() - t0) * 1000),
            }
        finally:
            try:
                await client.close()
            except Exception:
                pass


async def handle_ratchet_be(p):
    acc_idx = int(p["accIdx"])
    key_idx = int(p["keyIdx"])
    priv_key = str(p["pk"])
    mkt_id = int(p["mktId"])
    is_short = bool(p["isShort"])
    sl_px = float(p["slPx"])
    tp_px = float(p["tpPx"])
    px_scale = int(p["pxScale"])

    async with _signer_lock:
        client = lighter.SignerClient(url=BASE_URL, account_index=acc_idx, api_private_keys={key_idx: priv_key})
        try:
            try:
                auth, err = client.create_auth_token_with_expiry(api_key_index=key_idx)
                if not err and auth:
                    url = f"{BASE_URL}/api/v1/accountActiveOrders?account_index={acc_idx}&market_id={mkt_id}"
                    data = await asyncio.to_thread(_http_get_json_sync, url, {"Authorization": auth, "User-Agent": UA}, 5.0)
                    for o in data.get("orders") or []:
                        if o.get("reduce_only") and o.get("order_index") is not None:
                            try:
                                await client.cancel_order(market_index=mkt_id, order_index=int(o["order_index"]), api_key_index=key_idx)
                                await asyncio.sleep(0.08)
                            except Exception:
                                pass
            except Exception:
                pass

            await asyncio.sleep(0.25)
            is_ask_close = 0 if is_short else 1
            orders = [
                CreateOrderTxReq(
                    MarketIndex=mkt_id,
                    ClientOrderIndex=0,
                    BaseAmount=0,
                    Price=round(sl_px * (1.006 if is_short else 0.994) * px_scale),
                    IsAsk=is_ask_close,
                    Type=client.ORDER_TYPE_STOP_LOSS,
                    TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                    ReduceOnly=1,
                    TriggerPrice=round(sl_px * px_scale),
                    OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
                ),
                CreateOrderTxReq(
                    MarketIndex=mkt_id,
                    ClientOrderIndex=0,
                    BaseAmount=0,
                    Price=round(tp_px * (1.005 if is_short else 0.995) * px_scale),
                    IsAsk=is_ask_close,
                    Type=client.ORDER_TYPE_TAKE_PROFIT,
                    TimeInForce=client.ORDER_TIME_IN_FORCE_IMMEDIATE_OR_CANCEL,
                    ReduceOnly=1,
                    TriggerPrice=round(tp_px * px_scale),
                    OrderExpiry=client.DEFAULT_28_DAY_ORDER_EXPIRY,
                ),
            ]
            _, resp, err = await client.create_grouped_orders(
                grouping_type=client.GROUPING_TYPE_ONE_CANCELS_THE_OTHER,
                orders=orders,
                api_key_index=key_idx,
            )
            if err:
                out = {"ok": False, "error": f"Lighter BE+ update failed: {sanitize_err(err, 'Update rejected')}"}
                if is_invalid_sig_err(err):
                    out["code"] = "INVALID_API_KEY"
                return out
            return {"ok": True, "txHash": getattr(resp, "tx_hash", "") or "", "newSlPx": sl_px}
        finally:
            try:
                await client.close()
            except Exception:
                pass


async def dispatch(req):
    req_id = req.get("id")
    op = req.get("op")
    params = req.get("params") or {}
    try:
        if op == "ping":
            res = {"ok": True, "ready": True, "ts": int(time.time() * 1000)}
        elif op == "execute":
            res = await handle_execute(params)
        elif op == "close":
            res = await handle_close(params)
        elif op == "ratchet_be":
            res = await handle_ratchet_be(params)
        else:
            res = {"ok": False, "error": f"Unknown op: {op}"}
    except Exception as e:
        res = {"ok": False, "error": sanitize_err(e, "Lighter worker error")}
    res["id"] = req_id
    await emit(res)


async def main():
    loop = asyncio.get_running_loop()
    reader = asyncio.StreamReader()
    protocol = asyncio.StreamReaderProtocol(reader)
    await loop.connect_read_pipe(lambda: protocol, sys.stdin)
    await emit({"ready": True, "pid": __import__("os").getpid()})
    while True:
        raw = await reader.readline()
        if not raw:
            break
        line = raw.decode("utf-8", "replace").strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue
        asyncio.create_task(dispatch(req))


if __name__ == "__main__":
    asyncio.run(main())
