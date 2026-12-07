# Nullspur VPN: Webseite für einen RAM-only VPN-Dienst

Komplette, sofort lauffähige Webseite für einen anonymen VPN-Dienst mit RAM-only-Servern.
Kontomodell ohne E-Mail (nur eine zufällige 16-stellige Kontonummer), mehrere Zahlungsarten,
Kundenbereich mit WireGuard-Konfigurator und Admin-Panel. Alle Texte sind auf Deutsch und für Suchmaschinen optimiert (siehe [SEO.md](SEO.md)).

## Was enthalten ist

| Bereich | Inhalt |
|---|---|
| **Öffentliche Seiten** | Startseite, Preise, Serverliste (mit Filter), Ratgeber „Was ist ein RAM-only VPN?“, No-Logs-Richtlinie, Anonym bezahlen, Download & Einrichtung, Hilfe/FAQ, Impressum, Datenschutz, AGB, 404 |
| **Registrierung** | Ein Klick erzeugt eine 16-stellige Kontonummer. Gespeichert wird nur ein HMAC-Hash und die letzten 4 Ziffern |
| **Kundenkonto** | Restlaufzeit, Zeit aufladen, Zahlungsverlauf, Geräte (max. 5), Konto selbst löschen |
| **WireGuard-Konfigurator** | Der Browser erzeugt das Schlüsselpaar (X25519). Der private Schlüssel verlässt das Gerät nie; heruntergeladen wird eine fertige `.conf` |
| **Zahlungen** | Karte, Apple Pay und Google Pay über Stripe Checkout (mit signiertem Webhook), Monero, Bitcoin, Bargeld per Post, SEPA-Überweisung. Kein Abo: Zeit wird im Voraus gekauft |
| **Admin-Panel** (`/admin`) | Dashboard mit Kennzahlen, Konten (suchen, Zeit gutschreiben, sperren, löschen), Zahlungen bestätigen oder stornieren, Server verwalten, Tarife und Zahlungsdaten einstellen, Passwort ändern, Admin-Protokoll |
| **VPN-Server-Anbindung** | `/api/peers` (mit Token) liefert alle gültigen Geräte; `scripts/wg-sync.sh` überträgt sie per `wg syncconf` auf die Server |
| **SEO** | Eigene Titel und Meta-Beschreibungen, Canonical, Open Graph, strukturierte Daten (Organization, Product/Offer, FAQPage, Article, BreadcrumbList), `sitemap.xml`, `robots.txt`, schnelle Seiten ohne externe Skripte |
| **Sicherheit** | CSRF-Schutz, strenge Content-Security-Policy, HttpOnly-/SameSite-Cookies, scrypt-Passwörter für Admins, Begrenzung von Fehlversuchen, keine IP-Logs, keine Tracker |

Technik: Node.js ab 22.13, Express, eingebaute SQLite-Datenbank (`node:sqlite`). Einzige externe Abhängigkeit ist Express.

## Schnellstart (lokal)

```bash
cd vpn-website
npm install
cp .env.example .env               # Werte anpassen, für einen lokalen Test: DEMO_PAYMENTS=true
npm run create-admin -- admin      # fragt nach einem Passwort (min. 12 Zeichen)
npm start                          # http://localhost:3000, Admin: http://localhost:3000/admin
npm test                           # automatische Tests
```

Mit `DEMO_PAYMENTS=true` wird eine Kartenzahlung sofort als bezahlt gebucht. So lässt sich der ganze Ablauf ohne Stripe ausprobieren.
**In Produktion muss `DEMO_PAYMENTS=false` sein.**

## Konfiguration (`.env`)

| Variable | Bedeutung |
|---|---|
| `SITE_URL` | Öffentliche Adresse mit `https://`, wichtig für Canonical-Links, Sitemap und Stripe-Rückleitung |
| `PORT` | Port des Node-Servers (Standard 3000) |
| `TRUST_PROXY` | `true` hinter nginx oder Caddy, damit die Begrenzung der Fehlversuche die echte Client-IP nutzt (die IP wird nie gespeichert) |
| `SERVER_API_TOKEN` | Geheimer Token, mit dem die VPN-Server `/api/peers` abrufen |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Aktiviert die Kartenzahlung |
| `DEMO_PAYMENTS` | Nur zum Testen |
| `DB_PATH` | Pfad zur SQLite-Datenbank (Standard `./data/nullspur.db`) |

Alles andere stellen Sie im Admin-Panel unter **Einstellungen** ein: Tarife und Preise, Monero- und Bitcoin-Adresse, Bankverbindung, Postadresse für Bargeld, Firmendaten für das Impressum, Hinweisbanner, Registrierung offen oder geschlossen.
Eine Zahlungsmethode ohne hinterlegte Daten wird Kunden automatisch nicht angeboten.

## Zahlungen einrichten

