'use strict';
const { html, raw, esc, euro, dateDe, dateTimeDe, LOGO } = require('./layout');
const { METHOD_LABELS, STATUS_LABELS } = require('./account');

const csrf = (l) => html`<input type="hidden" name="_csrf" value="${l.csrf}">`;
const flash = (m, k = 'success') => (m ? html`<div class="alert alert-${k}" role="status">${m}</div>` : '');

function shell(locals, { title, active, content }) {
  const nav = [['/admin', 'Dashboard'], ['/admin/konten', 'Konten'], ['/admin/zahlungen', 'Zahlungen'], ['/admin/server', 'Server'], ['/admin/einstellungen', 'Einstellungen'], ['/admin/protokoll', 'Admin-Protokoll']];
  return '<!DOCTYPE html>' + html`<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Admin · Nullspur VPN</title><meta name="robots" content="noindex, nofollow"><link rel="icon" href="/img/favicon.svg"><link rel="stylesheet" href="/css/style.css"></head>
<body class="admin-body">
${locals.admin ? html`<aside class="admin-side">
  <a class="logo" href="/admin">${LOGO}<span>Nullspur<b>Admin</b></span></a>
  <nav aria-label="Admin-Navigation"><ul>${nav.map(([h, l]) => html`<li><a href="${h}"${h === active ? raw(' aria-current="page"') : ''}>${l}</a></li>`)}</ul></nav>
  <div class="admin-user">Angemeldet als <strong>${locals.admin.username}</strong>
    <form method="post" action="/admin/logout">${csrf(locals)}<button class="btn btn-ghost btn-sm" type="submit">Abmelden</button></form>
    <a class="small" href="/" target="_blank" rel="noopener">Webseite öffnen ↗</a></div>
</aside>` : ''}
<main class="admin-main${locals.admin ? '' : ' admin-login'}">${content}</main>
<script src="/js/site.js" defer></script>
</body></html>`;
}

function loginPage(locals, { error, noAdmin }) {
  return shell(locals, { title: 'Anmelden', content: html`<div class="auth-card">
    <a class="logo logo-dark" href="/">${LOGO}<span>Nullspur<b>Admin</b></span></a>
    <h1>Admin-Anmeldung</h1>
    ${noAdmin ? html`<div class="alert alert-info">Es existiert noch kein Admin. Legen Sie einen an mit:<br><code>npm run create-admin -- benutzername</code></div>` : ''}
    ${flash(error, 'error')}
    <form method="post" action="/admin/login" class="form">${csrf(locals)}
      <label for="u">Benutzername</label><input id="u" name="username" autocomplete="username" required autofocus>
      <label for="p">Passwort</label><input id="p" name="password" type="password" autocomplete="current-password" required>
      <button class="btn btn-primary btn-block" type="submit">Anmelden</button>
    </form></div>` });
}

function dashboard(locals, s) {
  return shell(locals, { title: 'Dashboard', active: '/admin', content: html`
    <h1>Dashboard</h1>
    <div class="stat-grid">
      <div class="stat"><small>Konten gesamt</small><strong>${s.accounts}</strong></div>
      <div class="stat ok"><small>Aktive Konten</small><strong>${s.active}</strong></div>
      <div class="stat"><small>Neu (7 Tage)</small><strong>${s.new7}</strong></div>
      <div class="stat"><small>Umsatz (30 Tage)</small><strong>${euro(s.revenue30)}</strong></div>
      <div class="stat warn"><small>Offene Zahlungen</small><strong>${s.pending}</strong></div>
      <div class="stat"><small>Geräte</small><strong>${s.devices}</strong></div>
      <div class="stat"><small>Aktive Server</small><strong>${s.servers}</strong></div>
      <div class="stat"><small>Umsatz gesamt</small><strong>${euro(s.revenueAll)}</strong></div>
    </div>
    <div class="card"><h2 class="h3">Umsatz nach Methode (30 Tage)</h2>
      ${s.byMethod.length ? html`<table class="data-table"><thead><tr><th>Methode</th><th>Anzahl</th><th>Betrag</th></tr></thead><tbody>
      ${s.byMethod.map((m) => html`<tr><td>${METHOD_LABELS[m.method] || m.method}</td><td>${m.n}</td><td>${euro(m.total)}</td></tr>`)}</tbody></table>` : html`<p class="muted">Noch keine Zahlungen.</p>`}
    </div>
    <div class="card"><h2 class="h3">Neueste offene Zahlungen</h2>${paymentsTable(locals, s.latestPending, '/admin')}
      <p><a href="/admin/zahlungen?status=pending">Alle offenen Zahlungen →</a></p></div>` });
}

