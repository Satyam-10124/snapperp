import type { ClosedScalpRecord } from "./paper-engine";

export function renderReceiptDataUrl(trade: ClosedScalpRecord, referralUrl: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const isWin = trade.pnlUsd >= 0;

  // Warm spatial glass gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, "#3b2c26");
  bg.addColorStop(0.5, "#5c4337");
  bg.addColorStop(1, "#2a1f1c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // Soft warm glow orbs
  const orb1 = ctx.createRadialGradient(220, 260, 20, 220, 260, 420);
  orb1.addColorStop(0, isWin ? "rgba(117, 218, 192, 0.34)" : "rgba(255, 145, 119, 0.34)");
  orb1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, 1080, 1350);

  const orb2 = ctx.createRadialGradient(880, 1020, 20, 880, 1020, 460);
  orb2.addColorStop(0, "rgba(241, 190, 88, 0.25)");
  orb2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, 1080, 1350);

  // Frosted glass card frame
  const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  drawRoundRect(84, 96, 912, 1158, 52);
  ctx.fillStyle = "rgba(255, 248, 240, 0.14)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 245, 232, 0.38)";
  ctx.stroke();

  // Header brand
  ctx.fillStyle = "#fff6e9";
  ctx.font = "800 34px Manrope, system-ui, sans-serif";
  ctx.fillText("SNAPPERP", 148, 195);
  ctx.fillStyle = "rgba(255, 246, 233, 0.72)";
  ctx.font = "600 22px Manrope, system-ui, sans-serif";
  ctx.fillText("3-DEX WALL SCALP RECEIPT", 148, 234);

  // Mode + Streak Pill
  drawRoundRect(680, 154, 256, 56, 28);
  ctx.fillStyle = isWin ? "rgba(117, 218, 192, 0.22)" : "rgba(255, 145, 119, 0.22)";
  ctx.fill();
  ctx.fillStyle = isWin ? "#75dac0" : "#ff9177";
  ctx.font = "800 24px Manrope, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${trade.mode} · STREAK ${trade.streakAfter}`, 808, 190);
  ctx.textAlign = "left";

  // Asset + Side
  ctx.fillStyle = "#fff6e9";
  ctx.font = "800 72px Manrope, system-ui, sans-serif";
  ctx.fillText(`${trade.side} ${trade.symbol}`, 148, 375);

  // Vibe Tag pill
  drawRoundRect(148, 405, 420, 56, 28);
  ctx.fillStyle = "rgba(255, 250, 244, 0.16)";
  ctx.fill();
  ctx.fillStyle = "#f9eee0";
  ctx.font = "700 24px Manrope, system-ui, sans-serif";
  ctx.fillText(trade.vibeTag, 178, 442);

  // Hero PnL Number
  const pnlSign = trade.pnlUsd >= 0 ? "+" : "-";
  ctx.fillStyle = isWin ? "#75dac0" : "#ff9177";
  ctx.font = "800 136px Manrope, system-ui, sans-serif";
  ctx.fillText(`${pnlSign}$${Math.abs(trade.pnlUsd).toFixed(2)}`, 144, 645);

  ctx.fillStyle = "rgba(255, 246, 233, 0.85)";
  ctx.font = "700 34px Manrope, system-ui, sans-serif";
  ctx.fillText(
    `${trade.rMultiple >= 0 ? "+" : ""}${trade.rMultiple.toFixed(2)}R  ·  ${trade.reason.replace("_", " ")}`,
    148,
    708
  );

  // Metrics Grid
  const boxY = 785;
  const cells = [
    { label: "ENTRY PRICE", val: `$${trade.entryPx}` },
    { label: "EXIT PRICE", val: `$${trade.exitPx}` },
    { label: "SIZE", val: `${trade.size} ${trade.symbol}` },
  ];
  cells.forEach((c, idx) => {
    const x = 148 + idx * 270;
    drawRoundRect(x, boxY, 248, 152, 26);
    ctx.fillStyle = "rgba(255, 250, 244, 0.12)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 245, 232, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 246, 233, 0.65)";
    ctx.font = "700 20px Manrope, system-ui, sans-serif";
    ctx.fillText(c.label, x + 24, boxY + 52);

    ctx.fillStyle = "#fff6e9";
    ctx.font = "800 32px Manrope, system-ui, sans-serif";
    ctx.fillText(c.val, x + 24, boxY + 108);
  });

  // Referral Footer Banner
  drawRoundRect(148, 1010, 784, 168, 30);
  ctx.fillStyle = "rgba(243, 221, 202, 0.92)";
  ctx.fill();

  ctx.fillStyle = "#231a16";
  ctx.font = "800 30px Manrope, system-ui, sans-serif";
  ctx.fillText("Scalp 3-DEX Walls in 1 Tap", 184, 1072);
  ctx.fillStyle = "#4d3c33";
  ctx.font = "700 22px Manrope, system-ui, sans-serif";
  ctx.fillText(referralUrl.slice(0, 56), 184, 1118);
  ctx.font = "600 19px Manrope, system-ui, sans-serif";
  ctx.fillText("Powered by Hyperliquid Builder Codes · Non-Custodial", 184, 1152);

  return canvas.toDataURL("image/png");
}

export function downloadReceiptPng(trade: ClosedScalpRecord, referralUrl: string): void {
  const url = renderReceiptDataUrl(trade, referralUrl);
  if (!url) return;
  const a = document.createElement("a");
  a.href = url;
  a.download = `snapperp-${trade.symbol.toLowerCase()}-${trade.id.toLowerCase()}.png`;
  a.click();
}

export function openXShareForTrade(trade: ClosedScalpRecord, referralUrl: string): void {
  const sign = trade.pnlUsd >= 0 ? "+" : "-";
  const text = `Just snapped ${trade.side} ${trade.symbol} on @SnapPerp for ${sign}$${Math.abs(trade.pnlUsd).toFixed(2)} (${trade.rMultiple >= 0 ? "+" : ""}${trade.rMultiple.toFixed(1)}R) using live 3-DEX wall cards (${trade.vibeTag})!\n\nTry $1,000 free paper scalps or trade live on Hyperliquid:\n${referralUrl}`;
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
}
