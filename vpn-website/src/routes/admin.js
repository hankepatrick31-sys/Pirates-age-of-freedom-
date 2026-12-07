'use strict';
const express = require('express');
const { db, getSetting, setSetting, audit } = require('../db');
const auth = require('../auth');
const views = require('../views/admin');
const pay = require('../payments');

const router = express.Router();
const requireAdmin = (req, res, next) => (req.admin ? next() : res.redirect('/admin/login'));
const locals = (req, res) => ({ ...res.locals, admin: req.admin });
// Nur interne Admin-Pfade als Rücksprungziel zulassen (kein Open Redirect).
const safeReturn = (v) => (/^\/admin(\/[A-Za-z0-9_\-/]*)?(\?[A-Za-z0-9_=&-]*)?$/.test(String(v || '')) && !String(v).includes('//') ? String(v) : '/admin/zahlungen');

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// ---------- Login ----------
router.get('/login', (req, res) => {
  if (req.admin) return res.redirect('/admin');
  const noAdmin = db.prepare('SELECT COUNT(*) AS n FROM admins').get().n === 0;
  res.send(views.loginPage(locals(req, res), { noAdmin }));
});
router.post('/login', (req, res) => {
  if (!auth.rateLimit(`admin:${req.ip}`, 5, 15 * 60 * 1000)) {
    return res.status(429).send(views.loginPage(locals(req, res), { error: 'Zu viele Fehlversuche. Bitte 15 Minuten warten.' }));
  }
  const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(String(req.body.username || '').trim());
  // Auch bei unbekanntem Benutzer Hash berechnen (gleiche Antwortzeit).
  const ok = auth.verifyPassword(String(req.body.password || ''), admin ? admin.pass_hash : 'scrypt$00$00');
  if (!admin || !ok) return res.status(401).send(views.loginPage(locals(req, res), { error: 'Benutzername oder Passwort falsch.' }));
  db.prepare('UPDATE admins SET last_login = ? WHERE id = ?').run(Date.now(), admin.id);
  auth.startSession(res, 'admin', admin.id);
  audit(admin.id, 'login');
  res.redirect(303, '/admin');
});
router.post('/logout', (req, res) => {
  auth.endSession(req, res, 'admin');
  res.redirect(303, '/admin/login');
});

router.use(requireAdmin);

// ---------- Dashboard ----------
router.get('/', (req, res) => {
  const now = Date.now();
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const s = {
    accounts: one('SELECT COUNT(*) n FROM accounts').n,
    active: one('SELECT COUNT(*) n FROM accounts WHERE paid_until > ? AND status = ?', now, 'active').n,
    new7: one('SELECT COUNT(*) n FROM accounts WHERE created_at > ?', now - 7 * 864e5).n,
    revenue30: one("SELECT COALESCE(SUM(amount_cents),0) n FROM payments WHERE status='paid' AND paid_at > ? AND method != 'admin'", now - 30 * 864e5).n,
    revenueAll: one("SELECT COALESCE(SUM(amount_cents),0) n FROM payments WHERE status='paid' AND method != 'admin'").n,
    pending: one("SELECT COUNT(*) n FROM payments WHERE status='pending'").n,
    devices: one('SELECT COUNT(*) n FROM devices').n,
    servers: one('SELECT COUNT(*) n FROM servers WHERE active = 1').n,
    byMethod: db.prepare("SELECT method, COUNT(*) n, SUM(amount_cents) total FROM payments WHERE status='paid' AND paid_at > ? GROUP BY method ORDER BY total DESC").all(now - 30 * 864e5),
    latestPending: db.prepare("SELECT p.*, a.last4 FROM payments p LEFT JOIN accounts a ON a.id = p.account_id WHERE p.status='pending' ORDER BY p.created_at DESC LIMIT 10").all(),
  };
  res.send(views.dashboard(locals(req, res), s));
});

