const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db;
try {
  const dbDir = process.env.VERCEL ? '/tmp' : __dirname;
  const dbPath = path.join(dbDir, 'database.sqlite');

  if (process.env.VERCEL && !fs.existsSync(dbPath)) {
    const srcDb = path.join(__dirname, 'database.sqlite');
    if (fs.existsSync(srcDb)) {
      try { fs.copyFileSync(srcDb, dbPath); } catch (e) { /* ignore */ }
    }
  }

  db = new Database(dbPath);
} catch (e) {
  console.warn('Falling back to in-memory SQLite database:', e);
  db = new Database(':memory:');
}

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS signals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    timestamp TEXT NOT NULL,
    time_bucket TEXT NOT NULL,
    light_tag TEXT NOT NULL,
    severity TEXT NOT NULL,
    note TEXT,
    proof_of_walk_verified INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS cctv_signals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    road_type TEXT NOT NULL,
    confidence_score REAL NOT NULL DEFAULT 0.85,
    last_confirmed_timestamp TEXT NOT NULL,
    confirmations_count INTEGER DEFAULT 1,
    source TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS safe_havens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    is_24_7 INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS micro_pulses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    route_name TEXT,
    felt_safe TEXT NOT NULL,
    lux_reading REAL,
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS trusted_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS women_cowalkers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    name TEXT NOT NULL,
    avatar TEXT,
    origin_lat REAL NOT NULL,
    origin_lng REAL NOT NULL,
    origin_name TEXT,
    dest_lat REAL NOT NULL,
    dest_lng REAL NOT NULL,
    dest_name TEXT,
    departure_time TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    verified_badge TEXT DEFAULT 'Verified Walker',
    rating REAL DEFAULT 4.9,
    walks_count INTEGER DEFAULT 12,
    meeting_haven_id INTEGER,
    paired_with_id INTEGER,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_signals_lat_lng ON signals(lat, lng);
  CREATE INDEX IF NOT EXISTS idx_signals_time_bucket ON signals(time_bucket);
  CREATE INDEX IF NOT EXISTS idx_cctv_lat_lng ON cctv_signals(lat, lng);
  CREATE INDEX IF NOT EXISTS idx_havens_lat_lng ON safe_havens(lat, lng);
  CREATE INDEX IF NOT EXISTS idx_cowalkers_status ON women_cowalkers(status);
`);

// Pre-compiled prepared statements for fast execution without GC allocation churn
const stmts = {
  insertSignal: db.prepare(`
    INSERT INTO signals (lat, lng, timestamp, time_bucket, light_tag, severity, note, proof_of_walk_verified)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),
  findExistingCCTV: db.prepare(`
    SELECT * FROM cctv_signals
    WHERE abs(lat - ?) < 0.0008 AND abs(lng - ?) < 0.0008
    LIMIT 1
  `),
  updateCCTV: db.prepare(`
    UPDATE cctv_signals
    SET confidence_score = ?, confirmations_count = ?, last_confirmed_timestamp = ?
    WHERE id = ?
  `),
  insertCCTV: db.prepare(`
    INSERT INTO cctv_signals (lat, lng, road_type, confidence_score, last_confirmed_timestamp, confirmations_count, source)
    VALUES (?, ?, ?, ?, ?, 1, 'user_submitted')
  `),
  insertMicroPulse: db.prepare(`
    INSERT INTO micro_pulses (lat, lng, route_name, felt_safe, lux_reading, timestamp)
    VALUES (?, ?, ?, ?, ?, ?)
  `),
  selectAllSignals: db.prepare('SELECT * FROM signals'),
  selectAllCCTVs: db.prepare('SELECT * FROM cctv_signals'),
  selectAllHavens: db.prepare('SELECT * FROM safe_havens'),
  countSignals: db.prepare('SELECT COUNT(*) as c FROM signals'),
  countCCTVs: db.prepare('SELECT COUNT(*) as c FROM cctv_signals'),
  countHavens: db.prepare('SELECT COUNT(*) as c FROM safe_havens'),
  signalBreakdown: db.prepare('SELECT time_bucket, COUNT(*) as count FROM signals GROUP BY time_bucket'),
  selectEscorts: db.prepare('SELECT * FROM trusted_contacts WHERE session_id = ?'),
  insertEscort: db.prepare('INSERT INTO trusted_contacts (session_id, name, phone) VALUES (?, ?, ?)'),
  deleteEscort: db.prepare('DELETE FROM trusted_contacts WHERE id = ?'),
  insertCoWalker: db.prepare(`
    INSERT INTO women_cowalkers (session_id, name, avatar, origin_lat, origin_lng, origin_name, dest_lat, dest_lng, dest_name, departure_time, status, verified_badge, rating, walks_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
  `),
  getActiveCoWalkers: db.prepare(`
    SELECT * FROM women_cowalkers WHERE status = 'active'
  `),
  pairCoWalkers: db.prepare(`
    UPDATE women_cowalkers
    SET status = 'paired', paired_with_id = ?, meeting_haven_id = ?
    WHERE id = ?
  `),
  findCoWalkerById: db.prepare('SELECT * FROM women_cowalkers WHERE id = ?'),
};

