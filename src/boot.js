// The part that is installed once. It starts the newest working version of the planner:
// either the copy inside the app, or a later one fetched by updates.js.
const { app, dialog } = require('electron');
const fs = require('fs'), path = require('path');
const builtin = path.join(__dirname, 'planner');
const root = path.join(app.getPath('userData'), 'updates'), stateFile = path.join(root, 'state.json');
const buildOf = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'build.json'), 'utf8')).build; } catch { return 0; } };
const read = () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } };
function write(s) { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(stateFile + '.tmp', JSON.stringify(s)); fs.renameSync(stateFile + '.tmp', stateFile); }

if (!app.requestSingleInstanceLock()) app.exit(0);
else start();

function start() {
  const s = { ready: 0, good: 0, tries: 0, bad: [], ...read() };
  const usable = b => b > buildOf(builtin) && !s.bad.includes(b) && buildOf(path.join(root, String(b))) === b;
  if (s.ready && s.ready !== s.good && s.tries >= 2) { s.bad.push(s.ready); s.ready = 0; s.tries = 0; } // never got going: undo it
  const pick = [s.ready, s.good].find(usable) || 0;
  if (pick && pick !== s.good) s.tries++;
  try { write(s); } catch {}
  globalThis.deskBoot = {
    shell: 1, root, build: pick || buildOf(builtin), source: app.isPackaged || process.env.DESK_TEST ? require('./package.json').updates : '',
    isBad: b => read().bad?.includes(b) || false,
    confirm() { if (pick) write({ ...read(), good: pick, tries: 0 }); },
    install(b) { write({ ...{ good: 0, bad: [] }, ...read(), ready: b, tries: 0 }); },
  };
  try { require(path.join(pick ? path.join(root, String(pick)) : builtin, 'main.js')); }
  catch (e) {
    if (!pick) { dialog.showErrorBox('Desk Planner could not start', e.message); return app.exit(1); }
    write({ ...read(), ready: 0, good: s.good === pick ? 0 : s.good, bad: [...s.bad, pick] });
    app.relaunch(); app.exit(0);
  }
}