function paymentsTable(locals, rows, returnTo = '/admin/zahlungen') {
  if (!rows.length) return html`<p class="muted">Keine Einträge.</p>`;
  return html`<div class="table-wrap"><table class="data-table">
    <thead><tr><th>Code</th><th>Konto</th><th>Erstellt</th><th>Methode</th><th>Zeitraum</th><th>Betrag</th><th>Referenz/TxID</th><th>Status</th><th>Aktion</th></tr></thead>
    <tbody>${rows.map((p) => html`<tr>
      <td class="mono">${p.reference}</td>
      <td>${p.account_id ? html`<a href="/admin/konten/${p.account_id}">#${p.account_id} (…${p.last4})</a>` : html`<span class="muted">gelöscht</span>`}</td>
      <td>${dateTimeDe(p.created_at)}</td><td>${METHOD_LABELS[p.method] || p.method}</td><td>${p.months} M.</td><td>${euro(p.amount_cents)}</td>
      <td class="mono small truncate" title="${p.provider_ref || ''}">${p.provider_ref || '–'}</td>
      <td><span class="pill pill-${p.status === 'paid' ? 'ok' : p.status === 'pending' ? 'warn' : 'muted'}">${STATUS_LABELS[p.status]}</span></td>
      <td class="actions">${p.status === 'pending' ? html`
        <form method="post" action="/admin/zahlungen/${p.id}/bestaetigen">${csrf(locals)}<input type="hidden" name="return" value="${returnTo}"><button class="btn btn-primary btn-sm" type="submit">Bestätigen</button></form>
        <form method="post" action="/admin/zahlungen/${p.id}/stornieren" data-confirm="Zahlung ${p.reference} wirklich stornieren?">${csrf(locals)}<input type="hidden" name="return" value="${returnTo}"><button class="btn btn-ghost-dark btn-sm" type="submit">Stornieren</button></form>` : ''}</td>
    </tr>`)}</tbody></table></div>`;
}

function payments(locals, { rows, status, q, msg }) {
  const tabs = [['', 'Alle'], ['pending', 'Offen'], ['paid', 'Bezahlt'], ['cancelled', 'Storniert']];
  return shell(locals, { title: 'Zahlungen', active: '/admin/zahlungen', content: html`
    <h1>Zahlungen</h1>${flash(msg)}
    <form class="toolbar" method="get" action="/admin/zahlungen">
      <div class="seg">${tabs.map(([v, l]) => html`<a class="${status === v ? 'on' : ''}" href="/admin/zahlungen${v ? `?status=${v}` : ''}">${l}</a>`)}</div>
      <input type="hidden" name="status" value="${status}">
      <input name="q" value="${q}" placeholder="Zahlungscode oder TxID suchen"><button class="btn btn-outline-dark btn-sm" type="submit">Suchen</button>
    </form>
    ${paymentsTable(locals, rows, `/admin/zahlungen${status ? `?status=${status}` : ''}`)}` });
}

