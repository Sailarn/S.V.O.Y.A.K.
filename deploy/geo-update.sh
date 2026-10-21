#!/usr/bin/env bash
# Refreshes the place table (D-170) from DB-IP's free city file, monthly by svoyak-geo.timer.
# DB-IP publishes a month's file on its first day; until it is up, last month's is taken.
# IP geolocation by DB-IP (https://db-ip.com), CC BY 4.0.
set -euo pipefail

TARGET=/var/lib/svoyak/geo/places.sqlite
SERVER=/opt/svoyak/current/packages/server
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fetch() {
  curl -fsS --retry 3 -o "$WORK/city.csv.gz" \
    "https://download.db-ip.com/free/dbip-city-lite-$1.csv.gz"
}

fetch "$(date -u +%Y-%m)" || fetch "$(date -u -d 'last month' +%Y-%m)"
mkdir -p "$(dirname "$TARGET")"
cd "$SERVER"
node_modules/.bin/tsx src/geo/importDbip.ts "$WORK/city.csv.gz" "$TARGET"
