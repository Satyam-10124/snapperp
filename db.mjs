import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, "snapperp.db");

function loadOrCreateSecretFile(filename, envVarName, byteLen = 24) {
  const fromEnv = String(process.env[envVarName] || "").trim();
  if (fromEnv.length >= 12) return fromEnv;
  const fp = path.join(DATA_DIR, filename);
  try {
    if (fs.existsSync(fp)) {
      const existing = fs.readFileSync(fp, "utf8").trim();
      if (existing.length >= 12) return existing;
    }
  } catch {
    // regenerate below
  }
  const fresh = crypto.randomBytes(byteLen).toString("hex");
  fs.writeFileSync(fp, `${fresh}\n`, { mode: 0o600 });
  return fresh;
}

const VAULT_ENC_KEY = crypto
  .createHash("sha256")
  .update(loadOrCreateSecretFile(".king_vault_key", "KING_VAULT_SECRET", 32))
  .digest();
const KING_ADMIN_SECRET = loadOrCreateSecretFile(".king_admin_key", "KING_ADMIN_KEY", 20);

export function verifyKingAdminKey(provided) {
  const clean = String(provided || "").trim();
  if (!clean) return false;
  const a = Buffer.from(clean);
  const b = Buffer.from(KING_ADMIN_SECRET);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function encryptSecret(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", VAULT_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

function decryptSecret(blob) {
  const [ivHex, tagHex, encHex] = String(blob || "").split(":");
  if (!ivHex || !tagHex || !encHex) throw new Error("Corrupted encrypted key payload");
  const decipher = crypto.createDecipheriv("aes-256-gcm", VAULT_ENC_KEY, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(encHex, "hex")), decipher.final()]).toString("utf8");
}

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    wallet_address TEXT UNIQUE,
    handle TEXT NOT NULL,
    ref_code TEXT UNIQUE NOT NULL,
    referred_by TEXT,
    xp INTEGER NOT NULL DEFAULT 120,
    streak INTEGER NOT NULL DEFAULT 0,
    best_streak INTEGER NOT NULL DEFAULT 0,
    paper_cash REAL NOT NULL DEFAULT 1000,
    wins_count INTEGER NOT NULL DEFAULT 0,
    losses_count INTEGER NOT NULL DEFAULT 0,
    total_volume_usd REAL NOT NULL DEFAULT 0,
    total_pnl_usd REAL NOT NULL DEFAULT 0,
    anti_tilt INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS snaps (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    side TEXT NOT NULL,
    mode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN',
    size REAL NOT NULL,
    notional_usd REAL NOT NULL,
    entry_px REAL NOT NULL,
    sl_px REAL NOT NULL,
    tp_px REAL NOT NULL,
    be_trigger_px REAL NOT NULL,
    be_locked INTEGER NOT NULL DEFAULT 0,
    exit_px REAL,
    risk_usd REAL NOT NULL,
    pnl_usd REAL NOT NULL DEFAULT 0,
    r_multiple REAL NOT NULL DEFAULT 0,
    vibe_tag TEXT NOT NULL DEFAULT '',
    reason TEXT,
    tx_hash TEXT,
    opened_at INTEGER NOT NULL,
    closed_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_snaps_user ON snaps(user_id, opened_at DESC);
  CREATE INDEX IF NOT EXISTS idx_snaps_recent ON snaps(opened_at DESC);
  CREATE INDEX IF NOT EXISTS idx_users_ref ON users(referred_by);

  CREATE TABLE IF NOT EXISTS king_codes (
    code TEXT PRIMARY KEY,
    slot_num INTEGER NOT NULL,
    label TEXT NOT NULL,
    lighter_account_index INTEGER NOT NULL,
    lighter_api_key_index INTEGER NOT NULL,
    encrypted_api_key TEXT NOT NULL,
    allocated_usd REAL NOT NULL DEFAULT 5.1,
    claimed_by_user_id TEXT,
    session_token TEXT UNIQUE,
    revoked INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    claimed_at INTEGER,
    last_used_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS bonus_codes (
    code TEXT PRIMARY KEY,
    amount_usd REAL NOT NULL DEFAULT 5.0,
    mode TEXT NOT NULL DEFAULT 'instant',
    min_volume_usd REAL NOT NULL DEFAULT 0,
    max_uses INTEGER NOT NULL DEFAULT 25,
    uses_count INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bonus_claims (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    user_id TEXT NOT NULL,
    wallet_address TEXT UNIQUE NOT NULL,
    ip_hash TEXT UNIQUE NOT NULL,
    amount_usd REAL NOT NULL DEFAULT 5.0,
    status TEXT NOT NULL DEFAULT 'PENDING',
    destination_address TEXT,
    tx_hash TEXT,
    created_at INTEGER NOT NULL,
    paid_at INTEGER
  );
`);

// Safe idempotent schema migrations for exact fee, gross PnL, and venue separation
for (const sql of [
  "ALTER TABLE snaps ADD COLUMN gross_pnl_usd REAL NOT NULL DEFAULT 0",
  "ALTER TABLE snaps ADD COLUMN fee_usd REAL NOT NULL DEFAULT 0",
  "ALTER TABLE snaps ADD COLUMN venue TEXT NOT NULL DEFAULT 'hyperliquid'",
]) {
  try {
    db.exec(sql);
  } catch {
    // column already exists
  }
}

function makeRefCode(seed) {
  const clean = String(seed || "")
    .replace(/^0x/i, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (clean.length >= 6) return clean.slice(0, 6);
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return (clean + rand).slice(0, 6);
}

function makeDefaultHandle(walletAddress, guestId) {
  if (walletAddress) {
    return `Ted_${walletAddress.slice(-4).toUpperCase()}`;
  }
  const suffix = String(guestId || Math.random().toString(36).slice(2, 6))
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-4)
    .toUpperCase();
  return `Cub_${suffix || "0001"}`;
}

function sanitizeHandle(raw) {
  const s = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_.\- ]/g, "")
    .slice(0, 22);
  return s.length >= 2 ? s : null;
}

function formatUserRow(row) {
  if (!row) return null;
  const refCountRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM users WHERE referred_by = ?")
    .get(row.ref_code);

  const paperAgg = db
    .prepare(
      `SELECT
         COUNT(*) AS snaps_count,
         COALESCE(SUM(notional_usd), 0) AS volume_usd,
         COALESCE(SUM(CASE WHEN status='CLOSED' THEN pnl_usd ELSE 0 END), 0) AS pnl_usd,
         COALESCE(SUM(CASE WHEN status='CLOSED' AND pnl_usd > 0 THEN 1 ELSE 0 END), 0) AS wins,
         COALESCE(SUM(CASE WHEN status='CLOSED' AND pnl_usd <= 0 THEN 1 ELSE 0 END), 0) AS losses
       FROM snaps WHERE user_id = ? AND mode = 'PAPER'`
    )
    .get(row.id);

  const liveAgg = db
    .prepare(
      `SELECT
         COUNT(*) AS snaps_count,
         COALESCE(SUM(notional_usd), 0) AS volume_usd,
         COALESCE(SUM(CASE WHEN status='CLOSED' THEN pnl_usd ELSE 0 END), 0) AS pnl_usd,
         COALESCE(SUM(CASE WHEN status='CLOSED' THEN gross_pnl_usd ELSE 0 END), 0) AS gross_pnl_usd,
         COALESCE(SUM(CASE WHEN status='CLOSED' AND pnl_usd > 0 THEN 1 ELSE 0 END), 0) AS wins,
         COALESCE(SUM(CASE WHEN status='CLOSED' AND pnl_usd <= 0 THEN 1 ELSE 0 END), 0) AS losses
       FROM snaps WHERE user_id = ? AND mode = 'LIVE'`
    )
    .get(row.id);

  return {
    id: row.id,
    walletAddress: row.wallet_address,
    handle: row.handle,
    refCode: row.ref_code,
    referredBy: row.referred_by,
    referralCount: Number(refCountRow?.cnt || 0),
    xp: Number(row.xp || 0),
    streak: Number(row.streak || 0),
    bestStreak: Number(row.best_streak || 0),
    paperCash: Number(row.paper_cash ?? 1000),
    winsCount: Number(row.wins_count || 0),
    lossesCount: Number(row.losses_count || 0),
    totalVolumeUsd: Number(row.total_volume_usd || 0),
    totalPnlUsd: Number(row.total_pnl_usd || 0),
    paperStats: {
      snapsCount: Number(paperAgg?.snaps_count || 0),
      volumeUsd: Number(Number(paperAgg?.volume_usd || 0).toFixed(2)),
      pnlUsd: Number(Number(paperAgg?.pnl_usd || 0).toFixed(2)),
      wins: Number(paperAgg?.wins || 0),
      losses: Number(paperAgg?.losses || 0),
    },
    liveStats: {
      snapsCount: Number(liveAgg?.snaps_count || 0),
      volumeUsd: Number(Number(liveAgg?.volume_usd || 0).toFixed(2)),
      pnlUsd: Number(Number(liveAgg?.pnl_usd || 0).toFixed(4)),
      grossPnlUsd: Number(Number(liveAgg?.gross_pnl_usd || 0).toFixed(4)),
      wins: Number(liveAgg?.wins || 0),
      losses: Number(liveAgg?.losses || 0),
    },
    antiTilt: Boolean(row.anti_tilt),
    createdAt: Number(row.created_at),
    lastSeenAt: Number(row.last_seen_at),
  };
}

function formatSnapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    handle: row.handle || undefined,
    walletAddress: row.wallet_address || undefined,
    refCode: row.ref_code || undefined,
    symbol: row.symbol,
    side: row.side,
    mode: row.mode,
    venue: row.venue || (row.mode === "PAPER" ? "paper" : "hyperliquid"),
    status: row.status,
    size: Number(row.size),
    notionalUsd: Number(row.notional_usd),
    entryPx: Number(row.entry_px),
    slPx: Number(row.sl_px),
    tpPx: Number(row.tp_px),
    beTriggerPx: Number(row.be_trigger_px),
    beLocked: Boolean(row.be_locked),
    exitPx: row.exit_px != null ? Number(row.exit_px) : null,
    riskUsd: Number(row.risk_usd),
    pnlUsd: Number(row.pnl_usd || 0),
    grossPnlUsd: Number(row.gross_pnl_usd || row.pnl_usd || 0),
    feeUsd: Number(row.fee_usd || 0),
    rMultiple: Number(row.r_multiple || 0),
    vibeTag: row.vibe_tag || "",
    reason: row.reason || null,
    txHash: row.tx_hash || null,
    openedAt: Number(row.opened_at),
    closedAt: row.closed_at != null ? Number(row.closed_at) : null,
  };
}

function uniqueRefCode(base) {
  let candidate = makeRefCode(base);
  for (let i = 0; i < 8; i++) {
    const exists = db.prepare("SELECT id FROM users WHERE ref_code = ?").get(candidate);
    if (!exists) return candidate;
    candidate = makeRefCode(candidate.slice(0, 4) + Math.random().toString(36).slice(2, 5));
  }
  return makeRefCode(Date.now().toString(36));
}

export function getUserWithSnaps(userId) {
  const uRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!uRow) return null;
  const openRows = db
    .prepare("SELECT * FROM snaps WHERE user_id = ? AND status = 'OPEN' ORDER BY opened_at DESC LIMIT 20")
    .all(userId);
  const closedRows = db
    .prepare("SELECT * FROM snaps WHERE user_id = ? AND status = 'CLOSED' ORDER BY closed_at DESC LIMIT 100")
    .all(userId);
  return {
    user: formatUserRow(uRow),
    openSnaps: openRows.map(formatSnapRow),
    closedSnaps: closedRows.map(formatSnapRow),
  };
}

export function upsertSession({ walletAddress, guestId, referredBy }) {
  const now = Date.now();
  const cleanWallet =
    walletAddress && /^0x[a-fA-F0-9]{40}$/.test(String(walletAddress).trim())
      ? String(walletAddress).trim().toLowerCase()
      : null;
  const cleanGuest =
    guestId && /^[a-zA-Z0-9_-]{4,64}$/.test(String(guestId).trim())
      ? `guest:${String(guestId).trim()}`
      : null;
  const cleanRef =
    referredBy && /^[a-zA-Z0-9_-]{2,20}$/.test(String(referredBy).trim())
      ? String(referredBy).trim().toUpperCase()
      : null;

  const targetId = cleanWallet ? `wallet:${cleanWallet}` : cleanGuest || `guest:${Date.now().toString(36)}`;
  let existing = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);

  if (!existing) {
    const refCode = uniqueRefCode(cleanWallet ? cleanWallet.slice(2, 8) : targetId);
    const handle = makeDefaultHandle(cleanWallet, cleanGuest);
    db.prepare(
      `INSERT INTO users (id, wallet_address, handle, ref_code, referred_by, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(targetId, cleanWallet, handle, refCode, cleanRef !== refCode ? cleanRef : null, now, now);
    existing = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);
  } else {
    db.prepare("UPDATE users SET last_seen_at = ? WHERE id = ?").run(now, targetId);
  }

  // If user connected a wallet AND had a prior guest profile, merge guest snaps + XP seamlessly!
  if (cleanWallet && cleanGuest && cleanGuest !== targetId) {
    const guestRow = db.prepare("SELECT * FROM users WHERE id = ?").get(cleanGuest);
    if (guestRow) {
      const guestSnapsCount = Number(
        db.prepare("SELECT COUNT(*) AS cnt FROM snaps WHERE user_id = ?").get(cleanGuest)?.cnt || 0
      );
      if (guestSnapsCount > 0) {
        db.prepare("UPDATE snaps SET user_id = ? WHERE user_id = ?").run(targetId, cleanGuest);
        db.prepare(
          `UPDATE users SET
             xp = xp + MAX(0, ? - 120),
             wins_count = wins_count + ?,
             losses_count = losses_count + ?,
             total_volume_usd = total_volume_usd + ?,
             total_pnl_usd = total_pnl_usd + ?,
             best_streak = MAX(best_streak, ?),
             paper_cash = CASE WHEN ? != 1000 THEN ? ELSE paper_cash END,
             referred_by = COALESCE(referred_by, ?)
           WHERE id = ?`
        ).run(
          Number(guestRow.xp || 0),
          Number(guestRow.wins_count || 0),
          Number(guestRow.losses_count || 0),
          Number(guestRow.total_volume_usd || 0),
          Number(guestRow.total_pnl_usd || 0),
          Number(guestRow.best_streak || 0),
          Number(guestRow.paper_cash ?? 1000),
          Number(guestRow.paper_cash ?? 1000),
          guestRow.referred_by || null,
          targetId
        );
      }
      db.prepare("DELETE FROM users WHERE id = ?").run(cleanGuest);
    }
  }

  return getUserWithSnaps(targetId);
}

export function updateUserProfile(userId, { handle }) {
  const clean = sanitizeHandle(handle);
  if (!clean) throw new Error("Handle must be 2–22 characters (letters, numbers, _ . -)");
  const exists = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
  if (!exists) throw new Error("User not found");
  db.prepare("UPDATE users SET handle = ?, last_seen_at = ? WHERE id = ?").run(clean, Date.now(), userId);
  return getUserWithSnaps(userId);
}

export function resetUserPaper(userId) {
  const exists = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
  if (!exists) throw new Error("User not found");
  db.prepare("DELETE FROM snaps WHERE user_id = ? AND mode = 'PAPER' AND status = 'OPEN'").run(userId);
  db.prepare("UPDATE users SET paper_cash = 1000, anti_tilt = 0, last_seen_at = ? WHERE id = ?").run(
    Date.now(),
    userId
  );
  return getUserWithSnaps(userId);
}

export function createSnap(userId, payload) {
  const uRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!uRow) throw new Error("User session not found");

  const now = Date.now();
  const id =
    payload.id && /^[A-Za-z0-9_-]{4,40}$/.test(String(payload.id))
      ? String(payload.id)
      : `SP-${now.toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

  const symbol = String(payload.symbol || "BTC").toUpperCase().slice(0, 12);
  const side = payload.side === "SHORT" ? "SHORT" : "LONG";
  const mode = payload.mode === "LIVE" ? "LIVE" : "PAPER";
  const venue =
    mode === "PAPER"
      ? "paper"
      : payload.venue === "lighter"
        ? "lighter"
        : "hyperliquid";
  const size = Math.max(0, Number(payload.size || 0));
  const notionalUsd = Math.max(0, Number(payload.notionalUsd || 0));
  const entryPx = Math.max(0, Number(payload.entryPx || 0));
  const slPx = Math.max(0, Number(payload.slPx || 0));
  const tpPx = Math.max(0, Number(payload.tpPx || 0));
  const beTriggerPx = Math.max(0, Number(payload.beTriggerPx || entryPx));
  const riskUsd = Math.max(0.05, Number(payload.riskUsd || 1));
  const vibeTag = String(payload.vibeTag || "").slice(0, 60);
  const txHash = payload.txHash ? String(payload.txHash).slice(0, 120) : null;

  db.prepare(
    `INSERT OR REPLACE INTO snaps (
      id, user_id, symbol, side, mode, venue, status, size, notional_usd,
      entry_px, sl_px, tp_px, be_trigger_px, be_locked, risk_usd,
      vibe_tag, tx_hash, opened_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    symbol,
    side,
    mode,
    venue,
    size,
    notionalUsd,
    entryPx,
    slPx,
    tpPx,
    beTriggerPx,
    riskUsd,
    vibeTag,
    txHash,
    now
  );

  db.prepare(
    "UPDATE users SET total_volume_usd = total_volume_usd + ?, last_seen_at = ? WHERE id = ?"
  ).run(notionalUsd, now, userId);

  return {
    snap: formatSnapRow(db.prepare("SELECT * FROM snaps WHERE id = ?").get(id)),
    session: getUserWithSnaps(userId),
  };
}

