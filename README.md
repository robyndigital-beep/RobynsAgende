# Desk Planner

A planner that sits on the desktop background: lists, goals, calendars, email and jobs for Claude.

- `src/` is the planner. `src/boot.js` is the only part fixed inside the installed app.
- `release/` is what installed planners check for updates.

To publish an update: raise `deskBuild` in `package.json`, run `npm run build -- "what changed"`, then commit and push `release/` to the main branch.
To make installers: `npm run build`, then `bash build/all.sh mac arm64 Desk-Planner-Mac.zip` (needs `rcodesign`).

## Install on a Mac

Open Terminal, paste this line and press Return:

```bash
curl -fsSL https://raw.githubusercontent.com/robyndigital-beep/RobynsAgende/main/install.sh | bash
```
