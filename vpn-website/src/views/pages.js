'use strict';
const { layout, html, raw, euro, SITE_URL, BRAND } = require('./layout');
const { getPlans, getSetting } = require('../db');

const ICONS = {
  ram: '<svg viewBox="0 0 24 24"><path d="M3 7h18v10H3zM7 7v10M11 7v10M15 7v10M19 7v10M5 17v3M10 17v3M14 17v3M19 17v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  nolog: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4M4 4l17 17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  anon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6M3 8h4M17 8h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  wg: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 8h4.5a2 2 0 0 1 0 4H9h5a2 2 0 0 1 0 4H9zM11 6v2M11 16v2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  devices: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 18h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="17" y="8" width="5" height="11" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  dns: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  open: '<svg viewBox="0 0 24 24"><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const icon = (n) => raw(`<span class="icon" aria-hidden="true">${ICONS[n]}</span>`);

function cheapestMonthly() {
  const plans = getPlans();
  return Math.min(...plans.map((p) => p.price_cents / p.months));
}

const FAQ_HOME = [
  ['Was bedeutet RAM-only VPN?', 'Bei einem RAM-only VPN laufen alle Server ausschließlich im flüchtigen Arbeitsspeicher (RAM). Es gibt keine Festplatte, auf der Daten liegen bleiben könnten. Wird ein Server neu gestartet, abgeschaltet oder beschlagnahmt, ist der gesamte Inhalt sofort und unwiederbringlich gelöscht.'],
  ['Brauche ich eine E-Mail-Adresse für die Anmeldung?', 'Nein. Sie erhalten bei der Registrierung eine zufällige 16-stellige Kontonummer. Das ist Ihr einziger Zugangsschlüssel. Wir fragen weder nach Namen noch nach E-Mail-Adresse oder Telefonnummer.'],
  ['Speichert Nullspur VPN Logs?', 'Nein. Wir protokollieren weder besuchte Webseiten noch DNS-Anfragen, Verbindungszeiten, Ihre echte IP-Adresse oder übertragene Datenmengen. Da die Server nur im RAM laufen, wäre eine dauerhafte Speicherung technisch auch gar nicht vorgesehen.'],
  ['Kann ich anonym bezahlen?', 'Ja. Neben Kreditkarte und Banküberweisung akzeptieren wir Monero, Bitcoin und Bargeld per Post. Zahlungen sind nur mit Ihrer Kontonummer verknüpft, nie mit Ihrer Person.'],
  ['Auf wie vielen Geräten kann ich Nullspur VPN nutzen?', 'Ein Konto reicht für bis zu fünf Geräte gleichzeitig: Windows, macOS, Linux, Android, iOS und Router mit WireGuard-Unterstützung.'],
  ['Gibt es ein Abo oder eine automatische Verlängerung?', 'Nein. Sie kaufen Zeit im Voraus, zum Beispiel einen Monat oder ein Jahr. Danach läuft der Zugang einfach aus. Es gibt keine automatische Abbuchung und keine Kündigungsfrist.'],
];

function faqJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}
function breadcrumb(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [['/', 'Startseite'], ...items].map(([p, name], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + p })),
  };
}
function productJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Nullspur VPN – RAM-only VPN',
    description: 'Anonymer RAM-only VPN-Dienst mit WireGuard, ohne Logs und ohne E-Mail-Adresse. Bezahlung auch mit Monero, Bitcoin oder Bargeld.',
    brand: { '@type': 'Brand', name: BRAND },
    offers: getPlans().map((p) => ({
      '@type': 'Offer',
      name: p.label,
      price: (p.price_cents / 100).toFixed(2),
      priceCurrency: 'EUR',
      availability: 'https://schema.org/InStock',
      url: SITE_URL + '/preise',
    })),
  };
}

function faqList(items) {
  return html`<div class="faq">${items.map(([q, a]) => html`<details><summary>${q}</summary><p>${a}</p></details>`)}</div>`;
}

function ctaBand() {
  return html`<section class="cta-band"><div class="container cta-inner">
    <div><h2>Bereit für ein VPN, das nichts über Sie weiß?</h2><p>Konto in fünf Sekunden erstellen. Ohne E-Mail und ohne persönliche Daten.</p></div>
    <a class="btn btn-primary btn-lg" href="/registrieren">Kontonummer erstellen</a>
  </div></section>`;
}

