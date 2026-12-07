'use strict';
const crypto = require('node:crypto');
const { db, getPlans } = require('./db');

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const DEMO = process.env.DEMO_PAYMENTS === 'true';
const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

const cardEnabled = () => Boolean(STRIPE_KEY) || DEMO;

// Lesbarer Zahlungscode ohne verwechselbare Zeichen, z. B. NS-7KQ2-9XAB
function newReference() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = () => Array.from({ length: 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return `NS-${pick()}-${pick()}`;
}

function addMonths(fromMs, months) {
  const d = new Date(fromMs);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() < day) d.setUTCDate(0); // z. B. 31. Jan + 1 Monat → 28./29. Feb
  return d.getTime();
}

function createPayment(accountId, months, method) {
  const plan = getPlans().find((p) => p.months === Number(months));
  if (!plan) throw new Error('Ungültiger Zeitraum');
  for (let i = 0; i < 5; i++) {
    const reference = newReference();
    try {
      db.prepare(`INSERT INTO payments (account_id, method, months, amount_cents, currency, status, reference, created_at)
        VALUES (?, ?, ?, ?, 'EUR', 'pending', ?, ?)`).run(accountId, method, plan.months, plan.price_cents, reference, Date.now());
      return db.prepare('SELECT * FROM payments WHERE reference = ?').get(reference);
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e;
    }
  }
  throw new Error('Zahlung konnte nicht angelegt werden');
}

/** Markiert eine Zahlung als bezahlt und schreibt die Zeit gut (idempotent). */
function markPaid(paymentId, providerRef = null) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
    if (!p || p.status === 'paid') { db.exec('COMMIT'); return false; }
    db.prepare('UPDATE payments SET status = ?, paid_at = ?, provider_ref = COALESCE(?, provider_ref) WHERE id = ?')
      .run('paid', Date.now(), providerRef, p.id);
    if (p.account_id) {
      const acc = db.prepare('SELECT paid_until FROM accounts WHERE id = ?').get(p.account_id);
      if (acc) {
        const base = Math.max(acc.paid_until, Date.now());
        db.prepare('UPDATE accounts SET paid_until = ? WHERE id = ?').run(addMonths(base, p.months), p.account_id);
      }
    }
    db.exec('COMMIT');
    return true;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function addTime(accountId, days) {
  const acc = db.prepare('SELECT paid_until FROM accounts WHERE id = ?').get(accountId);
  if (!acc) return;
  const base = days > 0 ? Math.max(acc.paid_until, Date.now()) : acc.paid_until;
  db.prepare('UPDATE accounts SET paid_until = ? WHERE id = ?').run(Math.max(0, base + days * 86400000), accountId);
}

// ---------------- Stripe Checkout (ohne SDK, direkt über die REST-API) ----------------
async function createStripeCheckout(payment) {
  if (DEMO && !STRIPE_KEY) {
    markPaid(payment.id, 'demo');
    return `${SITE_URL}/konto/zahlung/${payment.reference}`;
  }
  const params = new URLSearchParams({
    mode: 'payment',
    success_url: `${SITE_URL}/konto/zahlung/${payment.reference}?erfolg=1`,
    cancel_url: `${SITE_URL}/konto/zahlung/${payment.reference}`,
    client_reference_id: payment.reference,
    'metadata[reference]': payment.reference,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(payment.amount_cents),
    'line_items[0][price_data][product_data][name]': `Nullspur VPN – ${payment.months} Monat(e)`,
    // Keine E-Mail-Abfrage erzwingen, keine Kundenobjekte anlegen:
    customer_creation: 'if_required',
    locale: 'de',
  });
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ? data.error.message : 'Stripe-Fehler');
  db.prepare('UPDATE payments SET provider_ref = ? WHERE id = ?').run(data.id, payment.id);
  return data.url;
}

/** Prüft die Stripe-Signatur (Header Stripe-Signature) gegen den Roh-Body. */
function verifyStripeSignature(rawBody, header, toleranceSec = 300) {
  if (!STRIPE_WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(String(header).split(',').map((kv) => kv.split('=')));
  const t = Number(parts.t);
  const v1 = String(header).split(',').filter((kv) => kv.startsWith('v1=')).map((kv) => kv.slice(3));
  if (!t || !v1.length || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', STRIPE_WEBHOOK_SECRET).update(`${t}.${rawBody}`).digest('hex');
  return v1.some((sig) => sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
}

function handleStripeEvent(event) {
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object;
    if (s.payment_status !== 'paid') return;
    const ref = (s.metadata && s.metadata.reference) || s.client_reference_id;
    const p = db.prepare('SELECT * FROM payments WHERE reference = ?').get(ref);
    if (p && p.amount_cents === s.amount_total) markPaid(p.id, s.id);
  }
}

module.exports = { createPayment, markPaid, addTime, addMonths, createStripeCheckout, verifyStripeSignature, handleStripeEvent, cardEnabled, DEMO };
