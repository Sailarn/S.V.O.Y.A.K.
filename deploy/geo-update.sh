#!/bin/sh
# Refreshes the place table (D-170) from DB-IP's free city file, inside the running game's
# container (D-183), monthly by svoyak-geo.timer:
#   docker compose exec -T svoyak sh /app/deploy/geo-update.sh
# DB-IP publishes a month's file on its first day; until it is up, last month's is taken.
# IP geolocation by DB-IP (https://db-ip.com), CC BY 4.0.
set -eu

TARGET="$SVOYAK_DATA_DIR/geo/places.sqlite"
SERVER="$(cd "$(dirname "$0")/../packages/server" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fetch() {
  curl -fsS --retry 3 -o "$WORK/city.csv.gz" \
    "https://download.db-ip.com/free/dbip-city-lite-$1.csv.gz"
}

LAST_MONTH="$(node -e 'const day = new Date(); day.setUTCDate(1); day.setUTCMonth(day.getUTCMonth() - 1); console.log(day.toISOString().slice(0, 7))')"
fetch "$(date -u +%Y-%m)" || fetch "$LAST_MONTH"
mkdir -p "$(dirname "$TARGET")"
cd "$SERVER"
node --import tsx src/geo/importDbip.ts "$WORK/city.csv.gz" "$TARGET"