// --------------------------------------------------------------------------
function home(locals) {
  const from = euro(cheapestMonthly());
  const body = html`
<section class="hero">
  <div class="container hero-grid">
    <div class="hero-copy">
      <p class="eyebrow">RAM-only · No-Logs · WireGuard</p>
      <h1>Das RAM-only VPN ohne Logs.<br><span class="accent">Anonym ab ${from} im Monat.</span></h1>
      <p class="lead">Nullspur VPN schützt Ihre Privatsphäre mit Servern, die ausschließlich im Arbeitsspeicher laufen. Keine Festplatten, keine Protokolle, keine E-Mail-Adresse. Sie bekommen nur eine Kontonummer, und Ihre Spuren verschwinden bei jedem Neustart.</p>
      <div class="hero-actions">
        <a class="btn btn-primary btn-lg" href="/registrieren">Jetzt Konto erstellen</a>
        <a class="btn btn-outline btn-lg" href="/ram-only-vpn">Wie RAM-only funktioniert</a>
      </div>
      <ul class="hero-checks">
        <li>Keine E-Mail nötig</li><li>Bis zu 5 Geräte</li><li>Monero, Bitcoin & Bargeld</li>
      </ul>
    </div>
    <div class="hero-visual" aria-hidden="true">
      <div class="chip">
        <div class="chip-core"><span>RAM</span></div>
        <div class="chip-pulse"></div>
      </div>
      <div class="hero-card">
        <div class="status-dot"></div>
        <div><strong>Verbunden</strong><small>de-fra-wg-001 · WireGuard</small></div>
      </div>
      <div class="hero-card hero-card-2">
        <span class="mono">0 Byte</span><small>gespeicherte Nutzerdaten</small>
      </div>
    </div>
  </div>
</section>

<section class="trust-bar" aria-label="Kernversprechen">
  <div class="container trust-grid">
    <div>${icon('ram')}<span><strong>100 % RAM-only</strong>Server ohne Festplatte</span></div>
    <div>${icon('nolog')}<span><strong>Keine Logs</strong>keine Verbindungsdaten</span></div>
    <div>${icon('anon')}<span><strong>Anonymes Konto</strong>nur eine Kontonummer</span></div>
    <div>${icon('wg')}<span><strong>WireGuard</strong>schnell und modern</span></div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head">
      <h2>Privatsphäre, die man nicht versprechen muss, weil sie technisch erzwungen wird</h2>
      <p>Viele Anbieter werben mit „No-Logs“. Bei uns ist der Verzicht auf Daten Teil der Architektur: Was nie auf einer Festplatte landet, kann auch nicht herausgegeben, gestohlen oder verkauft werden.</p>
    </div>
    <div class="feature-grid">
      <article class="feature">${icon('ram')}<h3>Server nur im Arbeitsspeicher</h3><p>Jeder VPN-Server startet ein schreibgeschütztes System-Image direkt in den RAM. Ein Neustart setzt ihn vollständig zurück, und es bleibt nichts zurück.</p></article>
      <article class="feature">${icon('anon')}<h3>Konto ohne persönliche Daten</h3><p>Statt Benutzername und Passwort erhalten Sie eine zufällige 16-stellige Kontonummer. Wir speichern sie nur als kryptografischen Hash.</p></article>
      <article class="feature">${icon('coin')}<h3>Anonym bezahlen</h3><p>Zahlen Sie mit Monero, Bitcoin oder schicken Sie Bargeld im Umschlag. Kreditkarte und Überweisung sind natürlich auch möglich.</p></article>
      <article class="feature">${icon('wg')}<h3>WireGuard mit voller Geschwindigkeit</h3><p>Das moderne WireGuard-Protokoll ist schlank, geprüft und schnell. Ideal für Streaming, Downloads und Videocalls, auch auf dem Smartphone.</p></article>
      <article class="feature">${icon('dns')}<h3>Eigener DNS & Leak-Schutz</h3><p>DNS-Anfragen bleiben im verschlüsselten Tunnel und werden von unseren eigenen Resolvern beantwortet. Tracker- und Werbeblocker sind optional.</p></article>
      <article class="feature">${icon('devices')}<h3>Fünf Geräte, ein Preis</h3><p>Schützen Sie Laptop, Smartphone, Tablet und Router mit einem einzigen Konto, ohne Aufpreis und ohne Abo.</p></article>
    </div>
  </div>
</section>

<section class="section section-dark">
  <div class="container split">
    <div>
      <p class="eyebrow">Warum RAM-only?</p>
      <h2>Wenn der Strom weg ist, sind auch die Daten weg</h2>
      <p>Herkömmliche VPN-Server speichern Betriebssystem, Konfiguration und oft auch Protokolle auf Festplatten. Diese Daten bleiben erhalten, selbst wenn der Server abgeschaltet oder physisch beschlagnahmt wird.</p>
      <p>Ein <strong>RAM-only VPN</strong> funktioniert anders: Arbeitsspeicher ist flüchtig. Ohne Strom verliert er seinen Inhalt innerhalb von Sekunden. So entsteht ein VPN, bei dem selbst ein Zugriff auf die Hardware keine Rückschlüsse auf Nutzer zulässt.</p>
      <a class="btn btn-outline" href="/ram-only-vpn">Mehr über RAM-only-Server</a>
    </div>
    <div class="compare-card">
      <table class="compare">
        <caption class="sr-only">Vergleich RAM-only VPN und herkömmliches VPN</caption>
        <thead><tr><th scope="col"></th><th scope="col">Herkömmlich</th><th scope="col">Nullspur</th></tr></thead>
        <tbody>
          <tr><th scope="row">Datenträger</th><td>SSD / HDD</td><td class="yes">nur RAM</td></tr>
          <tr><th scope="row">Daten nach Neustart</th><td>bleiben</td><td class="yes">gelöscht</td></tr>
          <tr><th scope="row">Anmeldung</th><td>E-Mail + Passwort</td><td class="yes">Kontonummer</td></tr>
          <tr><th scope="row">Bezahlung</th><td>Karte, Abo</td><td class="yes">auch Bargeld & Monero</td></tr>
          <tr><th scope="row">Logs</th><td>„keine“</td><td class="yes">technisch unmöglich</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head"><h2>In drei Schritten anonym online</h2></div>
    <ol class="steps">
      <li><span class="step-n">1</span><h3>Kontonummer erstellen</h3><p>Ein Klick genügt, ohne E-Mail und ohne Passwort. Notieren Sie Ihre Nummer sicher.</p></li>
      <li><span class="step-n">2</span><h3>Zeit aufladen</h3><p>Wählen Sie einen Zeitraum und bezahlen Sie so, wie Sie möchten, auch anonym.</p></li>
      <li><span class="step-n">3</span><h3>Verbinden</h3><p>WireGuard-Konfiguration herunterladen, importieren, fertig. Funktioniert auf allen Geräten.</p></li>
    </ol>
  </div>
</section>

<section class="section section-alt">
  <div class="container">
    <div class="section-head"><h2>Ein fairer Preis. Ohne Abo-Falle.</h2><p>Sie kaufen Zeit im Voraus. Keine automatische Verlängerung, keine versteckten Kosten.</p></div>
    ${pricingCards()}
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="section-head"><h2>Häufige Fragen zum RAM-only VPN</h2></div>
    ${faqList(FAQ_HOME)}
    <p class="center"><a href="/hilfe">Alle Fragen und Antworten ansehen</a></p>
  </div>
</section>
${ctaBand()}`;
  return layout({
    title: 'RAM-only VPN ohne Logs – anonym & ohne E-Mail | Nullspur VPN',
    description: `Nullspur VPN: RAM-only Server, keine Logs, keine E-Mail. Anonym bezahlen mit Monero, Bitcoin oder Bargeld. WireGuard auf 5 Geräten ab ${from}/Monat.`,
    path: '/',
    body,
    bodyClass: 'home',
    jsonLd: [productJsonLd(), faqJsonLd(FAQ_HOME), {
      '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND, url: SITE_URL + '/', inLanguage: 'de-DE',
    }],
  }, locals);
}

function pricingCards() {
  const plans = getPlans();
  const base = plans[0] ? plans[0].price_cents / plans[0].months : 0;
  const best = plans.reduce((a, b) => (b.price_cents / b.months < a.price_cents / a.months ? b : a), plans[0]);
  return html`<div class="pricing-grid">${plans.map((p) => {
    const monthly = p.price_cents / p.months;
    const save = base ? Math.round((1 - monthly / base) * 100) : 0;
    return html`<article class="price-card${p === best && plans.length > 1 ? ' featured' : ''}">
      ${p === best && plans.length > 1 ? html`<span class="badge">Bester Preis</span>` : ''}
      <h3>${p.label}</h3>
      <p class="price"><span>${euro(monthly)}</span> / Monat</p>
      <p class="muted">${euro(p.price_cents)} einmalig${save > 0 ? html` · <strong class="save">${save} % gespart</strong>` : ''}</p>
      <ul class="checks"><li>Alle Server weltweit</li><li>5 Geräte gleichzeitig</li><li>Keine automatische Verlängerung</li></ul>
      <a class="btn ${p === best ? 'btn-primary' : 'btn-outline-dark'} btn-block" href="/registrieren?plan=${p.months}">Auswählen</a>
    </article>`;
  })}</div>`;
}

