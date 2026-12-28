#!/usr/bin/env bash
set -euo pipefail

# Run by the owner on the Mac. Installs or updates Waypoint on an Ubuntu 24.04 or 26.04 server.
# Usage: bash deploy/install-on-server.sh <server IP address> [key file] [--fresh]
# --fresh gives the server its own database: your details come along, the old jobs do not.
IP="${1:-}"
KEY="${2:-$HOME/Downloads/waypoint.pem}"
MODE="${3:-}"
[[ -z "$MODE" || "$MODE" = --fresh ]] || { echo 'The only option after the key file is --fresh.'; exit 1; }
[[ "$IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || { echo 'Add the server IP address, for example: bash deploy/install-on-server.sh 203.0.113.7'; exit 1; }
[ -f "$KEY" ] || { echo "The key file is not at $KEY. Add its place after the IP address."; exit 1; }
cd "$(dirname "$0")/.."
# sslip.io answers this name with the IP address in it, so no domain has to be bought.
ORIGIN="https://${IP//./-}.sslip.io"
chmod 600 "$KEY"
REMOTE=(ssh -i "$KEY" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)

echo '1/4 Copying Waypoint to the server'
"${REMOTE[@]}" "ubuntu@$IP" 'mkdir -p waypoint' || { echo 'Could not reach the server. Check that it is running and that SSH is allowed from your current address.'; exit 1; }
rsync -az --delete -e "ssh -i '$KEY'" server shared extension deploy package.json package-lock.json "ubuntu@$IP:waypoint/"
echo '2/4 Settings'
"${REMOTE[@]}" -t "ubuntu@$IP" "bash waypoint/deploy/cloud-env.sh $ORIGIN $MODE"
echo '3/4 Installing. This takes several minutes.'
"${REMOTE[@]}" -t "ubuntu@$IP" 'bash waypoint/deploy/aws-setup.sh'
echo '4/4 Checking the web address'
for ATTEMPT in $(seq 1 30); do
  if curl -fsS -m 10 "$ORIGIN/api/health" 2>/dev/null; then
    echo; echo "Waypoint answers at $ORIGIN"
    if [ "$MODE" = --fresh ] && command -v pbcopy >/dev/null; then
      "${REMOTE[@]}" "ubuntu@$IP" 'sed -n "s/^WAYPOINT_CLOUD_ACCESS_KEY=.\(.*\).$/\1/p" waypoint/cloud.env' | tr -d '\n' | pbcopy
      echo 'Your new access key is copied. Paste it into your password manager now. The website asks for it once.'
    fi
    echo "Next: node deploy/use-engine.mjs $ORIGIN"; exit 0
  fi
  sleep 4
done
echo "The server runs, but $ORIGIN does not answer. Check that HTTP and HTTPS are allowed in the server's security group."
exit 1
