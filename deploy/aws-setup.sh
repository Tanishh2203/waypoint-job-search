#!/usr/bin/env bash
set -euo pipefail

# Run on a dedicated Ubuntu 24.04 or 26.04 server as its initial SSH user. Safe to run again for an update.
# The directory contains the application code and cloud.env. With DATABASE_URL in cloud.env the
# engine uses that Postgres database. Without it, the engine keeps its own SQLite file, which starts
# from old-database.env (your details without the old jobs) or from a snapshot, waypoint-cloud.sqlite.
# Stop every other engine on the same database first: two engines overwrite each other's saves.
SOURCE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
test -f "$SOURCE_DIR/cloud.env" || { echo 'cloud.env is missing.'; exit 1; }
has_setting() { grep -Eq "^$1=.+" "$SOURCE_DIR/cloud.env"; }
for NAME in WAYPOINT_CLOUD WAYPOINT_CLOUD_ACCESS_KEY WAYPOINT_FRONTEND_ORIGIN; do
  has_setting "$NAME" || { echo "$NAME is missing in cloud.env."; exit 1; }
done
USE_SQLITE=0
if ! has_setting DATABASE_URL; then
  USE_SQLITE=1
  has_setting WAYPOINT_DB || { echo 'WAYPOINT_DB is missing in cloud.env.'; exit 1; }
  test -f "$SOURCE_DIR/old-database.env" || test -f "$SOURCE_DIR/waypoint-cloud.sqlite" || sudo test -f /var/lib/waypoint/waypoint.sqlite ||
    { echo 'Set DATABASE_URL in cloud.env, or run deploy/cloud-env.sh first.'; exit 1; }
fi
CLOUD_ORIGIN="$(sed -n 's/^WAYPOINT_CLOUD_ORIGIN=//p' "$SOURCE_DIR/cloud.env")"
case "$CLOUD_ORIGIN" in https://*) ;; *) echo 'Cloud engine requires an HTTPS origin.'; exit 1 ;; esac
DOMAIN="${CLOUD_ORIGIN#https://}"

# The browser needs more than a 1 GB server has.
if [ -z "$(swapon --show --noheadings)" ] && [ ! -e /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

# A new server installs its own updates in the background. Wait for them instead of failing.
echo 'DPkg::Lock::Timeout "600";' | sudo tee /etc/apt/apt.conf.d/90waypoint-wait >/dev/null
sudo apt-get update -qq
sudo apt-get install -y ca-certificates curl xz-utils caddy xvfb
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)'; then
  NODE_VERSION="$(curl -fsSL https://nodejs.org/dist/index.tab | awk '!found && $1 ~ /^v24\./ {found=$1} END {print found}')"
  [ -n "$NODE_VERSION" ] || { echo 'Could not find the Node version to install. Run the same command again.'; exit 1; }
  case "$(uname -m)" in aarch64) NODE_ARCH=arm64 ;; x86_64) NODE_ARCH=x64 ;; *) echo 'Unsupported CPU architecture'; exit 1 ;; esac
  NODE_ARCHIVE="node-${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz"
  NODE_TEMP="$(mktemp -d)"
  curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/${NODE_ARCHIVE}" -o "$NODE_TEMP/$NODE_ARCHIVE"
  curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/SHASUMS256.txt" -o "$NODE_TEMP/SHASUMS256.txt"
  (cd "$NODE_TEMP" && grep " ${NODE_ARCHIVE}$" SHASUMS256.txt | sha256sum -c -)
  sudo tar -xJf "$NODE_TEMP/$NODE_ARCHIVE" -C /usr/local --strip-components=1
  rm -rf "$NODE_TEMP"
fi
NODE_BINARY="$(command -v node)"