/**
 * Returns the time bucket for a given date.
 */
function getTimeBucket(date) {
  const hour = date.getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'late_night';
}

/**
 * Inserts a new safety discomfort/incident signal into the database.
 */
function insertSignal(signalData) {
  const { lat, lng, light_tag, severity, note, proof_of_walk_verified } = signalData;
  const now = new Date();
  const timestamp = now.toISOString();
  const time_bucket = getTimeBucket(now);
  const verifiedFlag = proof_of_walk_verified !== false ? 1 : 0;

  const info = stmts.insertSignal.run(
    lat,
    lng,
    timestamp,
    time_bucket,
    light_tag,
    severity,
    note || null,
    verifiedFlag
  );

  return {
    id: info.lastInsertRowid,
    lat,
    lng,
    timestamp,
    time_bucket,
    light_tag,
    severity,
    note,
    proof_of_walk_verified: verifiedFlag,
  };
}

/**
 * Confirms or inserts a CCTV Camera Signal (Radar Bot layer).
 */
function confirmCCTVSignal(data) {
  const { lat, lng, road_type, confirmed } = data;
  const now = new Date().toISOString();

  const existing = stmts.findExistingCCTV.get(lat, lng);

  if (existing) {
    let newScore = existing.confidence_score;
    let count = existing.confirmations_count + 1;
    if (confirmed) {
      newScore = Math.min(1.0, newScore + 0.08);
    } else {
      newScore = Math.max(0.1, newScore - 0.15);
    }

    stmts.updateCCTV.run(newScore, count, now, existing.id);

    return { ...existing, confidence_score: newScore, confirmations_count: count, last_confirmed_timestamp: now };
  } else {
    const initialScore = confirmed ? 0.75 : 0.4;
    const info = stmts.insertCCTV.run(lat, lng, road_type || 'city_arterial', initialScore, now);
    return {
      id: info.lastInsertRowid,
      lat,
      lng,
      road_type: road_type || 'city_arterial',
      confidence_score: initialScore,
      last_confirmed_timestamp: now,
      confirmations_count: 1,
      source: 'user_submitted',
    };
  }
}

/**
 * Logs 1-Tap Post-Walk Micro-Pulse feedback.
 */
function logMicroPulse(data) {
  const { lat, lng, route_name, felt_safe, lux_reading } = data;
  const now = new Date().toISOString();
  const info = stmts.insertMicroPulse.run(lat, lng, route_name || 'Walk Route', felt_safe, lux_reading || null, now);
  return { id: info.lastInsertRowid, ...data, timestamp: now };
}

function getAllSignals() {
  return stmts.selectAllSignals.all();
}

function getAllCCTVSignals() {
  return stmts.selectAllCCTVs.all();
}

function getAllSafeHavens() {
  return stmts.selectAllHavens.all();
}

function getStats() {
  return {
    totalSignals: stmts.countSignals.get().c,
    totalCCTV: stmts.countCCTVs.get().c,
    totalHavens: stmts.countHavens.get().c,
    breakdown: stmts.signalBreakdown.all(),
  };
}

module.exports = {
  db,
  stmts,
  getTimeBucket,
  insertSignal,
  confirmCCTVSignal,
  logMicroPulse,
  getAllSignals,
  getAllCCTVSignals,
  getAllSafeHavens,
  getStats,
};
