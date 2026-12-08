#!/bin/bash
# Daily crawl, run by launchd (see scripts/schedule-crawl.sh). Also fine to run by hand.
# Logs go to .data/logs/crawl-YYYY-MM-DD.log and are kept for 30 days.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT" || exit 1
# launchd starts with a bare PATH: add Homebrew (node, psql) and the global npm bin (pnpm).
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.npm-global/bin:$PATH"

LOG_DIR="$ROOT/.data/logs"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/crawl-$(date +%F).log"

# One crawl at a time: a slow Workday run must not overlap the next day's.
LOCK="$ROOT/.data/crawl.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  if kill -0 "$(cat "$LOCK/pid" 2>/dev/null)" 2>/dev/null; then
    echo "$(date '+%F %T') previous crawl still running, skipped" >> "$LOG"
    exit 0
  fi
  # Left behind by a crawl that died: take it over.
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT

{
  echo "=== $(date '+%F %T') crawl started"
  pnpm -s crawl
  echo "=== $(date '+%F %T') crawl finished (exit $?)"
} >> "$LOG" 2>&1

find "$LOG_DIR" -name 'crawl-*.log' -mtime +30 -delete
