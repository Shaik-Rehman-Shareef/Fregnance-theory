/* The shop's database: one SQLite file (Node's built-in node:sqlite, no packages).
   Holds the admin's draft and published settings, publish history, admin
   sessions, orders, newsletter sign-ups and contact messages. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS publishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  settings TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,               -- sha256 of the cookie value
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  preview INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL,              -- new · confirmed · packed · shipped · delivered · cancelled
  payment_status TEXT NOT NULL,      -- cod · awaiting_payment · paid · refunded · failed
  pay_method TEXT NOT NULL,          -- upi · card · cod
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  coupon TEXT NOT NULL DEFAULT '',
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL,
  total INTEGER NOT NULL,
  items INTEGER NOT NULL,
  data TEXT NOT NULL,                -- JSON: customer, lines, totals, note, history
  admin_note TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS orders_created ON orders (created_at);
CREATE INDEX IF NOT EXISTS orders_coupon ON orders (coupon);
CREATE INDEX IF NOT EXISTS orders_email ON orders (email);
CREATE INDEX IF NOT EXISTS orders_phone ON orders (phone);
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  handled INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT ''
);
`;

function open(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'shop.db');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);

  const cache = new Map();
  const q = (sql) => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };

  const api = {
    file,
    raw: db,
    run: (sql, ...a) => q(sql).run(...a),
    get: (sql, ...a) => q(sql).get(...a),
    all: (sql, ...a) => q(sql).all(...a),
    // everything in fn happens together or not at all
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (e2) { /* already closed */ } throw e; }
    },
    /* small key → value store (JSON) */
    getKV(k, fallback = null) {
      const row = q('SELECT v, updated_at FROM kv WHERE k = ?').get(k);
      if (!row) return fallback;
      try { return JSON.parse(row.v); } catch (e) { return fallback; }
    },
    kvTime(k) { const row = q('SELECT updated_at FROM kv WHERE k = ?').get(k); return row ? row.updated_at : 0; },
    setKV(k, v) {
      q('INSERT INTO kv (k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at')
        .run(k, JSON.stringify(v), Date.now());
    },
    delKV(k) { q('DELETE FROM kv WHERE k = ?').run(k); },
    /* a consistent copy of the whole database, safe while the shop is running */
    backup(to) {
      try { fs.unlinkSync(to); } catch (e) { /* none yet */ }
      db.exec(`VACUUM INTO '${String(to).replace(/'/g, "''")}'`);
      return to;
    },
    close() { try { db.close(); } catch (e) { /* closed */ } },
  };
  return api;
}

module.exports = { open };
