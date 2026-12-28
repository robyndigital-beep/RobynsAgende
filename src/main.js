const { app, BrowserWindow, Tray, Menu, Notification, clipboard, dialog, globalShortcut, safeStorage, ipcMain, nativeImage, screen, shell } = require('electron');
const fs = require('fs'), path = require('path');
const tidy = require('./tidy'), duplicates = require('./duplicates'), assistant = require('./assistant');
const calendar = require('./calendar'), mail = require('./mail'), updates = require('./updates'), cvfile = require('./cvfile'), peek = require('./peek'), remind = require('./remind'), share = require('./sync');
const boot = globalThis.deskBoot;
const MAC = process.platform === 'darwin', WIN = process.platform === 'win32';
const SHORTCUT = 'CommandOrControl+Alt+P';
let win, tray, raised = false, quitting = false, lastScan = [], lastGroups = [];

app.on('second-instance', () => raise());
app.on('activate', () => raise()); // clicking the Dock icon, or opening the app again

/* ---------- startup log, for working out problems on someone else's laptop ---------- */
const t0 = Date.now();
function log(...a) {
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'desk-planner.log'), `${new Date().toISOString()} +${Date.now() - t0}ms ${a.join(' ')}\n`); } catch {}
}
process.on('uncaughtException', e => { log('error', e.stack); if (!win) dialog.showErrorBox('Desk Planner could not start', e.message); });
process.on('unhandledRejection', e => log('rejection', e?.stack || e));

/* ---------- saved data ---------- */
const file = n => path.join(app.getPath('userData'), n);
function readJson(n) { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return null; } }
function writeJson(n, data) {
  const tmp = file(n + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, file(n));
}
function loadPlanner() {
  const d = readJson('planner.json');
  if (d) { writeJson('planner.backup.json', d); return d; }
  return readJson('planner.backup.json');
}

/* ---------- keeping the window on the desktop, behind everything ---------- */
let setWindowPos, level = null;
function setLevel(below) { // changing the level can move focus, so only do it when it is different
  if (level === below) return;
  level = below; below ? win.setAlwaysOnTop(true, 'normal', -1) : win.setAlwaysOnTop(false);
}
if (WIN) {
  try {
    const koffi = require('koffi');
    setWindowPos = koffi.load('user32.dll').func(
      'bool __stdcall SetWindowPos(intptr_t hWnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)');
  } catch (e) { console.error('Could not load window helper:', e.message); }
}
function sink() {
  raised = false;
  if (!win || win.isDestroyed()) return;
  if (MAC) setLevel(true); // one level below ordinary windows, still clickable
  else if (setWindowPos) {
    // HWND_BOTTOM, with SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE
    setWindowPos(win.getNativeWindowHandle().readBigInt64LE(0), 1, 0, 0, 0, 0, 0x13);
  }
}
function raise() {
  if (!win || win.isDestroyed()) return;
  raised = true;
  if (MAC) setLevel(false);
  if (win.isMinimized()) win.restore();
  win.show(); win.moveTop(); win.focus();
}
function toggle() { raised && win.isFocused() ? sink() : raise(); }

