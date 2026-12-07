'use strict';
const { layout, html, raw, euro, dateDe, dateTimeDe } = require('./layout');
const { getPlans, getSetting } = require('../db');
const { formatNumber } = require('../auth');

const METHOD_LABELS = {
  card: 'Kreditkarte / Apple Pay / Google Pay',
  xmr: 'Monero (XMR)',
  btc: 'Bitcoin (BTC)',
  cash: 'Bargeld per Post',
  bank: 'Banküberweisung (SEPA)',
  admin: 'Gutschrift durch Support',
};
const STATUS_LABELS = { pending: 'Offen', paid: 'Bezahlt', cancelled: 'Storniert' };

function csrfField(locals) {
  return html`<input type="hidden" name="_csrf" value="${locals.csrf}">`;
}
function flash(msg, kind = 'info') {
  return msg ? html`<div class="alert alert-${kind}" role="status">${msg}</div>` : '';
}

function authShell(locals, { title, path, content }) {
  return layout({
    title: `${title} | Nullspur VPN`,
    description: 'Anonymes VPN-Konto ohne E-Mail: Kontonummer erstellen oder anmelden bei Nullspur VPN.',
    path, noindex: path !== '/registrieren', bodyClass: 'auth',
    body: html`<section class="auth-wrap"><div class="auth-card">${content}</div></section>`,
  }, locals);
}

function register(locals, { plan, error } = {}) {
  const open = getSetting('registration_open') === '1';
  return layout({
    title: 'Anonymes VPN-Konto erstellen – ohne E-Mail | Nullspur VPN',
    description: 'Erstellen Sie in Sekunden ein anonymes VPN-Konto: keine E-Mail, kein Name, kein Passwort. Nur eine zufällige 16-stellige Kontonummer.',
    path: '/registrieren', bodyClass: 'auth',
    body: html`<section class="auth-wrap"><div class="auth-card">
      <h1>Anonymes Konto erstellen</h1>
      <p>Kein Name, keine E-Mail, kein Passwort. Wir erzeugen eine zufällige <strong>16-stellige Kontonummer</strong>. Sie ist Ihr Benutzername und Passwort zugleich.</p>
      ${flash(error, 'error')}
      ${open ? html`<form method="post" action="/registrieren">
        ${csrfField(locals)}
        <input type="hidden" name="plan" value="${plan || ''}">
        <button class="btn btn-primary btn-lg btn-block" type="submit">Kontonummer generieren</button>
      </form>` : html`<div class="alert alert-error">Neue Registrierungen sind derzeit vorübergehend geschlossen.</div>`}
      <ul class="checks small"><li>Wir speichern Ihre Nummer nur als Hash</li><li>Keine Cookies zu Werbezwecken</li><li>Erst bezahlen, wenn Sie bereit sind</li></ul>
      <p class="muted small">Bereits ein Konto? <a href="/login">Hier anmelden</a></p>
    </div></section>`,
  }, locals);
}

function registered(locals, { number, plan }) {
  return authShell(locals, {
    title: 'Ihre Kontonummer', path: '/registrieren/fertig',
    content: html`
      <h1>Ihre Kontonummer</h1>
      <p>Das ist Ihr einziger Zugang. <strong>Wir können sie nicht wiederherstellen.</strong> Speichern Sie sie jetzt in einem Passwort-Manager oder schreiben Sie sie auf.</p>
      <div class="account-number" id="acc-num">${formatNumber(number)}</div>
      <button class="btn btn-outline-dark btn-block" type="button" data-copy="#acc-num">Kontonummer kopieren</button>
      <a class="btn btn-primary btn-lg btn-block" href="/konto/aufladen${plan ? `?plan=${encodeURIComponent(plan)}` : ''}">Weiter zur Bezahlung</a>
      <p class="muted small">Sie sind bereits angemeldet. Später melden Sie sich einfach mit dieser Nummer an.</p>`,
  });
}

