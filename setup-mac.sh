#!/bin/bash
# TermGuard – Einrichtung auf dem Mac. Ausführen im Ordner termguard:  bash setup-mac.sh
set -e
echo "== 1/6 Pakete installieren"
npm install
npm install -g @forge/cli@latest
echo "== 2/6 Anmelden (E-Mail + API-Token eingeben)"
forge whoami >/dev/null 2>&1 || forge login
echo "== 3/6 App registrieren (Name: TermGuard)"
grep -q "00000000-0000-0000-0000-000000000000" manifest.yml && forge register TermGuard
echo "== 4/6 Hochladen"
forge deploy --non-interactive -e development
forge deploy --non-interactive -e production
echo "== 5/6 Testseite mit Rovo anlegen (kann einige Minuten dauern)"
forge site provision
echo "== 6/6 Auf der Testseite installieren: zuerst Confluence waehlen"
forge install --demo-site -e development
echo "Jetzt Jira:"
forge install --demo-site -e development
echo "FERTIG. Kopiere die gesamte Ausgabe dieses Fensters in den Chat."
forge site provision
