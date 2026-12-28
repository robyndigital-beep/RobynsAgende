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
  # Put the newest version in straight away, so there is no update to wait for. If this fails, the planner updates itself later.
  echo "Getting the newest version"
  local data=${DESK_DATA:-$HOME/Library/Application Support/Desk Planner}
  DATA="$data" SRC="${DESK_RELEASE:-https://raw.githubusercontent.com/robyndigital-beep/RobynsAgende/main/release/}" ELECTRON_RUN_AS_NODE=1 \
    "${DESK_NODE:-$app/Contents/MacOS/Desk Planner}" -e '
    const fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");
    const get = async n => { const r = await fetch(process.env.SRC + n, { signal: AbortSignal.timeout(45000) }); if (!r.ok) throw new Error("server said " + r.status); return Buffer.from(await r.arrayBuffer()); };
    (async () => {
      const m = JSON.parse(await get("latest.json")), root = path.join(process.env.DATA, "updates"), state = path.join(root, "state.json");
      if (!Number.isInteger(m.build) || m.shell > 1) throw new Error("this version needs a fresh download");
      if (m.build < 2) return;
      const pack = await get("planner-" + m.build + ".gz");
      if (crypto.createHash("sha256").update(pack).digest("hex") !== m.sha256) throw new Error("the update was damaged");
      const dir = path.join(root, String(m.build)), tmp = dir + ".tmp";
      fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(path.join(tmp, "fonts"), { recursive: true });
      for (const [n, d] of Object.entries(JSON.parse(zlib.gunzipSync(pack)))) {
        if (!/^(fonts\/)?[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/.test(n)) throw new Error("unexpected file");
        fs.writeFileSync(path.join(tmp, n), Buffer.from(d, "base64"));
      }
      fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
      fs.writeFileSync(state, JSON.stringify({ ready: m.build, good: 0, tries: 0, bad: [] }));
      console.log("Newest version added (" + m.build + ")");
    })().catch(e => { console.log("Could not add the newest version: " + e.message + ". The planner will try again by itself."); });
  ' || true
  # An older copy somewhere else can open instead of this one. Say where it is; removing it is up to the person.
  local others; others=$(mdfind "kMDItemCFBundleIdentifier == 'uk.deskplanner.app'" 2>/dev/null | grep -vxF "$app" || true)
  if [ -n "$others" ]; then echo "Older copies found. Drag these to the Bin so they do not open by mistake:"; echo "$others"; fi
  open "$app"
  echo "Done. Desk Planner is in $apps and is opening now."
}
main
