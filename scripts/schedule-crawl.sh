#!/bin/bash
# Runs scripts/daily-crawl.sh every day on this Mac, with launchd.
#   pnpm schedule:crawl install   [hour]   default 3, i.e. 03:00
#   pnpm schedule:crawl uninstall
#   pnpm schedule:crawl status
# If the Mac is asleep at that time, launchd runs the crawl when it wakes.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.jobhunt.crawl"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"

case "${1:-status}" in
  install)
    HOUR="${2:-3}"
    mkdir -p "$ROOT/.data/logs" "$HOME/Library/LaunchAgents"
    cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$ROOT/scripts/daily-crawl.sh</string></array>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$ROOT/.data/logs/launchd.log</string>
  <key>StandardErrorPath</key><string>$ROOT/.data/logs/launchd.log</string>
</dict>
</plist>
PLIST
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    launchctl bootstrap "$DOMAIN" "$PLIST"
    echo "Daily crawl scheduled at $(printf '%02d' "$HOUR"):00. Logs: $ROOT/.data/logs/"
    ;;
  uninstall)
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Daily crawl removed."
    ;;
  run)
    # Start the scheduled job now, the way launchd will.
    launchctl kickstart "$DOMAIN/$LABEL"
    echo "Started. Follow it with: tail -f $ROOT/.data/logs/crawl-$(date +%F).log"
    ;;
  status)
    if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
      launchctl print "$DOMAIN/$LABEL" | grep -E "state|last exit code|runs" || true
      ls -t "$ROOT"/.data/logs/crawl-*.log 2>/dev/null | head -1 | xargs -I{} tail -3 {}
    else
      echo "Not scheduled. Run: pnpm schedule:crawl install"
    fi
    ;;
  *) echo "usage: $0 install [hour] | uninstall | run | status"; exit 1 ;;
esac
