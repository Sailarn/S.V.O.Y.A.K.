#!/bin/sh
# Builds the test pack: content.xml and the media folders, zipped the way SIGame lays out
# a .siq. The result, svoyak-test.siq, is not kept in git — build it when you need it.
set -eu
cd "$(dirname "$0")"
out="$(pwd)/svoyak-test.siq"
rm -f "$out"
zip -q -X "$out" content.xml
(cd media && zip -q -X -r "$out" Images Audio Video)
echo "$out"
