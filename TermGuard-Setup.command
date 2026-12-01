#!/bin/bash
# TermGuard – Einrichtung per Doppelklick
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
FORGE="./node_modules/.bin/forge"
if ! command -v node >/dev/null; then echo "Node.js fehlt – bitte zuerst installieren."; read -p "Enter zum Schliessen"; exit 1; fi
echo "== 1/6 Pakete installieren (dauert 1-2 Minuten)"
npm install --no-fund --no-audit || { read -p "Fehler. Enter"; exit 1; }
echo "== 2/6 Anmelden: E-Mail eingeben, dann Token einfuegen (Cmd+V, man sieht nichts) und Enter"
$FORGE whoami >/dev/null 2>&1 || $FORGE login
echo "== 3/6 App registrieren"
grep -q "00000000-0000-0000-0000-000000000000" manifest.yml && $FORGE register TermGuard --accept-terms
echo "== 4/6 Hochladen"
$FORGE deploy --non-interactive -e development
$FORGE deploy --non-interactive -e production
echo "== 5/6 Testseite mit Rovo anlegen (kann einige Minuten dauern)"
$FORGE site provision
echo "== 6/6 Installieren"
$FORGE install --demo-site -e development -p Confluence --non-interactive || $FORGE install --demo-site -e development -p Confluence
$FORGE install --demo-site -e development -p Jira --non-interactive || $FORGE install --demo-site -e development -p Jira
$FORGE site provision
echo ""
echo "FERTIG. Fenster offen lassen und Claude Bescheid sagen."
read -p "Enter zum Schliessen"
