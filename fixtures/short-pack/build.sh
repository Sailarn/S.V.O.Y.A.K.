#!/bin/sh
# Builds the short pack: two short rounds and a final, text only, for a whole game played
# end to end in e2e. The result, svoyak-short.siq, is not kept in git.
set -eu
cd "$(dirname "$0")"
out="$(pwd)/svoyak-short.siq"
rm -f "$out"
zip -q -X "$out" content.xml
echo "$out"