// --------------------------------------------------------------------------
function preise(locals) {
  const methods = [
    ['Monero (XMR)', 'Die anonymste Option. Keine Verbindung zwischen Zahlung und Person.'],
    ['Bitcoin (BTC)', 'Zahlung an eine Adresse. Wir empfehlen Coin-Control bzw. CoinJoin.'],
    ['Bargeld per Post', 'Euro, Franken, Dollar oder Kronen im Umschlag zusammen mit Ihrem Zahlungscode.'],
    ['Kreditkarte & Wallets', 'Visa, Mastercard, Apple Pay und Google Pay über einen sicheren Zahlungsdienstleister.'],
    ['Banküberweisung (SEPA)', 'Überweisen Sie mit Ihrem persönlichen Zahlungscode als Verwendungszweck.'],
  ];
  const faq = [
    ['Verlängert sich mein Zugang automatisch?', 'Nein. Nullspur VPN hat kein Abonnement. Wenn Ihre Zeit abläuft, endet der Zugang, bis Sie neue Zeit aufladen. Es wird nie automatisch abgebucht.'],
    ['Gibt es eine Geld-zurück-Garantie?', 'Ja. Bei Zahlungen mit Karte oder Überweisung erstatten wir innerhalb von 30 Tagen ohne Angabe von Gründen. Bei Bargeld und Kryptowährungen ist eine Erstattung aus Anonymitätsgründen nur eingeschränkt möglich.'],
    ['Kann ich Zeit für mehrere Monate auf einmal kaufen?', 'Ja. Jede Zahlung wird zu Ihrer verbleibenden Zeit addiert. Längere Zeiträume sind pro Monat günstiger.'],
  ];
  const body = html`
<section class="page-hero"><div class="container narrow center">
  <h1>VPN Preise: ein fairer Tarif, ohne Abo</h1>
  <p class="lead">Ein Konto für alle Server und bis zu fünf Geräte. Sie kaufen Zeit im Voraus und zahlen so anonym, wie Sie möchten.</p>
</div></section>
<section class="section section-alt"><div class="container">${pricingCards()}</div></section>
<section class="section"><div class="container">
  <div class="section-head"><h2>Zahlungsmethoden für ein anonymes VPN</h2><p>Je weniger wir über Sie wissen, desto besser. Wählen Sie die Methode, die zu Ihrem Bedürfnis nach Privatsphäre passt.</p></div>
  <div class="method-grid">${methods.map(([t, d]) => html`<div class="method">${icon('coin')}<h3>${t}</h3><p>${d}</p></div>`)}</div>
  <p class="center"><a href="/anonym-bezahlen">So bezahlen Sie Ihr VPN anonym</a></p>
</div></section>
<section class="section section-alt"><div class="container narrow"><div class="section-head"><h2>Fragen zu Preisen und Zahlung</h2></div>${faqList(faq)}</div></section>
${ctaBand()}`;
  return layout({
    title: 'VPN Preise ohne Abo – anonym bezahlen | Nullspur VPN',
    description: `Nullspur VPN ab ${euro(cheapestMonthly())} pro Monat: kein Abo, keine automatische Verlängerung, 5 Geräte. Bezahlen mit Monero, Bitcoin, Bargeld, Karte oder SEPA.`,
    path: '/preise',
    body,
    jsonLd: [productJsonLd(), faqJsonLd(faq), breadcrumb([['/preise', 'Preise']])],
  }, locals);
}

// --------------------------------------------------------------------------
function serverPage(locals, servers) {
  const byCountry = {};
  for (const s of servers) (byCountry[s.country] ||= []).push(s);
  const countries = Object.keys(byCountry).sort((a, b) => a.localeCompare(b, 'de'));
  const cities = new Set(servers.map((s) => s.city)).size;
  const body = html`
<section class="page-hero"><div class="container narrow center">
  <h1>VPN Server & Standorte: alle RAM-only</h1>
  <p class="lead">${servers.length} WireGuard-Server in ${cities} Städten und ${countries.length} Ländern. Jeder einzelne läuft ausschließlich im Arbeitsspeicher.</p>
</div></section>
<section class="section"><div class="container">
  <div class="server-tools">
    <label class="sr-only" for="server-filter">Server filtern</label>
    <input id="server-filter" type="search" placeholder="Land, Stadt oder Server suchen …" autocomplete="off">
  </div>
  <div class="table-wrap">
  <table class="server-table" id="server-table">
    <thead><tr><th scope="col">Land</th><th scope="col">Stadt</th><th scope="col">Server</th><th scope="col">Anbindung</th><th scope="col">Hardware</th><th scope="col">Status</th></tr></thead>
    <tbody>
      ${countries.map((c) => byCountry[c].map((s) => html`<tr>
        <td><span class="flag">${s.country_code.toUpperCase()}</span> ${s.country}</td>
        <td>${s.city}</td><td class="mono">${s.hostname}</td><td>${s.bandwidth_gbps} Gbit/s</td>
        <td>${s.owned ? 'Eigene' : 'Gemietet'}</td>
        <td><span class="pill pill-ok">RAM-only · online</span></td>
      </tr>`))}
    </tbody>
  </table>
  </div>
  <p class="muted small">Die Liste wird automatisch aktualisiert. Öffentliche Schlüssel und Endpunkte finden Sie nach dem Anmelden in Ihrem Konto bei der Konfiguration.</p>
</div></section>
<section class="section section-alt"><div class="container split">
  <div><h2>Wie wir unsere VPN-Server betreiben</h2>
  <p>Unsere Server booten über das Netzwerk ein signiertes, schreibgeschütztes Image in den Arbeitsspeicher. Es gibt keinen Datenträger, auf den Logs, Schlüssel oder Konfigurationen geschrieben werden könnten. Jeder Server wird regelmäßig neu gestartet und befindet sich danach wieder im Ausgangszustand.</p></div>
  <div><h2>Eigene Hardware statt Cloud</h2><p>Wo immer möglich, betreiben wir eigene Hardware in Rechenzentren mit physischer Zugangskontrolle. So vermeiden wir virtuelle Maschinen, deren Arbeitsspeicher der Hoster einsehen könnte. In der Liste sehen Sie für jeden Server, ob die Hardware uns gehört oder gemietet ist.</p></div>
</div></section>
${ctaBand()}`;
  return layout({
    title: `VPN Server Standorte – ${servers.length} RAM-only Server | Nullspur VPN`,
    description: `Alle Nullspur VPN Server: ${servers.length} RAM-only WireGuard-Server in ${countries.length} Ländern, darunter Deutschland, Schweiz und Niederlande. Ohne Festplatten, ohne Logs.`,
    path: '/server',
    body,
    scripts: ['/js/servers.js'],
    jsonLd: [breadcrumb([['/server', 'Server']])],
  }, locals);
}