function accounts(locals, { rows, q, filter }) {
  return shell(locals, { title: 'Konten', active: '/admin/konten', content: html`
    <h1>Konten</h1>
    <form class="toolbar" method="get" action="/admin/konten">
      <input name="q" value="${q}" placeholder="Volle Kontonummer, letzte 4 Ziffern oder #ID">
      <select name="filter">${[['', 'Alle'], ['active', 'Aktiv'], ['expired', 'Abgelaufen'], ['blocked', 'Gesperrt']].map(([v, l]) => html`<option value="${v}"${filter === v ? raw(' selected') : ''}>${l}</option>`)}</select>
      <button class="btn btn-outline-dark btn-sm" type="submit">Filtern</button>
    </form>
    <p class="muted small">Kontonummern werden nur gehasht gespeichert. Die Suche nach einer vollständigen Nummer funktioniert trotzdem.</p>
    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>ID</th><th>Nummer</th><th>Erstellt</th><th>Bezahlt bis</th><th>Geräte</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.map((a) => html`<tr>
        <td>#${a.id}</td><td class="mono">…${a.last4}</td><td>${dateDe(a.created_at)}</td>
        <td>${a.paid_until > Date.now() ? dateDe(a.paid_until) : html`<span class="muted">abgelaufen</span>`}</td>
        <td>${a.devices}</td>
        <td><span class="pill pill-${a.status === 'blocked' ? 'bad' : a.paid_until > Date.now() ? 'ok' : 'muted'}">${a.status === 'blocked' ? 'Gesperrt' : a.paid_until > Date.now() ? 'Aktiv' : 'Inaktiv'}</span></td>
        <td><a class="btn btn-outline-dark btn-sm" href="/admin/konten/${a.id}">Details</a></td>
      </tr>`)}</tbody></table></div>
    ${rows.length >= 200 ? html`<p class="muted small">Es werden maximal 200 Einträge angezeigt. Bitte Suche verwenden.</p>` : ''}` });
}

function accountDetail(locals, { a, devices, payments: pays, msg }) {
  return shell(locals, { title: `Konto #${a.id}`, active: '/admin/konten', content: html`
    <p><a href="/admin/konten">← Alle Konten</a></p>
    <h1>Konto #${a.id} <span class="mono muted">…${a.last4}</span></h1>${flash(msg)}
    <div class="stat-grid">
      <div class="stat"><small>Erstellt</small><strong>${dateDe(a.created_at)}</strong></div>
      <div class="stat ${a.paid_until > Date.now() ? 'ok' : 'warn'}"><small>Bezahlt bis</small><strong>${a.paid_until ? dateTimeDe(a.paid_until) : '–'}</strong></div>
      <div class="stat ${a.status === 'blocked' ? 'warn' : ''}"><small>Status</small><strong>${a.status === 'blocked' ? 'Gesperrt' : 'Normal'}</strong></div>
    </div>
    <div class="card-grid">
      <div class="card"><h2 class="h3">Zeit gutschreiben / abziehen</h2>
        <form method="post" action="/admin/konten/${a.id}/zeit" class="form">${csrf(locals)}
          <label for="days">Tage (negativ zum Abziehen)</label><input id="days" name="days" type="number" min="-3650" max="3650" value="30" required>
          <button class="btn btn-primary" type="submit">Anwenden</button></form></div>
      <div class="card"><h2 class="h3">Sperren / Notiz</h2>
        <form method="post" action="/admin/konten/${a.id}/status" class="form">${csrf(locals)}
          <label for="note">Interne Notiz</label><textarea id="note" name="note" rows="2" maxlength="500">${a.note}</textarea>
          <label class="check"><input type="checkbox" name="blocked" value="1"${a.status === 'blocked' ? raw(' checked') : ''}> Konto sperren</label>
          <button class="btn btn-outline-dark" type="submit">Speichern</button></form></div>
    </div>
    <div class="card"><h2 class="h3">Geräte</h2>
      ${devices.length ? html`<table class="data-table"><thead><tr><th>Name</th><th>IP</th><th>Schlüssel</th><th>Erstellt</th><th></th></tr></thead><tbody>
      ${devices.map((d) => html`<tr><td>${d.name}</td><td class="mono">${d.ipv4}</td><td class="mono small truncate">${d.pubkey}</td><td>${dateDe(d.created_at)}</td>
      <td><form method="post" action="/admin/geraete/${d.id}/loeschen">${csrf(locals)}<input type="hidden" name="account" value="${a.id}"><button class="btn btn-ghost-dark btn-sm" type="submit">Entfernen</button></form></td></tr>`)}</tbody></table>` : html`<p class="muted">Keine Geräte.</p>`}</div>
    <div class="card"><h2 class="h3">Zahlungen</h2>${paymentsTable(locals, pays, `/admin/konten/${a.id}`)}</div>
    <div class="card danger"><h2 class="h3">Konto löschen</h2>
      <form method="post" action="/admin/konten/${a.id}/loeschen" data-confirm="Konto #${a.id} wirklich endgültig löschen?">${csrf(locals)}<button class="btn btn-danger" type="submit">Konto löschen</button></form></div>` });
}

