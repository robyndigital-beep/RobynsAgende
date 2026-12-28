#!/bin/bash
# Installs Desk Planner on a Mac. Your lists, notes and CVs are stored elsewhere and are not touched.
main() {
  set -e
  local base=${DESK_BASE:-https://github.com/robyndigital-beep/RobynsAgende/releases/download/v1.4.0} zip sum need=13
  [ "$(uname -s)" = Darwin ] || { echo "This is for Macs only."; exit 1; }
  if [ "$(sw_vers -productVersion | cut -d. -f1)" -lt "$need" ]; then echo "Desk Planner needs macOS $need or later. Nothing was changed."; exit 1; fi
  if [ "$(uname -m)" = arm64 ] || [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]; then zip=Desk-Planner-Mac.zip sum=0fbbda72b4a71a0cbdf5adbc447b7a931a21569dd4be7b6d8f3b9fae21570463
  else zip=Desk-Planner-Mac-Intel.zip sum=3665e3007fe0de98e2f1d177e9d50cdbf0de872bdf48207ebe41d1c4bf1b082e; fi
  local apps=${DESK_APPS:-/Applications}
  [ -w "$apps" ] || { apps="$HOME/Applications"; mkdir -p "$apps"; }
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  echo "Downloading Desk Planner (about 135 MB)"
  curl -fL --progress-bar --retry 3 -o "$tmp/app.zip" "$base/$zip" || { echo "The download failed. Nothing was changed. Check your internet and try again."; exit 1; }
  [ "$(shasum -a 256 "$tmp/app.zip" | cut -d' ' -f1)" = "$sum" ] || { echo "The download was damaged. Nothing was changed. Try again."; exit 1; }
  ditto -x -k "$tmp/app.zip" "$tmp/new"
  [ -d "$tmp/new/Desk Planner.app" ] || { echo "The download was incomplete. Nothing was changed."; exit 1; }
  # Close the old copy, even if it has stopped responding.
  if pkill -x "Desk Planner"; then sleep 2; pkill -9 -x "Desk Planner" || true; fi
  local app="$apps/Desk Planner.app"
  if [ -e "$app" ]; then mv "$app" "$tmp/old.app"; fi
  if ! mv "$tmp/new/Desk Planner.app" "$app"; then
    if [ -e "$tmp/old.app" ]; then mv "$tmp/old.app" "$app"; fi
    echo "Could not put it in $apps. Your old copy is still there."; exit 1
  fi
  open "$app"
  echo "Done. Desk Planner is in $apps and is opening now."
}
main