// --------------------------------------------------------------------------
function ramOnly(locals) {
  const faq = [
    ['Ist ein RAM-only VPN sicherer als ein normales VPN?', 'Ja, in einem entscheidenden Punkt: Auf einem RAM-only-Server können keine Daten dauerhaft gespeichert werden. Selbst wenn jemand physischen Zugriff auf die Hardware erhält, findet er nach einem Neustart keine Logs, Konfigurationen oder Schlüssel.'],
    ['Wie schnell werden die Daten im RAM gelöscht?', 'Arbeitsspeicher verliert seinen Inhalt wenige Sekunden nach dem Abschalten der Stromversorgung. Bei einem Neustart wird das System außerdem komplett aus einem sauberen Image neu geladen.'],
    ['Macht RAM-only das VPN langsamer?', 'Nein, eher im Gegenteil. Arbeitsspeicher ist um ein Vielfaches schneller als jede SSD. Auf die Geschwindigkeit Ihrer Verbindung hat das keinen negativen Einfluss.'],
  ];
  const body = html`
<article>
<section class="page-hero"><div class="container narrow">
  <p class="eyebrow">Ratgeber</p>
  <h1>Was ist ein RAM-only VPN? Einfach erklärt</h1>
  <p class="lead">Ein RAM-only VPN betreibt seine Server ausschließlich im flüchtigen Arbeitsspeicher, ohne Festplatte und ohne SSD. Hier erfahren Sie, warum das für Ihre Privatsphäre den entscheidenden Unterschied macht.</p>
</div></section>
<section class="section prose"><div class="container narrow">
  <nav class="toc" aria-label="Inhaltsverzeichnis"><strong>Inhalt</strong><ol>
    <li><a href="#definition">Definition: RAM-only-Server</a></li>
    <li><a href="#unterschied">Unterschied zu herkömmlichen VPN-Servern</a></li>
    <li><a href="#vorteile">Vorteile für Ihre Privatsphäre</a></li>
    <li><a href="#grenzen">Was RAM-only nicht leistet</a></li>
    <li><a href="#nullspur">So setzt Nullspur VPN RAM-only um</a></li>
    <li><a href="#faq">Häufige Fragen</a></li>
  </ol></nav>

  <h2 id="definition">Definition: Was ist ein RAM-only-Server?</h2>
  <p>Ein <strong>RAM-only-Server</strong> (auch „diskless server“) ist ein Computer, der ohne eingebauten Datenträger arbeitet. Das Betriebssystem wird beim Start aus einem schreibgeschützten Image vollständig in den Arbeitsspeicher (Random Access Memory) geladen und läuft dort. Alles, was der Server während des Betriebs verarbeitet, existiert nur im RAM.</p>
  <p>Arbeitsspeicher ist <em>flüchtig</em>: Sobald die Stromversorgung unterbrochen wird, verliert er seinen Inhalt. Damit ist ein RAM-only-Server per Definition nicht in der Lage, Informationen über einen Neustart hinaus aufzubewahren.</p>

  <h2 id="unterschied">Der Unterschied zu herkömmlichen VPN-Servern</h2>
  <p>Klassische VPN-Server speichern Betriebssystem, Software, Zertifikate und häufig auch Systemprotokolle auf einer Festplatte oder SSD. Selbst wenn ein Anbieter verspricht, keine Logs zu führen, liegen dort technisch gesehen Daten, die bei einer Beschlagnahmung, einem Einbruch oder einem Fehler in der Konfiguration ausgelesen werden könnten.</p>
  <p>Bei einem <strong>RAM-only VPN</strong> fällt diese Angriffsfläche weg. Es gibt schlicht keinen Ort, an dem Daten dauerhaft landen könnten.</p>

  <h2 id="vorteile">Die Vorteile eines RAM-only VPN für Ihre Privatsphäre</h2>
  <ul>
    <li><strong>Keine dauerhaften Logs:</strong> Selbst versehentlich erzeugte Protokolle sind nach dem nächsten Neustart verschwunden.</li>
    <li><strong>Schutz bei Beschlagnahmung:</strong> Wird ein Server vom Strom getrennt, ist sein Inhalt verloren.</li>
    <li><strong>Immer ein sauberer Zustand:</strong> Jeder Start lädt dasselbe geprüfte Image. Manipulationen überleben keinen Neustart.</li>
    <li><strong>Einheitliche Server:</strong> Alle Server laufen mit identischer, nachvollziehbarer Software.</li>
  </ul>

  <h2 id="grenzen">Was ein RAM-only VPN nicht leisten kann</h2>
  <p>Ehrlichkeit gehört zur Privatsphäre: Ein RAM-only VPN verhindert nicht, dass Webseiten Sie über Cookies, Browser-Fingerprinting oder Ihre Anmeldungen wiedererkennen. Es schützt auch nicht vor Schadsoftware auf Ihrem eigenen Gerät. Kombinieren Sie das VPN daher mit einem datenschutzfreundlichen Browser und gesunder Vorsicht.</p>

  <h2 id="nullspur">So setzt Nullspur VPN RAM-only um</h2>
  <p>Alle unsere WireGuard-Server starten über das Netzwerk ein signiertes System-Image direkt in den Arbeitsspeicher. Es sind keine Festplatten verbaut. Ergänzt wird das durch ein <a href="/no-logs-vpn">striktes No-Logs-Prinzip</a>, ein <a href="/registrieren">anonymes Kontomodell ohne E-Mail</a> und die Möglichkeit, <a href="/anonym-bezahlen">vollständig anonym zu bezahlen</a>.</p>

  <h2 id="faq">Häufige Fragen zu RAM-only VPNs</h2>
  ${faqList(faq)}
</div></section>
</article>
${ctaBand()}`;
  return layout({
    title: 'Was ist ein RAM-only VPN? Vorteile einfach erklärt | Nullspur',
    description: 'RAM-only VPN einfach erklärt: Server ohne Festplatte, die keine Daten dauerhaft speichern können. Vorteile, Grenzen und der Unterschied zu No-Logs.',
    path: '/ram-only-vpn',
    body,
    jsonLd: [faqJsonLd(faq), breadcrumb([['/ram-only-vpn', 'Was ist ein RAM-only VPN?']]), {
      '@context': 'https://schema.org', '@type': 'Article', headline: 'Was ist ein RAM-only VPN? Einfach erklärt',
      inLanguage: 'de-DE', author: { '@type': 'Organization', name: BRAND }, publisher: { '@type': 'Organization', name: BRAND },
      mainEntityOfPage: SITE_URL + '/ram-only-vpn', datePublished: '2026-12-01', dateModified: '2026-12-07',
    }],
  }, locals);
}