function login(locals, { error } = {}) {
  return authShell(locals, {
    title: 'Anmelden', path: '/login',
    content: html`
      <h1>Anmelden</h1>
      <p>Geben Sie Ihre 16-stellige Kontonummer ein.</p>
      ${flash(error, 'error')}
      <form method="post" action="/login" class="form">
        ${csrfField(locals)}
        <label for="number">Kontonummer</label>
        <input id="number" name="number" inputmode="numeric" autocomplete="username" placeholder="1234 5678 9012 3456" required maxlength="24" class="input-number" autofocus>
        <button class="btn btn-primary btn-lg btn-block" type="submit">Anmelden</button>
      </form>
      <p class="muted small">Noch kein Konto? <a href="/registrieren">Kontonummer erstellen</a></p>`,
  });
}

function accountShell(locals, active, title, content) {
  const tabs = [['/konto', 'Übersicht'], ['/konto/aufladen', 'Zeit aufladen'], ['/konto/geraete', 'Geräte'], ['/konto/zahlungen', 'Zahlungen'], ['/konto/einstellungen', 'Einstellungen']];
  return layout({
    title: `${title} | Nullspur VPN`, description: 'Ihr Nullspur VPN Konto.', path: active, noindex: true, bodyClass: 'account',
    body: html`<section class="account-wrap"><div class="container account-grid">
      <aside class="account-nav"><nav aria-label="Kontonavigation"><ul>
        ${tabs.map(([href, label]) => html`<li><a href="${href}"${href === active ? raw(' aria-current="page"') : ''}>${label}</a></li>`)}
      </ul>
      <form method="post" action="/logout">${csrfField(locals)}<button class="btn btn-ghost-dark btn-block" type="submit">Abmelden</button></form>
      </nav></aside>
      <div class="account-main">${content}</div>
    </div></section>`,
    scripts: active === '/konto/geraete' ? ['/js/devices.js'] : [],
  }, locals);
}

function timeLeft(acc) {
  const ms = acc.paid_until - Date.now();
  if (ms <= 0) return { active: false, text: 'Abgelaufen' };
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  return { active: true, text: days > 0 ? `${days} Tage` : `${hours} Stunden` };
}

function dashboard(locals, { account, devices, pending, msg }) {
  const t = timeLeft(account);
  return accountShell(locals, '/konto', 'Mein Konto', html`
    <h1>Mein Konto</h1>
    ${flash(msg, 'success')}
    ${account.status === 'blocked' ? flash('Dieses Konto wurde gesperrt. Bitte kontaktieren Sie den Support.', 'error') : ''}
    <div class="stat-grid">
      <div class="stat"><small>Kontonummer</small><strong class="mono">•••• •••• •••• ${account.last4}</strong></div>
      <div class="stat ${t.active ? 'ok' : 'warn'}"><small>Verbleibende Zeit</small><strong>${t.text}</strong>${t.active ? html`<span>bis ${dateDe(account.paid_until)}</span>` : ''}</div>
      <div class="stat"><small>Geräte</small><strong>${devices.length} / ${getSetting('max_devices')}</strong></div>
    </div>
    ${pending.length ? html`<div class="card"><h2 class="h3">Offene Zahlungen</h2><ul class="plain">${pending.map((p) => html`<li><a href="/konto/zahlung/${p.reference}">${p.reference}</a>: ${METHOD_LABELS[p.method]}, ${euro(p.amount_cents)}</li>`)}</ul></div>` : ''}
    <div class="card-grid">
      <a class="card card-link" href="/konto/aufladen"><h2 class="h3">Zeit aufladen</h2><p>Monero, Bitcoin, Bargeld, Karte oder Überweisung.</p></a>
      <a class="card card-link" href="/konto/geraete"><h2 class="h3">Gerät hinzufügen</h2><p>WireGuard-Konfiguration für einen Standort erzeugen.</p></a>
      <a class="card card-link" href="/download"><h2 class="h3">Apps & Anleitungen</h2><p>So richten Sie WireGuard auf Ihren Geräten ein.</p></a>
    </div>`);
}