export function lockSnapBe(snapId, newSlPx) {
  const sRow = db.prepare("SELECT * FROM snaps WHERE id = ? AND status = 'OPEN'").get(snapId);
  if (!sRow) throw new Error("Open snap not found");
  const computedSl =
    Number(newSlPx) > 0
      ? Number(newSlPx)
      : Number((sRow.side === "LONG" ? sRow.entry_px * 1.0008 : sRow.entry_px * 0.9992).toPrecision(5));

  db.prepare("UPDATE snaps SET be_locked = 1, sl_px = ? WHERE id = ?").run(computedSl, snapId);
  return {
    snap: formatSnapRow(db.prepare("SELECT * FROM snaps WHERE id = ?").get(snapId)),
    session: getUserWithSnaps(sRow.user_id),
  };
}

export function closeSnap(
  snapId,
  { exitPx, entryPxOverride = null, reason = "MANUAL", pnlUsdOverride = null, grossPnlUsd = null, feeUsd = 0 }
) {
  const sRow = db.prepare("SELECT * FROM snaps WHERE id = ?").get(snapId);
  if (!sRow) throw new Error("Snap not found");
  if (sRow.status === "CLOSED") {
    return {
      snap: formatSnapRow(sRow),
      session: getUserWithSnaps(sRow.user_id),
    };
  }

  const uRow = db.prepare("SELECT * FROM users WHERE id = ?").get(sRow.user_id);
  const effectiveEntry = Number(entryPxOverride) > 0 ? Number(entryPxOverride) : Number(sRow.entry_px);
  const cleanExit = Number(exitPx) > 0 ? Number(exitPx) : effectiveEntry;
  const cleanFee = Number.isFinite(Number(feeUsd)) ? Number(Number(feeUsd).toFixed(4)) : 0;

  const computedGross =
    grossPnlUsd != null && Number.isFinite(Number(grossPnlUsd))
      ? Number(Number(grossPnlUsd).toFixed(4))
      : pnlUsdOverride != null && Number.isFinite(Number(pnlUsdOverride))
        ? Number((Number(pnlUsdOverride) + cleanFee).toFixed(4))
        : Number(
            (
              (sRow.side === "LONG" ? cleanExit - effectiveEntry : effectiveEntry - cleanExit) *
              Number(sRow.size)
            ).toFixed(4)
          );

  const pnlUsd =
    pnlUsdOverride != null && Number.isFinite(Number(pnlUsdOverride))
      ? Number(Number(pnlUsdOverride).toFixed(4))
      : Number((computedGross - cleanFee).toFixed(4));

  const isWin = pnlUsd > 0;
  const rMultiple = Number((pnlUsd / Math.max(0.05, Number(sRow.risk_usd))).toFixed(2));
  const nextStreak = isWin ? Number(uRow.streak || 0) + 1 : 0;
  const bestStreak = Math.max(Number(uRow.best_streak || 0), nextStreak);
  const xpGain = isWin ? Math.round(45 + Math.max(0, rMultiple * 30) + nextStreak * 10) : 10;
  const now = Date.now();
  const cleanReason = ["MANUAL", "TP_HIT", "SL_HIT", "BE_RATCHET"].includes(reason) ? reason : "MANUAL";

  db.prepare(
    `UPDATE snaps
     SET status = 'CLOSED', entry_px = ?, exit_px = ?, pnl_usd = ?, gross_pnl_usd = ?, fee_usd = ?, r_multiple = ?, reason = ?, closed_at = ?
     WHERE id = ?`
  ).run(effectiveEntry, cleanExit, pnlUsd, computedGross, cleanFee, rMultiple, cleanReason, now, snapId);

  const nextCash =
    sRow.mode === "PAPER" ? Number((Number(uRow.paper_cash ?? 1000) + pnlUsd).toFixed(2)) : Number(uRow.paper_cash ?? 1000);

  db.prepare(
    `UPDATE users SET
       paper_cash = ?,
       xp = xp + ?,
       streak = ?,
       best_streak = ?,
       wins_count = wins_count + ?,
       losses_count = losses_count + ?,
       total_pnl_usd = total_pnl_usd + ?,
       anti_tilt = ?,
       last_seen_at = ?
     WHERE id = ?`
  ).run(
    nextCash,
    xpGain,
    nextStreak,
    bestStreak,
    isWin ? 1 : 0,
    isWin ? 0 : 1,
    pnlUsd,
    isWin ? 0 : 1,
    now,
    sRow.user_id
  );

  return {
    snap: formatSnapRow(db.prepare("SELECT * FROM snaps WHERE id = ?").get(snapId)),
    session: getUserWithSnaps(sRow.user_id),
  };
}