// --------------------------------------------------------------------------
function noLogs(locals) {
  const rows = [
    ['Besuchte Webseiten und Inhalte', false], ['DNS-Anfragen', false], ['Ihre echte IP-Adresse', false],
    ['Zeitpunkt und Dauer von Verbindungen', false], ['Übertragene Datenmenge', false], ['Name, E-Mail, Telefonnummer', false],
    ['Kontonummer (nur als Hash)', true], ['Verbleibende Zeit Ihres Kontos', true], ['Öffentliche WireGuard-Schlüssel Ihrer Geräte', true],
  ];
  const faq = [
    ['Was bedeutet No-Logs bei einem VPN?', 'Ein No-Logs VPN zeichnet nicht auf, was Sie im Internet tun: keine besuchten Webseiten, keine DNS-Anfragen, keine Verbindungszeiten und keine IP-Adressen. Damit gibt es keine Daten, die später ausgewertet, gestohlen oder herausgegeben werden könnten.'],
    ['Kann ein VPN-Anbieter beweisen, dass er keine Logs speichert?', 'Ein vollständiger Beweis ist schwierig. Starke Indizien sind eine Architektur, die Speicherung technisch verhindert (wie RAM-only-Server), ein Kontomodell ohne persönliche Daten, anonyme Zahlungsmöglichkeiten und unabhängige Prüfungen der Infrastruktur.'],
    ['Speichert Nullspur VPN meine IP-Adresse?', 'Nein. Ihre echte IP-Adresse wird weder auf den VPN-Servern noch auf unserer Webseite protokolliert. Der Webserver schreibt keine Zugriffsprotokolle mit IP-Adressen.'],
  ];
  const body = html`
<section class="page-hero"><div class="container narrow">
  <h1>No-Logs VPN: Was wir speichern und was nicht</h1>
  <p class="lead">„Keine Logs“ ist bei uns kein Werbeversprechen, sondern eine Liste. Hier steht genau, welche Daten für den Betrieb nötig sind und welche wir niemals erfassen.</p>
</div></section>
<section class="section prose"><div class="container narrow">
  <h2>Was ist ein No-Logs VPN?</h2>
  <p>Ein <strong>No-Logs VPN</strong> ist ein VPN-Dienst, der keine Protokolle über die Aktivitäten seiner Nutzer führt. Weder die besuchten Webseiten noch der Zeitpunkt einer Verbindung oder die ursprüngliche IP-Adresse werden gespeichert. Das ist der wichtigste Unterschied zwischen einem VPN, das Ihre Privatsphäre schützt, und einem, das Ihre Daten nur an einer anderen Stelle sammelt.</p>
  <p>Die folgende Tabelle zeigt vollständig, welche Daten bei Nullspur VPN anfallen:</p>
  <div class="table-wrap"><table class="data-table">
    <thead><tr><th scope="col">Datenart</th><th scope="col">Gespeichert?</th></tr></thead>
    <tbody>${rows.map(([t, y]) => html`<tr><td>${t}</td><td>${y ? html`<span class="pill pill-warn">Ja, technisch nötig</span>` : html`<span class="pill pill-ok">Niemals</span>`}</td></tr>`)}</tbody>
  </table></div>
  <h2>Warum wir überhaupt etwas speichern</h2>
  <p>Damit Sie sich verbinden können, müssen wir wissen, ob Ihr Konto bezahlt ist und welche WireGuard-Schlüssel zu Ihren Geräten gehören. Diese Daten liegen in unserer Kontodatenbank, getrennt von den VPN-Servern. Die VPN-Server selbst erhalten nur eine Liste gültiger öffentlicher Schlüssel und laufen <a href="/ram-only-vpn">ausschließlich im Arbeitsspeicher</a>.</p>
  <h2>Zahlungsdaten</h2>
  <p>Zahlungen verknüpfen wir ausschließlich mit Ihrer Kontonummer. Bei Kartenzahlungen verarbeitet unser Zahlungsdienstleister die Kartendaten; wir erhalten nur die Bestätigung. Bei Bargeld werden Umschläge nach Gutschrift vernichtet. Für maximale Anonymität empfehlen wir <a href="/anonym-bezahlen">Monero oder Bargeld</a>.</p>
  <h2>Wie RAM-only das No-Logs-Prinzip absichert</h2>
  <p>Ein Versprechen ist nur so gut wie die Technik dahinter. Weil unsere VPN-Server keine Festplatten besitzen, können dort auch keine Protokolle dauerhaft entstehen, nicht einmal versehentlich durch eine falsche Konfiguration. Jeder Neustart lädt ein sauberes System-Image und löscht den gesamten Arbeitsspeicher.</p>
  <h2>Behördenanfragen</h2>
  <p>Da wir keine Verbindungsdaten erheben, können wir auch keine herausgeben. Auf Anfragen zu einer IP-Adresse und einem Zeitpunkt können wir technisch keine Person zuordnen.</p>
  <h2>Woran Sie ein echtes No-Logs VPN erkennen</h2>
  <ul>
    <li><strong>Technische Absicherung:</strong> RAM-only-Server verhindern dauerhafte Speicherung, statt sie nur zu verbieten.</li>
    <li><strong>Keine Pflichtangaben:</strong> Wer eine E-Mail-Adresse oder Telefonnummer verlangt, kann Aktivitäten einer Person zuordnen.</li>
    <li><strong>Anonyme Zahlung:</strong> Monero oder Bargeld verhindern die Verbindung zwischen Zahlung und Identität.</li>
    <li><strong>Transparenz:</strong> Eine vollständige Liste aller gespeicherten Daten, wie die Tabelle oben.</li>
    <li><strong>Offene Software:</strong> Das WireGuard-Protokoll und seine Apps sind quelloffen und öffentlich geprüft.</li>
    <li><strong>Unabhängige Prüfungen:</strong> Fragen Sie jeden Anbieter nach externen Audits seiner Infrastruktur, auch uns.</li>
  </ul>
  <h2>Häufige Fragen zum No-Logs VPN</h2>
  ${faqList(faq)}
</div></section>
${ctaBand()}`;
  return layout({
    title: 'No-Logs VPN – was wir wirklich (nicht) speichern | Nullspur',
    description: 'Transparente No-Logs-Richtlinie: Nullspur VPN speichert keine IP-Adressen, DNS-Anfragen, Verbindungszeiten oder Datenmengen. Die vollständige Liste.',
    path: '/no-logs-vpn',
    body,
    jsonLd: [faqJsonLd(faq), breadcrumb([['/no-logs-vpn', 'No-Logs-Richtlinie']])],
  }, locals);
}

