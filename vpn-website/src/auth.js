'use strict';
const crypto = require('node:crypto');
const { db, getSetting } = require('./db');

const SESSION_TTL_USER = 1000 * 60 * 60 * 24 * 7; // 7 Tage
const SESSION_TTL_ADMIN = 1000 * 60 * 60 * 8; // 8 Stunden
const secureCookies = (process.env.SITE_URL || '').startsWith('https://');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---------- Kontonummern (anonym, 16 Ziffern, nur gehasht gespeichert) ----------
function normalizeNumber(input) {
  return String(input || '').replace(/\D/g, '');
}
function hashAccountNumber(number) {
  return crypto.createHmac('sha256', getSetting('account_pepper')).update(normalizeNumber(number)).digest('hex');
}
function formatNumber(number) {
  return normalizeNumber(number).replace(/(\d{4})(?=\d)/g, '$1 ');
}
function createAccount() {
  for (let attempt = 0; attempt < 10; attempt++) {
    let number = String(crypto.randomInt(1, 10)); // keine führende Null
    while (number.length < 16) number += String(crypto.randomInt(0, 10));
    try {
      const info = db.prepare('INSERT INTO accounts (number_hash, last4, created_at) VALUES (?, ?, ?)')
        .run(hashAccountNumber(number), number.slice(-4), Date.now());
      return { id: Number(info.lastInsertRowid), number };
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e;
    }
  }
  throw new Error('Konto konnte nicht erstellt werden');
}
function findAccountByNumber(number) {
  const n = normalizeNumber(number);
  if (n.length !== 16) return null;
  return db.prepare('SELECT * FROM accounts WHERE number_hash = ?').get(hashAccountNumber(n)) || null;
}

// ---------- Admin-Passwörter (scrypt) ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, actual);
}

// ---------- Sitzungen ----------
function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function cookieName(kind) {
  return kind === 'admin' ? 'ns_admin' : 'ns_sid';
}
function setCookie(res, name, value, maxAgeMs, pathScope = '/') {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${pathScope}`, 'HttpOnly', 'SameSite=Lax'];
  if (maxAgeMs !== null) parts.push(`Max-Age=${Math.floor(maxAgeMs / 1000)}`);
  if (secureCookies) parts.push('Secure');
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [].concat(prev || [], parts.join('; ')));
}
function startSession(res, kind, subjectId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const ttl = kind === 'admin' ? SESSION_TTL_ADMIN : SESSION_TTL_USER;
  db.prepare('INSERT INTO sessions (token_hash, kind, subject_id, csrf, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(sha256(token), kind, subjectId, crypto.randomBytes(24).toString('base64url'), Date.now() + ttl);
  setCookie(res, cookieName(kind), token, ttl, kind === 'admin' ? '/admin' : '/');
}
function endSession(req, res, kind) {
  const token = parseCookies(req.headers.cookie)[cookieName(kind)];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  setCookie(res, cookieName(kind), '', 0, kind === 'admin' ? '/admin' : '/');
}
function loadSession(req, kind) {
  const token = parseCookies(req.headers.cookie)[cookieName(kind)];
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND kind = ?').get(sha256(token), kind);
  if (!s) return null;
  if (s.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(s.token_hash);
    return null;
  }
  return s;
}
function cleanupSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

// Gast-CSRF-Token (für Formulare ohne Login, z. B. Registrierung/Login), Double-Submit-Cookie.
function guestCsrf(req, res) {
  let t = parseCookies(req.headers.cookie).ns_csrf;
  if (!t || t.length < 20) {
    t = crypto.randomBytes(24).toString('base64url');
    setCookie(res, 'ns_csrf', t, null);
  }
  return t;
}

// Middleware: req.account, req.admin, res.locals.csrf
function sessionMiddleware(req, res, next) {
  const userSession = loadSession(req, 'user');
  if (userSession) {
    const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(userSession.subject_id);
    if (acc) { req.account = acc; req.userSession = userSession; }
  }
  if (req.path.startsWith('/admin')) {
    const adminSession = loadSession(req, 'admin');
    if (adminSession) {
      const admin = db.prepare('SELECT id, username, last_login FROM admins WHERE id = ?').get(adminSession.subject_id);
      if (admin) { req.admin = admin; req.adminSession = adminSession; }
    }
  }
  const sessionForCsrf = req.path.startsWith('/admin') ? req.adminSession : req.userSession;
  res.locals.csrf = sessionForCsrf ? sessionForCsrf.csrf : guestCsrf(req, res);
  res.locals.account = req.account || null;
  next();
}

function verifyCsrf(req, res, next) {
  if (req.method !== 'POST') return next();
  const sent = String((req.body && req.body._csrf) || req.get('x-csrf-token') || '');
  const expected = String(res.locals.csrf || '');
  const ok = sent.length === expected.length && sent.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
  if (!ok) return res.status(403).send('Ungültiges Formular-Token. Bitte Seite neu laden und erneut versuchen.');
  next();
}

// Einfache Begrenzung von Fehlversuchen (in-memory, pro IP und Zweck).
const attempts = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.reset < now) {
    attempts.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
  cleanupSessions();
}, 60_000).unref();

module.exports = {
  createAccount, findAccountByNumber, formatNumber, normalizeNumber,
  hashPassword, verifyPassword, startSession, endSession,
  sessionMiddleware, verifyCsrf, rateLimit,
};
