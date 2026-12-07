'use strict';
const { getSetting } = require('../db');

const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
const BRAND = 'Nullspur VPN';

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Tagged template: escaped Werte automatisch, außer sie sind mit raw() markiert.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const raw = (s) => new Raw(String(s));
function html(strings, ...values) {
  let out = '';
  strings.forEach((str, i) => {
    out += str;
    if (i < values.length) {
      const v = values[i];
      if (Array.isArray(v)) out += v.flat(Infinity).map((x) => (x instanceof Raw ? x.s : esc(x))).join('');
      else if (v instanceof Raw) out += v.s;
      else if (v === null || v === undefined || v === false) out += '';
      else out += esc(v);
    }
  });
  return raw(out);
}

const euro = (cents) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const dateDe = (ms) => (ms ? new Date(ms).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
const dateTimeDe = (ms) => (ms ? new Date(ms).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–');

const LOGO = raw(`<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
  <rect x="7" y="7" width="26" height="26" rx="6" fill="none" stroke="currentColor" stroke-width="3"/>
  <rect x="14" y="14" width="12" height="12" rx="2" fill="currentColor"/>
  <path d="M13 2v5M20 2v5M27 2v5M13 33v5M20 33v5M27 33v5M2 13h5M2 20h5M2 27h5M33 13h5M33 20h5M33 27h5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
</svg>`);

const NAV = [
  ['/preise', 'Preise'],
  ['/server', 'Server'],
  ['/ram-only-vpn', 'RAM-only'],
  ['/download', 'Download'],
  ['/hilfe', 'Hilfe & FAQ'],
];

/**
 * @param {object} o
 * @param {string} o.title  Seitentitel (≤ 60 Zeichen inkl. Marke ideal)
 * @param {string} o.description  Meta-Beschreibung (140–160 Zeichen ideal)
 * @param {string} o.path  kanonischer Pfad
 * @param {any} o.body
 * @param {object[]} [o.jsonLd]
 * @param {boolean} [o.noindex]
 * @param {string[]} [o.scripts]
 */
function layout(o, locals = {}) {
  const canonical = SITE_URL + (o.path || '/');
  const account = locals.account;
  const announcement = getSetting('announcement');
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: BRAND,
      url: SITE_URL + '/',
      logo: SITE_URL + '/img/logo-512.png',
    },
    ...(o.jsonLd || []),
  ];
  return '<!DOCTYPE html>' + html`
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${o.title}</title>
<meta name="description" content="${o.description}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="de" href="${canonical}">
<link rel="alternate" hreflang="x-default" href="${canonical}">
${o.noindex ? raw('<meta name="robots" content="noindex, nofollow">') : raw('<meta name="robots" content="index, follow, max-image-preview:large">')}
<meta property="og:type" content="website">
<meta property="og:locale" content="de_DE">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:title" content="${o.title}">
<meta property="og:description" content="${o.description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE_URL}/img/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Nullspur VPN – das RAM-only VPN ohne Logs">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0b1d2e">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="stylesheet" href="/css/style.css">
${raw(jsonLd.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n'))}
</head>
<body class="${o.bodyClass || ''}">
<a class="skip-link" href="#inhalt">Zum Inhalt springen</a>
${announcement ? html`<div class="announcement">${announcement}</div>` : ''}
<header class="site-header">
  <div class="container header-inner">
    <a class="logo" href="/" aria-label="${BRAND} – Startseite">${LOGO}<span>Nullspur<b>VPN</b></span></a>
    <button class="nav-toggle" aria-expanded="false" aria-controls="hauptnavigation" aria-label="Menü öffnen"><span></span><span></span><span></span></button>
    <nav id="hauptnavigation" class="main-nav" aria-label="Hauptnavigation">
      <ul>
        ${NAV.map(([href, label]) => html`<li><a href="${href}"${o.path === href ? raw(' aria-current="page"') : ''}>${label}</a></li>`)}
      </ul>
      <div class="nav-actions">
        ${account
          ? html`<a class="btn btn-ghost" href="/konto">Mein Konto</a>`
          : html`<a class="btn btn-ghost" href="/login">Anmelden</a><a class="btn btn-primary" href="/registrieren">Konto erstellen</a>`}
      </div>
    </nav>
  </div>
</header>
<main id="inhalt">
${o.body}
</main>
<footer class="site-footer">
  <div class="container footer-grid">
    <div>
      <a class="logo logo-footer" href="/">${LOGO}<span>Nullspur<b>VPN</b></span></a>
      <p class="muted">Der RAM-only VPN-Dienst ohne Logs, ohne E-Mail und ohne Abo-Falle. Alle Server laufen ausschließlich im Arbeitsspeicher.</p>
    </div>
    <div>
      <h2 class="footer-title">Produkt</h2>
      <ul>
        <li><a href="/preise">Preise</a></li>
        <li><a href="/server">Serverstandorte</a></li>
        <li><a href="/download">Download & Einrichtung</a></li>
        <li><a href="/registrieren">Konto erstellen</a></li>
      </ul>
    </div>
    <div>
      <h2 class="footer-title">Wissen</h2>
      <ul>
        <li><a href="/ram-only-vpn">Was ist ein RAM-only VPN?</a></li>
        <li><a href="/no-logs-vpn">No-Logs-Richtlinie</a></li>
        <li><a href="/anonym-bezahlen">Anonym bezahlen</a></li>
        <li><a href="/hilfe">Hilfe & FAQ</a></li>
      </ul>
    </div>
    <div>
      <h2 class="footer-title">Rechtliches</h2>
      <ul>
        <li><a href="/impressum">Impressum</a></li>
        <li><a href="/datenschutz">Datenschutzerklärung</a></li>
        <li><a href="/agb">AGB & Widerruf</a></li>
      </ul>
    </div>
  </div>
  <div class="container footer-bottom"><span>© ${new Date().getFullYear()} ${getSetting('company_name')}</span><span>Keine Tracker. Keine Cookies außer dem technisch nötigen Sitzungs-Cookie.</span></div>
</footer>
<script src="/js/site.js" defer></script>
${(o.scripts || []).map((s) => html`<script src="${s}" defer></script>`)}
</body>
</html>`;
}

module.exports = { layout, html, raw, esc, euro, dateDe, dateTimeDe, SITE_URL, BRAND, LOGO };