// --------------------------------------------------------------------------
function anonymPay(locals) {
  const faqPay = [
    ['Welche Zahlungsmethode ist für ein VPN am anonymsten?', 'Monero und Bargeld per Post. Bei beiden erfahren wir weder Ihren Namen noch Ihre Bankverbindung. Die Zahlung ist nur über einen kurzen Zahlungscode mit Ihrer zufälligen Kontonummer verknüpft.'],
    ['Was passiert, wenn mein Bargeld-Umschlag verloren geht?', 'Ohne Absender können wir Sie nicht kontaktieren. Versenden Sie daher nur Beträge, deren Verlust Sie verschmerzen können, und notieren Sie sich Ihren Zahlungscode. Melden Sie sich beim Support, wenn nach zwei Wochen keine Gutschrift erfolgt ist.'],
    ['Kann ich mit anderen Kryptowährungen bezahlen?', 'Derzeit akzeptieren wir Monero und Bitcoin. Weitere Kryptowährungen prüfen wir laufend.'],
  ];
  const body = html`
<section class="page-hero"><div class="container narrow">
  <h1>VPN anonym bezahlen: mit Monero, Bitcoin oder Bargeld</h1>
  <p class="lead">Ein anonymes VPN nützt wenig, wenn die Zahlung Ihren Namen trägt. Bei Nullspur VPN entscheiden Sie selbst, wie viel Sie preisgeben, im Idealfall gar nichts.</p>
</div></section>
<section class="section prose"><div class="container narrow">
  <h2>Warum die Zahlungsmethode über Ihre Anonymität entscheidet</h2>
  <p>Selbst wenn ein VPN keine Verbindungsdaten speichert, verrät eine Kreditkartenzahlung, <em>wer</em> den Dienst nutzt. Deshalb verknüpfen wir jede Zahlung nur mit Ihrer zufälligen Kontonummer und bieten Zahlungswege an, bei denen wir Ihre Identität gar nicht erst erfahren.</p>
  <div class="table-wrap"><table class="data-table">
    <caption class="sr-only">Vergleich der Zahlungsmethoden</caption>
    <thead><tr><th scope="col">Methode</th><th scope="col">Anonymität</th><th scope="col">Gutschrift</th></tr></thead>
    <tbody>
      <tr><td>Monero (XMR)</td><td><span class="pill pill-ok">Sehr hoch</span></td><td>nach ca. 20 Minuten bis wenigen Stunden</td></tr>
      <tr><td>Bargeld per Post</td><td><span class="pill pill-ok">Sehr hoch</span></td><td>nach Posteingang, meist 2–5 Tage</td></tr>
      <tr><td>Bitcoin (BTC)</td><td><span class="pill pill-warn">Mittel</span></td><td>nach Bestätigung, meist unter 1 Stunde</td></tr>
      <tr><td>Kreditkarte / Wallets</td><td><span class="pill pill-muted">Gering</span></td><td>sofort</td></tr>
      <tr><td>Banküberweisung</td><td><span class="pill pill-muted">Gering</span></td><td>1–2 Werktage</td></tr>
    </tbody>
  </table></div>
  <h2>1. Mit Monero (XMR) bezahlen: die beste Wahl für Anonymität</h2>
  <p>Monero verschleiert Absender, Empfänger und Betrag standardmäßig. So funktioniert es:</p>
  <ol>
    <li><a href="/registrieren">Erstellen Sie eine Kontonummer</a> und wählen Sie unter „Zeit aufladen“ die Methode Monero.</li>
    <li>Sie sehen unsere Zahlungsadresse, den Betrag und Ihren persönlichen Zahlungscode.</li>
    <li>Senden Sie den Gegenwert aus Ihrer Wallet und tragen Sie die Transaktions-ID ein.</li>
    <li>Nach der Bestätigung im Netzwerk wird die Zeit Ihrem Konto gutgeschrieben.</li>
  </ol>
  <h2>2. Mit Bargeld per Post bezahlen</h2>
  <p>Erstellen Sie in Ihrem Konto eine Bargeldzahlung. Sie erhalten einen kurzen Zahlungscode. Legen Sie das Geld zusammen mit einem Zettel mit diesem Code in einen Umschlag und senden Sie ihn an unsere Postadresse. Schreiben Sie keinen Absender und nicht Ihre Kontonummer darauf. Wir akzeptieren Euro, Schweizer Franken, US-Dollar, Pfund und schwedische Kronen. Umschläge werden nach der Gutschrift vernichtet.</p>
  <h2>3. Mit Bitcoin (BTC) bezahlen</h2>
  <p>Bitcoin ist pseudonym, nicht anonym: Alle Transaktionen sind öffentlich einsehbar. Wenn Sie Bitcoin nutzen, verwenden Sie idealerweise Coins, die nicht mit einer Börse und Ihrer Identität verknüpft sind, und eine Wallet mit Coin-Control.</p>
  <h2>4. Kreditkarte und Überweisung</h2>
  <p>Bequem, aber nicht anonym: Bank und Zahlungsdienstleister kennen Ihren Namen. Wir selbst speichern trotzdem nur die Verknüpfung zwischen Zahlung und Kontonummer, nicht Ihre Bankdaten. Ihr Surfverhalten bleibt durch das <a href="/no-logs-vpn">No-Logs-Prinzip</a> auch in diesem Fall geschützt.</p>
  <h2>Häufige Fragen zur anonymen Zahlung</h2>
  ${faqList(faqPay)}
  <p><a class="btn btn-primary" href="/registrieren">Konto erstellen und anonym bezahlen</a></p>
</div></section>`;
  return layout({
    title: 'VPN anonym bezahlen mit Monero, Bitcoin & Bargeld | Nullspur',
    description: 'VPN anonym bezahlen: Anleitung für Monero, Bargeld per Post und Bitcoin. Nullspur VPN verknüpft Zahlungen nur mit einer Kontonummer, nie mit Ihrer Person.',
    path: '/anonym-bezahlen',
    body,
    jsonLd: [faqJsonLd(faqPay), breadcrumb([['/anonym-bezahlen', 'Anonym bezahlen']])],
  }, locals);
}