function fit() {
  const { bounds, workArea } = screen.getPrimaryDisplay();
  // On a Mac we run underneath the Dock and pad the page so nothing hides behind it.
  const b = MAC ? { x: bounds.x, y: workArea.y, width: bounds.width, height: bounds.y + bounds.height - workArea.y } : workArea;
  win.setBounds(b);
  win.webContents.send('insets', {
    left: workArea.x - b.x,
    right: b.x + b.width - workArea.x - workArea.width,
    bottom: b.y + b.height - workArea.y - workArea.height,
  });
}
function createWindow() {
  win = new BrowserWindow({
    ...screen.getPrimaryDisplay().workArea,
    show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, hasShadow: false, roundedCorners: false,
    enableLargerThanScreen: true, hiddenInMissionControl: true, backgroundColor: '#2b2522',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  if (MAC) win.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('did-finish-load', fit);
  win.once('ready-to-show', () => {
    log('window ready');
    // Opened by hand: come to the front so it is clearly running. At login: go straight to the background.
    if (MAC && !app.getLoginItemSettings().wasOpenedAtLogin) raise(); else { win.showInactive(); sink(); }
    setTimeout(afterShown, 1500);
  });
  win.on('unresponsive', () => log('window unresponsive'));
  win.webContents.on('render-process-gone', (_, d) => { log('page stopped', d.reason); win.reload(); });
  win.webContents.on('did-fail-load', (_, code, text) => log('page failed to load', code, text));
  win.on('focus', () => { if (!raised) sink(); });
  win.on('blur', () => setImmediate(sink));
  win.on('close', e => { if (!quitting) e.preventDefault(); });
}

/* ---------- requests from the page ---------- */
const PLACES = { Desktop: 'desktop', Documents: 'documents', Downloads: 'downloads', Pictures: 'pictures', Music: 'music', Videos: 'videos' };
const places = names => names.map(name => ({ name, dir: app.getPath(PLACES[name]) }))
  .filter(p => p.dir !== app.getPath('home'));
ipcMain.on('load', e => { e.returnValue = loadPlanner(); });
ipcMain.on('save', (_, d) => writeJson('planner.json', d));
ipcMain.on('save-now', (e, d) => { writeJson('planner.json', d); e.returnValue = true; });
ipcMain.handle('open', (_, name) => Object.hasOwn(PLACES, name) && shell.openPath(app.getPath(PLACES[name])));
ipcMain.handle('tidy-scan', () => {
  const r = tidy.scan(places(['Desktop', 'Downloads', 'Documents', 'Pictures']));
  lastScan = r.files;
  return { errors: r.errors, canUndo: !!readJson('tidy.json')?.length, files: r.files.map(({ dir, ...f }) => f) };
});
ipcMain.handle('tidy-move', (_, ids) => {
  const { moved, failed } = tidy.move(lastScan.filter(f => ids.includes(f.id)));
  lastScan = [];
  if (moved.length) writeJson('tidy.json', moved);
  return { moved: moved.length, failed };
});
ipcMain.handle('tidy-undo', () => {
  const { restored, left } = tidy.undo(readJson('tidy.json') || []);
  writeJson('tidy.json', left);
  return { restored, left: left.length };
});
ipcMain.handle('dup-find', async e => {
  const r = await duplicates.find(places(Object.keys(PLACES)), n => e.sender.send('dup-progress', n));
  lastGroups = r.groups;
  return r;
});
ipcMain.handle('dup-remove', async (_, paths) => {
  const r = await duplicates.remove(lastGroups, paths, p => shell.trashItem(p));
  lastGroups = [];
  return r;
});
// Only files from the list on screen can be looked at: a number from the tidy scan, or a path from the duplicates search.
ipcMain.handle('peek', (_, how, f) => {
  const t = typeof f === 'number' ? lastScan.find(x => x.id === f) : null;
  const p = t ? path.join(t.dir, t.name) : lastGroups.flat().find(x => x.path === f)?.path;
  if (!p || !fs.existsSync(p) || !['look', 'open', 'show'].includes(how)) return null;
  return peek[how](p);
});
const SUGGEST = process.env.DESK_SUGGEST || 'https://desk-planner-suggestions.netlify.app/';
ipcMain.handle('suggest', async (_, s) => {
  const cut = (v, n) => String(v || '').slice(0, n);
  const body = new URLSearchParams({ 'form-name': 'suggestion', kind: cut(s.kind, 60), message: cut(s.message, 3000), email: cut(s.email, 120), version: String(boot?.build || '') });
  try { return (await fetch(SUGGEST, { method: 'POST', body, signal: AbortSignal.timeout(20000) })).ok; } catch (e) { log('suggest', e.message); return false; }
});
/* The Claude key is encrypted by the laptop's own key store and never handed to the page. */
const keyFile = () => file('claude.key');
function readKey() { try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { return ''; } }
ipcMain.handle('key-has', () => fs.existsSync(keyFile()));
ipcMain.handle('key-set', (_, k) => {
  k = String(k).trim();
  if (!k) { fs.rmSync(keyFile(), { force: true }); return 'removed'; }
  if (!k.startsWith('sk-ant-')) return 'invalid';
  if (!safeStorage.isEncryptionAvailable()) return 'unavailable';
  fs.writeFileSync(keyFile(), safeStorage.encryptString(k), { mode: 0o600 });
  return 'saved';
});
ipcMain.handle('ai-run', (_, job, about, withCalendar) => {
  const key = readKey();
  return key ? assistant.run(key, job, about, withCalendar ? agendaText() : '') : { status: 'failed', text: 'Add your Claude key in Settings first.' };
});
// Without a key: copy the request, open the person's own Claude, and read the answer back when they ask.
ipcMain.handle('hand-out', async (_, kind, ref, req) => {
  if (!['job', 'cv', 'info'].includes(kind)) return;
  clipboard.writeText(assistant.handOut(kind, ref, { ...req, agenda: req?.withCalendar ? agendaText() : '' }));
  await shell.openExternal('https://claude.ai/new');
});
ipcMain.handle('hand-in', async (_, kind, ref) => assistant.handIn(kind, ref, String(await clipboard.readText()).slice(0, 500000)));
ipcMain.handle('open-link', (_, url) => { if (/^https?:\/\//i.test(url)) return shell.openExternal(url); });
ipcMain.handle('copy', (_, text) => clipboard.writeText(String(text)));
ipcMain.handle('open-email', async (_, { to, subject, body }, from) => {
  if (MAC && from) { try { await mail.draft({ to, subject, body }, from); return true; } catch {} }
  const enc = s => encodeURIComponent(s.replace(/\r?\n/g, '\r\n'));
  const base = `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${enc(subject)}`;
  const full = `${base}&body=${enc(body)}`;
  const fits = full.length < 1900; // Windows cuts off longer email links
  if (!fits) clipboard.writeText(body);
  shell.openExternal(fits ? full : base);
  return fits;
});
/* ---------- the phone: a scrambled shared copy, only after the person sets it up ---------- */
const PHONE = process.env.DESK_PHONE || 'https://desk-planner-phone.netlify.app';
let code = null, codeKeys = null, memo = {};
function phoneCode() { if (code === null) { try { code = safeStorage.decryptString(fs.readFileSync(file('phone.key'))); } catch { code = ''; } } return code; }
const phoneKeys = async () => codeKeys ??= await share.keys(phoneCode());
async function phoneShow() {
  const url = `${PHONE}/#${phoneCode()}`;
  return { code: share.showCode(phoneCode()), url, qr: await require('qrcode').toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: 'M' }) };
}
ipcMain.handle('phone-get', () => ({ on: !!phoneCode(), doc: readJson('sync.json') }));
ipcMain.handle('phone-on', () => {
  if (!safeStorage.isEncryptionAvailable()) return false;
  if (!phoneCode()) { code = share.newCode(); codeKeys = null; memo = {}; fs.writeFileSync(file('phone.key'), safeStorage.encryptString(code), { mode: 0o600 }); }
  return true;
});
ipcMain.handle('phone-show', phoneShow);
ipcMain.handle('phone-sync', async (_, doc) => {
  if (!phoneCode()) return null;
  try { const r = await share.round(PHONE, await phoneKeys(), doc, { make: true, memo }); if (!phoneCode()) return null; writeJson('sync.json', r); return r; }
  catch (e) { log('phone', e.message); return null; }
});
ipcMain.handle('phone-off', async () => {
  try { const r = await fetch(`${PHONE}/shared/${(await phoneKeys()).place}`, { method: 'DELETE', signal: AbortSignal.timeout(20000) }); if (!r.ok) return false; } catch { return false; }
  code = ''; codeKeys = null; memo = {}; for (const f of ['phone.key', 'sync.json']) fs.rmSync(file(f), { force: true });
  return true;
});
/* ---------- reminders ---------- */
let want = [], where = 'off', syncing = null, again = null;
function pop(title, body) {
  const script = () => MAC && remind.osa('on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv) sound name "Glass"\nend run', [title, body]).catch(e => log('notify', e.message));
  if (!Notification.isSupported()) return script();
  const n = new Notification({ title, body }); n.on('click', () => raise()); n.on('failed', (_, e) => { log('notify', e); script(); }); n.show();
}
function tickReminders() {
  if (where !== 'laptop') return;
  const shown = readJson('shown.json') || {}, now = remind.due(want, shown);
  if (!now.length) return;
  for (const x of now) shown[x.key + x.at] = x.at;
  for (const k in shown) if (shown[k] < Date.now() - 864e5) delete shown[k];
  writeJson('shown.json', shown);
  for (const x of now.slice(0, 5)) pop(x.title, x.note);
}
const phoneOsa = process.env.DESK_OSA ? (s, a) => new Promise((ok, no) => require('child_process').execFile(process.env.DESK_OSA, a, (e, o) => e ? no(new Error('denied')) : ok(o))) : remind.osa;
async function syncReminders(w, list, done) {
  where = w; want = list; tickReminders();
  const have = readJson('phone.json') || {};
  if (w !== 'phone' && !Object.keys(have).length) return '';
  try { await remind.toPhone(have, w === 'phone' ? list : [], done, phoneOsa, h => writeJson('phone.json', h)); return ''; }
  catch (e) { log('reminders', e.message); return e.message === 'denied' ? 'Reminders access is off. Turn it on in System Settings > Privacy & Security > Automation > Desk Planner.' : 'Could not reach the Reminders app. Open Reminders, then try again.'; }
}
ipcMain.handle('remind', async (_, ...a) => { // one at a time; only the newest list matters
  again = a; if (syncing) return syncing;
  syncing = (async () => { let r = ''; while (again) { const x = again; again = null; r = await syncReminders(...x); } return r; })();
  try { return await syncing; } finally { syncing = null; }
});
ipcMain.handle('remind-test', async (_, w) => {
  if (w !== 'phone') { pop('AGENDE: Your reminders are working', ''); return ''; }
  const at = Math.ceil(Date.now() / 6e4) * 6e4 + 6e4;
  try { const h = {}; await remind.toPhone(h, [{ key: 'test', at, title: 'AGENDE: Your reminders are working', note: 'Tick this off.' }], [], phoneOsa); return h.test ? '' : 'failed'; } catch (e) { return e.message; }
});
/* ---------- calendars: links are private, so they are stored encrypted ---------- */
const linkFile = () => file('calendars.dat');
let links = [], events = {}, state = {};
function readLinks() { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(linkFile()))); } catch { return []; } }
function writeLinks() { fs.writeFileSync(linkFile(), safeStorage.encryptString(JSON.stringify(links)), { mode: 0o600 }); }
const calendarInfo = () => ({
  links: links.map(l => ({ id: l.id, area: l.area, host: new URL(l.url).hostname, error: state[l.id] || '' })),
  events: links.flatMap(l => (events[l.id] || []).map(e => ({ ...e, area: l.area }))).sort((a, b) => a.start - b.start),
});
async function refreshCalendars() {
  await Promise.all(links.map(async l => {
    try { events[l.id] = await calendar.load(l.url); state[l.id] = ''; }
    catch (e) { state[l.id] = e.message; } // keep showing the last good copy
  }));
  writeJson('calendar-cache.json', events);
  if (win && !win.isDestroyed()) win.webContents.send('calendar', calendarInfo());
}
function agendaText() {
  const now = Date.now(), end = now + 14 * 864e5, day = { weekday: 'short', day: 'numeric', month: 'short' }, time = { hour: '2-digit', minute: '2-digit' };
  return calendarInfo().events.filter(e => e.start <= end && (e.allDay ? new Date(e.to + 'T23:59').getTime() : e.end) >= now).slice(0, 200).map(e => {
    const s = new Date(e.start), when = s.toLocaleDateString('en-GB', day);
    return e.allDay ? `${when}, all day: ${e.title}` : `${when}, ${s.toLocaleTimeString('en-GB', time)} to ${new Date(e.end).toLocaleTimeString('en-GB', time)}: ${e.title}`;
  }).join('\n') || 'Nothing booked.';
}
ipcMain.handle('cal-get', calendarInfo);
ipcMain.handle('cal-refresh', refreshCalendars);
ipcMain.handle('cal-add', async (_, area, raw) => {
  if (!safeStorage.isEncryptionAvailable()) return "Your laptop's secure storage is not available, so the link was not saved.";
  try {
    const url = calendar.cleanUrl(raw);
    if (links.some(l => l.url === url && l.area === area)) return 'That calendar is already linked.';
    const l = { id: require('crypto').randomUUID(), area, url };
    events[l.id] = await calendar.load(url);
    links.push(l); writeLinks(); writeJson('calendar-cache.json', events);
    win.webContents.send('calendar', calendarInfo());
    return '';
  } catch (e) { return e.message; }
});
ipcMain.handle('cal-remove', (_, id) => {
  links = links.filter(l => l.id !== id); delete events[id]; delete state[id];
  writeLinks(); writeJson('calendar-cache.json', events);
  win.webContents.send('calendar', calendarInfo());
});

