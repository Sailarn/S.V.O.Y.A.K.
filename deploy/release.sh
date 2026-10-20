#!/usr/bin/env bash
# Puts an uploaded release live (docs/hosting/), as the deploy user on the server:
#   release.sh <release folder under /opt/svoyak/releases>
# Installs its server's dependencies, points /opt/svoyak/current at it, restarts the game and
# checks it answers; if it doesn't, the previous release goes back. Keeps the last three.
set -euo pipefail

RELEASES=/opt/svoyak/releases
CURRENT=/opt/svoyak/current
NEW="$RELEASES/${1:?the release folder name}"
HEALTH=http://127.0.0.1:7780/api/health
KEEP=3

say() { printf '[release] %s\n' "$*"; }
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

cd "$NEW"
say "installing the server's dependencies"
CI=1 pnpm install --frozen-lockfile --filter @svoyak/server... --config.confirmModulesPurge=false

PREVIOUS="$(readlink -f "$CURRENT" || true)"
ln -sfn "$NEW" "$CURRENT.next" && mv -T "$CURRENT.next" "$CURRENT"
say "restarting"
sudo /usr/bin/systemctl restart svoyak

for _ in $(seq 1 30); do
  if curl -fsS "$HEALTH" >/dev/null 2>&1; then
    say "live: $(basename "$NEW")"
    ls -1dt "$RELEASES"/*/ | tail -n +$((KEEP + 1)) | xargs -r rm -rf
    exit 0
  fi
  sleep 1
done

say "the new release did not answer — putting the previous one back"
if [ -n "$PREVIOUS" ] && [ -d "$PREVIOUS" ]; then
  ln -sfn "$PREVIOUS" "$CURRENT.next" && mv -T "$CURRENT.next" "$CURRENT"
  sudo /usr/bin/systemctl restart svoyak
fi
exit 1