// ---------- Zahlungen ----------
router.get('/zahlungen', (req, res) => {
  const status = ['pending', 'paid', 'cancelled'].includes(req.query.status) ? req.query.status : '';
  const q = String(req.query.q || '').trim().slice(0, 128);
  let sql = 'SELECT p.*, a.last4 FROM payments p LEFT JOIN accounts a ON a.id = p.account_id WHERE 1=1';
  const args = [];
  if (status) { sql += ' AND p.status = ?'; args.push(status); }
  if (q) { sql += ' AND (p.reference LIKE ? OR p.provider_ref LIKE ?)'; args.push(`%${q.toUpperCase()}%`, `%${q}%`); }
  sql += ' ORDER BY p.created_at DESC LIMIT 300';
  res.send(views.payments(locals(req, res), { rows: db.prepare(sql).all(...args), status, q, msg: req.query.msg }));
});
router.post('/zahlungen/:id/bestaetigen', (req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(req.params.id));
  if (p && pay.markPaid(p.id)) audit(req.admin.id, 'payment.confirm', `${p.reference} (${p.method}, ${p.amount_cents / 100} EUR)`);
  res.redirect(303, safeReturn(req.body.return));
});
router.post('/zahlungen/:id/stornieren', (req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(req.params.id));
  if (p && p.status === 'pending') {
    db.prepare("UPDATE payments SET status='cancelled' WHERE id = ?").run(p.id);
    audit(req.admin.id, 'payment.cancel', p.reference);
  }
  res.redirect(303, safeReturn(req.body.return));
});

// ---------- Konten ----------
router.get('/konten', (req, res) => {
  const q = String(req.query.q || '').trim();
  const filter = String(req.query.filter || '');
  let sql = 'SELECT a.*, (SELECT COUNT(*) FROM devices d WHERE d.account_id = a.id) AS devices FROM accounts a WHERE 1=1';
  const args = [];
  const digits = auth.normalizeNumber(q);
  if (q.startsWith('#') && digits) { sql += ' AND a.id = ?'; args.push(Number(digits)); }
  else if (digits.length === 16) {
    const acc = auth.findAccountByNumber(digits);
    sql += ' AND a.id = ?'; args.push(acc ? acc.id : -1);
  } else if (digits.length === 4) { sql += ' AND a.last4 = ?'; args.push(digits); }
  if (filter === 'active') { sql += " AND a.paid_until > ? AND a.status = 'active'"; args.push(Date.now()); }
  if (filter === 'expired') { sql += ' AND a.paid_until <= ?'; args.push(Date.now()); }
  if (filter === 'blocked') sql += " AND a.status = 'blocked'";
  sql += ' ORDER BY a.created_at DESC LIMIT 200';
  res.send(views.accounts(locals(req, res), { rows: db.prepare(sql).all(...args), q, filter }));
});
function accountDetail(req, res, msg) {
  const a = db.prepare('SELECT * FROM accounts WHERE id = ?').get(Number(req.params.id));
  if (!a) return res.redirect('/admin/konten');
  const devices = db.prepare('SELECT * FROM devices WHERE account_id = ?').all(a.id);
  const payments = db.prepare('SELECT p.*, ? AS last4 FROM payments p WHERE account_id = ? ORDER BY created_at DESC').all(a.last4, a.id);
  res.send(views.accountDetail(locals(req, res), { a, devices, payments, msg }));
}
router.get('/konten/:id', (req, res) => accountDetail(req, res, req.query.msg));
router.post('/konten/:id/zeit', (req, res) => {
  const days = Math.trunc(Number(req.body.days));
  if (Number.isFinite(days) && days !== 0 && Math.abs(days) <= 3650) {
    pay.addTime(Number(req.params.id), days);
    audit(req.admin.id, 'account.time', `#${req.params.id}: ${days > 0 ? '+' : ''}${days} Tage`);
  }
  res.redirect(303, `/admin/konten/${req.params.id}?msg=${encodeURIComponent('Zeit angepasst.')}`);
});
router.post('/konten/:id/status', (req, res) => {
  const blocked = req.body.blocked === '1';
  db.prepare('UPDATE accounts SET status = ?, note = ? WHERE id = ?').run(blocked ? 'blocked' : 'active', String(req.body.note || '').slice(0, 500), Number(req.params.id));
  audit(req.admin.id, 'account.status', `#${req.params.id}: ${blocked ? 'gesperrt' : 'aktiv'}`);
  res.redirect(303, `/admin/konten/${req.params.id}?msg=${encodeURIComponent('Gespeichert.')}`);
});
router.post('/konten/:id/loeschen', (req, res) => {
  const id = Number(req.params.id);
  db.prepare("DELETE FROM sessions WHERE kind = 'user' AND subject_id = ?").run(id);
  db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
  audit(req.admin.id, 'account.delete', `#${id}`);
  res.redirect(303, '/admin/konten');
});
router.post('/geraete/:id/loeschen', (req, res) => {
  db.prepare('DELETE FROM devices WHERE id = ?').run(Number(req.params.id));
  audit(req.admin.id, 'device.delete', `Gerät ${req.params.id} von Konto #${req.body.account}`);
  res.redirect(303, `/admin/konten/${Number(req.body.account)}`);
});