/* ---------- email, through the Mac's Mail app ---------- */
const mailFail = e => ({ error: e.message === 'denied' ? 'Mail access is off. Turn it on in System Settings > Privacy & Security > Automation > Desk Planner.' : 'Could not read from the Mail app. Open Mail, then try again.' });
ipcMain.handle('mail-accounts', async () => {
  if (!MAC) return { error: 'Linking email works on a Mac, through its Mail app.' };
  try { return { accounts: await mail.accounts() }; } catch (e) { return mailFail(e); }
});
ipcMain.handle('mail-inbox', async (_, names) => {
  if (!MAC || !names.length) return {};
  try { const boxes = await mail.inbox(names); return boxes ? { boxes } : { closed: true }; } catch (e) { return mailFail(e); }
});
ipcMain.handle('mail-open', (_, id) => id ? shell.openExternal(`message://${encodeURIComponent(`<${id}>`)}`) : shell.openPath('/System/Applications/Mail.app'));
/* ---------- CVs ---------- */
const NO_KEY = { error: 'Connect Claude in Settings first.' };
ipcMain.handle('cv-write', (_, req) => { const key = readKey(); return key ? assistant.writeCv(key, req) : NO_KEY; });
ipcMain.handle('cv-import', async () => {
  const key = readKey(); if (!key) return NO_KEY;
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }], buttonLabel: 'Use this' });
  if (r.canceled || !r.filePaths[0]) return {};
  const pdf = fs.readFileSync(r.filePaths[0]);
  if (pdf.length > 10e6 || pdf.subarray(0, 5).toString() !== '%PDF-') return { error: 'Choose a PDF smaller than 10 MB.' };
  return assistant.readCv(key, pdf.toString('base64'));
});
ipcMain.handle('cv-save', (_, req) => cvfile.save(req));
ipcMain.handle('cv-open', (_, f) => cvfile.open(f));
ipcMain.handle('cv-show', (_, f) => cvfile.show(f));
ipcMain.handle('cv-bin', (_, f) => cvfile.bin(f));

