#!/usr/bin/env bash
# Puts a release live (D-183). Installed by provision.sh as /usr/local/sbin/svoyak-release and
# run as root by the deploy key, which can run nothing else:
#   docker save svoyak:<release> | zstd | ssh deploy@<host> <release>
# Loads the image, makes it the live one, restarts the game and checks it answers; if it
# doesn't, the previous image goes back. Keeps the last three.
set -euo pipefail

RELEASE="${1:-}"
HOME_DIR=/opt/svoyak
COMPOSE=(docker compose --project-directory "$HOME_DIR")
IMAGE=svoyak
LIVE="$IMAGE:live"
# compose.yaml's SVOYAK_LOCAL_PORT.
HEALTH=http://127.0.0.1:7780/api/health
KEEP=3
# What the deploy names a release: <date>-<time>-<commit>.
NAMED='^[0-9]{8}-[0-9]{6}-[0-9a-f]{7,40}$'
# The files provision.sh installed from an older checkout; a release can't change them.
INSTALLED=(compose.yaml deploy/Caddyfile deploy/release.sh deploy/geo-update.sh)

say() { printf '[release] %s\n' "$*"; }

[[ "$RELEASE" =~ $NAMED ]] || { say "not a release name: '$RELEASE'"; exit 2; }

say "loading $IMAGE:$RELEASE"
loaded="$(zstd -dc | docker load)"
[ "$loaded" = "Loaded image: $IMAGE:$RELEASE" ] || { say "not the image expected: $loaded"; exit 1; }

# The installed copies are what runs; a release whose own differ needs provision.sh again.
container="$(docker create "$IMAGE:$RELEASE")"
for file in "${INSTALLED[@]}"; do
  if ! docker cp "$container:/app/$file" - | tar -xO | cmp -s - "$HOME_DIR/$file"; then
    say "warning: $file differs from the installed one — run deploy/provision.sh again"
  fi
done
docker rm "$container" >/dev/null

# The machine before Docker ran the game and Caddy as services; the first release retires them.
for unit in svoyak caddy; do
  if systemctl is-active --quiet "$unit" || systemctl is-enabled --quiet "$unit" 2>/dev/null; then
    say "retiring the $unit service"
    systemctl disable --now "$unit"
  fi
done

answers() {
  for _ in $(seq 1 60); do
    curl -fsS "$HEALTH" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

PREVIOUS="$(docker image inspect --format '{{.Id}}' "$LIVE" 2>/dev/null || true)"
docker tag "$IMAGE:$RELEASE" "$LIVE"
say "restarting"
"${COMPOSE[@]}" up -d --remove-orphans --quiet-pull

if answers; then
  say "live: $RELEASE"
  docker image ls "$IMAGE" --format '{{.Tag}}' | grep -E "$NAMED" | sort -r | tail -n +$((KEEP + 1)) \
    | xargs -r -I{} docker image rm "$IMAGE:{}" >/dev/null || true
  exit 0
fi

say "the new release did not answer — putting the previous one back"
if [ -n "$PREVIOUS" ]; then
  docker tag "$PREVIOUS" "$LIVE"
  "${COMPOSE[@]}" up -d
fi
docker image rm "$IMAGE:$RELEASE" >/dev/null || true
exit 1
