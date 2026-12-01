#!/bin/bash
# TermGuard – Update hochladen (Doppelklick)
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
FORGE="./node_modules/.bin/forge"
$FORGE deploy --non-interactive -e development && $FORGE deploy --non-interactive -e production
echo ""
echo "UPDATE FERTIG. Claude Bescheid sagen."
read -p "Enter zum Schliessen"