if ! id waypoint >/dev/null 2>&1; then sudo useradd --system --create-home --shell /usr/sbin/nologin waypoint; fi
sudo install -d -o waypoint -g waypoint -m 0700 /var/lib/waypoint /opt/waypoint
sudo rm -rf /opt/waypoint/server /opt/waypoint/shared /opt/waypoint/extension /opt/waypoint/deploy
sudo cp -R "$SOURCE_DIR/server" "$SOURCE_DIR/shared" "$SOURCE_DIR/extension" "$SOURCE_DIR/deploy" "$SOURCE_DIR/package.json" "$SOURCE_DIR/package-lock.json" /opt/waypoint/
sudo chown -R waypoint:waypoint /opt/waypoint
sudo install -o waypoint -g waypoint -m 0600 "$SOURCE_DIR/cloud.env" /opt/waypoint/.env
if [ -f "$SOURCE_DIR/waypoint-cloud.sqlite" ] && [ "$USE_SQLITE" = 1 ] && ! sudo test -f /var/lib/waypoint/waypoint.sqlite; then sudo install -o waypoint -g waypoint -m 0600 "$SOURCE_DIR/waypoint-cloud.sqlite" /var/lib/waypoint/waypoint.sqlite; fi
# Only the waypoint user may enter this folder, so the login user cannot cd into it.
sudo -H -u waypoint env -C /opt/waypoint PATH=/usr/local/bin:/usr/bin:/bin npm ci --omit=dev
if [ -f "$SOURCE_DIR/old-database.env" ]; then
  if ! sudo test -f /var/lib/waypoint/waypoint.sqlite; then
    echo 'Copying your details without the old jobs'
    sudo install -o waypoint -g waypoint -m 0600 "$SOURCE_DIR/old-database.env" /opt/waypoint/old-database.env
    COPIED=1
    sudo -H -u waypoint env -C /opt/waypoint "$NODE_BINARY" --env-file=old-database.env deploy/fresh-start.mjs /var/lib/waypoint/waypoint.sqlite || COPIED=0
    sudo rm -f /opt/waypoint/old-database.env
    if [ "$COPIED" = 0 ]; then
      # Ask for the address again next time.
      rm -f "$SOURCE_DIR/old-database.env" "$SOURCE_DIR/cloud.env"
      echo 'Nothing was started. Run the same command again and paste the address once more.'
      exit 1
    fi
  fi
  rm -f "$SOURCE_DIR/old-database.env"
fi
sudo env PATH=/usr/local/bin:/usr/bin:/bin /opt/waypoint/node_modules/.bin/playwright install-deps chromium
sudo -H -u waypoint env -C /opt/waypoint PATH=/usr/local/bin:/usr/bin:/bin /opt/waypoint/node_modules/.bin/playwright install --no-shell chromium

# Ubuntu stops a downloaded Chromium from starting its own sandbox. Allow it for this one only.
if [ -d /etc/apparmor.d ]; then
  sudo tee /etc/apparmor.d/waypoint-chromium >/dev/null <<'PROFILE'
abi <abi/4.0>,
include <tunables/global>
profile waypoint-chromium /home/waypoint/.cache/ms-playwright/chromium-*/chrome-linux*/chrome flags=(unconfined) {
  userns,
}
PROFILE
  sudo apparmor_parser -r /etc/apparmor.d/waypoint-chromium || echo 'The browser permission could not be set. Everything else still works.'
fi

sudo tee /etc/systemd/system/waypoint.service >/dev/null <<UNIT
[Unit]
Description=Waypoint cloud job engine
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=waypoint
Group=waypoint
WorkingDirectory=/opt/waypoint
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/xvfb-run -a $NODE_BINARY --max-old-space-size=384 --env-file=/opt/waypoint/.env /opt/waypoint/server/index.mjs
Restart=on-failure
RestartSec=5
UMask=0077

[Install]
WantedBy=multi-user.target
UNIT

sudo tee /etc/caddy/Caddyfile >/dev/null <<CADDY
$DOMAIN {
  reverse_proxy 127.0.0.1:4317
}
CADDY

sudo systemctl daemon-reload
sudo systemctl enable waypoint caddy
sudo systemctl restart waypoint caddy
for ATTEMPT in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:4317/api/health; then echo; echo 'Waypoint is running.'; exit 0; fi
  sleep 2
done
echo 'Waypoint did not answer. See: sudo journalctl -u waypoint -n 50'
exit 1