// --------------------------------------------------------------------------
function download(locals) {
  const platforms = [
    ['Windows', 'Offizielle WireGuard-App für Windows 10 und 11 installieren, Konfigurationsdatei importieren, „Aktivieren“ klicken.', 'https://www.wireguard.com/install/'],
    ['macOS', 'WireGuard aus dem Mac App Store laden, über „Tunnel aus Datei importieren“ die Konfiguration hinzufügen.', 'https://www.wireguard.com/install/'],
    ['Linux', 'Paket wireguard-tools installieren, Datei nach /etc/wireguard/ kopieren und mit wg-quick up starten.', 'https://www.wireguard.com/install/'],
    ['Android', 'WireGuard aus Google Play oder F-Droid installieren und die Konfigurationsdatei aus Ihrem Konto importieren.', 'https://www.wireguard.com/install/'],
    ['iPhone & iPad', 'WireGuard aus dem App Store laden und die Konfigurationsdatei über „Aus Datei erstellen“ importieren.', 'https://www.wireguard.com/install/'],
    ['Router', 'Viele Router mit OpenWrt, pfSense oder OPNsense unterstützen WireGuard nativ. So schützen Sie Ihr ganzes Heimnetz.', 'https://www.wireguard.com/install/'],
  ];
  const body = html`
<section class="page-hero"><div class="container narrow center">
  <h1>VPN herunterladen & einrichten mit WireGuard</h1>
  <p class="lead">Nullspur VPN funktioniert mit der offiziellen, quelloffenen WireGuard-App, ohne proprietäre Software und ohne Tracking. Die Einrichtung dauert unter zwei Minuten.</p>
</div></section>
<section class="section"><div class="container">
  <div class="feature-grid">${platforms.map(([n, d, u]) => html`<article class="feature">${icon('devices')}<h2 class="h3">${n}</h2><p>${d}</p><a href="${u}" rel="noopener" target="_blank">WireGuard für ${n} herunterladen</a></article>`)}</div>
</div></section>
<section class="section section-alt prose"><div class="container narrow">
  <h2>So erhalten Sie Ihre Konfiguration</h2>
  <ol>
    <li><a href="/registrieren">Erstellen Sie eine Kontonummer</a> und laden Sie Zeit auf.</li>
    <li>Öffnen Sie in Ihrem Konto den Bereich <strong>Geräte</strong> und wählen Sie einen Serverstandort.</li>
    <li>Ihr Browser erzeugt ein neues Schlüsselpaar. Der private Schlüssel verlässt Ihr Gerät nie.</li>
    <li>Laden Sie die .conf-Datei herunter und importieren Sie sie in die WireGuard-App.</li>
  </ol>
  <h2>Warum WireGuard?</h2>
  <p>WireGuard ist das modernste VPN-Protokoll: Es besteht aus nur wenigen tausend Zeilen Code, ist dadurch gut überprüfbar und deutlich schneller als ältere Protokolle wie OpenVPN oder IPsec. Verbindungen werden in Millisekunden aufgebaut und bleiben auch beim Wechsel zwischen WLAN und Mobilfunk stabil.</p>
  <h2>Kill-Switch aktivieren</h2>
  <p>Ein Kill-Switch verhindert, dass Daten unverschlüsselt fließen, falls der Tunnel kurz abbricht. Unter Windows aktivieren Sie in der WireGuard-App beim Bearbeiten des Tunnels die Option zum Blockieren von Datenverkehr außerhalb des Tunnels (Kill-Switch). Unter Android nutzen Sie „Durchgehend aktives VPN“ und „Verbindungen ohne VPN blockieren“ in den Systemeinstellungen, unter iOS und macOS die Option „On-Demand“.</p>
  <h2>Verbindungsprobleme lösen</h2>
  <ul>
    <li><strong>Keine Verbindung:</strong> Prüfen Sie, ob Ihr Konto noch Guthaben hat, und wählen Sie testweise einen anderen Server.</li>
    <li><strong>Öffentliches WLAN blockiert:</strong> Manche Netzwerke sperren UDP-Verbindungen. Versuchen Sie ein anderes Netzwerk oder mobile Daten.</li>
    <li><strong>Webseiten laden nicht:</strong> Kontrollieren Sie, ob in der Konfiguration der DNS-Eintrag 10.64.0.1 vorhanden ist.</li>
  </ul>
</div></section>
${ctaBand()}`;
  return layout({
    title: 'VPN Download für Windows, Mac, Android & iOS | Nullspur VPN',
    description: 'Nullspur VPN einrichten in 2 Minuten: WireGuard-App für Windows, macOS, Linux, Android, iPhone und Router herunterladen und Konfiguration importieren.',
    path: '/download',
    body,
    jsonLd: [breadcrumb([['/download', 'Download']])],
  }, locals);
}

// --------------------------------------------------------------------------
const FAQ_ALL = [
  ...FAQ_HOME,
  ['Was passiert, wenn ich meine Kontonummer verliere?', 'Da wir keine E-Mail-Adresse oder andere Daten von Ihnen haben, können wir eine verlorene Kontonummer nicht wiederherstellen. Bewahren Sie sie deshalb sicher auf, zum Beispiel in einem Passwort-Manager.'],
  ['Ist die Nutzung eines VPN in Deutschland legal?', 'Ja. Die Nutzung eines VPN ist in Deutschland, Österreich und der Schweiz vollkommen legal. Illegale Handlungen bleiben natürlich auch mit VPN illegal.'],
  ['Funktioniert Nullspur VPN mit Streaming-Diensten?', 'Unsere Server sind auf Datenschutz ausgelegt, nicht auf das Umgehen von Geosperren. Viele Dienste funktionieren, wir können es aber nicht garantieren.'],
  ['Erlaubt Nullspur VPN Torrenting und P2P?', 'Ja, P2P-Verkehr ist auf allen Servern erlaubt. Bitte beachten Sie das Urheberrecht.'],
  ['Welche Verschlüsselung nutzt WireGuard?', 'WireGuard verwendet moderne Kryptografie: Curve25519 für den Schlüsselaustausch, ChaCha20-Poly1305 für die Verschlüsselung und BLAKE2s für Hashes.'],
  ['Gibt es einen Kill-Switch?', 'Ja. Die WireGuard-Apps für Windows, macOS, Android und iOS bieten eine Option, die jeglichen Datenverkehr außerhalb des Tunnels blockiert („Kill-Switch“ bzw. „Immer aktiv“).'],
  ['Wie erreiche ich den Support?', `Schreiben Sie uns an ${getSetting('contact_email')}. Geben Sie dabei niemals Ihre vollständige Kontonummer an; die letzten vier Ziffern genügen.`],
];
function hilfe(locals) {
  const body = html`
<section class="page-hero"><div class="container narrow center">
  <h1>Hilfe & FAQ zu Nullspur VPN</h1>
  <p class="lead">Antworten auf die häufigsten Fragen zu RAM-only, Anonymität, Bezahlung und Einrichtung.</p>
</div></section>
<section class="section"><div class="container narrow">${faqList(FAQ_ALL)}</div></section>
${ctaBand()}`;
  return layout({
    title: 'Hilfe & FAQ – Fragen zum anonymen VPN | Nullspur VPN',
    description: 'Antworten zu Nullspur VPN: RAM-only Server, Kontonummer statt E-Mail, anonyme Zahlung, WireGuard, Kill-Switch, Torrenting und Legalität von VPNs in Deutschland.',
    path: '/hilfe',
    body,
    jsonLd: [faqJsonLd(FAQ_ALL), breadcrumb([['/hilfe', 'Hilfe & FAQ']])],
  }, locals);
}

