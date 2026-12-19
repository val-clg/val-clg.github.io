#!/bin/bash
# Programme la sauvegarde automatique (outils/sauvegarde.sh) chaque dimanche à 12 h sur ce Mac.
# Si le Mac dort à ce moment-là, elle se fait à son réveil. À lancer une fois : bash outils/sauvegarde-installer.sh
# Pour l'arrêter : launchctl bootout gui/$(id -u)/fr.klutchy.sauvegarde && rm ~/Library/LaunchAgents/fr.klutchy.sauvegarde.plist
set -euo pipefail
# macOS interdit aux tâches automatiques de lire Documents : on copie le script dans ~/Library/Application Support/Klutchy
# (relancer cet installeur après une modification de sauvegarde.sh)
mkdir -p "$HOME/Library/Application Support/Klutchy"
cp "$(cd "$(dirname "$0")" && pwd)/sauvegarde.sh" "$HOME/Library/Application Support/Klutchy/sauvegarde.sh"
SCRIPT="$HOME/Library/Application Support/Klutchy/sauvegarde.sh"
PL="$HOME/Library/LaunchAgents/fr.klutchy.sauvegarde.plist"
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Klutchy-sauvegarde-supabase"
cat > "$PL" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>fr.klutchy.sauvegarde</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$SCRIPT</string></array>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>12</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardErrorPath</key><string>$HOME/Klutchy-sauvegarde-supabase/erreurs.txt</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/fr.klutchy.sauvegarde" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PL"
echo "Sauvegarde programmée chaque dimanche à 12 h (dossier ~/Klutchy-sauvegarde-supabase)."
