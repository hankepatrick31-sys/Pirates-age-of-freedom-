'use strict';
const express = require('express');
const { db, getSetting, getPlans } = require('../db');
const auth = require('../auth');
const views = require('../views/account');
const pay = require('../payments');

const router = express.Router();

const requireAccount = (req, res, next) => (req.account ? next() : res.redirect('/login'));
const WG_KEY = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw480]=$/;

// ---------- Registrierung ----------
router.get('/registrieren', (req, res) => {
  if (req.account) return res.redirect('/konto/aufladen');
  res.send(views.register(res.locals, { plan: req.query.plan }));
});
router.post('/registrieren', (req, res) => {
  if (getSetting('registration_open') !== '1') return res.status(403).send(views.register(res.locals, { error: 'Registrierung geschlossen.' }));
  if (!auth.rateLimit(`reg:${req.ip}`, 10, 60 * 60 * 1000)) {
    return res.status(429).send(views.register(res.locals, { error: 'Zu viele neue Konten von dieser Verbindung. Bitte später erneut versuchen.' }));
  }
  const { id, number } = auth.createAccount();
  auth.startSession(res, 'user', id);
  const plan = getPlans().some((p) => String(p.months) === String(req.body.plan)) ? String(req.body.plan) : '';
  // Die Nummer wird genau einmal angezeigt und nie gespeichert. Seite nicht cachen.
  res.set('Cache-Control', 'no-store');
  // Neues CSRF-Token der frischen Sitzung verwenden:
  const s = db.prepare('SELECT csrf FROM sessions WHERE subject_id = ? AND kind = ? ORDER BY expires_at DESC LIMIT 1').get(id, 'user');
  res.send(views.registered({ ...res.locals, csrf: s.csrf, account: { id } }, { number, plan }));
});

// ---------- Login / Logout ----------
router.get('/login', (req, res) => (req.account ? res.redirect('/konto') : res.send(views.login(res.locals))));
router.post('/login', (req, res) => {
  if (!auth.rateLimit(`login:${req.ip}`, 20, 15 * 60 * 1000)) {
    return res.status(429).send(views.login(res.locals, { error: 'Zu viele Versuche. Bitte warten Sie 15 Minuten.' }));
  }
  const acc = auth.findAccountByNumber(req.body.number);
  if (!acc) return res.status(401).send(views.login(res.locals, { error: 'Diese Kontonummer existiert nicht. Bitte prüfen Sie Ihre Eingabe.' }));
  auth.startSession(res, 'user', acc.id);
  res.redirect('/konto');
});
router.post('/logout', (req, res) => {
  auth.endSession(req, res, 'user');
  res.redirect('/');
});

// ---------- Konto ----------
router.use('/konto', requireAccount);

router.get('/konto', (req, res) => {
  const devices = db.prepare('SELECT * FROM devices WHERE account_id = ?').all(req.account.id);
  const pending = db.prepare("SELECT * FROM payments WHERE account_id = ? AND status = 'pending' ORDER BY created_at DESC").all(req.account.id);
  res.send(views.dashboard(res.locals, { account: req.account, devices, pending, msg: req.query.geloescht ? 'Gerät entfernt.' : '' }));
});

router.get('/konto/aufladen', (req, res) => {
  res.send(views.topup(res.locals, { selectedPlan: req.query.plan, cardEnabled: pay.cardEnabled() }));
});
router.post('/konto/aufladen', async (req, res) => {
  const months = Number(req.body.months);
  const method = String(req.body.method || '');
  const allowed = { card: pay.cardEnabled(), xmr: !!getSetting('xmr_address'), btc: !!getSetting('btc_address'), cash: !!getSetting('cash_address'), bank: !!getSetting('bank_iban') };
  if (!allowed[method] || !getPlans().some((p) => p.months === months)) {
    return res.status(400).send(views.topup(res.locals, { selectedPlan: months, cardEnabled: pay.cardEnabled(), error: 'Bitte Zeitraum und Zahlungsmethode wählen.' }));
  }
  const openCount = db.prepare("SELECT COUNT(*) AS n FROM payments WHERE account_id = ? AND status = 'pending'").get(req.account.id).n;
  if (openCount >= 5) {
    return res.status(400).send(views.topup(res.locals, { selectedPlan: months, cardEnabled: pay.cardEnabled(), error: 'Sie haben bereits 5 offene Zahlungen. Bitte schließen Sie diese ab oder brechen Sie sie ab.' }));
  }
  const payment = pay.createPayment(req.account.id, months, method);
  if (method === 'card') {
    try {
      return res.redirect(303, await pay.createStripeCheckout(payment));
    } catch (e) {
      console.error('Stripe:', e.message);
      return res.status(502).send(views.topup(res.locals, { selectedPlan: months, cardEnabled: true, error: 'Die Kartenzahlung ist momentan nicht erreichbar. Bitte später erneut versuchen oder eine andere Methode wählen.' }));
    }
  }
  res.redirect(303, `/konto/zahlung/${payment.reference}`);
});