// --------------------------------------------------------------------------
function legalPage(locals, { path, title, h1, content }) {
  return layout({
    title: `${title} | Nullspur VPN`,
    description: `${title} von Nullspur VPN.`,
    path,
    body: html`<section class="page-hero"><div class="container narrow"><h1>${h1}</h1></div></section>
<section class="section prose"><div class="container narrow">${content}</div></section>`,
  }, locals);
}
function impressum(locals) {
  const addr = getSetting('company_address').split('\n');
  return legalPage(locals, {
    path: '/impressum', title: 'Impressum', h1: 'Impressum',
    content: html`<p class="notice">Hinweis: Bitte ersetzen Sie diese Angaben im Admin-Panel unter „Einstellungen“ durch Ihre echten Unternehmensdaten. Prüfen Sie das Impressum rechtlich (§ 5 DDG).</p>
    <h2>Angaben gemäß § 5 DDG</h2>
    <p>${getSetting('company_name')}<br>${addr.map((l) => html`${l}<br>`)}</p>
    <h2>Kontakt</h2><p>E-Mail: ${getSetting('contact_email')}</p>
    <h2>Verbraucherstreitbeilegung</h2><p>Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>`,
  });
}
function datenschutz(locals) {
  return legalPage(locals, {
    path: '/datenschutz', title: 'Datenschutzerklärung', h1: 'Datenschutzerklärung',
    content: html`<p class="notice">Vorlage: Bitte lassen Sie diese Datenschutzerklärung vor dem Livegang rechtlich prüfen.</p>
    <h2>1. Verantwortlicher</h2><p>${getSetting('company_name')}, ${getSetting('company_address').replace(/\n/g, ', ')}, ${getSetting('contact_email')}</p>
    <h2>2. Grundsatz der Datensparsamkeit</h2><p>Wir erheben so wenige Daten wie technisch möglich. Für die Nutzung unseres Dienstes benötigen Sie weder Namen noch E-Mail-Adresse.</p>
    <h2>3. Kontodaten</h2><p>Wir speichern einen kryptografischen Hash Ihrer Kontonummer, deren letzte vier Ziffern, das Erstellungsdatum, das Ablaufdatum Ihres Guthabens sowie die öffentlichen WireGuard-Schlüssel Ihrer Geräte. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Vertragserfüllung).</p>
    <h2>4. Zahlungsdaten</h2><p>Zu jeder Zahlung speichern wir Betrag, Methode, Zeitpunkt, Zahlungscode und die Verknüpfung mit Ihrem Konto. Bei Kartenzahlung verarbeitet unser Zahlungsdienstleister (Stripe Payments Europe Ltd.) Ihre Zahlungsdaten in eigener Verantwortung. Gesetzliche Aufbewahrungspflichten (§ 147 AO, § 257 HGB) bleiben unberührt.</p>
    <h2>5. VPN-Verbindungen</h2><p>Wir protokollieren keine Verbindungsdaten, IP-Adressen, besuchten Webseiten, DNS-Anfragen oder Datenmengen. Die VPN-Server laufen ausschließlich im Arbeitsspeicher.</p>
    <h2>6. Webseite</h2><p>Unser Webserver speichert keine IP-Adressen in Zugriffsprotokollen. Wir verwenden keine Analyse- oder Tracking-Werkzeuge und binden keine Inhalte Dritter ein. Es wird ausschließlich ein technisch notwendiges Sitzungs-Cookie gesetzt (§ 25 Abs. 2 TDDDG).</p>
    <h2>7. Ihre Rechte</h2><p>Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch sowie das Recht auf Beschwerde bei einer Aufsichtsbehörde. Ihr Konto können Sie jederzeit selbst in den Kontoeinstellungen löschen.</p>`,
  });
}
function agb(locals) {
  return legalPage(locals, {
    path: '/agb', title: 'AGB & Widerrufsbelehrung', h1: 'Allgemeine Geschäftsbedingungen',
    content: html`<p class="notice">Vorlage: Bitte lassen Sie die AGB vor dem Livegang rechtlich prüfen.</p>
    <h2>§ 1 Leistung</h2><p>Nullspur VPN stellt Zugang zu einem VPN-Netzwerk für den gebuchten Zeitraum bereit. Es besteht kein Abonnement; der Zugang endet automatisch mit Ablauf des Guthabens.</p>
    <h2>§ 2 Konto</h2><p>Der Zugang erfolgt ausschließlich über eine zufällig erzeugte Kontonummer. Der Kunde ist für deren sichere Aufbewahrung verantwortlich. Eine Wiederherstellung verlorener Kontonummern ist nicht möglich.</p>
    <h2>§ 3 Zulässige Nutzung</h2><p>Die Nutzung für rechtswidrige Zwecke, insbesondere Angriffe auf Dritte, Versand von Spam oder die Verbreitung illegaler Inhalte, ist untersagt. Bei Missbrauch können Konten gesperrt werden.</p>
    <h2>§ 4 Preise und Zahlung</h2><p>Es gelten die auf der Preisseite angegebenen Preise inklusive gesetzlicher Umsatzsteuer. Die Zeit wird nach Zahlungseingang gutgeschrieben.</p>
    <h2>§ 5 Widerrufsrecht</h2><p>Verbraucher haben ein vierzehntägiges Widerrufsrecht. Das Widerrufsrecht erlischt vorzeitig, wenn wir mit der Ausführung der Dienstleistung mit Ihrer ausdrücklichen Zustimmung begonnen haben. Unabhängig davon gewähren wir bei Zahlungen per Karte oder Überweisung eine freiwillige 30-Tage-Geld-zurück-Garantie.</p>`,
  });
}

function notFound(locals) {
  return layout({
    title: 'Seite nicht gefunden | Nullspur VPN',
    description: 'Diese Seite existiert nicht.',
    path: '/404',
    noindex: true,
    body: html`<section class="page-hero"><div class="container narrow center"><h1>404: Diese Seite hat keine Spuren hinterlassen</h1><p class="lead">Die angeforderte Seite existiert nicht (mehr).</p><a class="btn btn-primary" href="/">Zur Startseite</a></div></section>`,
  }, locals);
}

module.exports = { home, preise, serverPage, ramOnly, noLogs, anonymPay, download, hilfe, impressum, datenschutz, agb, notFound, icon };
