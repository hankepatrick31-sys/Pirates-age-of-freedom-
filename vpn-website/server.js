'use strict';
const path = require('node:path');
const fs = require('node:fs');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const express = require('express');
const { sessionMiddleware, verifyCsrf } = require('./src/auth');
const pay = require('./src/payments');
const pages = require('./src/views/pages');

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);

// Sicherheits-Header (bewusst ohne externe Ressourcen → strenge CSP möglich)
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  if ((process.env.SITE_URL || '').startsWith('https://')) res.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  next();
});

// Stripe-Webhook braucht den unveränderten Body für die Signaturprüfung.
app.post('/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), (req, res) => {
  const rawBody = req.body.toString('utf8');
  if (!pay.verifyStripeSignature(rawBody, req.get('stripe-signature'))) return res.status(400).send('invalid signature');
  try {
    pay.handleStripeEvent(JSON.parse(rawBody));
  } catch (e) {
    console.error('Webhook-Fehler:', e.message);
    return res.status(500).send('error');
  }
  res.json({ received: true });
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d', index: false }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use(express.json({ limit: '20kb' }));
app.use(sessionMiddleware);
app.use(verifyCsrf);

// Eingeloggte Bereiche nie cachen
app.use(['/konto', '/login', '/registrieren'], (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

app.use(require('./src/routes/public'));
app.use(require('./src/routes/account'));
app.use('/admin', require('./src/routes/admin'));

app.use((req, res) => res.status(404).send(pages.notFound(res.locals)));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).send('Interner Fehler. Bitte später erneut versuchen.');
});

const port = Number(process.env.PORT) || 3000;
if (require.main === module) {
  app.listen(port, () => {
    console.log(`Nullspur VPN läuft auf http://localhost:${port}`);
    if (pay.DEMO) console.warn('ACHTUNG: DEMO_PAYMENTS ist aktiv. Kartenzahlungen werden ohne echte Zahlung gutgeschrieben!');
    if (!process.env.SITE_URL) console.warn('Hinweis: SITE_URL ist nicht gesetzt. Bitte .env anlegen (siehe .env.example).');
  });
}

module.exports = app;