// ---------- Server ----------
function serverFromBody(b) {
  const s = {
    hostname: String(b.hostname || '').trim().toLowerCase(), country: String(b.country || '').trim(),
    country_code: String(b.country_code || '').trim().toLowerCase(), city: String(b.city || '').trim(),
    ipv4: String(b.ipv4 || '').trim(), ipv6: String(b.ipv6 || '').trim(), pubkey: String(b.pubkey || '').trim(),
    port: Number(b.port), provider: String(b.provider || '').trim().slice(0, 60), owned: b.owned === '1' ? 1 : 0,
    bandwidth_gbps: Number(b.bandwidth_gbps), active: b.active === '1' ? 1 : 0,
  };
  const ipOk = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(s.ipv4) && s.ipv4.split('.').every((n) => Number(n) <= 255);
  if (!/^[a-z0-9-]{3,40}$/.test(s.hostname) || !s.country || !/^[a-z]{2}$/.test(s.country_code) || !s.city || !ipOk ||
    !/^[A-Za-z0-9+/]{43}=$/.test(s.pubkey) || !(s.port >= 1 && s.port <= 65535) || !(s.bandwidth_gbps >= 1)) return null;
  return s;
}
router.get('/server', (req, res) => {
  const rows = db.prepare('SELECT * FROM servers ORDER BY country, city, hostname').all();
  const edit = req.query.edit ? db.prepare('SELECT * FROM servers WHERE id = ?').get(Number(req.query.edit)) : null;
  res.send(views.servers(locals(req, res), { rows, edit, msg: req.query.msg }));
});
router.post('/server', (req, res) => {
  const s = serverFromBody(req.body);
  const rows = () => db.prepare('SELECT * FROM servers ORDER BY country, city, hostname').all();
  if (!s) return res.status(400).send(views.servers(locals(req, res), { rows: rows(), error: 'Bitte alle Felder korrekt ausfüllen.' }));
  try {
    db.prepare(`INSERT INTO servers (hostname, country, country_code, city, ipv4, ipv6, pubkey, port, provider, owned, bandwidth_gbps, active, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(s.hostname, s.country, s.country_code, s.city, s.ipv4, s.ipv6, s.pubkey, s.port, s.provider, s.owned, s.bandwidth_gbps, s.active, Date.now());
  } catch {
    return res.status(400).send(views.servers(locals(req, res), { rows: rows(), error: 'Hostname existiert bereits.' }));
  }
  audit(req.admin.id, 'server.add', s.hostname);
  res.redirect(303, `/admin/server?msg=${encodeURIComponent('Server hinzugefügt.')}`);
});
router.post('/server/:id', (req, res) => {
  const s = serverFromBody(req.body);
  if (!s) return res.redirect(303, `/admin/server?edit=${Number(req.params.id)}`);
  db.prepare(`UPDATE servers SET hostname=?, country=?, country_code=?, city=?, ipv4=?, ipv6=?, pubkey=?, port=?, provider=?, owned=?, bandwidth_gbps=?, active=? WHERE id=?`)
    .run(s.hostname, s.country, s.country_code, s.city, s.ipv4, s.ipv6, s.pubkey, s.port, s.provider, s.owned, s.bandwidth_gbps, s.active, Number(req.params.id));
  audit(req.admin.id, 'server.update', s.hostname);
  res.redirect(303, `/admin/server?msg=${encodeURIComponent('Gespeichert.')}`);
});
router.post('/server/:id/loeschen', (req, res) => {
  const s = db.prepare('SELECT hostname FROM servers WHERE id = ?').get(Number(req.params.id));
  db.prepare('DELETE FROM servers WHERE id = ?').run(Number(req.params.id));
  if (s) audit(req.admin.id, 'server.delete', s.hostname);
  res.redirect(303, `/admin/server?msg=${encodeURIComponent('Server gelöscht.')}`);
});

// ---------- Einstellungen ----------
const SETTING_KEYS = ['plans', 'max_devices', 'xmr_address', 'btc_address', 'bank_holder', 'bank_iban', 'bank_bic', 'cash_address', 'company_name', 'company_address', 'contact_email', 'announcement'];
function settingsValues() {
  const v = {};
  for (const k of [...SETTING_KEYS, 'registration_open']) v[k] = getSetting(k);
  return v;
}
router.get('/einstellungen', (req, res) => res.send(views.settings(locals(req, res), { values: settingsValues(), msg: req.query.msg })));
router.post('/einstellungen', (req, res) => {
  let plans;
  try {
    plans = JSON.parse(req.body.plans);
    if (!Array.isArray(plans) || !plans.length || !plans.every((p) => Number.isInteger(p.months) && p.months > 0 && Number.isInteger(p.price_cents) && p.price_cents > 0 && typeof p.label === 'string')) throw new Error();
  } catch {
    return res.status(400).send(views.settings(locals(req, res), { values: { ...settingsValues(), ...req.body }, error: 'Tarife: ungültiges JSON-Format.' }));
  }
  for (const k of SETTING_KEYS) if (k !== 'plans' && req.body[k] !== undefined) setSetting(k, String(req.body[k]).trim().slice(0, 2000));
  setSetting('plans', JSON.stringify(plans));
  setSetting('max_devices', String(Math.min(20, Math.max(1, Number(req.body.max_devices) || 5))));
  setSetting('registration_open', req.body.registration_open === '1' ? '1' : '0');
  audit(req.admin.id, 'settings.update');
  res.redirect(303, `/admin/einstellungen?msg=${encodeURIComponent('Einstellungen gespeichert.')}`);
});
router.post('/passwort', (req, res) => {
  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin.id);
  const pw = String(req.body.password || '');
  if (!auth.verifyPassword(String(req.body.current || ''), admin.pass_hash) || pw.length < 12) {
    return res.status(400).send(views.settings(locals(req, res), { values: settingsValues(), error: 'Aktuelles Passwort falsch oder neues Passwort zu kurz (min. 12 Zeichen).' }));
  }
  db.prepare('UPDATE admins SET pass_hash = ? WHERE id = ?').run(auth.hashPassword(pw), admin.id);
  db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND subject_id = ? AND token_hash != (SELECT token_hash FROM sessions WHERE csrf = ?)").run(admin.id, res.locals.csrf);
  audit(admin.id, 'password.change');
  res.redirect(303, `/admin/einstellungen?msg=${encodeURIComponent('Passwort geändert. Andere Sitzungen wurden abgemeldet.')}`);
});

router.get('/protokoll', (req, res) => {
  const rows = db.prepare('SELECT l.*, a.username FROM audit_log l LEFT JOIN admins a ON a.id = l.admin_id ORDER BY l.created_at DESC LIMIT 300').all();
  res.send(views.auditLog(locals(req, res), { rows }));
});

module.exports = router;
