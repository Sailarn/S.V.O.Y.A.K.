#!/usr/bin/env bash
# Sets up an Ubuntu 24.04 machine to host S.V.O.Y.A.K in Docker (D-183). Run as root from a
# checkout, once and again whenever compose.yaml or deploy/ change: every step leaves what is
# already right alone.
#   sudo DOMAIN=svoyak.swedencentral.cloudapp.azure.com DEPLOY_KEY="ssh-ed25519 …" ./provision.sh
# DEPLOY_KEY may be left out once the machine has one. Then the Deploy workflow, or by hand:
#   docker save svoyak:<release> | zstd | ssh deploy@<host> <release>
set -euo pipefail

DOMAIN="${DOMAIN:?the public name, e.g. svoyak.swedencentral.cloudapp.azure.com}"
HERE="$(cd "$(dirname "$0")" && pwd)"
HOME_DIR=/opt/svoyak
DATA_DIR=/var/lib/svoyak
SETTINGS=/etc/svoyak/env
DEPLOY_KEYS=/home/deploy/.ssh/authorized_keys
SWAP_FILE=/swapfile
SWAP_SIZE=2G
# Where the image keeps these itself; a settings file from before Docker named the host's.
IMAGE_LAYOUT='PORT|HOST|SVOYAK_DATA_DIR|SVOYAK_CLIENT_DIR|SVOYAK_ADMIN_DIR|SVOYAK_PUBLIC_URL|SVOYAK_TRUST_PROXY'

say() { printf '[provision] %s\n' "$*"; }

DEPLOY_KEY="${DEPLOY_KEY:-$(grep -oE 'ssh-[a-z0-9-]+ [A-Za-z0-9+/=]+' "$DEPLOY_KEYS" 2>/dev/null | head -1 || true)}"
[ -n "$DEPLOY_KEY" ] || { say "DEPLOY_KEY: the public half of the deploy key"; exit 2; }

# Memory: 1 GB is tight for a pack upload beside a game, so the disk stands in when needed.
if ! swapon --show | grep -q "$SWAP_FILE"; then
  say "swap $SWAP_SIZE"
  fallocate -l "$SWAP_SIZE" "$SWAP_FILE"
  chmod 600 "$SWAP_FILE"
  mkswap "$SWAP_FILE"
  swapon "$SWAP_FILE"
  grep -q "$SWAP_FILE" /etc/fstab || echo "$SWAP_FILE none swap sw 0 0" >> /etc/fstab
fi
echo 'vm.swappiness=10' > /etc/sysctl.d/90-svoyak.conf
sysctl -q --system

say "packages: Docker, from Ubuntu's own archive, so unattended upgrades patch it"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl zstd fail2ban unattended-upgrades \
  docker.io docker-compose-v2
systemctl enable --now docker

say "security updates and the ssh guard"
dpkg-reconfigure -f noninteractive unattended-upgrades
systemctl enable --now fail2ban

say "logs kept small"
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' > /etc/systemd/journald.conf.d/svoyak.conf
systemctl restart systemd-journald

say "users and folders"
id svoyak >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin svoyak
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
install -d -o svoyak -g svoyak -m 750 "$DATA_DIR"
install -d -o root -g root -m 755 "$HOME_DIR" "$HOME_DIR/deploy"

# The deploy key runs the release script and nothing else: no shell, no forwarding.
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
echo "restrict,command=\"sudo -n /usr/local/sbin/svoyak-release \\\"\$SSH_ORIGINAL_COMMAND\\\"\" $DEPLOY_KEY" \
  > "$DEPLOY_KEYS"
chown deploy:deploy "$DEPLOY_KEYS"
chmod 600 "$DEPLOY_KEYS"
cat > /etc/sudoers.d/svoyak-deploy <<'SUDO'
deploy ALL=(root) NOPASSWD: /usr/local/sbin/svoyak-release
SUDO
chmod 440 /etc/sudoers.d/svoyak-deploy
visudo -cf /etc/sudoers.d/svoyak-deploy

say "settings"
install -d -m 750 -o root -g svoyak /etc/svoyak
touch "$SETTINGS"
sed -i -E "/^($IMAGE_LAYOUT)=/d" "$SETTINGS"
chown root:svoyak "$SETTINGS"
chmod 640 "$SETTINGS"

say "the game: compose file, Caddy, release script"
REPO="$(dirname "$HERE")"
install -m 644 "$REPO/compose.yaml" "$HOME_DIR/compose.yaml"
for file in Caddyfile release.sh geo-update.sh; do
  install -m 644 "$HERE/$file" "$HOME_DIR/deploy/$file"
done
install -m 755 "$HERE/release.sh" /usr/local/sbin/svoyak-release
cat > "$HOME_DIR/.env" <<ENV
DOMAIN=$DOMAIN
SVOYAK_DATA=$DATA_DIR
SVOYAK_ENV_FILE=$SETTINGS
SVOYAK_USER=$(id -u svoyak):$(id -g svoyak)
ENV

say "the monthly place table"
install -m 644 "$HERE/svoyak-geo.service" /etc/systemd/system/svoyak-geo.service
install -m 644 "$HERE/svoyak-geo.timer" /etc/systemd/system/svoyak-geo.timer
systemctl daemon-reload
systemctl enable svoyak-geo.timer

say "done — the next release starts it; then: docker compose --project-directory $HOME_DIR ps"
