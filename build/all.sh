#!/bin/bash
# Builds one target: win | mac arm64 Desk-Planner-Mac.zip | mac x64 Desk-Planner-Mac-Intel.zip
set -e; cd "$(dirname "$0")/.."; RC=${RCODESIGN:-rcodesign}
if [ "$1" = win ]; then node build/pack.mjs win32 x64 >/dev/null 2>&1; find "dist/Desk Planner-win32-x64/locales" -name '*.pak' ! -name 'en-*' -delete; cd build; makensis -V2 win.nsi
else node build/pack.mjs darwin $2 >/dev/null 2>&1; cd "dist/Desk Planner-darwin-$2"; $RC sign "Desk Planner.app" >/dev/null 2>&1; rm -f ../$3; zip -1 -qry ../$3 "Desk Planner.app"; fi
echo "ok $*"
