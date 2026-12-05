import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, "snapperp.db");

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
`);

// Safe idempotent schema migrations for exact fee, gross PnL, and venue separation
for (const sql of [
  "ALTER TABLE snaps ADD COLUMN gross_pnl_usd REAL NOT NULL DEFAULT 0",
  "ALTER TABLE snaps ADD COLUMN fee_usd REAL NOT NULL DEFAULT 0",
  "ALTER TABLE snaps ADD COLUMN venue TEXT NOT NULL DEFAULT 'hyperliquid'",
  // Trust layer: a token was issued for this user (guest ids then need that token), server-verified results
  "ALTER TABLE users ADD COLUMN token_issued INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE snaps ADD COLUMN verified INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE snaps ADD COLUMN lt_realized_open REAL",
  // Daily streak with one free freeze per week, and weekly practice leagues
  "ALTER TABLE users ADD COLUMN day_streak INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN best_day_streak INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN last_active_day TEXT",
  "ALTER TABLE users ADD COLUMN freeze_week TEXT",
  "ALTER TABLE users ADD COLUMN freeze_day TEXT",
  "ALTER TABLE users ADD COLUMN league_tier INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE users ADD COLUMN league_week TEXT",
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
    dayStreak: Number(row.day_streak || 0),
    bestDayStreak: Number(row.best_day_streak || 0),
    lastActiveDay: row.last_active_day || null,
    freezeAvailable: row.freeze_week !== weekKey(Date.now()),
    freezeDay: row.freeze_day || null,
    leagueTier: Number(row.league_tier || 0),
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
    verified: Boolean(row.verified),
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

db.exec(`
  CREATE TABLE IF NOT EXISTS league_members (
    week TEXT NOT NULL,
    user_id TEXT NOT NULL,
    tier INTEGER NOT NULL,
    cohort INTEGER NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (week, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_league_group ON league_members(week, tier, cohort);
`);

/* ── Calendar helpers. Days use the player's own UTC offset (minutes, from the browser). ── */
const DAY_MS = 86_400_000;
const cleanTz = (tzMin) => Math.max(-840, Math.min(840, Math.round(Number(tzMin) || 0)));
export const dayKey = (ts, tzMin = 0) => new Date(ts + cleanTz(tzMin) * 60_000).toISOString().slice(0, 10);
const shiftDay = (key, n) => new Date(Date.parse(key + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
/** Monday (UTC) of the week containing ts, as YYYY-MM-DD. Leagues and freezes reset on this boundary. */
export function weekKey(ts) {
  const d = new Date(ts);
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
}
const weekStartMs = (wk) => Date.parse(wk + "T00:00:00Z");

/** Daily streak: any closed snap counts. One missed day per week is covered by a free freeze. */
function bumpDayStreak(uRow, now, tzMin) {
  const today = dayKey(now, tzMin);
  const last = uRow.last_active_day;
  if (last === today) return;
  let streak = Number(uRow.day_streak || 0);
  let freezeWeek = uRow.freeze_week || null;
  let freezeDay = uRow.freeze_day || null;
  const thisWeek = weekKey(now);
  if (last === shiftDay(today, -1)) streak += 1;
  else if (last === shiftDay(today, -2) && freezeWeek !== thisWeek) {
    streak += 1;
    freezeWeek = thisWeek;
    freezeDay = shiftDay(today, -1);
  } else streak = 1;
  db.prepare(
    `UPDATE users SET day_streak = ?, best_day_streak = MAX(best_day_streak, ?), last_active_day = ?, freeze_week = ?, freeze_day = ? WHERE id = ?`
  ).run(streak, streak, today, freezeWeek, freezeDay, uRow.id);
}

/* ── Weekly practice leagues: cohorts of 20 per tier, ranked by R points. Top 5 promote, bottom 5 demote. ── */
export const LEAGUE_TIERS = ["Honey Cub", "Bronze Paw", "Silver Paw", "Gold Paw", "Diamond Paw"];
const COHORT = 20;
const ZONE = 5;

function cohortStandings(week, tier, cohort) {
  const start = weekStartMs(week);
  const end = start + 7 * DAY_MS;
  return db
    .prepare(
      `SELECT m.user_id, u.handle, u.wallet_address, m.joined_at,
         COALESCE(SUM(MAX(-1, MIN(3, s.r_multiple))), 0) AS points,
         COUNT(s.id) AS trades,
         COALESCE(SUM(CASE WHEN s.pnl_usd > 0 THEN 1 ELSE 0 END), 0) AS wins
       FROM league_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN snaps s ON s.user_id = m.user_id AND s.mode = 'PAPER' AND s.status = 'CLOSED'
         AND s.closed_at >= ? AND s.closed_at < ?
       WHERE m.week = ? AND m.tier = ? AND m.cohort = ?
       GROUP BY m.user_id
       ORDER BY points DESC, trades DESC, m.joined_at ASC`
    )
    .all(start, end, week, tier, cohort);
}

/** Apply last league's result once, when the player first shows up in a new week. */
function rolloverLeague(userId, week) {
  const u = db.prepare("SELECT league_tier, league_week FROM users WHERE id = ?").get(userId);
  if (!u || u.league_week === week) return;
  const prev = db
    .prepare("SELECT * FROM league_members WHERE user_id = ? AND week < ? ORDER BY week DESC LIMIT 1")
    .get(userId, week);
  let tier = Number(u.league_tier || 0);
  if (prev) {
    const rows = cohortStandings(prev.week, prev.tier, prev.cohort);
    const idx = rows.findIndex((r) => r.user_id === userId);
    const active = rows[idx]?.trades > 0;
    if (active && idx > -1 && idx < ZONE) tier = Math.min(LEAGUE_TIERS.length - 1, prev.tier + 1);
    else if (idx > -1 && rows.length >= ZONE * 2 && idx >= rows.length - ZONE) tier = Math.max(0, prev.tier - 1);
    else tier = prev.tier;
  }
  db.prepare("UPDATE users SET league_tier = ?, league_week = ? WHERE id = ?").run(tier, week, userId);
}

function joinLeague(userId, now) {
  const week = weekKey(now);
  if (db.prepare("SELECT 1 FROM league_members WHERE week = ? AND user_id = ?").get(week, userId)) return;
  rolloverLeague(userId, week);
  const tier = Number(db.prepare("SELECT league_tier FROM users WHERE id = ?").get(userId)?.league_tier || 0);
  const cnt = Number(db.prepare("SELECT COUNT(*) AS c FROM league_members WHERE week = ? AND tier = ?").get(week, tier)?.c || 0);
  db.prepare("INSERT INTO league_members (week, user_id, tier, cohort, joined_at) VALUES (?, ?, ?, ?, ?)").run(
    week, userId, tier, Math.floor(cnt / COHORT), now
  );
}

/** League view for one player. maskId hides other players' raw ids. */
export function getLeague(userId, maskId = (x) => x) {
  const now = Date.now();
  const week = weekKey(now);
  rolloverLeague(userId, week);
  const tier = Number(db.prepare("SELECT league_tier FROM users WHERE id = ?").get(userId)?.league_tier || 0);
  const me = db.prepare("SELECT * FROM league_members WHERE week = ? AND user_id = ?").get(week, userId);
  const endsAt = weekStartMs(week) + 7 * DAY_MS;
  if (!me) return { joined: false, tier, tierName: LEAGUE_TIERS[tier], tiers: LEAGUE_TIERS, endsAt, rows: [] };
  const rows = cohortStandings(week, me.tier, me.cohort);
  const big = rows.length >= ZONE * 2;
  return {
    joined: true,
    tier: me.tier,
    tierName: LEAGUE_TIERS[me.tier],
    tiers: LEAGUE_TIERS,
    endsAt,
    promoteTop: me.tier < LEAGUE_TIERS.length - 1 ? ZONE : 0,
    demoteBottom: big && me.tier > 0 ? ZONE : 0,
    rows: rows.map((r, i) => ({
      rank: i + 1,
      id: maskId(r.user_id),
      me: r.user_id === userId,
      handle: r.handle,
      points: Number(Number(r.points).toFixed(2)),
      trades: Number(r.trades),
      wins: Number(r.wins),
    })),
  };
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

export function getUserRow(userId) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(userId) || null;
}

export function markTokenIssued(userId) {
  db.prepare("UPDATE users SET token_issued = 1 WHERE id = ?").run(userId);
}

export function getOwnedSnap(snapId, userId) {
  const row = db.prepare("SELECT * FROM snaps WHERE id = ? AND user_id = ?").get(snapId, userId);
  if (!row) throw new Error("Snap not found");
  return row;
}

/**
 * Session upsert. The server calls this ONLY with a wallet address it has verified (signature)
 * and a guest id it has verified (token, or a legacy guest that never received one).
 */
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

export function createSnap(userId, payload, extra = {}) {
  const uRow = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!uRow) throw new Error("User session not found");

  const now = Date.now();
  // Ids are always server-generated: a client-chosen id could overwrite someone else's snap.
  const id = `SP-${now.toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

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

  if (mode === "LIVE" && !uRow.wallet_address) throw new Error("Sign in with your wallet to record real trades");
  if (!(entryPx > 0 && size > 0 && slPx > 0 && tpPx > 0)) throw new Error("Invalid prices or size");
  const okSides = side === "LONG" ? slPx < entryPx && tpPx > entryPx : slPx > entryPx && tpPx < entryPx;
  if (!okSides) throw new Error("Invalid stop/target: stop must be on the losing side, target on the winning side");
  if (mode === "PAPER") {
    if (riskUsd > 50) throw new Error("Practice risk must be $50 or less");
    const openPaper = Number(
      db.prepare("SELECT COUNT(*) AS c FROM snaps WHERE user_id = ? AND mode = 'PAPER' AND status = 'OPEN'").get(userId)?.c || 0
    );
    if (openPaper >= 3) throw new Error("Ted can guard up to 3 practice snaps at once");
  }

  db.prepare(
    `INSERT INTO snaps (
      id, user_id, symbol, side, mode, venue, status, size, notional_usd,
      entry_px, sl_px, tp_px, be_trigger_px, be_locked, risk_usd,
      vibe_tag, tx_hash, opened_at, lt_realized_open
    ) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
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
    now,
    extra.ltRealizedOpen ?? null
  );

  db.prepare(
    "UPDATE users SET total_volume_usd = total_volume_usd + ?, last_seen_at = ? WHERE id = ?"
  ).run(notionalUsd, now, userId);

  return {
    snap: formatSnapRow(db.prepare("SELECT * FROM snaps WHERE id = ?").get(id)),
    session: getUserWithSnaps(userId),
  };
}

export function lockSnapBe(snapId, userId, newSlPx) {
  const sRow = db.prepare("SELECT * FROM snaps WHERE id = ? AND user_id = ? AND status = 'OPEN'").get(snapId, userId);
  if (!sRow) throw new Error("Open snap not found");
  // Practice stops are always computed here; real (Lighter) stops come from the exchange order the user placed.
  const computedSl =
    sRow.mode === "LIVE" && Number(newSlPx) > 0
      ? Number(newSlPx)
      : Number((sRow.side === "LONG" ? sRow.entry_px * 1.0008 : sRow.entry_px * 0.9992).toPrecision(5));

  db.prepare("UPDATE snaps SET be_locked = 1, sl_px = ? WHERE id = ?").run(computedSl, snapId);
  return {
    snap: formatSnapRow(db.prepare("SELECT * FROM snaps WHERE id = ?").get(snapId)),
    session: getUserWithSnaps(sRow.user_id),
  };
}

/**
 * Close a snap with a settlement computed by the SERVER (never by the browser).
 * settlement: { entryPx?, exitPx, grossPnlUsd?, feeUsd?, netPnlUsd?, verified, reason }
 * When grossPnlUsd is absent, PnL is (exit - entry) * size, used for practice trades priced at the server mid.
 */
export function closeSnap(snapId, userId, settlement, ctx = {}) {
  const sRow = db.prepare("SELECT * FROM snaps WHERE id = ? AND user_id = ?").get(snapId, userId);
  if (!sRow) throw new Error("Snap not found");
  if (sRow.status === "CLOSED") {
    return {
      snap: formatSnapRow(sRow),
      session: getUserWithSnaps(sRow.user_id),
    };
  }

  const uRow = db.prepare("SELECT * FROM users WHERE id = ?").get(sRow.user_id);
  const reason = settlement.reason || "MANUAL";
  const effectiveEntry = Number(settlement.entryPx) > 0 ? Number(settlement.entryPx) : Number(sRow.entry_px);
  const cleanExit = Number(settlement.exitPx) > 0 ? Number(settlement.exitPx) : effectiveEntry;
  const cleanFee = Number.isFinite(Number(settlement.feeUsd)) ? Number(Number(settlement.feeUsd).toFixed(4)) : 0;
  const computedGross = Number.isFinite(Number(settlement.grossPnlUsd)) && settlement.grossPnlUsd != null
    ? Number(Number(settlement.grossPnlUsd).toFixed(4))
    : Number(
        ((sRow.side === "LONG" ? cleanExit - effectiveEntry : effectiveEntry - cleanExit) * Number(sRow.size)).toFixed(4)
      );
  const pnlUsd = Number.isFinite(Number(settlement.netPnlUsd)) && settlement.netPnlUsd != null
    ? Number(Number(settlement.netPnlUsd).toFixed(4))
    : Number((computedGross - cleanFee).toFixed(4));
  const verified = settlement.verified ? 1 : 0;

  const isWin = pnlUsd > 0;
  const rMultiple = Number((pnlUsd / Math.max(0.05, Number(sRow.risk_usd))).toFixed(2));
  const nextStreak = isWin ? Number(uRow.streak || 0) + 1 : 0;
  const bestStreak = Math.max(Number(uRow.best_streak || 0), nextStreak);
  const xpGain = isWin ? Math.round(45 + Math.max(0, rMultiple * 30) + nextStreak * 10) : 10;
  const now = Date.now();
  const cleanReason = ["MANUAL", "TP_HIT", "SL_HIT", "BE_RATCHET"].includes(reason) ? reason : "MANUAL";

  db.prepare(
    `UPDATE snaps
     SET status = 'CLOSED', entry_px = ?, exit_px = ?, pnl_usd = ?, gross_pnl_usd = ?, fee_usd = ?, r_multiple = ?, reason = ?, closed_at = ?, verified = ?
     WHERE id = ?`
  ).run(effectiveEntry, cleanExit, pnlUsd, computedGross, cleanFee, rMultiple, cleanReason, now, verified, snapId);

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

  bumpDayStreak(db.prepare("SELECT * FROM users WHERE id = ?").get(sRow.user_id), now, ctx.tzMin);
  if (sRow.mode === "PAPER") joinLeague(sRow.user_id, now);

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
        AVG(CASE WHEN s.status='CLOSED' THEN s.r_multiple END) AS avg_r,
        (SELECT COUNT(*) FROM users r WHERE r.referred_by = u.ref_code) AS ref_count
       FROM users u
       JOIN snaps s ON s.user_id = u.id AND s.mode = ? AND (s.mode = 'PAPER' OR s.status = 'OPEN' OR s.verified = 1)
       GROUP BY u.id
       ORDER BY
         CASE WHEN SUM(CASE WHEN s.status='CLOSED' THEN 1 ELSE 0 END) >= 5 THEN 0 ELSE 1 END,
         AVG(CASE WHEN s.status='CLOSED' THEN s.r_multiple END) DESC,
         mode_pnl_usd DESC, u.xp DESC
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
       FROM snaps WHERE mode = ? AND (mode = 'PAPER' OR status = 'OPEN' OR verified = 1)`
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
        avgR: Number(Number(r.avg_r || 0).toFixed(2)),
      };
    }),
  };
}
