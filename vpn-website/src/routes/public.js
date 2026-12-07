'use strict';
const express = require('express');
const { db } = require('../db');
const pages = require('../views/pages');
const { SITE_URL } = require('../views/layout');

const router = express.Router();
const activeServers = () => db.prepare('SELECT * FROM servers WHERE active = 1 ORDER BY country, city, hostname').all();

router.get('/', (req, res) => res.send(pages.home(res.locals)));
router.get('/preise', (req, res) => res.send(pages.preise(res.locals)));
router.get('/server', (req, res) => res.send(pages.serverPage(res.locals, activeServers())));
router.get('/ram-only-vpn', (req, res) => res.send(pages.ramOnly(res.locals)));
router.get('/no-logs-vpn', (req, res) => res.send(pages.noLogs(res.locals)));
router.get('/anonym-bezahlen', (req, res) => res.send(pages.anonymPay(res.locals)));
router.get('/download', (req, res) => res.send(pages.download(res.locals)));
router.get('/hilfe', (req, res) => res.send(pages.hilfe(res.locals)));
router.get('/impressum', (req, res) => res.send(pages.impressum(res.locals)));
router.get('/datenschutz', (req, res) => res.send(pages.datenschutz(res.locals)));
router.get('/agb', (req, res) => res.send(pages.agb(res.locals)));

// Häufige Suchvarianten auf die kanonischen Seiten umleiten (vermeidet Duplicate Content).
const redirects = { '/faq': '/hilfe', '/pricing': '/preise', '/servers': '/server', '/no-logs': '/no-logs-vpn', '/ram-only': '/ram-only-vpn', '/register': '/registrieren', '/signup': '/registrieren' };
for (const [from, to] of Object.entries(redirects)) router.get(from, (req, res) => res.redirect(301, to));

// ---------- SEO-Dateien ----------
const SITEMAP_PATHS = [
  ['/', '1.0', 'weekly'], ['/preise', '0.9', 'monthly'], ['/ram-only-vpn', '0.9', 'monthly'], ['/server', '0.8', 'daily'],
  ['/no-logs-vpn', '0.8', 'monthly'], ['/anonym-bezahlen', '0.8', 'monthly'], ['/download', '0.7', 'monthly'],
  ['/hilfe', '0.7', 'monthly'], ['/registrieren', '0.6', 'yearly'], ['/impressum', '0.2', 'yearly'],
  ['/datenschutz', '0.2', 'yearly'], ['/agb', '0.2', 'yearly'],
];
router.get('/sitemap.xml', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAP_PATHS.map(([p, prio, freq]) => `  <url><loc>${SITE_URL}${p}</loc><lastmod>${today}</lastmod><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`).join('\n')}
</urlset>`);
});
router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /konto
Disallow: /admin
Disallow: /api/

Sitemap: ${SITE_URL}/sitemap.xml
`);
});

// Öffentliche Serverliste als JSON (z. B. für Apps).
router.get('/api/servers.json', (req, res) => {
  res.json(activeServers().map((s) => ({
    hostname: s.hostname, country: s.country, country_code: s.country_code, city: s.city,
    ipv4: s.ipv4, ipv6: s.ipv6 || null, port: s.port, public_key: s.pubkey, owned: !!s.owned, bandwidth_gbps: s.bandwidth_gbps,
  })));
});

// Für die VPN-Server: Liste aller gültigen Peers (nur aktive, bezahlte, nicht gesperrte Konten).
// Die RAM-only-Server holen diese Liste regelmäßig und setzen sie mit `wg syncconf` um.
router.get('/api/peers', (req, res) => {
  const token = process.env.SERVER_API_TOKEN;
  const auth = String(req.get('authorization') || '');
  if (!token || auth !== `Bearer ${token}`) return res.status(401).json({ error: 'unauthorized' });
  const peers = db.prepare(`SELECT d.pubkey, d.ipv4 FROM devices d JOIN accounts a ON a.id = d.account_id
    WHERE a.status = 'active' AND a.paid_until > ?`).all(Date.now());
  res.set('Cache-Control', 'no-store').json({ generated_at: new Date().toISOString(), peers: peers.map((p) => ({ public_key: p.pubkey, allowed_ip: `${p.ipv4}/32` })) });
});

module.exports = router;