function servers(locals, { rows, edit, msg, error }) {
  const s = edit || { hostname: '', country: '', country_code: '', city: '', ipv4: '', ipv6: '', pubkey: '', port: 51820, provider: '', owned: 1, bandwidth_gbps: 10, active: 1 };
  return shell(locals, { title: 'Server', active: '/admin/server', content: html`
    <h1>Server</h1>${flash(msg)}${flash(error, 'error')}
    <div class="table-wrap"><table class="data-table">
      <thead><tr><th>Hostname</th><th>Standort</th><th>IPv4</th><th>Port</th><th>Anbieter</th><th>Gbit/s</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.map((r) => html`<tr>
        <td class="mono">${r.hostname}</td><td>${r.country_code.toUpperCase()} · ${r.city}</td><td class="mono">${r.ipv4}</td><td>${r.port}</td>
        <td>${r.provider} ${r.owned ? '' : '(gemietet)'}</td><td>${r.bandwidth_gbps}</td>
        <td><span class="pill pill-${r.active ? 'ok' : 'muted'}">${r.active ? 'Aktiv' : 'Inaktiv'}</span></td>
        <td class="actions"><a class="btn btn-outline-dark btn-sm" href="/admin/server?edit=${r.id}#form">Bearbeiten</a>
          <form method="post" action="/admin/server/${r.id}/loeschen" data-confirm="Server wirklich löschen?">${csrf(locals)}<button class="btn btn-ghost-dark btn-sm" type="submit">Löschen</button></form></td>
      </tr>`)}</tbody></table></div>
    <div class="card" id="form"><h2 class="h3">${edit ? `Server bearbeiten: ${s.hostname}` : 'Server hinzufügen'}</h2>
      <form method="post" action="${edit ? `/admin/server/${edit.id}` : '/admin/server'}" class="form form-cols">${csrf(locals)}
        <div><label>Hostname</label><input name="hostname" value="${s.hostname}" required pattern="[a-z0-9\\-]+" maxlength="40"></div>
        <div><label>Land</label><input name="country" value="${s.country}" required maxlength="40"></div>
        <div><label>Ländercode (ISO, 2 Buchstaben)</label><input name="country_code" value="${s.country_code}" required pattern="[a-zA-Z]{2}"></div>
        <div><label>Stadt</label><input name="city" value="${s.city}" required maxlength="40"></div>
        <div><label>IPv4</label><input name="ipv4" value="${s.ipv4}" required pattern="(\\d{1,3}\\.){3}\\d{1,3}"></div>
        <div><label>IPv6 (optional)</label><input name="ipv6" value="${s.ipv6}" maxlength="45"></div>
        <div class="wide"><label>WireGuard Public Key</label><input name="pubkey" class="mono" value="${s.pubkey}" required pattern="[A-Za-z0-9+/]{43}="></div>
        <div><label>Port</label><input name="port" type="number" min="1" max="65535" value="${s.port}" required></div>
        <div><label>Anbindung (Gbit/s)</label><input name="bandwidth_gbps" type="number" min="1" max="400" value="${s.bandwidth_gbps}" required></div>
        <div><label>Anbieter / Rechenzentrum</label><input name="provider" value="${s.provider}" maxlength="60"></div>
        <div class="checks-col"><label class="check"><input type="checkbox" name="owned" value="1"${s.owned ? raw(' checked') : ''}> Eigene Hardware</label>
          <label class="check"><input type="checkbox" name="active" value="1"${s.active ? raw(' checked') : ''}> Aktiv (öffentlich sichtbar)</label></div>
        <div class="wide"><button class="btn btn-primary" type="submit">${edit ? 'Speichern' : 'Hinzufügen'}</button> ${edit ? html`<a href="/admin/server">Abbrechen</a>` : ''}</div>
      </form></div>` });
}