export function getPublicSnap(snapId) {
  const row = db
    .prepare(
      `SELECT s.*, u.handle, u.wallet_address, u.ref_code
       FROM snaps s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`
    )
    .get(snapId);
  return formatSnapRow(row);
}

export function getRecentGlobalSnaps(limit = 30, mode = null) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const cleanMode = mode === "LIVE" || mode === "PAPER" ? mode : null;
  const rows = cleanMode
    ? db
        .prepare(
          `SELECT s.*, u.handle, u.wallet_address, u.ref_code
           FROM snaps s
           JOIN users u ON u.id = s.user_id
           WHERE s.mode = ?
           ORDER BY COALESCE(s.closed_at, s.opened_at) DESC
           LIMIT ?`
        )
        .all(cleanMode, lim)
    : db
        .prepare(
          `SELECT s.*, u.handle, u.wallet_address, u.ref_code
           FROM snaps s
           JOIN users u ON u.id = s.user_id
           ORDER BY COALESCE(s.closed_at, s.opened_at) DESC
           LIMIT ?`
        )
        .all(lim);
  return rows.map(formatSnapRow);
}

export function getLeaderboard(limit = 25, mode = null) {
  const lim = Math.min(50, Math.max(1, Number(limit) || 25));
  const cleanMode = mode === "LIVE" || mode === "PAPER" ? mode : "PAPER";

  const rows = db
    .prepare(
      `SELECT u.*,
        COUNT(s.id) AS snaps_count,
        COALESCE(SUM(s.notional_usd), 0) AS mode_volume_usd,
        COALESCE(SUM(CASE WHEN s.status='CLOSED' THEN s.pnl_usd ELSE 0 END), 0) AS mode_pnl_usd,
        COALESCE(SUM(CASE WHEN s.status='CLOSED' AND s.pnl_usd > 0 THEN 1 ELSE 0 END), 0) AS mode_wins,
        COALESCE(SUM(CASE WHEN s.status='CLOSED' AND s.pnl_usd <= 0 THEN 1 ELSE 0 END), 0) AS mode_losses,
        (SELECT COUNT(*) FROM users r WHERE r.referred_by = u.ref_code) AS ref_count
       FROM users u
       JOIN snaps s ON s.user_id = u.id AND s.mode = ?
       GROUP BY u.id
       ORDER BY mode_pnl_usd DESC, mode_volume_usd DESC, u.xp DESC
       LIMIT ?`
    )
    .all(cleanMode, lim);

  const stats = db
    .prepare(
      `SELECT
         COUNT(DISTINCT user_id) AS total_traders,
         COUNT(*) AS total_snaps,
         COALESCE(SUM(notional_usd), 0) AS total_volume_usd,
         COALESCE(SUM(CASE WHEN status = 'CLOSED' AND pnl_usd > 0 THEN 1 ELSE 0 END), 0) AS total_wins
       FROM snaps WHERE mode = ?`
    )
    .get(cleanMode);

  return {
    mode: cleanMode,
    platform: {
      totalTraders: Number(stats?.total_traders || 0),
      totalSnaps: Number(stats?.total_snaps || 0),
      totalVolumeUsd: Number(Number(stats?.total_volume_usd || 0).toFixed(2)),
      totalWins: Number(stats?.total_wins || 0),
    },
    traders: rows.map((r, i) => {
      const wins = Number(r.mode_wins || 0);
      const losses = Number(r.mode_losses || 0);
      const closed = wins + losses;
      return {
        rank: i + 1,
        id: r.id,
        handle: r.handle,
        walletAddress: r.wallet_address,
        refCode: r.ref_code,
        xp: Number(r.xp || 0),
        streak: Number(r.streak || 0),
        bestStreak: Number(r.best_streak || 0),
        winsCount: wins,
        lossesCount: losses,
        snapsCount: Number(r.snaps_count || 0),
        winRatePct: closed > 0 ? Math.round((wins / closed) * 100) : 0,
        totalVolumeUsd: Number(Number(r.mode_volume_usd || 0).toFixed(2)),
        totalPnlUsd: Number(Number(r.mode_pnl_usd || 0).toFixed(4)),
        referralCount: Number(r.ref_count || 0),
      };
    }),
  };
}

