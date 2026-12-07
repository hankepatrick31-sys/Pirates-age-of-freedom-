'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const dbPath = path.resolve(process.env.DB_PATH || path.join(__dirname, '..', 'data', 'nullspur.db'));
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number_hash TEXT NOT NULL UNIQUE,
  last4 TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  paid_until INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  pubkey TEXT NOT NULL UNIQUE,
  ipv4 TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  method TEXT NOT NULL,
  months INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'pending',
  reference TEXT NOT NULL UNIQUE,
  provider_ref TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE TABLE IF NOT EXISTS servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hostname TEXT NOT NULL UNIQUE,
  country TEXT NOT NULL,
  country_code TEXT NOT NULL,
  city TEXT NOT NULL,
  ipv4 TEXT NOT NULL,
  ipv6 TEXT NOT NULL DEFAULT '',
  pubkey TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 51820,
  provider TEXT NOT NULL DEFAULT '',
  owned INTEGER NOT NULL DEFAULT 1,
  bandwidth_gbps INTEGER NOT NULL DEFAULT 10,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_login INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  subject_id INTEGER NOT NULL,
  csrf TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_account ON payments(account_id);
CREATE INDEX IF NOT EXISTS idx_devices_account ON devices(account_id);
`);

const DEFAULT_SETTINGS = {
  plans: JSON.stringify([
    { months: 1, price_cents: 500, label: '1 Monat' },
    { months: 6, price_cents: 2700, label: '6 Monate' },
    { months: 12, price_cents: 4800, label: '12 Monate' },
  ]),
  max_devices: '5',
  btc_address: '',
  xmr_address: '',
  bank_iban: '',
  bank_bic: '',
  bank_holder: '',
  cash_address: '', // leer = Bargeld deaktiviert, bis eine echte Postadresse eingetragen ist
  company_name: 'Nullspur VPN',
  company_address: 'Musterstraße 1\n00000 Musterstadt\nDeutschland',
  contact_email: 'support@nullspur.example',
  registration_open: '1',
  announcement: '',
};

const insertDefault = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insertDefault.run(k, v);
// Pepper für das Hashen der Kontonummern: wird einmalig erzeugt und nie geändert.
insertDefault.run('account_pepper', crypto.randomBytes(32).toString('hex'));

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}
function getPlans() {
  try {
    const plans = JSON.parse(getSetting('plans'));
    return plans.filter((p) => p.months > 0 && p.price_cents > 0).sort((a, b) => a.months - b.months);
  } catch {
    return JSON.parse(DEFAULT_SETTINGS.plans);
  }
}

// Beispielserver beim ersten Start (im Admin-Panel bearbeit- und löschbar).
const serverCount = db.prepare('SELECT COUNT(*) AS n FROM servers').get().n;
if (serverCount === 0) {
  const seed = [
    ['de-fra-wg-001', 'Deutschland', 'de', 'Frankfurt', '185.0.2.11'],
    ['de-fra-wg-002', 'Deutschland', 'de', 'Frankfurt', '185.0.2.12'],
    ['de-ber-wg-001', 'Deutschland', 'de', 'Berlin', '185.0.2.21'],
    ['de-dus-wg-001', 'Deutschland', 'de', 'Düsseldorf', '185.0.2.31'],
    ['at-vie-wg-001', 'Österreich', 'at', 'Wien', '185.0.3.11'],
    ['ch-zrh-wg-001', 'Schweiz', 'ch', 'Zürich', '185.0.4.11'],
    ['nl-ams-wg-001', 'Niederlande', 'nl', 'Amsterdam', '185.0.5.11'],
    ['se-sto-wg-001', 'Schweden', 'se', 'Stockholm', '185.0.6.11'],
    ['is-rkv-wg-001', 'Island', 'is', 'Reykjavík', '185.0.7.11'],
    ['fi-hel-wg-001', 'Finnland', 'fi', 'Helsinki', '185.0.8.11'],
    ['ro-buh-wg-001', 'Rumänien', 'ro', 'Bukarest', '185.0.9.11'],
    ['us-nyc-wg-001', 'USA', 'us', 'New York', '198.51.100.11'],
  ];
  const ins = db.prepare(`INSERT INTO servers (hostname, country, country_code, city, ipv4, pubkey, provider, owned, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`);
  for (const [host, country, cc, city, ip] of seed) {
    // Platzhalter-Schlüssel: im Admin-Panel durch den echten WireGuard-Public-Key ersetzen.
    ins.run(host, country, cc, city, ip, crypto.randomBytes(32).toString('base64'), 'Eigene Hardware (Beispiel)', Date.now());
  }
}

function audit(adminId, action, details = '') {
  db.prepare('INSERT INTO audit_log (admin_id, action, details, created_at) VALUES (?, ?, ?, ?)').run(adminId, action, details, Date.now());
}

module.exports = { db, getSetting, setSetting, getPlans, audit, dbPath };
