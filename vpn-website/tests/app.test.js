'use strict';
// Integrationstests: startet die App mit einer temporären Datenbank und prüft die Kernabläufe.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nullspur-test-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.SERVER_API_TOKEN = 'test-token';
process.env.DEMO_PAYMENTS = 'false';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret';
delete process.env.STRIPE_SECRET_KEY;

const app = require('../server');
const { db, setSetting } = require('../src/db');
const { hashPassword } = require('../src/auth');

let server;
let base;

before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
  db.prepare('INSERT INTO admins (username, pass_hash, created_at) VALUES (?, ?, ?)').run('admin', hashPassword('testpasswort123'), Date.now());
  setSetting('cash_address', 'Postfach 1\n00000 Teststadt');
});
after(() => {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

// Minimaler Browser mit Cookie-Speicher.
function client() {
  const jar = new Map();
  async function req(method, url, form, headers = {}) {
    const opts = { method, redirect: 'manual', headers: { ...headers } };
    if (jar.size) opts.headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    if (form) {
      opts.headers['content-type'] = 'application/x-www-form-urlencoded';
      opts.body = new URLSearchParams(form).toString();
    }
    const res = await fetch(base + url, opts);
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (/Max-Age=0/.test(c)) jar.delete(name); else jar.set(name, value);
    }
    const body = await res.text();
    return { status: res.status, location: res.headers.get('location'), body, headers: res.headers };
  }
  const csrfFrom = (html) => (html.match(/name="_csrf" value="([^"]+)"/) || [])[1];
  return { req, csrfFrom, jar };
}

test('öffentliche Seiten liefern 200 mit Titel, H1 und Canonical', async () => {
  const c = client();
  for (const p of ['/', '/preise', '/server', '/ram-only-vpn', '/no-logs-vpn', '/anonym-bezahlen', '/download', '/hilfe', '/impressum', '/datenschutz', '/agb', '/registrieren', '/login']) {
    const r = await c.req('GET', p);
    assert.equal(r.status, 200, p);
    assert.match(r.body, /<title>[^<]{10,}<\/title>/, p);
    assert.equal((r.body.match(/<h1[\s>]/g) || []).length, 1, `genau eine H1 auf ${p}`);
    assert.match(r.body, /<link rel="canonical"/, p);
  }
  assert.equal((await c.req('GET', '/gibt-es-nicht')).status, 404);
  assert.equal((await c.req('GET', '/faq')).status, 301);
});

test('Sicherheits-Header sind gesetzt', async () => {
  const r = await client().req('GET', '/');
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('sitemap.xml und robots.txt', async () => {
  const c = client();
  const s = await c.req('GET', '/sitemap.xml');
  assert.match(s.body, /<loc>[^<]+\/ram-only-vpn<\/loc>/);
  const r = await c.req('GET', '/robots.txt');
  assert.match(r.body, /Disallow: \/admin/);
  assert.match(r.body, /Sitemap: /);
});

test('POST ohne CSRF-Token wird abgelehnt', async () => {
  const r = await client().req('POST', '/registrieren', {});
  assert.equal(r.status, 403);
});

test('Registrierung, Login, Bargeldzahlung und Admin-Bestätigung', async () => {
  const user = client();
  const reg = await user.req('GET', '/registrieren');
  const r = await user.req('POST', '/registrieren', { _csrf: user.csrfFrom(reg.body) });
  assert.equal(r.status, 200);
  const number = (r.body.match(/id="acc-num">([\d ]+)</) || [])[1].replace(/\s/g, '');
  assert.equal(number.length, 16);
  // Die Kontonummer steht nie im Klartext in der Datenbank.
  assert.equal(db.prepare('SELECT COUNT(*) n FROM accounts WHERE number_hash = ?').get(number).n, 0);

  // Neuer Browser: Login mit falscher und richtiger Nummer
  const b = client();
  const lp = await b.req('GET', '/login');
  const bad = await b.req('POST', '/login', { _csrf: b.csrfFrom(lp.body), number: '1111222233334444' });
  assert.equal(bad.status, 401);
  const good = await b.req('POST', '/login', { _csrf: b.csrfFrom(lp.body), number });
  assert.equal(good.status, 302);
  assert.equal(good.location, '/konto');

  // Bargeldzahlung anlegen
  const topup = await b.req('GET', '/konto/aufladen');
  assert.equal(topup.status, 200);
  const created = await b.req('POST', '/konto/aufladen', { _csrf: b.csrfFrom(topup.body), months: '1', method: 'cash' });
  assert.equal(created.status, 303);
  const ref = created.location.split('/').pop();
  assert.match(ref, /^NS-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const detail = await b.req('GET', created.location);
  assert.match(detail.body, /Teststadt/);

  // Nicht konfigurierte Methode (Karte ohne Stripe) wird abgelehnt
  const card = await b.req('POST', '/konto/aufladen', { _csrf: b.csrfFrom(topup.body), months: '1', method: 'card' });
  assert.equal(card.status, 400);

  // Admin bestätigt die Zahlung
  const admin = client();
  const al = await admin.req('GET', '/admin/login');
  const wrong = await admin.req('POST', '/admin/login', { _csrf: admin.csrfFrom(al.body), username: 'admin', password: 'falsch-falsch-falsch' });
  assert.equal(wrong.status, 401);
  const ok = await admin.req('POST', '/admin/login', { _csrf: admin.csrfFrom(al.body), username: 'admin', password: 'testpasswort123' });
  assert.equal(ok.status, 303);
  const list = await admin.req('GET', '/admin/zahlungen?status=pending');
  assert.match(list.body, new RegExp(ref));
  const payment = db.prepare('SELECT * FROM payments WHERE reference = ?').get(ref);
  const confirm = await admin.req('POST', `/admin/zahlungen/${payment.id}/bestaetigen`, { _csrf: admin.csrfFrom(list.body), return: 'https://evil.example/admin' });
  assert.equal(confirm.status, 303);
  assert.equal(confirm.location, '/admin/zahlungen', 'keine Weiterleitung auf fremde Domains');
  const acc = db.prepare('SELECT a.paid_until FROM accounts a JOIN payments p ON p.account_id = a.id WHERE p.reference = ?').get(ref);
  const days = (acc.paid_until - Date.now()) / 864e5;
  assert.ok(days > 27 && days < 32, `etwa ein Monat gutgeschrieben (${days.toFixed(1)} Tage)`);

  // Zweite Bestätigung schreibt keine Zeit doppelt gut
  await admin.req('POST', `/admin/zahlungen/${payment.id}/bestaetigen`, { _csrf: admin.csrfFrom(list.body) });
  const again = db.prepare('SELECT a.paid_until FROM accounts a JOIN payments p ON p.account_id = a.id WHERE p.reference = ?').get(ref);
  assert.equal(again.paid_until, acc.paid_until);

  // Gerät mit gültigem Schlüssel hinzufügen, ungültiger wird abgelehnt
  const dev = await b.req('GET', '/konto/geraete');
  const badKey = await b.req('POST', '/konto/geraete', { _csrf: b.csrfFrom(dev.body), name: 'Test', pubkey: 'kein-schluessel' });
  assert.equal(badKey.status, 400);
  const key = require('node:crypto').generateKeyPairSync('x25519').publicKey.export({ format: 'jwk' }).x;
  const pubkey = Buffer.from(key, 'base64url').toString('base64');
  const added = await b.req('POST', '/konto/geraete', { _csrf: b.csrfFrom(dev.body), name: 'Laptop', pubkey });
  assert.equal(added.status, 200);
  assert.match(added.body, /10\.66\.0\.2/);

  // Peer-Liste für VPN-Server: nur mit Token, enthält das Gerät des bezahlten Kontos
  assert.equal((await client().req('GET', '/api/peers')).status, 401);
  const peers = JSON.parse((await client().req('GET', '/api/peers', null, { authorization: 'Bearer test-token' })).body);
  assert.ok(peers.peers.some((p) => p.public_key === pubkey && p.allowed_ip === '10.66.0.2/32'));

  // Fremde Konten können die Zahlung nicht sehen
  const other = client();
  const reg2 = await other.req('GET', '/registrieren');
  await other.req('POST', '/registrieren', { _csrf: other.csrfFrom(reg2.body) });
  const foreign = await other.req('GET', `/konto/zahlung/${ref}`);
  assert.equal(foreign.status, 302);
});

test('Konto-Bereich ohne Login leitet zur Anmeldung, Admin-Bereich ebenso', async () => {
  const c = client();
  const r = await c.req('GET', '/konto');
  assert.equal(r.status, 302);
  assert.equal(r.location, '/login');
  const a = await c.req('GET', '/admin/konten');
  assert.equal(a.status, 302);
  assert.equal(a.location, '/admin/login');
});

test('Stripe-Webhook: nur gültige Signatur und passender Betrag schreiben Zeit gut', async () => {
  const crypto = require('node:crypto');
  const { createAccount } = require('../src/auth');
  const pay = require('../src/payments');
  const { id } = createAccount();
  const p = pay.createPayment(id, 12, 'card');
  const send = (event, secret = 'whsec_test_secret') => {
    const body = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
    return fetch(base + '/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${sig}` }, body });
  };
  const event = (amount) => ({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid', amount_total: amount, metadata: { reference: p.reference } } } });

  assert.equal((await send(event(p.amount_cents), 'falsches-geheimnis')).status, 400);
  assert.equal(db.prepare('SELECT status FROM payments WHERE id = ?').get(p.id).status, 'pending');

  assert.equal((await send(event(1))).status, 200);
  assert.equal(db.prepare('SELECT status FROM payments WHERE id = ?').get(p.id).status, 'pending', 'falscher Betrag wird ignoriert');

  assert.equal((await send(event(p.amount_cents))).status, 200);
  assert.equal(db.prepare('SELECT status FROM payments WHERE id = ?').get(p.id).status, 'paid');
  const days = (db.prepare('SELECT paid_until FROM accounts WHERE id = ?').get(id).paid_until - Date.now()) / 864e5;
  assert.ok(days > 360 && days < 370, `12 Monate gutgeschrieben (${days.toFixed(1)} Tage)`);
});