- **Stripe (Karte, Apple Pay, Google Pay):** Secret Key in `.env` eintragen. Im Stripe-Dashboard einen Webhook auf `https://IHRE-DOMAIN/webhooks/stripe` anlegen, mit den Ereignissen `checkout.session.completed` und `checkout.session.async_payment_succeeded`. Das Signing Secret kommt nach `STRIPE_WEBHOOK_SECRET`. Gutgeschrieben wird nur bei gültiger Signatur und passendem Betrag. Prüfen Sie vorab, ob Ihr Zahlungsanbieter VPN-Dienste in seinen Bedingungen erlaubt.
- **Monero und Bitcoin:** Adresse im Admin-Panel hinterlegen. Kunden sehen Adresse, Betrag und Zahlungscode und können ihre Transaktions-ID eintragen. Sie bestätigen die Zahlung im Admin-Panel unter **Zahlungen**. Für automatische Bestätigung lässt sich später z. B. ein selbst gehosteter BTCPay Server anbinden.
- **Bargeld und SEPA:** Kunden schicken Geld bzw. überweisen mit ihrem Zahlungscode (z. B. `NS-7KQ2-9XAB`). Nie mit der Kontonummer. Sie bestätigen den Eingang im Admin-Panel.

Bestätigte Zahlungen verlängern die Laufzeit automatisch um die gebuchten Monate, auch wenn noch Restzeit vorhanden ist.

## VPN-Server anbinden

Die Webseite verwaltet Konten und Geräte; die VPN-Server holen sich regelmäßig die Liste der erlaubten Geräte:

1. Jeder Server läuft als RAM-only-System (z. B. per PXE gebootetes, schreibgeschütztes Image ohne Datenträger).
2. WireGuard-Interface `wg0` mit der Adresse `10.64.0.1/10` (enthält das Kundennetz `10.66.0.0/16`), NAT/Masquerading ins Internet, ein DNS-Resolver ohne Protokollierung (z. B. unbound) auf `10.64.0.1`.
3. `scripts/wg-sync.sh` per systemd-Timer jede Minute ausführen:
   ```bash
   API_URL=https://www.ihre-domain.de/api/peers API_TOKEN=... ./wg-sync.sh
   ```
4. Den öffentlichen WireGuard-Schlüssel und die IP jedes Servers im Admin-Panel unter **Server** eintragen. Die mitgelieferten Beispielserver haben Platzhalter-Schlüssel und Beispiel-IPs und müssen ersetzt oder gelöscht werden.

Die Kundenkonfiguration routet `0.0.0.0/0, ::/0` durch den Tunnel. Da kein IPv6-Tunnel vergeben wird, wird IPv6 dabei gesperrt und kann nicht an der VPN vorbei abfließen.

## Produktionsbetrieb

Beispiel mit Caddy als Reverse Proxy (automatisches HTTPS):

```
www.ihre-domain.de {
    reverse_proxy 127.0.0.1:3000
    # Ohne "log"-Direktive schreibt Caddy keine Zugriffsprotokolle, also keine IP-Adressen.
}
ihre-domain.de {
    redir https://www.ihre-domain.de{uri} permanent
}
```

systemd-Dienst `/etc/systemd/system/nullspur-web.service`:

```ini
[Unit]
Description=Nullspur VPN Webseite
After=network.target

[Service]
WorkingDirectory=/opt/nullspur/vpn-website
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning server.js
Restart=always
User=nullspur
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Sicherung: Die gesamte Datenbank ist die eine Datei aus `DB_PATH`. Sichern Sie sie verschlüsselt, z. B. mit `sqlite3 nullspur.db ".backup backup.db"`.

## Marke umbenennen

„Nullspur VPN“ ist ein Platzhaltername. Zum Umbenennen ersetzen Sie den Namen in `src/` und `public/`, z. B.:

```bash
grep -rl "Nullspur" src public | xargs sed -i 's/Nullspur/IhrName/g'
```

Danach Logo-Bilder in `public/img/` erneuern. Prüfen Sie vorher, ob der neue Name markenrechtlich frei ist.

## Vor dem Livegang

- [ ] Impressum, Datenschutzerklärung und AGB mit echten Daten füllen und **rechtlich prüfen lassen** (die Texte sind Vorlagen)
- [ ] Beispielserver durch echte Server mit echten WireGuard-Schlüsseln ersetzen
- [ ] `DEMO_PAYMENTS=false`, Stripe-Live-Schlüssel und Webhook eintragen
- [ ] Monero-, Bitcoin-, Bank- und Postdaten im Admin-Panel hinterlegen
- [ ] `SITE_URL` auf die echte Domain mit `https://` setzen, `TRUST_PROXY=true` hinter einem Proxy
- [ ] Starkes Admin-Passwort, regelmäßige verschlüsselte Backups
- [ ] Umsatzsteuer klären (Preise sind als Endpreise inkl. MwSt. hinterlegt)
- [ ] Sitemap in der Google Search Console einreichen (siehe [SEO.md](SEO.md))

## Projektstruktur

```
vpn-website/
├── server.js              Einstiegspunkt, Sicherheits-Header, Routing
├── src/
│   ├── db.js              SQLite-Schema, Einstellungen, Beispielserver
│   ├── auth.js            Kontonummern, Sitzungen, CSRF, Passwörter, Rate-Limits
│   ├── payments.js        Zahlungen, Gutschrift, Stripe Checkout und Webhook
│   ├── routes/            public.js, account.js, admin.js
│   └── views/             HTML-Vorlagen (layout, pages, account, admin)
├── public/                CSS, JavaScript, Bilder
├── scripts/               create-admin.js, wg-sync.sh
└── tests/                 Integrationstests (npm test)
```
