#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v node >/dev/null || { echo "Install Node.js 24 or newer to run Waypoint."; exit 1; }
[ -d node_modules ] || npm ci
[ -f dist/index.html ] || npm run build
WAYPOINT_LAUNCH_PORT=$(node --env-file-if-exists=.env -e "process.stdout.write(process.env.PORT || '4317')" 2>/dev/null)
if ! curl -fsS --max-time 2 "http://127.0.0.1:${WAYPOINT_LAUNCH_PORT}/api/health" >/dev/null 2>&1; then
  mkdir -p data
  npm start >data/server.log 2>&1 &
  for attempt in {1..30}; do
    if curl -fsS --max-time 1 "http://127.0.0.1:${WAYPOINT_LAUNCH_PORT}/api/health" >/dev/null 2>&1; then break; fi
    sleep 0.3
  done
fi
if ! curl -fsS --max-time 2 "http://127.0.0.1:${WAYPOINT_LAUNCH_PORT}/api/health" >/dev/null 2>&1; then
  echo "Waypoint did not start. See data/server.log."
  exit 1
fi
open "http://127.0.0.1:${WAYPOINT_LAUNCH_PORT}/"
echo "Waypoint is open at http://127.0.0.1:${WAYPOINT_LAUNCH_PORT}/"