function topup(locals, { selectedPlan, cardEnabled, error }) {
  const plans = getPlans();
  const sel = Number(selectedPlan) || (plans[plans.length - 1] || {}).months;
  const methods = [
    ['xmr', 'Monero (XMR)', 'Am anonymsten', !!getSetting('xmr_address')],
    ['btc', 'Bitcoin (BTC)', 'Pseudonym', !!getSetting('btc_address')],
    ['cash', 'Bargeld per Post', 'Anonym, dauert einige Tage', !!getSetting('cash_address')],
    ['card', 'Karte / Apple Pay / Google Pay', 'Sofort aktiv', cardEnabled],
    ['bank', 'Banküberweisung (SEPA)', '1–2 Werktage', !!getSetting('bank_iban')],
  ];
  const available = methods.filter((m) => m[3]);
  return accountShell(locals, '/konto/aufladen', 'Zeit aufladen', html`
    <h1>Zeit aufladen</h1>
    ${flash(error, 'error')}
    <form method="post" action="/konto/aufladen" class="form">
      ${csrfField(locals)}
      <fieldset><legend>1. Zeitraum wählen</legend>
        <div class="option-grid">${plans.map((p) => html`<label class="option">
          <input type="radio" name="months" value="${p.months}"${p.months === sel ? raw(' checked') : ''} required>
          <span><strong>${p.label}</strong><em>${euro(p.price_cents)}</em><small>${euro(p.price_cents / p.months)} / Monat</small></span>
        </label>`)}</div>
      </fieldset>
      <fieldset><legend>2. Zahlungsmethode</legend>
        ${available.length ? html`<div class="option-grid">${available.map(([v, l, d], i) => html`<label class="option">
          <input type="radio" name="method" value="${v}"${i === 0 ? raw(' checked') : ''} required>
          <span><strong>${l}</strong><small>${d}</small></span>
        </label>`)}</div>` : html`<p class="alert alert-error">Derzeit ist keine Zahlungsmethode eingerichtet. Bitte versuchen Sie es später erneut.</p>`}
      </fieldset>
      <button class="btn btn-primary btn-lg" type="submit"${available.length ? '' : raw(' disabled')}>Weiter</button>
      <p class="muted small">Die Zeit wird zu Ihrem bestehenden Guthaben addiert. Keine automatische Verlängerung.</p>
    </form>`);
}

function paymentDetail(locals, { payment, account }) {
  const p = payment;
  let instructions;
  if (p.status === 'paid') {
    instructions = html`<div class="alert alert-success">Zahlung erhalten. ${p.months} Monat(e) wurden gutgeschrieben. Ihr Zugang ist aktiv bis ${dateDe(account.paid_until)}.</div>`;
  } else if (p.status === 'cancelled') {
    instructions = html`<div class="alert alert-error">Diese Zahlung wurde storniert.</div>`;
  } else if (p.method === 'xmr' || p.method === 'btc') {
    const addr = getSetting(p.method === 'xmr' ? 'xmr_address' : 'btc_address');
    instructions = html`
      <p>Senden Sie den Gegenwert von <strong>${euro(p.amount_cents)}</strong> in ${p.method === 'xmr' ? 'Monero' : 'Bitcoin'} zum aktuellen Kurs an folgende Adresse:</p>
      <div class="copy-box"><code id="addr">${addr}</code><button class="btn btn-outline-dark" type="button" data-copy="#addr">Kopieren</button></div>
      <p>Schicken Sie anschließend die Transaktions-ID mit Ihrem Zahlungscode <strong class="mono">${p.reference}</strong> an den Support oder tragen Sie sie hier ein:</p>
      <form method="post" action="/konto/zahlung/${p.reference}/txid" class="form inline-form">
        ${csrfField(locals)}
        <label class="sr-only" for="txid">Transaktions-ID</label>
        <input id="txid" name="txid" placeholder="Transaktions-ID" maxlength="128" value="${p.provider_ref || ''}" required>
        <button class="btn btn-primary" type="submit">Speichern</button>
      </form>
      <p class="muted small">Nach ausreichend Bestätigungen wird die Zeit gutgeschrieben, meist innerhalb weniger Stunden.</p>`;
  } else if (p.method === 'cash') {
    instructions = html`
      <ol>
        <li>Schreiben Sie den Zahlungscode <strong class="mono">${p.reference}</strong> auf einen Zettel. <strong>Nicht</strong> Ihre Kontonummer!</li>
        <li>Legen Sie <strong>${euro(p.amount_cents)}</strong> in bar (EUR, CHF, USD, SEK oder GBP zum Tageskurs) dazu.</li>
        <li>Senden Sie den Umschlag ohne Absender an:</li>
      </ol>
      <address class="copy-box"><span>${getSetting('cash_address').split('\n').map((l) => html`${l}<br>`)}</span></address>
      <p class="muted small">Wir schreiben die Zeit nach Eingang gut und vernichten den Umschlag anschließend.</p>`;
  } else if (p.method === 'bank') {
    instructions = html`
      <table class="data-table kv"><tbody>
        <tr><th scope="row">Empfänger</th><td>${getSetting('bank_holder')}</td></tr>
        <tr><th scope="row">IBAN</th><td class="mono">${getSetting('bank_iban')}</td></tr>
        <tr><th scope="row">BIC</th><td class="mono">${getSetting('bank_bic')}</td></tr>
        <tr><th scope="row">Betrag</th><td>${euro(p.amount_cents)}</td></tr>
        <tr><th scope="row">Verwendungszweck</th><td class="mono"><strong>${p.reference}</strong></td></tr>
      </tbody></table>
      <p class="muted small">Bitte nur den Zahlungscode als Verwendungszweck angeben, niemals Ihre Kontonummer.</p>`;
  } else {
    instructions = html`<p>Die Kartenzahlung wurde noch nicht abgeschlossen.</p>
      <form method="post" action="/konto/zahlung/${p.reference}/karte">${csrfField(locals)}<button class="btn btn-primary" type="submit">Zur sicheren Bezahlseite</button></form>`;
  }
  return accountShell(locals, '/konto/zahlungen', `Zahlung ${p.reference}`, html`
    <h1>Zahlung <span class="mono">${p.reference}</span></h1>
    <p class="muted">${METHOD_LABELS[p.method]} · ${p.months} Monat(e) · ${euro(p.amount_cents)} · erstellt ${dateTimeDe(p.created_at)}</p>
    <div class="card">${instructions}</div>
    ${p.status === 'pending' ? html`<form method="post" action="/konto/zahlung/${p.reference}/stornieren">${csrfField(locals)}<button class="btn btn-ghost-dark" type="submit">Zahlung abbrechen</button></form>` : ''}`);
}

