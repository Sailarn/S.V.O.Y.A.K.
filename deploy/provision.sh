#!/usr/bin/env bash
# Sets up a fresh Ubuntu 24.04 machine to host S.V.O.Y.A.K (docs/hosting/). Run once as
# root, again any time: every step leaves what is already right alone.
#   sudo DOMAIN=svoyak.swedencentral.cloudapp.azure.com DEPLOY_KEY="ssh-ed25519 …" ./provision.sh
set -euo pipefail

DOMAIN="${DOMAIN:?the public name, e.g. svoyak.swedencentral.cloudapp.azure.com}"
DEPLOY_KEY="${DEPLOY_KEY:?the public half of the deploy key}"
HERE="$(cd "$(dirname "$0")" && pwd)"
NODE_MAJOR=24
SWAP_FILE=/swapfile
SWAP_SIZE=2G

say() { printf '[provision] %s\n' "$*"; }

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

say "packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl gnupg debian-keyring debian-archive-keyring \
  apt-transport-https ffmpeg fail2ban unattended-upgrades rsync

if ! node --version 2>/dev/null | grep -q "^v$NODE_MAJOR\."; then
  say "node $NODE_MAJOR"
  curl -fsSL "https://deb.nodesource.com/setup_$NODE_MAJOR.x" | bash -
  apt-get install -y -q nodejs
fi
corepack enable

if ! command -v caddy >/dev/null; then
  say "caddy"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

say "security updates and the ssh guard"
dpkg-reconfigure -f noninteractive unattended-upgrades
systemctl enable --now fail2ban

say "logs kept small"
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' > /etc/systemd/journald.conf.d/svoyak.conf
systemctl restart systemd-journald

say "users and folders"
id svoyak >/dev/null 2>&1 || useradd --system --home /var/lib/svoyak --shell /usr/sbin/nologin svoyak
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
install -d -o svoyak -g svoyak -m 750 /var/lib/svoyak
install -d -o deploy -g deploy -m 755 /opt/svoyak /opt/svoyak/releases
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
echo "$DEPLOY_KEY" > /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
# The deploy user may restart the game and nothing else.
cat > /etc/sudoers.d/svoyak-deploy <<'SUDO'
deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart svoyak, /usr/bin/systemctl is-active svoyak
SUDO
chmod 440 /etc/sudoers.d/svoyak-deploy
visudo -cf /etc/sudoers.d/svoyak-deploy

say "settings"
install -d -m 750 -o root -g svoyak /etc/svoyak
if [ ! -f /etc/svoyak/env ]; then
  cat > /etc/svoyak/env <<ENV
PORT=7780
HOST=127.0.0.1
SVOYAK_DATA_DIR=/var/lib/svoyak
SVOYAK_CLIENT_DIR=/opt/svoyak/current/packages/client/dist
SVOYAK_ADMIN_DIR=/opt/svoyak/current/packages/admin/dist
SVOYAK_PUBLIC_URL=https://$DOMAIN
SVOYAK_TRUST_PROXY=1
ENV
fi
chown root:svoyak /etc/svoyak/env
chmod 640 /etc/svoyak/env

say "service and https"
install -m 644 "$HERE/svoyak.service" /etc/systemd/system/svoyak.service
install -m 644 "$HERE/svoyak-geo.service" /etc/systemd/system/svoyak-geo.service
install -m 644 "$HERE/svoyak-geo.timer" /etc/systemd/system/svoyak-geo.timer
sed "s/{\$DOMAIN}/$DOMAIN/" "$HERE/Caddyfile" > /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable svoyak
systemctl enable svoyak-geo.timer
systemctl reload-or-restart caddy

say "done — deploy a release, then: systemctl status svoyak caddy"