function settings(locals, { values, msg, error }) {
  const field = (k, label, opts = {}) => html`<div class="${opts.wide ? 'wide' : ''}"><label for="s-${k}">${label}</label>${opts.area
    ? html`<textarea id="s-${k}" name="${k}" rows="${opts.rows || 3}">${values[k]}</textarea>`
    : html`<input id="s-${k}" name="${k}" value="${values[k]}" ${raw(opts.attrs || '')}>`}${opts.help ? html`<small class="muted">${opts.help}</small>` : ''}</div>`;
  return shell(locals, { title: 'Einstellungen', active: '/admin/einstellungen', content: html`
    <h1>Einstellungen</h1>${flash(msg)}${flash(error, 'error')}
    <form method="post" action="/admin/einstellungen" class="form">${csrf(locals)}
      <div class="card"><h2 class="h3">Tarife</h2>
        <div class="form-cols">${field('plans', 'Tarife als JSON', { area: true, rows: 6, wide: true, help: 'Format: [{"months":1,"price_cents":500,"label":"1 Monat"}, …]. Preise in Cent inkl. MwSt.' })}
        ${field('max_devices', 'Max. Geräte pro Konto', { attrs: 'type="number" min="1" max="20"' })}
        <div class="checks-col"><label class="check"><input type="checkbox" name="registration_open" value="1"${values.registration_open === '1' ? raw(' checked') : ''}> Registrierung offen</label></div></div></div>
      <div class="card"><h2 class="h3">Zahlungsmethoden</h2><p class="muted small">Leere Felder deaktivieren die jeweilige Methode. Kartenzahlung wird über die Umgebungsvariable STRIPE_SECRET_KEY aktiviert.</p>
        <div class="form-cols">
        ${field('xmr_address', 'Monero-Adresse', { wide: true, attrs: 'class="mono" maxlength="120"' })}
        ${field('btc_address', 'Bitcoin-Adresse', { wide: true, attrs: 'class="mono" maxlength="100"' })}
        ${field('bank_holder', 'Kontoinhaber')}${field('bank_iban', 'IBAN', { attrs: 'class="mono"' })}${field('bank_bic', 'BIC', { attrs: 'class="mono"' })}
        ${field('cash_address', 'Postadresse für Bargeld', { area: true, wide: true, rows: 4 })}</div></div>
      <div class="card"><h2 class="h3">Unternehmen & Webseite</h2><div class="form-cols">
        ${field('company_name', 'Firmenname')}${field('contact_email', 'Support-E-Mail', { attrs: 'type="email"' })}
        ${field('company_address', 'Anschrift (Impressum)', { area: true, wide: true, rows: 3 })}
        ${field('announcement', 'Hinweisbanner (leer = aus)', { wide: true, attrs: 'maxlength="200"' })}</div></div>
      <button class="btn btn-primary btn-lg" type="submit">Einstellungen speichern</button>
    </form>
    <div class="card"><h2 class="h3">Passwort ändern</h2>
      <form method="post" action="/admin/passwort" class="form form-cols">${csrf(locals)}
        <div><label for="cur">Aktuelles Passwort</label><input id="cur" name="current" type="password" required autocomplete="current-password"></div>
        <div><label for="np">Neues Passwort (min. 12 Zeichen)</label><input id="np" name="password" type="password" minlength="12" required autocomplete="new-password"></div>
        <div class="wide"><button class="btn btn-outline-dark" type="submit">Passwort ändern</button></div>
      </form></div>` });
}

function auditLog(locals, { rows }) {
  return shell(locals, { title: 'Protokoll', active: '/admin/protokoll', content: html`
    <h1>Admin-Protokoll</h1><p class="muted">Alle Änderungen durch Administratoren (keine Nutzerdaten).</p>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Zeit</th><th>Admin</th><th>Aktion</th><th>Details</th></tr></thead>
    <tbody>${rows.map((r) => html`<tr><td>${dateTimeDe(r.created_at)}</td><td>${r.username || '–'}</td><td>${r.action}</td><td class="small">${r.details}</td></tr>`)}</tbody></table></div>` });
}

module.exports = { loginPage, dashboard, payments, accounts, accountDetail, servers, settings, auditLog, esc };
