#!/usr/bin/env bash
# Läuft auf jedem RAM-only VPN-Server (z. B. jede Minute per systemd-Timer).
# Holt die Liste gültiger Geräte von der Webseite und setzt sie mit `wg syncconf` um.
# Abgelaufene oder gesperrte Konten verschwinden dadurch automatisch vom Server.
#
# Benötigt: wireguard-tools, curl, jq
# Umgebungsvariablen:
#   API_URL     z. B. https://www.nullspur.de/api/peers
#   API_TOKEN   derselbe Wert wie SERVER_API_TOKEN in der .env der Webseite
#   WG_IF       WireGuard-Interface (Standard: wg0)
#   ALLOW_EMPTY=1  erlaubt das Entfernen aller Peers (Schutz vor Fehlern der API)
set -euo pipefail

API_URL="${API_URL:?API_URL fehlt}"
API_TOKEN="${API_TOKEN:?API_TOKEN fehlt}"
WG_IF="${WG_IF:-wg0}"

# Temporäre Dateien im RAM (tmpfs), nie auf einem Datenträger.
tmp="$(mktemp -p /dev/shm wg-sync.XXXXXX)"
trap 'rm -f "$tmp" "$tmp.conf"' EXIT

curl -fsS --max-time 20 -H "Authorization: Bearer ${API_TOKEN}" "$API_URL" -o "$tmp"
jq -e '.peers | type == "array"' "$tmp" >/dev/null

new_count="$(jq '.peers | length' "$tmp")"
current_count="$(wg show "$WG_IF" peers | wc -l)"
if [ "$new_count" -eq 0 ] && [ "$current_count" -gt 0 ] && [ "${ALLOW_EMPTY:-0}" != "1" ]; then
  echo "API lieferte 0 Peers (aktuell ${current_count}). Abbruch zur Sicherheit." >&2
  exit 1
fi

{
  # [Interface]-Teil der laufenden Konfiguration übernehmen, alle Peers neu aufbauen
  wg showconf "$WG_IF" | sed '/^\[Peer\]/,$d'
  jq -r '.peers[] | "[Peer]\nPublicKey = \(.public_key)\nAllowedIPs = \(.allowed_ip)\n"' "$tmp"
} > "$tmp.conf"

wg syncconf "$WG_IF" "$tmp.conf"
