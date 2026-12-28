/* The planner on a phone. The same to-dos, goals, notes and calendar as the laptop. */
const SPOT = 'planner', blank = () => ({ name: '', off: [], tasks: [], goals: [], notes: [], focus: {}, cover: 'oxblood', profiles: { Business: { cover: 'black' }, University: { cover: 'navy' }, Personal: { cover: 'sage' } }, area: 'Home', tab: 'Today' });
const stored = (() => { try { return JSON.parse(localStorage.getItem(SPOT)) || {}; } catch { return {}; } })();
const S = Object.assign(blank(), stored.S);
let doc = stored.doc || {}, code = stored.code || '', shareKeys = null, memo = {}, lastSync = stored.lastSync || 0, trouble = '', stay = !!stored.here;
let today = key(new Date()), editGoal = null, openGoal = null, openNote = null, day = today, month = 0, cal = { events: doc.events?.v || [] };
const TABS = ['Today', 'Calendar', 'Goals', 'Notes'], tabsOn = () => TABS.filter(t => t === 'Today' || on(t));
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/* ---------- keeping and sharing ---------- */
const keep = () => { try { localStorage.setItem(SPOT, JSON.stringify({ S, doc, code, lastSync, here: stay })); } catch { trouble = 'This phone is out of space, so changes may not be kept.'; } };
let soon;
function save() { Sync.note(doc, S); keep(); clearTimeout(soon); soon = setTimeout(syncNow, 1200); }
let busy = false, again = false, later = false;
const typing = () => dlg.open || document.activeElement?.matches('input,textarea,select');
async function syncNow() {
  if (!code || busy) { again = busy; return; }
  busy = true;
  try {
    const got = await Sync.round('', shareKeys ??= await Sync.keys(code), doc, { memo });
    if (!got) return leave('This phone was disconnected from your laptop. To use it again, open Settings on your laptop and choose My phone.');
    Sync.note(doc, S); doc = Sync.merge(doc, got); lastSync = Date.now(); trouble = '';
    cal.events = doc.events?.v || [];
    const changed = Sync.apply(S, doc); keep();
    if (changed || !cal.seen || cal.seen !== doc.events?.t) { cal.seen = doc.events?.t; if (typing()) later = true; else render(); }
    if (!Sync.same(doc, got)) again = true;
  } catch { trouble = 'Not connected. Your changes are kept here and will be sent when you are back online.'; }
  finally { busy = false; status(); if (again) { again = false; clearTimeout(soon); soon = setTimeout(syncNow, 1200); } }
}
function status() { const s = $('#status'); if (s) s.textContent = trouble || (lastSync ? `Up to date with your laptop at ${time(lastSync)}, ${fmt(new Date(lastSync), { day: 'numeric', month: 'long' })}.` : ''); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { newDay(); syncNow(); } });
addEventListener('online', syncNow);
setInterval(() => { if (!document.hidden) { newDay(); syncNow(); } }, 60e3);
setInterval(() => { if (later && !typing()) { later = false; render(); } }, 1500);
function newDay() { const k = key(new Date()); if (k !== today) { if (day === today) day = k; today = k; if (!typing()) render(); else later = true; } }