function ownPayment(req) {
  return db.prepare('SELECT * FROM payments WHERE reference = ? AND account_id = ?').get(String(req.params.ref), req.account.id);
}
router.get('/konto/zahlung/:ref', (req, res) => {
  const payment = ownPayment(req);
  if (!payment) return res.redirect('/konto/zahlungen');
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.account.id);
  res.send(views.paymentDetail(res.locals, { payment, account }));
});
router.post('/konto/zahlung/:ref/txid', (req, res) => {
  const p = ownPayment(req);
  if (p && p.status === 'pending' && (p.method === 'xmr' || p.method === 'btc')) {
    db.prepare('UPDATE payments SET provider_ref = ? WHERE id = ?').run(String(req.body.txid || '').trim().slice(0, 128), p.id);
  }
  res.redirect(303, `/konto/zahlung/${req.params.ref}`);
});
router.post('/konto/zahlung/:ref/karte', async (req, res) => {
  const p = ownPayment(req);
  if (!p || p.status !== 'pending' || p.method !== 'card') return res.redirect(303, '/konto/zahlungen');
  try {
    res.redirect(303, await pay.createStripeCheckout(p));
  } catch (e) {
    console.error('Stripe:', e.message);
    res.redirect(303, `/konto/zahlung/${p.reference}`);
  }
});
router.post('/konto/zahlung/:ref/stornieren', (req, res) => {
  const p = ownPayment(req);
  if (p && p.status === 'pending') db.prepare("UPDATE payments SET status = 'cancelled' WHERE id = ?").run(p.id);
  res.redirect(303, '/konto/zahlungen');
});
router.get('/konto/zahlungen', (req, res) => {
  const payments = db.prepare('SELECT * FROM payments WHERE account_id = ? ORDER BY created_at DESC').all(req.account.id);
  res.send(views.paymentList(res.locals, { payments }));
});

// ---------- Geräte ----------
function deviceView(req, res, extra = {}) {
  const devices = db.prepare('SELECT * FROM devices WHERE account_id = ? ORDER BY created_at').all(req.account.id);
  const servers = db.prepare('SELECT * FROM servers WHERE active = 1 ORDER BY country, city, hostname').all();
  return views.devicesPage(res.locals, { devices, servers, account: req.account, ...extra });
}
function nextFreeIp() {
  // Tunnel-Adressen aus 10.66.0.0/16 (10.66.0.1 bleibt für das Gateway reserviert).
  const used = new Set(db.prepare('SELECT ipv4 FROM devices').all().map((r) => r.ipv4));
  for (let i = 2; i < 65534; i++) {
    const ip = `10.66.${i >> 8}.${i & 255}`;
    if ((i & 255) !== 0 && (i & 255) !== 255 && !used.has(ip)) return ip;
  }
  throw new Error('Keine freien Tunnel-Adressen mehr');
}
function addDevice(req) {
  const name = String(req.body.name || '').trim().slice(0, 40);
  const pubkey = String(req.body.pubkey || '').trim();
  if (!name) return { error: 'Bitte einen Gerätenamen angeben.' };
  if (!WG_KEY.test(pubkey)) return { error: 'Ungültiger öffentlicher WireGuard-Schlüssel.' };
  const count = db.prepare('SELECT COUNT(*) AS n FROM devices WHERE account_id = ?').get(req.account.id).n;
  if (count >= Number(getSetting('max_devices'))) return { error: 'Maximale Anzahl an Geräten erreicht.' };
  if (db.prepare('SELECT 1 FROM devices WHERE pubkey = ?').get(pubkey)) return { error: 'Dieser Schlüssel ist bereits registriert.' };
  const ipv4 = nextFreeIp();
  db.prepare('INSERT INTO devices (account_id, name, pubkey, ipv4, created_at) VALUES (?, ?, ?, ?, ?)').run(req.account.id, name, pubkey, ipv4, Date.now());
  return { ipv4, name };
}
router.get('/konto/geraete', (req, res) => res.send(deviceView(req, res)));
router.post('/konto/geraete', (req, res) => {
  const result = addDevice(req);
  if (req.is('application/json')) return result.error ? res.status(400).json(result) : res.json(result);
  res.status(result.error ? 400 : 200).send(deviceView(req, res, result.error ? { error: result.error } : { msg: `Gerät „${result.name}“ mit Tunnel-IP ${result.ipv4} hinzugefügt.` }));
});
router.post('/konto/geraete/:id/loeschen', (req, res) => {
  db.prepare('DELETE FROM devices WHERE id = ? AND account_id = ?').run(Number(req.params.id), req.account.id);
  res.redirect(303, '/konto/geraete');
});

// ---------- Einstellungen ----------
router.get('/konto/einstellungen', (req, res) => res.send(views.settingsPage(res.locals, { account: req.account })));
router.post('/konto/loeschen', (req, res) => {
  if (String(req.body.confirm || '').trim().toUpperCase() !== 'LÖSCHEN') return res.redirect(303, '/konto/einstellungen');
  db.prepare("DELETE FROM sessions WHERE kind = 'user' AND subject_id = ?").run(req.account.id);
  db.prepare('DELETE FROM accounts WHERE id = ?').run(req.account.id);
  auth.endSession(req, res, 'user');
  res.redirect(303, '/');
});

module.exports = router;