/* ---------- updates ---------- */
async function checkUpdates() {
  const s = await updates.check();
  if (s.error) log('update', s.error);
  if (!win.isDestroyed()) win.webContents.send('update', s);
  return { ...s, build: boot?.build };
}
ipcMain.handle('version', () => boot?.build ?? 0);
ipcMain.handle('update-check', checkUpdates);
ipcMain.handle('update-apply', () => { app.relaunch(); app.quit(); });
ipcMain.once('page-ok', () => { boot?.confirm(); log('page ok'); });
const loginOn = () => app.getLoginItemSettings().openAtLogin;
function setLogin(on) { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on }); }
ipcMain.handle('login-get', loginOn);
ipcMain.handle('login-set', (_, on) => { setLogin(!!on); return loginOn(); });

// Anything that might wait on the keychain, the network or macOS happens once the planner is on screen.
let firstRun = false;
function afterShown() {
  log('loading links');
  links = readLinks();
  win.webContents.send('calendar', calendarInfo());
  refreshCalendars(); setInterval(refreshCalendars, 15 * 60e3); setInterval(tickReminders, 15e3);
  if (firstRun) { try { setLogin(true); } catch (e) { log('login item', e.message); } }
  log('started');
  checkUpdates(); setInterval(checkUpdates, 10 * 60e3);
}
app.whenReady().then(() => {
  log('starting build', boot?.build, process.platform, process.arch, process.getSystemVersion());
  // The Edit menu is what makes copy, paste and undo work on a Mac.
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
  firstRun = !fs.existsSync(file('planner.json'));
  events = readJson('calendar-cache.json') || {};
  createWindow();
  screen.on('display-metrics-changed', fit);
  screen.on('display-added', fit);
  screen.on('display-removed', fit);
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')).resize({ width: 18, height: 18 }));
  tray.setToolTip('Desk Planner');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Bring planner to front', accelerator: SHORTCUT, registerAccelerator: false, click: raise },
    { label: 'Show or hide planner', click: () => { if (win.isVisible()) win.hide(); else { win.showInactive(); sink(); } } },
    { type: 'separator' },
    { label: 'Quit Desk Planner', click: () => app.quit() },
  ]));
  if (!MAC) tray.on('click', raise);
  globalShortcut.register(SHORTCUT, toggle);
});
app.on('before-quit', () => { quitting = true; });
