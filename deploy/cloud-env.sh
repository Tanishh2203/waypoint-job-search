#!/usr/bin/env bash
set -euo pipefail

# Run by the owner on the server, before aws-setup.sh. Asks for secrets without showing them and
# writes cloud.env. The other settings have fixed values.
#   bash deploy/cloud-env.sh https://address-of-this-server           keep using the old database
#   bash deploy/cloud-env.sh https://address-of-this-server --fresh   own database, without the old jobs
ORIGIN="${1:-}"
MODE="${2:-}"
[[ "$ORIGIN" =~ ^https://[a-z0-9.-]+$ ]] || { echo 'Add the server address, for example https://engine.example.com'; exit 1; }
[[ -z "$MODE" || "$MODE" = --fresh ]] || { echo 'The only option is --fresh.'; exit 1; }
FOLDER="$(cd "$(dirname "$0")/.." && pwd)"
FILE="$FOLDER/cloud.env"
umask 077

if [ -f "$FILE" ]; then
  # The secrets are there already. Only the address of the server can have changed.
  sed "s|^WAYPOINT_CLOUD_ORIGIN=.*|WAYPOINT_CLOUD_ORIGIN=$ORIGIN|" "$FILE" > "$FILE.new"
  mv "$FILE.new" "$FILE"
  echo 'The settings are already saved on the server.'
  exit 0
fi

read -rsp 'Paste DATABASE_URL from Render, then press Enter (it stays hidden): ' DATABASE; echo
[[ "$DATABASE" =~ ^postgres(ql)?://[^[:space:]\']+$ ]] || { echo 'That is not a database address. It starts with postgres:// or postgresql://. Nothing was saved.'; exit 1; }
if [ "$MODE" = --fresh ]; then
  KEY="$(openssl rand -hex 32)"
  # Used once to copy your details, then deleted by aws-setup.sh.
  echo "DATABASE_URL='$DATABASE'" > "$FOLDER/old-database.env"
  STORAGE='WAYPOINT_DB=/var/lib/waypoint/waypoint.sqlite'
else
  read -rsp 'Paste WAYPOINT_CLOUD_ACCESS_KEY from Render, then press Enter (it stays hidden): ' KEY; echo
  [[ "$KEY" =~ ^([A-Fa-f0-9]{64}|[A-Za-z0-9+/]{43}=)$ ]] || { echo 'That is not the access key. Copy the whole value. Nothing was saved.'; exit 1; }
  STORAGE="DATABASE_URL='$DATABASE'
WAYPOINT_REQUIRE_POSTGRES=1
WAYPOINT_WORKSPACE_ID=owner"
fi

cat > "$FILE" <<ENV
NODE_ENV=production
PORT=4317
WAYPOINT_CLOUD=1
WAYPOINT_CLOUD_ORIGIN=$ORIGIN
WAYPOINT_FRONTEND_ORIGIN=https://waypoint-tanish.vercel.app
WAYPOINT_CLOUD_ACCESS_KEY='$KEY'
$STORAGE
WAYPOINT_BOARD_MODE=waypoint
WAYPOINT_BROWSER_ENABLED=1
WAYPOINT_CLOUD_HEADLESS=1
WAYPOINT_BACKGROUND_TASKS=0
ENV
echo 'Saved. Waypoint can be set up now.'