function paymentList(locals, { payments }) {
  return accountShell(locals, '/konto/zahlungen', 'Zahlungen', html`
    <h1>Zahlungen</h1>
    ${payments.length ? html`<div class="table-wrap"><table class="data-table">
      <thead><tr><th scope="col">Code</th><th scope="col">Datum</th><th scope="col">Methode</th><th scope="col">Zeitraum</th><th scope="col">Betrag</th><th scope="col">Status</th></tr></thead>
      <tbody>${payments.map((p) => html`<tr>
        <td><a class="mono" href="/konto/zahlung/${p.reference}">${p.reference}</a></td><td>${dateDe(p.created_at)}</td>
        <td>${METHOD_LABELS[p.method]}</td><td>${p.months} Mon.</td><td>${euro(p.amount_cents)}</td>
        <td><span class="pill pill-${p.status === 'paid' ? 'ok' : p.status === 'pending' ? 'warn' : 'muted'}">${STATUS_LABELS[p.status]}</span></td>
      </tr>`)}</tbody></table></div>` : html`<p>Noch keine Zahlungen. <a href="/konto/aufladen">Jetzt Zeit aufladen</a></p>`}`);
}

function devicesPage(locals, { devices, servers, account, error, msg }) {
  const max = Number(getSetting('max_devices'));
  const active = account.paid_until > Date.now();
  const serverData = servers.map((s) => ({ h: s.hostname, c: s.country, city: s.city, ip: s.ipv4, k: s.pubkey, p: s.port }));
  return accountShell(locals, '/konto/geraete', 'Geräte', html`
    <h1>Geräte & WireGuard-Konfiguration</h1>
    ${flash(error, 'error')}${flash(msg, 'success')}
    ${!active ? flash('Ihr Konto hat kein Guthaben. Sie können Geräte anlegen, verbinden können Sie sich aber erst nach dem Aufladen.', 'info') : ''}
    ${devices.length ? html`<div class="table-wrap"><table class="data-table">
      <thead><tr><th scope="col">Name</th><th scope="col">Tunnel-IP</th><th scope="col">Öffentlicher Schlüssel</th><th scope="col">Hinzugefügt</th><th scope="col"><span class="sr-only">Aktion</span></th></tr></thead>
      <tbody>${devices.map((d) => html`<tr><td>${d.name}</td><td class="mono">${d.ipv4}</td><td class="mono small truncate" title="${d.pubkey}">${d.pubkey}</td><td>${dateDe(d.created_at)}</td>
        <td><form method="post" action="/konto/geraete/${d.id}/loeschen">${csrfField(locals)}<button class="btn btn-ghost-dark btn-sm" type="submit">Entfernen</button></form></td></tr>`)}</tbody>
    </table></div>` : html`<p class="muted">Noch keine Geräte.</p>`}

    ${devices.length < max ? html`
    <div class="card" id="device-generator">
      <h2 class="h3">Neues Gerät hinzufügen</h2>
      <p>Ihr Browser erzeugt ein WireGuard-Schlüsselpaar. Der <strong>private Schlüssel verlässt Ihr Gerät nie</strong>; wir erhalten nur den öffentlichen Schlüssel.</p>
      <form class="form" id="gen-form" data-csrf="${locals.csrf}">
        <div class="form-row">
          <div><label for="dev-name">Gerätename</label><input id="dev-name" name="name" maxlength="40" placeholder="z. B. Laptop" required></div>
          <div><label for="dev-server">Server</label><select id="dev-server" name="server">${servers.map((s) => html`<option value="${s.hostname}">${s.country}, ${s.city} (${s.hostname})</option>`)}</select></div>
        </div>
        <button class="btn btn-primary" type="submit">Schlüssel erzeugen & Konfiguration herunterladen</button>
      </form>
      <div id="gen-result" hidden>
        <div class="alert alert-success">Gerät angelegt. Die Datei wurde heruntergeladen. Importieren Sie sie in die WireGuard-App.</div>
        <pre class="config" id="gen-config"></pre>
        <button class="btn btn-outline-dark" type="button" data-copy="#gen-config">Konfiguration kopieren</button>
      </div>
      <script type="application/json" id="server-data">${raw(JSON.stringify(serverData).replace(/</g, '\\u003c'))}</script>
      <details class="manual"><summary>Eigenen öffentlichen Schlüssel eintragen (ohne JavaScript)</summary>
        <form method="post" action="/konto/geraete" class="form">
          ${csrfField(locals)}
          <label for="m-name">Gerätename</label><input id="m-name" name="name" maxlength="40" required>
          <label for="m-key">Öffentlicher WireGuard-Schlüssel</label><input id="m-key" name="pubkey" class="mono" maxlength="44" pattern="[A-Za-z0-9+/]{42}[AEIMQUYcgkosw480]=" required>
          <button class="btn btn-outline-dark" type="submit">Gerät hinzufügen</button>
        </form>
      </details>
    </div>` : html`<p class="alert alert-info">Sie haben die maximale Anzahl von ${max} Geräten erreicht. Entfernen Sie ein Gerät, um ein neues hinzuzufügen.</p>`}
    <p class="muted small">Server-Konfigurationsdaten: DNS 10.64.0.1 · Port 51820/UDP · AllowedIPs 0.0.0.0/0, ::/0</p>`);
}

function settingsPage(locals, { account }) {
  return accountShell(locals, '/konto/einstellungen', 'Einstellungen', html`
    <h1>Einstellungen</h1>
    <div class="card"><h2 class="h3">Konto</h2>
      <p>Kontonummer endet auf <span class="mono">${account.last4}</span>, erstellt am ${dateDe(account.created_at)}.</p>
    </div>
    <div class="card danger"><h2 class="h3">Konto löschen</h2>
      <p>Löscht Ihr Konto, alle Geräte und die Verknüpfung zu Zahlungen sofort und endgültig. Restguthaben verfällt.</p>
      <form method="post" action="/konto/loeschen" class="form">
        ${csrfField(locals)}
        <label for="confirm">Zur Bestätigung „LÖSCHEN“ eingeben</label>
        <input id="confirm" name="confirm" required autocomplete="off">
        <button class="btn btn-danger" type="submit">Konto endgültig löschen</button>
      </form>
    </div>`);
}

module.exports = { register, registered, login, dashboard, topup, paymentDetail, paymentList, devicesPage, settingsPage, METHOD_LABELS, STATUS_LABELS, csrfField, flash };
