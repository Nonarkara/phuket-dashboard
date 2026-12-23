#!/bin/sh
# Runs the dashboard around the clock on a Mac (built for the Mac Studio).
#   ops/studio.sh install   build, start now, start again at login, restart on a crash
#   ops/studio.sh update    pull main, rebuild, restart; goes back to the old build if the new one fails
#   ops/studio.sh status    is it running, and does it answer?
#   ops/studio.sh stop      stop it and take it out of login
# PORT (default 3080) is fixed at install time. It listens on this Mac only.
set -eu

cd "$(dirname "$0")/.."
ROOT=$(pwd)
LABEL=${LABEL:-org.nonarkara.phuket-dashboard}
PORT=${PORT:-3080}
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/$LABEL.log"
JOB="gui/$(id -u)/$LABEL"
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

need_node() {
  case "$(node -v 2>/dev/null || echo none)" in
    v22.*) ;;
    *) echo "Node 22 is needed. Run: brew install node@22" >&2; exit 1 ;;
  esac
}

# Joined with && because "set -e" is off inside "if ! build".
build() {
  npm ci --no-audit --no-fund && npm run build
}

# Safe to run again if it was itself cut short.
go_back() {
  if [ -d .previous/next ]; then rm -rf .next; mv .previous/next .next; fi
  if [ -d .previous/node_modules ]; then rm -rf node_modules; mv .previous/node_modules node_modules; fi
  # The source goes back too, or the running build and the files would disagree.
  # --keep stops rather than overwrite an edit made by hand on this Mac.
  if [ -f .previous/commit ]; then
    git reset --quiet --keep "$(cat .previous/commit)" || echo "Source files left as they are: there are edits here." >&2
  fi
  rm -rf .previous
}

# launchd never rotates logs, so start afresh past 10 MB.
trim_log() {
  if [ "$(stat -f %z "$LOG" 2>/dev/null || echo 0)" -gt 10485760 ]; then : > "$LOG"; fi
}

port_of_job() {
  /usr/libexec/PlistBuddy -c "Print :EnvironmentVariables:PORT" "$PLIST" 2>/dev/null || echo "$PORT"
}

wait_healthy() {
  site="http://127.0.0.1:$(port_of_job)"
  url="$site/api/health"
  for _ in $(seq 1 30); do
    if curl -fsS -m 3 "$url" 2>/dev/null | grep -q '"service":"phuket-dashboard"' \
      && curl -fsS -m 10 "$site/" 2>/dev/null | grep -q 'data-surface="phuket-dashboard"'; then
      echo "Running at $site"
      return 0
    fi
    sleep 1
  done
  echo "Not answering at $url. Last log lines:" >&2
  tail -n 20 "$LOG" >&2 || true
  return 1
}

case "${1:-}" in
  run)
    # launchd calls this. It restarts a server that has died, but not one that hangs,
    # so ask it once a minute and end it after three silent minutes.
    trim_log
    # Node drops a connection after 0.25 s. On a slow line that emptied the sea and weather feeds.
    export NODE_OPTIONS="--network-family-autoselection-attempt-timeout=5000 ${NODE_OPTIONS:-}"
    node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$PORT" &
    server=$!
    trap 'kill "$server" 2>/dev/null; wait "$server" 2>/dev/null; exit 0' TERM INT
    misses=0
    while kill -0 "$server" 2>/dev/null; do
      sleep "${CHECK_EVERY:-60}" & wait $! || true
      trim_log
      if curl -fsS -m 20 -o /dev/null "http://127.0.0.1:$PORT/api/health" 2>/dev/null; then misses=0; else misses=$((misses + 1)); fi
      if [ "$misses" -ge 3 ]; then
        echo "$(date) The server stopped answering. Restarting it."
        kill -9 "$server" 2>/dev/null || true
        exit 1
      fi
    done
    wait "$server"
    ;;
  install)
    need_node
    if ! launchctl print "$JOB" >/dev/null 2>&1 && lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
      echo "Port $PORT is taken. Pick another: PORT=3081 ops/studio.sh install" >&2
      exit 1
    fi
    build
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array>
    <string>/bin/sh</string><string>$ROOT/ops/studio.sh</string><string>run</string>
  </array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>EnvironmentVariables</key><dict>
    <key>PORT</key><string>$PORT</string>
    <key>LABEL</key><string>$LABEL</string>
    <key>NODE_ENV</key><string>production</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
EOF
    plutil -lint "$PLIST" >/dev/null
    launchctl bootout "$JOB" 2>/dev/null || true
    # bootout returns before the old job is gone
    for _ in 1 2 3 4 5; do launchctl print "$JOB" >/dev/null 2>&1 || break; sleep 1; done
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    wait_healthy
    ;;
  update)
    need_node
    # ponytail: rebuilds in place, so pages can stutter for about a minute.
    # Build in a second checkout and swap if that ever matters.
    if [ -d .previous ]; then echo "The last update was cut short. Restoring that build first."; go_back; fi
    rm -rf .previous.tmp
    mkdir .previous.tmp
    cp -cR .next .previous.tmp/next
    cp -cR node_modules .previous.tmp/node_modules
    git rev-parse HEAD > .previous.tmp/commit
    mv .previous.tmp .previous
    git pull --ff-only || { rm -rf .previous; echo "Could not fetch the new version. Nothing changed." >&2; exit 1; }
    if build && launchctl kickstart -k "$JOB" && wait_healthy; then
      rm -rf .previous
    else
      echo "The new version failed. Going back to the old build." >&2
      go_back
      launchctl kickstart -k "$JOB"
      wait_healthy
      exit 1
    fi
    ;;
  status)
    [ -f "$PLIST" ] || { echo "Not installed. Run: ops/studio.sh install"; exit 1; }
    launchctl print "$JOB" 2>/dev/null | grep -E "^\s(state|pid|last exit code)" || echo "Installed, not loaded."
    wait_healthy
    ;;
  stop)
    launchctl bootout "$JOB" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Stopped."
    ;;
  *)
    sed -n '2,7p' "$0"
    exit 1
    ;;
esac