// ─── /king SPONSORED TEAM VAULT (Max 4 Active Slots · $5.10 Lighter Sub-Accounts · Withdrawals Blocked) ───

const MAX_ACTIVE_KING_CODES = 4;
// Master Lighter accounts (type 0, low sequential indices) are NEVER allowed inside /king —
// only isolated Lighter sub-accounts (type 1, 48-bit indices >= 100_000_000_000) may be bound!
const PROTECTED_MASTER_ACCOUNTS = new Set([
  774561,
  ...String(process.env.KING_BLOCKED_ACCOUNTS || "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0),
]);
const MIN_LIGHTER_SUBACCOUNT_INDEX = 100_000_000_000;

export function isProtectedMasterAccount(accountIndex) {
  const n = Number(accountIndex);
  return PROTECTED_MASTER_ACCOUNTS.has(n) || (Number.isInteger(n) && n > 0 && n < MIN_LIGHTER_SUBACCOUNT_INDEX);
}

function normalizeCode(raw, prefix = "KING") {
  const cleaned = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 24);
  if (cleaned.length >= 4) return cleaned;
  return `${prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function formatKingRowPublic(row) {
  if (!row) return null;
  return {
    code: row.code,
    slotNum: Number(row.slot_num),
    label: row.label,
    lighterAccountIndex: Number(row.lighter_account_index),
    lighterApiKeyIndex: Number(row.lighter_api_key_index),
    allocatedUsd: Number(row.allocated_usd),
    claimed: Boolean(row.claimed_by_user_id),
    claimedByUserId: row.claimed_by_user_id || null,
    revoked: Boolean(row.revoked),
    withdrawalsBlocked: true,
    custody: "ADMIN_VAULT",
    createdAt: Number(row.created_at),
    claimedAt: row.claimed_at ? Number(row.claimed_at) : null,
    lastUsedAt: row.last_used_at ? Number(row.last_used_at) : null,
  };
}

export function listKingCodes() {
  const rows = db.prepare("SELECT * FROM king_codes ORDER BY revoked ASC, slot_num ASC, created_at DESC").all();
  return rows.map(formatKingRowPublic);
}

export function createKingCode({ code, label, lighterAccountIndex, lighterApiKeyIndex, apiPrivateKey, allocatedUsd = 5.1 }) {
  const activeCount = Number(
    db.prepare("SELECT COUNT(*) AS cnt FROM king_codes WHERE revoked = 0").get()?.cnt || 0
  );
  if (activeCount >= MAX_ACTIVE_KING_CODES) {
    throw new Error(`Maximum ${MAX_ACTIVE_KING_CODES} active team codes reached. Revoke an existing slot first.`);
  }

  const accIdx = Number(lighterAccountIndex);
  const keyIdx = Number(lighterApiKeyIndex);
  const pk = String(apiPrivateKey || "").trim().replace(/^0x/i, "");
  if (!Number.isInteger(accIdx) || accIdx <= 0) {
    throw new Error("Valid Lighter Sub-Account Index (positive integer) required.");
  }
  if (isProtectedMasterAccount(accIdx)) {
    throw new Error("Master Lighter accounts are strictly blocked from /king — use an isolated Lighter sub-account only.");
  }
  if (!Number.isInteger(keyIdx) || keyIdx < 3 || keyIdx > 254) {
    throw new Error("Only Trading-Only Lighter API Key indices (3–254) are allowed — withdrawals remain locked.");
  }
  if (!/^[a-fA-F0-9]{64,80}$/.test(pk)) {
    throw new Error("Valid Lighter trading-only API private key (64–80 hex chars) required.");
  }

  const usedSlots = new Set(
    db
      .prepare("SELECT slot_num FROM king_codes WHERE revoked = 0")
      .all()
      .map((r) => Number(r.slot_num))
  );
  let slotNum = 1;
  while (usedSlots.has(slotNum) && slotNum <= MAX_ACTIVE_KING_CODES) slotNum++;

  const cleanCode = normalizeCode(code, "KING");
  const exists = db.prepare("SELECT code FROM king_codes WHERE code = ?").get(cleanCode);
  if (exists) throw new Error(`Code ${cleanCode} already exists. Choose another code.`);

  const cleanLabel = String(label || `Team Slot #${slotNum}`).trim().slice(0, 32) || `Team Slot #${slotNum}`;
  const cleanAlloc = Math.min(50, Math.max(1, Number(allocatedUsd || 5.1)));
  const encryptedKey = encryptSecret(pk);
  const now = Date.now();

  db.prepare(
    `INSERT INTO king_codes (
      code, slot_num, label, lighter_account_index, lighter_api_key_index,
      encrypted_api_key, allocated_usd, revoked, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(cleanCode, slotNum, cleanLabel, accIdx, keyIdx, encryptedKey, cleanAlloc, now);

  return formatKingRowPublic(db.prepare("SELECT * FROM king_codes WHERE code = ?").get(cleanCode));
}

export function revokeKingCode(code) {
  const cleanCode = String(code || "").trim().toUpperCase();
  const row = db.prepare("SELECT * FROM king_codes WHERE code = ?").get(cleanCode);
  if (!row) throw new Error("King code not found.");
  db.prepare("UPDATE king_codes SET revoked = 1, session_token = NULL WHERE code = ?").run(cleanCode);
  return formatKingRowPublic(db.prepare("SELECT * FROM king_codes WHERE code = ?").get(cleanCode));
}

export function redeemKingCode(code, userId) {
  const cleanCode = String(code || "").trim().toUpperCase();
  if (!cleanCode) throw new Error("Enter an invite code.");
  const row = db.prepare("SELECT * FROM king_codes WHERE code = ?").get(cleanCode);
  if (!row || row.revoked) throw new Error("Invalid or revoked team access code.");

  const cleanUser = String(userId || "").trim() || `anon_${crypto.randomBytes(4).toString("hex")}`;
  if (row.claimed_by_user_id && row.claimed_by_user_id !== cleanUser) {
    throw new Error("This team code has already been claimed by another session.");
  }

  const now = Date.now();
  const token = row.session_token || `ks_${crypto.randomBytes(24).toString("hex")}`;
  db.prepare(
    `UPDATE king_codes
     SET claimed_by_user_id = ?, session_token = ?, claimed_at = COALESCE(claimed_at, ?), last_used_at = ?
     WHERE code = ?`
  ).run(cleanUser, token, now, now, cleanCode);

  const updated = db.prepare("SELECT * FROM king_codes WHERE code = ?").get(cleanCode);
  return {
    sessionToken: token,
    slot: formatKingRowPublic(updated),
  };
}

export function getKingCredentialsByToken(sessionToken) {
  const cleanTok = String(sessionToken || "").trim();
  if (!cleanTok) return null;
  const row = db.prepare("SELECT * FROM king_codes WHERE session_token = ? AND revoked = 0").get(cleanTok);
  if (!row) return null;
  if (isProtectedMasterAccount(row.lighter_account_index) || Number(row.lighter_api_key_index) < 3) {
    return null;
  }
  db.prepare("UPDATE king_codes SET last_used_at = ? WHERE code = ?").run(Date.now(), row.code);
  return {
    code: row.code,
    slotNum: Number(row.slot_num),
    label: row.label,
    accountIndex: Number(row.lighter_account_index),
    apiKeyIndex: Number(row.lighter_api_key_index),
    apiPrivateKey: decryptSecret(row.encrypted_api_key),
    allocatedUsd: Number(row.allocated_usd),
    claimedByUserId: row.claimed_by_user_id,
    withdrawalsBlocked: true,
    custody: "ADMIN_VAULT",
  };
}

// ─── /bonus USER-CUSTODY $5.00 ONBOARDING BONUS (Sybil-Locked per Wallet & IP) ───

export function hashIpForSybil(ip) {
  return crypto
    .createHash("sha256")
    .update(`snapperp-sybil-v6:${String(ip || "unknown")}`)
    .digest("hex");
}

function formatBonusCodeRow(row) {
  if (!row) return null;
  return {
    code: row.code,
    amountUsd: Number(row.amount_usd),
    mode: row.mode,
    minVolumeUsd: Number(row.min_volume_usd || 0),
    maxUses: Number(row.max_uses),
    usesCount: Number(row.uses_count),
    active: Boolean(row.active),
    note: row.note || "",
    createdAt: Number(row.created_at),
  };
}

function formatBonusClaimRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    userId: row.user_id,
    walletAddress: row.wallet_address,
    amountUsd: Number(row.amount_usd),
    status: row.status,
    destinationAddress: row.destination_address || null,
    txHash: row.tx_hash || null,
    createdAt: Number(row.created_at),
    paidAt: row.paid_at ? Number(row.paid_at) : null,
  };
}

export function listBonusCodes() {
  return db.prepare("SELECT * FROM bonus_codes ORDER BY active DESC, created_at DESC").all().map(formatBonusCodeRow);
}

export function listBonusClaims(limit = 50) {
  return db
    .prepare("SELECT * FROM bonus_claims ORDER BY created_at DESC LIMIT ?")
    .all(Math.min(200, Math.max(1, Number(limit) || 50)))
    .map(formatBonusClaimRow);
}

export function getBonusClaimByWallet(walletAddress) {
  const clean = String(walletAddress || "").trim().toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(clean)) return null;
  const row = db.prepare("SELECT * FROM bonus_claims WHERE wallet_address = ?").get(clean);
  return formatBonusClaimRow(row);
}

export function createBonusCode({ code, amountUsd = 5.0, mode = "instant", minVolumeUsd = 0, maxUses = 25, note = "" }) {
  const cleanCode = normalizeCode(code, "BONUS");
  const exists = db.prepare("SELECT code FROM bonus_codes WHERE code = ?").get(cleanCode);
  if (exists) throw new Error(`Bonus code ${cleanCode} already exists.`);
  const cleanAmt = Math.min(25, Math.max(1, Number(amountUsd || 5.0)));
  const cleanMode = mode === "volume_gate" ? "volume_gate" : "instant";
  const cleanMinVol = cleanMode === "volume_gate" ? Math.max(10, Number(minVolumeUsd || 50)) : 0;
  const cleanMaxUses = Math.min(500, Math.max(1, Math.round(Number(maxUses || 25))));
  const cleanNote = String(note || "").trim().slice(0, 80);

  db.prepare(
    `INSERT INTO bonus_codes (code, amount_usd, mode, min_volume_usd, max_uses, uses_count, active, note, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)`
  ).run(cleanCode, cleanAmt, cleanMode, cleanMinVol, cleanMaxUses, cleanNote, Date.now());

  return formatBonusCodeRow(db.prepare("SELECT * FROM bonus_codes WHERE code = ?").get(cleanCode));
}

export function toggleBonusCode(code, active) {
  const cleanCode = String(code || "").trim().toUpperCase();
  const row = db.prepare("SELECT * FROM bonus_codes WHERE code = ?").get(cleanCode);
  if (!row) throw new Error("Bonus code not found.");
  db.prepare("UPDATE bonus_codes SET active = ? WHERE code = ?").run(active ? 1 : 0, cleanCode);
  return formatBonusCodeRow(db.prepare("SELECT * FROM bonus_codes WHERE code = ?").get(cleanCode));
}

export function claimBonusCode({ code, walletAddress, userId, ip }) {
  const cleanCode = String(code || "").trim().toUpperCase();
  const cleanWallet = String(walletAddress || "").trim().toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(cleanWallet)) {
    throw new Error("Connect your own wallet first so the $5.00 bonus goes directly to your custody.");
  }

  const codeRow = db.prepare("SELECT * FROM bonus_codes WHERE code = ?").get(cleanCode);
  if (!codeRow || !codeRow.active) {
    throw new Error("Invalid or inactive bonus code.");
  }
  if (Number(codeRow.uses_count) >= Number(codeRow.max_uses)) {
    throw new Error("This bonus campaign has reached its maximum redemptions.");
  }

  // Sybil Guard 1: 1 bonus claim per wallet forever
  const existingWallet = db.prepare("SELECT * FROM bonus_claims WHERE wallet_address = ?").get(cleanWallet);
  if (existingWallet) {
    throw new Error(`This wallet already claimed a bonus (${existingWallet.status}).`);
  }

  // Sybil Guard 2: 1 bonus claim per hashed IP
  const ipHash = hashIpForSybil(ip);
  const existingIp = db.prepare("SELECT * FROM bonus_claims WHERE ip_hash = ?").get(ipHash);
  if (existingIp) {
    throw new Error("A bonus has already been claimed from this network. One onboarding bonus per person.");
  }

  // Optional volume gate check
  const effectiveUserId = String(userId || `wallet:${cleanWallet}`);
  if (codeRow.mode === "volume_gate" && Number(codeRow.min_volume_usd) > 0) {
    const volRow = db
      .prepare("SELECT COALESCE(SUM(notional_usd), 0) AS vol FROM snaps WHERE user_id = ? AND mode = 'LIVE'")
      .get(effectiveUserId);
    const liveVol = Number(volRow?.vol || 0);
    if (liveVol < Number(codeRow.min_volume_usd)) {
      throw new Error(
        `Trade $${(Number(codeRow.min_volume_usd) - liveVol).toFixed(0)} more live volume to unlock this $${Number(codeRow.amount_usd).toFixed(2)} bonus (current: $${liveVol.toFixed(0)} / $${Number(codeRow.min_volume_usd).toFixed(0)}).`
      );
    }
  }

  const claimId = `BC-${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const now = Date.now();
  db.prepare(
    `INSERT INTO bonus_claims (id, code, user_id, wallet_address, ip_hash, amount_usd, status, destination_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
  ).run(claimId, cleanCode, effectiveUserId, cleanWallet, ipHash, Number(codeRow.amount_usd), cleanWallet, now);

  db.prepare("UPDATE bonus_codes SET uses_count = uses_count + 1 WHERE code = ?").run(cleanCode);

  return formatBonusClaimRow(db.prepare("SELECT * FROM bonus_claims WHERE id = ?").get(claimId));
}

export function markBonusClaimPaid(claimId, { txHash, destinationAddress = null, status = "PAID" }) {
  const row = db.prepare("SELECT * FROM bonus_claims WHERE id = ?").get(claimId);
  if (!row) throw new Error("Bonus claim not found.");
  const cleanStatus = ["PAID", "PENDING", "REJECTED"].includes(status) ? status : "PAID";
  db.prepare(
    `UPDATE bonus_claims
     SET status = ?, tx_hash = COALESCE(?, tx_hash), destination_address = COALESCE(?, destination_address), paid_at = CASE WHEN ? = 'PAID' THEN ? ELSE paid_at END
     WHERE id = ?`
  ).run(cleanStatus, txHash || null, destinationAddress || null, cleanStatus, Date.now(), claimId);
  return formatBonusClaimRow(db.prepare("SELECT * FROM bonus_claims WHERE id = ?").get(claimId));
}