/* ---------- first time ---------- */
const gate = $('#gate');
function show(...kids) { gate.replaceChildren(h('div', { className: 'plate' }, ...kids)); gate.hidden = false; for (const x of document.querySelectorAll('header,main,nav')) x.hidden = true; glide(gate.firstChild); }
function empty() { code = ''; doc = {}; shareKeys = null; memo = {}; stay = false; localStorage.removeItem(SPOT); for (const k in S) delete S[k]; Object.assign(S, blank()); }
function leave(why) { empty(); if (dlg.open) dlg.close(); if (location.hash) history.replaceState(null, '', './'); askCode(why); }
function askCode(why) {
  const msg = h('p', { role: 'status' }, why || ''), input = h('input', { 'aria-label': 'My code', placeholder: 'My code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false });
  show(h('h1', {}, 'Welcome to your planner'), h('p', {}, 'On your laptop, open Settings in the planner and choose Set up my phone. Then paste or type the code it shows.'),
    h('form', { onsubmit: e => { e.preventDefault(); const c = Sync.cleanCode(input.value); if (!c) { msg.textContent = 'That code is not right yet. It has 24 letters and numbers.'; return input.focus(); } msg.textContent = 'Opening your planner'; connect(c, msg); } }, input, h('button', { className: 'solid' }, 'Open my planner')), msg);
}
async function connect(c, msg) {
  let got; const k = await Sync.keys(c);
  try { got = await Sync.round('', k, {}, { memo: memo = {} }); }
  catch { const again = 'Could not get online. Check your signal, then try again.'; if (msg) msg.textContent = again; else askCode(again); return; }
  if (!got) { const no = 'That code no longer works. Your laptop will show you a new one.'; if (msg) msg.textContent = no; else askCode(no); return; }
  const m = memo; empty(); memo = m; code = c; shareKeys = k; doc = got; Sync.apply(S, doc); cal.events = doc.events?.v || []; lastSync = Date.now(); keep();
  document.documentElement.dataset.cover = S.cover;
  installed ? enter() : guide();
}
function guide() {
  const copied = h('p', { role: 'status', className: 'small' });
  const copyIt = h('button', { className: 'quiet', onclick: async () => { try { await navigator.clipboard.writeText(Sync.showCode(code)); copied.textContent = 'Copied. Paste it in if the planner asks for a code.'; } catch { copied.textContent = Sync.showCode(code); } } }, 'Copy my code');
  show(S.name ? h('div', { className: 'stamp' }, crest(S.name)) : null, h('h1', {}, S.name ? `Hello, ${firstName()}` : 'Your planner is ready'), h('p', {}, 'Put it on your Home Screen and it opens like any other app.'),
    h('ol', {}, (apple ? ['Tap Share at the bottom of Safari. It may be inside the menu with three dots.', 'Choose Add to Home Screen, then Add.', 'Open Planner from your Home Screen.'] : ['Open the browser menu, the three dots.', 'Choose Add to Home screen or Install app.', 'Open Planner from your Home screen.']).map(x => h('li', {}, x))),
    apple && copyIt, copied, h('button', { className: 'solid', onclick: () => { stay = true; keep(); enter(); } }, 'Use it here for now'));
}
function enter() { gate.hidden = true; gate.replaceChildren(); for (const x of document.querySelectorAll('header,main,nav')) x.hidden = false; if (installed && location.hash) history.replaceState(null, '', './'); render(); syncNow(); }

/* ---------- to-dos ---------- */
function taskRow(t) {
  const goal = S.goals.find(g => g.id === t.goal), bits = [dueLabel(t), isHome() && [mark(t.area), t.area], S.tab !== 'Goals' && goal?.name].filter(Boolean);
  return h('li', { className: 'task' + (t.done ? ' done' : '') }, h('button', { className: 'tick', role: 'checkbox', 'aria-checked': String(!!t.done), 'aria-label': t.text, onclick: () => { t.done = t.done ? '' : today; save(); render(); } }),
    h('button', { className: 'txt', onclick: () => taskSheet(t) }, t.text, bits.length > 0 && h('small', {}, bits.map((b, i) => [i > 0 && ' · ', b]))));
}
const dlg = $('#dlg');
function sheet(title, ...kids) { dlg.replaceChildren(h('h1', { tabIndex: -1 }, title), ...kids.flat(Infinity).filter(Boolean)); if (!dlg.open) { dlg.showModal(); dlg.firstChild.focus(); } }
dlg.addEventListener('close', () => { editGoal = null; later = false; render(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
const doneBtn = (label = 'Done') => h('button', { className: 'solid', onclick: () => dlg.close() }, label);
const field = (label, el) => h('label', { className: 'field' }, h('span', {}, label), el);
function sure(q, yes, fn) { sheet(q, h('div', { className: 'row' }, h('button', { className: 'solid', onclick: () => { fn(); dlg.close(); } }, yes), h('button', { className: 'plain', onclick: () => dlg.close() }, 'Keep it'))); }
function taskSheet(t) {
  sheet('To-do', h('textarea', { rows: 2, value: t.text, maxLength: 200, 'aria-label': 'To-do', oninput: e => { t.text = e.target.value.trim() || t.text; save(); } }),
    field('List', select(t.list, [['must', 'Needs to be done'], ['todo', 'To do']], v => { t.list = v; save(); })), field('For', select(t.area, areas().map(a => [a, a]), v => { t.area = v; save(); })),
    field('Day', h('input', { type: 'date', value: t.due, onchange: e => { t.due = e.target.value; save(); } })), field('Time', h('input', { type: 'time', value: t.time || '', onchange: e => { t.time = e.target.value; if (t.time && !t.due) { t.due = today; save(); return taskSheet(t); } save(); } })),
    field('Goal', select(t.goal, [['', 'None'], ...S.goals.map(g => [g.id, g.name])], v => { t.goal = v; save(); })),
    h('div', { className: 'row' }, doneBtn(), h('button', { className: 'plain', onclick: () => { S.tasks = S.tasks.filter(x => x !== t); save(); dlg.close(); } }, 'Delete')));
}
function addForm(placeholder, fn) {
  const i = h('input', { placeholder, 'aria-label': placeholder, maxLength: 200, enterKeyHint: 'done' });
  return h('form', { className: 'add', onsubmit: e => { e.preventDefault(); const v = i.value; i.value = ''; if (v.trim()) { i.blur(); fn(v); } } }, i, h('button', { 'aria-label': 'Add' }, '+'));
}

/* ---------- pages ---------- */
const views = {
  Today() {
    const ev = eventsOn(today), mine = S.tasks.filter(t => shown(t) && current(t)), must = mine.filter(t => urgent(t) || (t.done && t.list === 'must')), rest = mine.filter(t => !must.includes(t)).sort((a, b) => !!a.done - !!b.done || byDue(a, b));
    return [S.name && h('p', { className: 'greet' }, greeting()), isHome() && h('input', { className: 'focus', value: S.focus[today] || '', maxLength: 140, 'aria-label': 'The one thing that matters most today', placeholder: 'What matters most today', enterKeyHint: 'done', onkeydown: e => e.key === 'Enter' && e.target.blur(), oninput: e => { S.focus[today] = e.target.value; save(); } }),
      ev.length > 0 && [h('h1', {}, 'Today'), h('ul', {}, ev.map(eventRow))],
      h('h1', {}, 'Needs doing'), addForm('Add something important', v => addTask(v, { list: 'must' })), h('ul', {}, must.sort(byDue).map(taskRow)), !must.length && h('p', { className: 'soft' }, 'Nothing urgent.'),
      h('h1', {}, 'To do'), addForm('Add a to-do', v => addTask(v)), h('ul', {}, rest.map(taskRow)), !rest.length && h('p', { className: 'soft' }, 'All clear.')];
  },
  Calendar() {
    const n = new Date(), first = new Date(n.getFullYear(), n.getMonth() + month, 1), start = monday(first), has = k => eventsOn(k).length || S.tasks.some(t => t.due === k && !t.done && shown(t));
    const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7), d = fromKey(day), go = by => () => { month += by; const f = new Date(n.getFullYear(), n.getMonth() + month, 1); day = month === 0 ? today : key(f); render(); };
    const tasks = S.tasks.filter(t => t.due === day && shown(t)), ev = eventsOn(day);
    return [h('div', { className: 'row' }, h('h1', {}, fmt(first, { month: 'long', year: 'numeric' })), h('div', { className: 'moves' }, h('button', { 'aria-label': 'Previous month', onclick: go(-1) }, '‹'), h('button', { 'aria-label': 'Next month', onclick: go(1) }, '›'))),
      h('div', { className: 'month' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => h('span', {}, x)), Array.from({ length: weeks * 7 }, (_, i) => { const x = addDays(start, i), k = key(x);
        return h('button', { className: (x.getMonth() !== first.getMonth() ? 'other ' : '') + (k === today ? 'now ' : '') + (has(k) ? 'has' : ''), 'aria-pressed': String(k === day), 'aria-label': fmt(x, { weekday: 'long', day: 'numeric', month: 'long' }), onclick: () => { day = k; render(); } }, x.getDate()); })),
      h('h1', {}, day === today ? 'Today' : fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })), h('ul', {}, ev.map(eventRow), tasks.map(taskRow)), !ev.length && !tasks.length && h('p', { className: 'soft' }, 'Nothing on this day.'),
      addForm(`Add a to-do for ${day === today ? 'today' : fmt(d, { weekday: 'long' })}`, v => addTask(v, { due: day }))];
  },
  Goals() {
    const g = S.goals.find(x => x.id === openGoal);
    if (g) {
      const climb = climbOf(g), [bold, rest] = goalSays(g), tasks = goalTasks(g);
      return [h('button', { className: 'back', onclick: () => { openGoal = null; render(); move(-1); } }, '‹ All goals'), h('div', { className: 'row' }, h('h1', { className: 'big' }, g.name), h('button', { className: 'plain', onclick: () => { editGoal = g.id; goalSheet(); } }, 'Change')),
        bold && h('p', { className: 'says' }, h('b', {}, bold), rest), climb.length > 0 && stairs(climb.length > 5 ? near(climb) : climb), progressBox(g), aheadBox(g),
        h('section', {}, h('h1', {}, 'My steps'), addForm('Add a step', v => addTask(v, { goal: g.id, area: g.area || here() || spare() })), h('ul', {}, [...tasks].sort((a, b) => !!a.done - !!b.done || byDue(a, b)).map(taskRow)))];
    }
    const list = S.goals.filter(inArea);
    return [h('h1', {}, 'Goals'), addForm('Add a goal', v => { const x = { id: id(), name: v.trim(), kind: 'steps', target: 0, saved: 0, area: here() }; S.goals.push(x); editGoal = x.id; save(); render(); }),
      list.map(x => { const bar = h('i'); bar.style.width = goalPart(x) * 100 + '%'; const next = goalTasks(x).find(t => !t.done);
        return h('div', { className: 'goal' }, h('button', { className: 'open', onclick: () => { openGoal = x.id; render(); $('#view').scrollTop = 0; move(1); } }, h('b', {}, x.name), h('span', {}, goalSays(x).join(''))),
          kindOf(x) === 'habit' ? dayTicks(x) : h('div', { className: 'bar' }, bar), next && h('p', { className: 'soft' }, 'Next step: ' + next.text)); }), !list.length && h('p', { className: 'soft' }, 'What are you working towards?')];
  },
  Notes() {
    const n = S.notes.find(x => x.id === openNote);
    if (n) return [h('button', { className: 'back', onclick: () => { openNote = null; render(); move(-1); } }, '‹ All notes'), h('input', { className: 'title', value: n.title, maxLength: 60, 'aria-label': 'Note title', oninput: e => { n.title = e.target.value; save(); } }),
      h('textarea', { className: 'body', value: n.body, placeholder: 'Write anything here', 'aria-label': 'Note', oninput: e => { n.body = e.target.value; save(); } }), h('div', {}, h('button', { className: 'plain', onclick: () => sure(`Delete the note "${n.title || 'Untitled'}"?`, 'Delete note', () => { S.notes = S.notes.filter(x => x !== n); openNote = null; save(); }) }, 'Delete this note'))];
    const list = S.notes.filter(inArea), open = x => { openNote = x.id; render(); $('#view').scrollTop = 0; move(1); };
    return [h('div', { className: 'row' }, h('h1', {}, 'Notes'), h('button', { className: 'plain', onclick: () => { const x = { id: id(), title: 'New note', body: '', area: here() }; S.notes.push(x); save(); open(x); } }, 'New note')),
      list.map(x => h('button', { className: 'noterow', onclick: () => open(x) }, h('b', {}, x.title || 'Untitled'), h('span', {}, x.body.trim().split('\n')[0] || 'Empty')))];
  },
};
const near = c => { const i = Math.max(0, c.findIndex(s => s.now || s.fill < 1)), at = Math.min(Math.max(0, i - 2), c.length - 5); return c.slice(at, at + 5); }; // a phone fits five stairs
function goalSheet() {
  const g = S.goals.find(x => x.id === editGoal); if (!g) return;
  sheet('Goal', h('input', { className: 'title', value: g.name, maxLength: 120, 'aria-label': 'Goal', oninput: e => { g.name = e.target.value.trim() || g.name; save(); } }), h('div', { className: 'fields' }, goalFields(g), h('label', {}, 'For', select(g.area || '', [['', 'All of my life'], ...areas().map(a => [a, a])], v => { g.area = v; save(); }))),
    h('div', { className: 'row' }, doneBtn(), h('button', { className: 'plain', onclick: () => { const x = g; sure(`Delete the goal "${g.name}"?`, 'Delete goal', () => { S.goals = S.goals.filter(y => y !== x); goalTasks(x).forEach(t => { t.goal = ''; }); if (openGoal === x.id) openGoal = null; save(); }); } }, 'Delete')));
}
const openSteps = g => { openGoal = g.id; S.tab = 'Goals'; render(); };
function move(way) { glide($('#view'), way); }
function turnPage() { move(1); }
function renderView() { render(); }
function render() {
  if (!code || !gate.hidden) return;
  if (S.area !== 'Home' && !on(S.area)) S.area = 'Home'; if (!tabsOn().includes(S.tab)) S.tab = 'Today';
  document.documentElement.dataset.cover = coverOf(S.area); $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--cover').trim();
  const now = new Date(); $('#weekday').textContent = fmt(now, { weekday: 'long' }); $('#date').textContent = fmt(now, { day: 'numeric', month: 'long' });
  $('#crest').replaceChildren(S.name ? crest(S.name) : 'Settings');
  const own = areas(); $('#areas').hidden = own.length < 2; $('#areas').replaceChildren(...['Home', ...own].map(a => h('button', { 'aria-pressed': String(S.area === a), onclick: () => { S.area = a; openGoal = openNote = null; keep(); render(); move(1); } }, a)));
  $('nav').replaceChildren(...tabsOn().map(t => h('button', { 'aria-current': S.tab === t ? 'page' : 'false', onclick: () => { const way = TABS.indexOf(t) - TABS.indexOf(S.tab); S.tab = t; openGoal = openNote = null; keep(); render(); $('#view').scrollTop = 0; move(Math.sign(way) || -1); } }, t)));
  $('#view').replaceChildren(...views[S.tab]().flat(Infinity).filter(Boolean));
  if (editGoal) goalSheet();
}
$('#crest').addEventListener('click', () => {
  sheet('Settings', field('My name', h('input', { value: S.name, maxLength: 40, oninput: e => { S.name = e.target.value.trim(); save(); } })), field('Cover', select(S.cover, Object.entries(COVERS), v => { S.cover = v; save(); document.documentElement.dataset.cover = v; })),
    h('p', { id: 'status', role: 'status', className: 'soft' }), h('p', { className: 'soft' }, 'Emails, CVs, AI to do and tidying files stay on your laptop.'),
    h('div', { className: 'row' }, doneBtn(), h('button', { className: 'plain', onclick: () => sure('Take the planner off this phone? Your laptop keeps everything.', 'Take it off', () => leave('')) }, 'Disconnect'))); status();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const given = Sync.cleanCode(location.hash);
if (code && (installed || !given || given === code)) { document.documentElement.dataset.cover = S.cover; installed || !given || stay ? enter() : guide(); }
else if (given) { show(h('h1', {}, 'Opening your planner')); connect(given); }
else askCode();
