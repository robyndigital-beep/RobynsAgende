const $ = s => document.querySelector(s);
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && !k.startsWith('aria')) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(Infinity).filter(x => x != null && x !== false));
  return e;
}
const id = () => crypto.randomUUID();
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monday = d => addDays(d, -((d.getDay() + 6) % 7));
const fmt = (d, o) => d.toLocaleDateString('en-GB', o);
const gbp = n => '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(+n) ? 0 : 2, maximumFractionDigits: 2 });
const AREAS = ['Business', 'University', 'Personal'];
const PAGES = ['Calendar', 'Goals', 'Steps', 'AI to do', 'CVs', 'Notes'];
const COVERS = { oxblood: 'Oxblood', emerald: 'Emerald', navy: 'Navy', black: 'Black', sage: 'Sage', camel: 'Camel', blush: 'Blush' };

const S = Object.assign({
  name: '', off: [], tasks: [], jobs: [], about: '', focus: {}, cover: 'oxblood', tab: 'Overview', area: 'Home', calView: 'Week', aiCalendar: false, profiles: {},
  goals: [],
  notes: AREAS.map(a => ({ id: id(), title: a, body: '', area: a })),
}, desk.load() || {});
// Bring planners from earlier versions up to date.
const DEFAULT_COVER = { Business: 'black', University: 'navy', Personal: 'sage' };
for (const a of AREAS) S.profiles[a] = { cover: DEFAULT_COVER[a], about: '', mail: null, ...S.profiles[a] };
for (const t of [...S.tasks, ...S.goals, ...S.jobs, ...S.notes]) if (t.area === 'Study') t.area = 'University';
for (const t of S.tasks) t.area ||= 'Personal';
for (const n of S.notes) if (n.area == null) n.area = { Business: 'Business', Study: 'University', Personal: 'Personal' }[n.title] || '';
if (S.area === 'Study') S.area = 'University';
// Profiles and pages the person has turned off are hidden, never deleted.
const on = x => !S.off.includes(x);
const areas = () => AREAS.filter(on);
const spare = () => areas().at(-1); // where something goes when no profile was chosen
if (S.area !== 'Home' && !areas().includes(S.area)) S.area = 'Home';
const isHome = () => S.area === 'Home';
const tabs = () => [isHome() ? 'Overview' : 'Email', ...PAGES.filter(p => on(p) && (p !== 'CVs' || isHome()))];
const coverOf = a => a in S.profiles ? S.profiles[a].cover : S.cover;
const mark = a => h('i', { className: 'mark', 'data-cover': coverOf(a) });
const inArea = x => !x.area || (isHome() ? on(x.area) : x.area === S.area); // goals, notes and jobs without a profile show everywhere
const here = () => isHome() ? '' : S.area;
let editing = null, editGoal = null, week = monday(new Date()), note = S.notes[0]?.id, today = key(new Date());
let timer;
function save() { clearTimeout(timer); timer = setTimeout(() => { timer = null; desk.save(S); }, 250); }
addEventListener('beforeunload', () => { if (timer) desk.saveNow(S); });

/* ---------- tasks ---------- */
const shown = t => isHome() ? on(t.area) : t.area === S.area;
const current = t => !t.done || t.done === today; // ticked tasks stay until the end of the day
function addTask(text, extra) {
  text = text.trim(); if (!text) return;
  S.tasks.push({ id: id(), text, list: 'todo', area: here() || spare(), goal: '', due: '', done: '', ...extra });
  save(); render();
}
function dueLabel(t) {
  if (!t.due) return null;
  if (t.due < today && !t.done) return h('span', { className: 'late' }, 'Overdue, ' + fmt(fromKey(t.due), { day: 'numeric', month: 'short' }));
  if (t.due === today) return 'Today';
  if (t.due === key(addDays(new Date(), 1))) return 'Tomorrow';
  return fmt(fromKey(t.due), { weekday: 'short', day: 'numeric', month: 'short' });
}
function taskRow(t, where) {
  if (editing === where + t.id) return taskEditor(t);
  const goal = S.goals.find(g => g.id === t.goal);
  const bits = [where === 'week' ? null : dueLabel(t), isHome() && [mark(t.area), t.area], where !== 'steps' && goal?.name].filter(Boolean);
  return h('li', { className: 'task' + (t.done ? ' done' : '') },
    h('button', { className: 'tick', role: 'checkbox', 'aria-checked': String(!!t.done), 'aria-label': t.text,
      onclick: () => { t.done = t.done ? '' : today; save(); render(); } }),
    h('button', { className: 'txt', title: 'Click to edit', onclick: () => { editing = where + t.id; render(); $('.edit input')?.focus(); } },
      h('b', {}, t.text), bits.length ? h('small', {}, bits.flatMap((b, i) => i ? [' · ', b] : [b])) : null));
}
function select(value, options, onchange) {
  const s = h('select', { onchange: () => onchange(s.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value; return s;
}
function taskEditor(t) {
  const close = () => { editing = null; save(); render(); };
  const enter = e => { if (e.key === 'Enter' || e.key === 'Escape') close(); };
  return h('li', { className: 'edit' },
    h('input', { value: t.text, maxLength: 200, 'aria-label': 'Task', oninput: e => { t.text = e.target.value.trim() || t.text; save(); }, onkeydown: enter }),
    h('label', {}, 'List', select(t.list, [['must', 'Needs to be done'], ['todo', 'To do']], v => { t.list = v; save(); })),
    h('label', {}, 'For', select(t.area, areas().map(a => [a, a]), v => { t.area = v; save(); })),
    h('label', {}, 'Day', h('input', { type: 'date', value: t.due, onchange: e => { t.due = e.target.value; save(); } })),
    h('label', {}, 'Goal', select(t.goal, [['', 'None'], ...S.goals.map(g => [g.id, g.name])], v => { t.goal = v; save(); })),
    h('div', { className: 'row' }, h('button', { className: 'btn', onclick: close }, 'Done'),
      h('button', { className: 'plain', onclick: () => { S.tasks = S.tasks.filter(x => x !== t); close(); } }, 'Delete task')));
}
function renderLists() {
  $('#areas').replaceChildren(...['Home', ...areas()].map(a => h('button', { 'aria-pressed': String(S.area === a), onclick: () => goArea(a) }, a !== 'Home' && mark(a), a)));
  $('#home').hidden = !isHome(); $('.lists').hidden = isHome();
  $('#greet').textContent = isHome() && S.name ? greeting() : "Today's focus";
  if (isHome()) return renderHome();
  for (const list of ['must', 'todo']) {
    const ts = S.tasks.filter(t => t.list === list && current(t) && shown(t))
      .sort((a, b) => !!a.done - !!b.done || (a.due || '9').localeCompare(b.due || '9'));
    $('#' + list).replaceChildren(...(ts.length ? ts.map(t => taskRow(t, 'list')) : [h('li', { className: 'empty' }, list === 'must' ? 'Nothing urgent.' : 'Nothing on this list yet.')]));
  }
}

function goArea(a, tab) { S.area = a; if (tab) S.tab = tab; editing = editGoal = null; save(); render(); turnPage(); }

/* ---------- home: a blend of all three ---------- */
let cal = { links: [], events: [] };
const time = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const eventsOn = k => { const a = fromKey(k).getTime(), b = addDays(fromKey(k), 1).getTime();
  return cal.events.filter(e => shown(e) && (e.allDay ? e.from <= k && k <= e.to : e.start < b && (e.end > a || e.start >= a))).sort((x, y) => y.allDay - x.allDay || x.start - y.start); };
function eventRow(e) {
  const over = !e.allDay && e.end < Date.now();
  return h('li', { className: 'event' + (over ? ' over' : '') }, h('span', { className: 'when' }, e.allDay ? 'All day' : time(e.start)), mark(e.area),
    h('div', {}, e.title, h('small', {}, [!e.allDay && e.end > e.start && 'until ' + time(e.end), isHome() && e.area, e.place].filter(Boolean).join(' · '))));
}
const urgent = t => !t.done && (t.list === 'must' || (t.due && t.due <= today));
const byDue = (a, b) => (a.due || '9').localeCompare(b.due || '9');
function renderHome() {
  const q = $('#quick select'), was = q.value; q.replaceChildren(...areas().map(a => h('option', { value: a }, a))); if (areas().includes(was)) q.value = was;
  const ev = eventsOn(today);
  $('#agenda').replaceChildren(...(ev.length ? ev.map(eventRow) : [h('li', { className: 'empty' }, cal.links.length ? 'Nothing in your calendars today.' : ['Link your calendars to see your day here. ', h('button', { className: 'plain', onclick: () => openSettings(areas()[0]) }, 'Link a calendar')])]));
  const ts = S.tasks.filter(t => shown(t) && urgent(t)).sort(byDue), ticked = S.tasks.filter(t => shown(t) && t.done === today && t.list === 'must');
  $('#important').replaceChildren(...(ts.length + ticked.length ? [...ts.slice(0, 6), ...ticked.slice(0, 2)].map(t => taskRow(t, 'home')) : [h('li', { className: 'empty' }, 'Nothing urgent in any part of your life.')]),
    ...(ts.length > 6 ? [h('li', { className: 'empty' }, `And ${ts.length - 6} more in your profiles.`)] : []));
}
function overview() {
  return areas().map(a => {
    const next = cal.events.find(e => e.area === a && (e.allDay ? e.to >= today : e.end > Date.now()));
    const open = S.tasks.filter(t => t.area === a && !t.done), late = open.filter(t => t.due && t.due < today).length;
    const box = boxOf(a), top = box ? box.messages.filter(m => m.flagged || !m.bulk).slice(0, 2) : [];
    const day = next && (next.allDay ? next.from <= today : key(new Date(next.start)) <= today) ? 'Today' : next && fmt(new Date(next.start), { weekday: 'short', day: 'numeric', month: 'short' });
    return h('section', { className: 'area' },
      h('div', { className: 'row' }, h('button', { className: 'name', onclick: () => goArea(a) }, mark(a), a), h('span', {}, open.length ? `${open.length} to do` : 'All done', late > 0 && [', ', h('span', { className: 'late' }, late + ' overdue')])),
      h('p', {}, next ? `Next: ${next.title}, ${day}${next.allDay ? '' : ' ' + time(next.start)}` : cal.links.some(l => l.area === a) ? 'Nothing coming up.' : 'No calendar linked.'),
      box && h('p', {}, box.unread ? `${box.unread.toLocaleString('en-GB')} unread ${box.unread === 1 ? 'email' : 'emails'}` : 'No unread emails'),
      top.length > 0 && h('ul', {}, top.map(mailRow)));
  });
}

/* ---------- email ---------- */
let inbox = {};
const boxOf = a => S.profiles[a].mail && inbox.boxes?.[S.profiles[a].mail.name];
const ago = m => m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} hr` : `${Math.floor(m / 1440)} d`;
function mailRow(m) {
  return h('li', {}, h('button', { className: 'mailrow', title: 'Open in Mail', onclick: () => desk.openMail(m.id) }, h('b', {}, m.from), h('small', {}, (m.flagged ? 'Flagged · ' : '') + ago(m.minutes)), h('span', {}, m.subject)));
}
function emailView() {
  const p = S.profiles[S.area], box = boxOf(S.area);
  const head = h('div', { className: 'row' }, h('h1', {}, 'Email'), p.mail && h('button', { className: 'plain', onclick: () => desk.openMail('') }, 'Open Mail'));
  if (!p.mail) return [head, h('p', { className: 'empty' }, `Link your ${S.area.toLowerCase()} email to see unread and flagged messages here.`), h('div', {}, h('button', { className: 'btn', onclick: () => openSettings(S.area) }, 'Link email'))];
  const list = box?.messages || [];
  return [head, h('p', { className: 'soft' }, p.mail.address || p.mail.name),
    inbox.error ? h('p', { className: 'empty' }, inbox.error) : inbox.closed ? h('p', { className: 'empty' }, 'Open the Mail app to see your messages here.')
      : h('ul', {}, list.length ? list.map(mailRow) : h('li', { className: 'empty' }, box ? 'Nothing unread or flagged.' : 'Checking your email.'))];
}
async function refreshMail() {
  inbox = await desk.mailInbox(areas().map(a => S.profiles[a].mail?.name).filter(Boolean));
  if (S.tab === 'Overview' || S.tab === 'Email') renderView();
}

/* ---------- right-hand page ---------- */
function goalRow(g) {
  const linked = S.tasks.filter(t => t.goal === g.id), done = linked.filter(t => t.done).length;
  const pct = g.target ? g.saved / g.target : linked.length ? done / linked.length : 0;
  if (editGoal === g.id) {
    const close = () => { editGoal = null; save(); render(); };
    const num = f => e => { g[f] = Math.max(0, parseFloat(e.target.value) || 0); save(); };
    return h('div', { className: 'edit' },
      h('input', { value: g.name, maxLength: 120, 'aria-label': 'Goal', oninput: e => { g.name = e.target.value.trim() || g.name; save(); }, onkeydown: e => e.key === 'Enter' && close() }),
      h('label', {}, '£ now', h('input', { type: 'number', min: 0, value: g.saved || '', placeholder: '0', oninput: num('saved') })),
      h('label', {}, '£ goal', h('input', { type: 'number', min: 0, value: g.target || '', placeholder: 'Leave empty if not about money', oninput: num('target') })),
      h('label', {}, 'For', select(g.area || '', [['', 'All of my life'], ...areas().map(a => [a, a])], v => { g.area = v; save(); })),
      h('div', { className: 'row' }, h('button', { className: 'btn', onclick: close }, 'Done'),
        h('button', { className: 'plain', onclick: () => { S.goals = S.goals.filter(x => x !== g); linked.forEach(t => t.goal = ''); close(); } }, 'Delete goal')));
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), r = document.createElementNS(svg.namespaceURI, 'rect');
  svg.setAttribute('class', 'bar'); r.setAttribute('height', '100%'); r.setAttribute('width', Math.min(100, pct * 100) + '%'); svg.append(r);
  const next = linked.find(t => !t.done);
  return h('div', { className: 'goal' },
    h('div', { className: 'row' }, h('button', { className: 'name', title: 'Click to edit', onclick: () => { editGoal = g.id; render(); $('#view .edit input').focus(); } }, g.name),
      h('span', { className: 'num' }, g.target ? `${gbp(g.saved)} of ${gbp(g.target)}` : linked.length ? `${done} of ${linked.length} done` : '')),
    svg, h('p', {}, next ? 'Next step: ' + next.text : linked.length ? 'Every step ticked off. Add the next one.' : 'No steps yet. Add one below.'),
    on('Steps') && h('button', { className: 'plain', onclick: () => openSteps(g) }, 'See my steps'),
    addForm('Add a step towards this', v => addTask(v, { goal: g.id, area: g.area || here() || spare() })));
}
function addForm(placeholder, fn) {
  const i = h('input', { placeholder, 'aria-label': placeholder, maxLength: 200 });
  return h('form', { onsubmit: e => { e.preventDefault(); const v = i.value; i.value = ''; fn(v); [...document.querySelectorAll('#view form input, #steps form input')].find(x => x.placeholder === placeholder)?.focus(); } }, i, h('button', { 'aria-label': 'Add' }, '+'));
}
const views = {
  Goals: () => [h('h1', {}, 'Goals'),
    addForm('Add a goal', v => { if (v.trim()) { S.goals.push({ id: id(), name: v.trim(), target: 0, saved: 0, area: here() }); save(); render(); } }),
    ...S.goals.filter(inArea).map(goalRow)],
  Overview: overview,
  Email: emailView,
  Calendar: () => {
    if (S.calView === 'Month') return monthView();
    const end = addDays(week, 6);
    const go = n => () => { week = n ? addDays(week, n) : monday(new Date()); render(); };
    return [h('div', { className: 'row' }, h('h1', {}, `${fmt(week, { day: 'numeric', month: 'short' })} to ${fmt(end, { day: 'numeric', month: 'short' })}`),
      h('div', { className: 'weeknav' }, h('button', { onclick: go(-7), 'aria-label': 'Previous week' }, '‹'), h('button', { onclick: go(0) }, 'This week'), h('button', { onclick: go(7), 'aria-label': 'Next week' }, '›'))),
      calSwitch(), ...[0, 1, 2, 3, 4, 5, 6].map(n => {
        const d = addDays(week, n), k = key(d);
        return h('section', { className: 'day' + (k === today ? ' now' : '') },
          h('header', {}, h('b', {}, d.getDate()), fmt(d, { weekday: 'short' })),
          h('div', {}, h('ul', {}, eventsOn(k).map(eventRow), S.tasks.filter(t => t.due === k && shown(t)).map(t => taskRow(t, 'week'))),
            addForm('Add for ' + fmt(d, { weekday: 'long' }), v => addTask(v, { due: k }))));
      })];
  },
  Steps: stepsView,
  CVs: cvView,
  'AI to do': aiView,
  Notes: () => {
    const mine = S.notes.filter(inArea), n = mine.find(x => x.id === note) || mine[0]; note = n?.id;
    const add = () => { const x = { id: id(), title: 'New note', body: '', area: here() }; S.notes.push(x); note = x.id; save(); render(); $('#noteTitle').select(); };
    return [h('div', { className: 'row' }, h('h1', {}, 'Notes'), h('button', { className: 'plain', onclick: add }, 'New note')),
      h('div', { className: 'chips notes-tabs' }, mine.map(x => h('button', { 'aria-pressed': String(x === n), onclick: () => { note = x.id; render(); } }, x.title || 'Untitled'))),
      ...(n ? [h('input', { id: 'noteTitle', value: n.title, maxLength: 60, 'aria-label': 'Note title', oninput: e => { n.title = e.target.value; $('.notes-tabs [aria-pressed=true]').textContent = n.title || 'Untitled'; save(); } }),
        h('textarea', { id: 'noteBody', value: n.body, placeholder: 'Write anything here', 'aria-label': 'Note', oninput: e => { n.body = e.target.value; save(); } }),
        h('div', {}, h('button', { className: 'plain', onclick: () => confirmBox(`Delete the note "${n.title || 'Untitled'}"?`, 'Delete note', () => { S.notes = S.notes.filter(x => x !== n); save(); render(); }) }, 'Delete this note'))]
        : [h('p', { className: 'empty' }, 'No notes yet. Start one with New note.')])];
  },
};
function calSwitch() { return h('div', { className: 'chips' }, ['Week', 'Month'].map(v => h('button', { 'aria-pressed': String(S.calView === v), onclick: () => { S.calView = v; save(); renderView(); } }, v))); }
function monthView() {
  const first = new Date(week.getFullYear(), week.getMonth() + (monthShift || 0), 1), start = monday(first);
  const go = n => () => { monthShift = n ? (monthShift || 0) + n : 0; if (!n) week = monday(new Date()); renderView(); };
  const weeks = Math.ceil((((first.getDay() + 6) % 7) + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
  return [h('div', { className: 'row' }, h('h1', {}, fmt(first, { month: 'long', year: 'numeric' })),
    h('div', { className: 'weeknav' }, h('button', { onclick: go(-1), 'aria-label': 'Previous month' }, '‹'), h('button', { onclick: go(0) }, 'This month'), h('button', { onclick: go(1), 'aria-label': 'Next month' }, '›'))), calSwitch(),
    h('div', { className: 'month' }, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => h('span', {}, d)), Array.from({ length: weeks * 7 }, (_, i) => {
      const d = addDays(start, i), k = key(d), items = [...eventsOn(k), ...S.tasks.filter(t => t.due === k && !t.done && shown(t)).map(t => ({ title: t.text, area: t.area }))];
      return h('button', { className: (k === today ? 'now ' : '') + (d.getMonth() === first.getMonth() ? '' : 'out'), 'aria-label': `${fmt(d, { day: 'numeric', month: 'long' })}, ${items.length} ${items.length === 1 ? 'item' : 'items'}`,
        onclick: () => { week = monday(d); monthShift = 0; S.calView = 'Week'; save(); renderView(); } }, h('b', {}, d.getDate()), items.slice(0, 3).map(x => h('small', {}, mark(x.area), x.title)), items.length > 3 && h('small', {}, `+${items.length - 3}`));
    }))];
}
let monthShift = 0;
function renderView() {
  if (!tabs().includes(S.tab)) S.tab = tabs()[['Overview', 'Email'].includes(S.tab) ? 0 : S.tab === 'Week' ? 1 : 0];
  const wide = ['Steps', 'CVs'].includes(S.tab), v = $(wide ? '#steps' : '#view'), top = v.scrollTop;
  $('#steps').hidden = !wide; for (const x of ['.left', '.right']) $(x).hidden = wide;
  $(wide ? '#view' : '#steps').replaceChildren();
  // Keep half-typed text and the cursor when the page refreshes by itself.
  const fields = () => [...v.querySelectorAll('form input')], kept = fields().map(f => [f.placeholder, f.value, f === document.activeElement]);
  v.replaceChildren(...views[S.tab]()); v.scrollTop = top;
  fields().forEach((f, i) => { const k = kept[i]; if (k && k[0] === f.placeholder) { f.value = k[1]; if (k[2]) f.focus(); } });
  $('#tabs').replaceChildren(...tabs().map(t => h('button', { role: 'tab', 'aria-selected': String(S.tab === t), onclick: () => { if (S.tab === t) return; S.tab = t; editing = editGoal = null; save(); render(); turnPage(); } }, t)));
}

// A leaf of paper lifts off the page underneath. Quick, and never in the way of a click.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function turnPage() {
  if (calm.matches) return;
  document.querySelector('.leaf')?.remove();
  const leaf = h('div', { className: 'leaf' + ($('#steps').hidden ? '' : ' whole') }); $('main').append(leaf);
  leaf.animate([{ transform: 'perspective(2200px) rotateY(0)' }, { transform: 'perspective(2200px) rotateY(-90deg)' }], { duration: 330, easing: 'cubic-bezier(.5,.1,.6,1)' }).finished.finally(() => leaf.remove()).catch(() => {});
}

/* ---------- Steps: one goal, the money, and the way there ---------- */
function openSteps(g) { S.stepsGoal = g.id; S.tab = 'Steps'; save(); render(); turnPage(); }
// Round-number stops on the way to the target: 1, 2.5, 5, 10, 25...
function milestones(target) {
  const out = [];
  for (let p = 1; p < target; p *= 10) for (const m of [1, 2.5, 5]) if (p * m >= 5 && p * m < target * 0.9) out.push(p * m);
  return [...out.slice(-7), target];
}
const short = n => n >= 1e6 ? '£' + +(n / 1e6).toFixed(2) + 'm' : n >= 1e4 ? '£' + +(n / 1e3).toFixed(1) + 'k' : gbp(n);
const money = s => { const n = parseFloat(String(s).replace(/[£,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const monthsTo = k => Math.max(1, Math.round((fromKey(k) - fromKey(today)) / 864e5 / 30.44));
function stairs(steps) { // steps: [{ top, label, fill 0..1 }]
  const now = steps.findIndex(s => s.fill < 1);
  return h('ol', { className: 'stairs' }, steps.map((s, i) => {
    const block = h('div', { className: 'block' }, h('div', { className: 'fill' })), li = h('li', { className: s.fill >= 1 ? 'reached' : i === now ? 'next' : '' },
      h('span', { className: 'cap' }, i === now && h('em', {}, 'Next step'), h('b', {}, s.top), s.label && h('small', {}, s.label)), block);
    block.style.height = 14 + 62 * (i + 1) / steps.length + '%'; block.firstChild.style.height = Math.max(0, Math.min(1, s.fill)) * 100 + '%';
    return li;
  }));
}
function savingsBox(g) {
  const log = g.log ||= [];
  const set = v => { const n = money(v); if (n > 0) { g.target = n; save(); render(); } };
  if (!g.target) return h('section', {}, h('h1', {}, 'Is this about money?'), h('p', { className: 'soft' }, 'Add an amount and this page will track your savings towards it.'), addForm('Amount to reach, in pounds', set));
  return h('section', {}, h('h1', {}, 'My savings'),
    addForm(log.length || g.saved ? 'Add an amount I saved, in pounds' : 'How much have I saved so far?', v => {
      const n = money(v); if (!n) return;
      const change = Math.max(n, -g.saved); g.saved = Math.round((g.saved + change) * 100) / 100; log.push({ d: today, n: change }); save(); render();
    }),
    h('ul', {}, log.slice(-4).reverse().map(x => h('li', { className: 'saving' }, h('span', {}, fmt(fromKey(x.d), { day: 'numeric', month: 'short', year: 'numeric' })), h('b', {}, (x.n > 0 ? '+' : '−') + gbp(Math.abs(x.n))),
      h('button', { className: 'plain', 'aria-label': `Undo ${gbp(x.n)}`, onclick: () => { g.saved = Math.max(0, Math.round((g.saved - x.n) * 100) / 100); log.splice(log.indexOf(x), 1); save(); render(); } }, 'Undo')))),
    h('p', { className: 'soft' }, 'Taken money out? Type it with a minus, like -50.'));
}
function takesBox(g) {
  if (!g.target) return null;
  const left = Math.max(0, g.target - g.saved), next = milestones(g.target).find(m => m > g.saved), log = g.log || [];
  if (!left) return h('section', {}, h('h1', {}, 'You did it'), h('p', {}, `You have reached ${gbp(g.target)}.`));
  const days = log.length > 1 ? (fromKey(today) - fromKey(log[0].d)) / 864e5 : 0, pace = days >= 28 ? log.slice(1).reduce((a, x) => a + x.n, 0) / (days / 30.44) : 0;
  const m = g.by && g.by > today ? monthsTo(g.by) : 0, at = pace > 0 ? left / pace : 0;
  return h('section', {}, h('h1', {}, 'What it takes'),
    h('p', {}, h('b', {}, gbp(next - g.saved)), ` more to reach ${gbp(next)}`), next !== g.target && h('p', {}, h('b', {}, gbp(left)), ` more to reach ${gbp(g.target)}`),
    h('label', { className: 'by' }, 'I want to get there by', h('input', { type: 'date', value: g.by || '', min: today, onchange: e => { g.by = e.target.value; save(); renderView(); } })),
    m > 0 && h('p', {}, h('b', {}, gbp(Math.ceil(left / m))), ` a month for ${m >= 24 ? Math.round(m / 12) + ' years' : m + (m === 1 ? ' month' : ' months')}, before any interest or growth`),
    at > 0 && h('p', {}, `At your pace so far, ${gbp(Math.round(pace))} a month, it would take ${at > 1200 ? 'over 100 years' : at >= 24 ? Math.round(at / 12) + ' years' : Math.ceil(at) + ' months'}.`));
}
function stepsRequest(g) {
  const tasks = S.tasks.filter(t => t.goal === g.id);
  return `Give me the steps to reach my goal: ${g.name}.` + (g.target ? ` I have ${gbp(g.saved)} of ${gbp(g.target)}${g.by ? `, and want to get there by ${fmt(fromKey(g.by), { month: 'long', year: 'numeric' })}` : ''}.` : '') + (tasks.length ? ` Already on my list: ${tasks.map(t => t.text).join('; ')}.` : '');
}
function stepsView() {
  const goals = S.goals.filter(inArea), g = goals.find(x => x.id === S.stepsGoal) || goals[0];
  if (!g) return [h('h1', {}, 'Steps'), h('p', { className: 'empty' }, 'Add a goal first and its steps will show here.'), h('div', {}, h('button', { className: 'btn', onclick: () => { S.tab = 'Goals'; save(); render(); } }, 'Add a goal'))];
  const tasks = S.tasks.filter(t => t.goal === g.id), done = tasks.filter(t => t.done).length, ordered = [...tasks].sort((a, b) => !!b.done - !!a.done);
  const pct = g.target ? g.saved / g.target * 100 : tasks.length ? done / tasks.length * 100 : 0;
  let from = 0;
  const climb = g.target ? milestones(g.target).map(m => { const s = { top: short(m), fill: (g.saved - from) / (m - from) }; from = m; return s; })
    : ordered.slice(Math.max(0, Math.min(done - 2, ordered.length - 7))).slice(0, 7).map(t => ({ top: '', label: t.text, fill: t.done ? 1 : 0 }));
  const ask = () => { S.tab = 'AI to do'; addJob(stepsRequest(g), { goal: g.id, area: g.area || here() }); render(); };
  return [
    goals.length > 1 && h('div', { className: 'chips' }, goals.map(x => h('button', { 'aria-pressed': String(x === g), onclick: () => openSteps(x) }, x.name))),
    h('div', { className: 'row goalhead' }, h('h1', {}, g.name), h('p', {}, g.target ? [h('b', {}, gbp(g.saved)), ` of ${gbp(g.target)}`] : [h('b', {}, String(done)), ` of ${tasks.length} steps`], ` (${pct > 0 && pct < 10 ? pct.toFixed(1) : Math.floor(pct)}%)`)),
    climb.length ? stairs(climb) : h('p', { className: 'empty' }, 'Add your first step below and the staircase will start to build.'),
    h('div', { className: 'under' }, savingsBox(g), takesBox(g),
      h('section', {}, h('h1', {}, 'My steps'), addForm('Add a step', v => addTask(v, { goal: g.id, area: g.area || here() || spare() })),
        h('ul', {}, tasks.length ? [...tasks].sort((a, b) => !!a.done - !!b.done || byDue(a, b)).map(t => taskRow(t, 'steps')) : h('li', { className: 'empty' }, 'What needs to happen first?')),
        on('AI to do') && h('button', { className: 'plain', onclick: ask }, 'Ask Claude for steps'))),
  ].filter(Boolean);
}

/* ---------- AI to do ---------- */
let hasKey = false, openJob = null, working = false;
// Two buttons that use the person's normal Claude account: take the request there, bring the answer back.
function handBox(kind, ref, req, take, note) {
  const msg = h('p', { role: 'status' });
  return h('div', { className: 'hand' }, h('ol', {},
    h('li', {}, h('button', { className: 'btn', onclick: async () => {
      try { await desk.handOut(kind, ref, req()); msg.textContent = `Copied. In Claude, ${note || 'press Command + V to paste it'}, then send it.`; } catch { msg.textContent = 'Copied. Open claude.ai, paste it in and send it.'; }
    } }, 'Copy request and open Claude')),
    h('li', {}, "When Claude has answered, copy the box of code it gives you."),
    h('li', {}, h('button', { className: 'btn', onclick: async () => { const r = await desk.handIn(kind, ref); if (r.error) msg.textContent = r.error; else take(r.data); } }, "Bring Claude's answer back"))), msg);
}
const aboutFor = job => [S.name && `My name is ${S.name}. Call me by my name when you talk to me, and sign my emails with it unless I say otherwise below.`, S.about, S.profiles[job.area]?.about].filter(Boolean).join('\n');
function finishJob(job, r) { job.status = r.status; job.result = r; if (r.status === 'done') { job.done = today; openJob ??= job.id; } save(); refreshAi(); }
function addJob(text, extra) {
  if (!text.trim()) return;
  S.jobs.push({ id: id(), text: text.trim(), status: 'waiting', area: here(), turns: [], result: null, ...extra });
  if (!hasKey) openJob = S.jobs.at(-1).id;
  save(); renderView(); pump();
}
async function pump() { // one job at a time, in order
  const job = !working && hasKey && S.jobs.find(j => j.status === 'waiting');
  if (!job) return;
  working = true; job.status = 'working'; save(); refreshAi();
  let r; try { r = await desk.runJob({ text: job.text, turns: job.turns }, aboutFor(job), S.aiCalendar); } catch (e) { r = { status: 'failed', text: 'Something went wrong. Try again.' }; }
  working = false;
  if (S.jobs.includes(job)) finishJob(job, r);
  pump();
}
const refreshAi = () => { if (S.tab === 'AI to do') renderView(); };
function reply(job, answer) {
  if (!answer.trim()) return;
  const e = job.result.email;
  job.turns.push({ reply: job.result.text + (e ? `\n\nTo: ${e.to}\nSubject: ${e.subject}\n\n${e.body}` : ''), answer: answer.trim() });
  job.status = 'waiting'; openJob = job.id; save(); renderView(); pump();
}
const NOTE = { waiting: 'Waiting for Claude', working: 'Claude is working on this', question: 'Claude has a question', failed: 'Not done' };
function flash(button, text) { const old = button.textContent; button.textContent = text; setTimeout(() => { button.textContent = old; }, 4000); }
function jobRow(j) {
  const done = j.status === 'done', r = j.result, open = openJob === j.id || j.status === 'question' || j.status === 'failed';
  return h('li', { className: 'job' },
    h('div', { className: 'task' + (done ? ' done' : '') },
      h('span', { className: 'tick', role: 'img', 'aria-checked': String(done), 'aria-label': done ? 'Done' : 'Not done yet' }),
      h('button', { className: 'txt', 'aria-expanded': String(open), onclick: () => { openJob = openJob === j.id ? null : j.id; renderView(); } },
        h('b', {}, j.text), h('small', {}, done ? (open ? 'Done by Claude' : 'Done by Claude. Click to see it.') : j.status === 'waiting' && !hasKey ? 'Click to do this with Claude' : NOTE[j.status]))),
    open && h('div', { className: 'result' },
      j.status === 'waiting' && !hasKey && handBox('job', j.id, () => ({ job: { text: j.text, turns: j.turns }, about: aboutFor(j), withCalendar: S.aiCalendar }), r => finishJob(j, r)),
      r && j.status !== 'waiting' && j.status !== 'working' && [
        r.text && h('p', {}, r.text),
        r.email && h('div', { className: 'mail' }, h('p', {}, `To: ${r.email.to || '[add their address]'}\nSubject: ${r.email.subject}`), h('p', {}, r.email.body),
          h('div', { className: 'row' },
            h('button', { className: 'btn', onclick: async e => { const b = e.target; if (!await desk.openEmail(r.email, S.profiles[j.area]?.mail?.address)) flash(b, 'Copied. Paste it into the email.'); } }, 'Open in my email'),
            h('button', { className: 'plain', onclick: e => { desk.copy(r.email.body); flash(e.target, 'Copied'); } }, 'Copy text'))),
        r.steps?.length > 0 && h('ol', {}, r.steps.map(x => h('li', {}, x))),
        r.steps?.length > 0 && S.goals.some(g => g.id === j.goal) && (j.added ? h('small', {}, 'Added to your goal.') : h('button', { className: 'btn', onclick: () => {
          const g = S.goals.find(x => x.id === j.goal);
          for (const text of r.steps) S.tasks.push({ id: id(), text: text.slice(0, 200), list: 'todo', area: g.area || here() || spare(), goal: g.id, due: '', done: '' });
          j.added = true; openSteps(g);
        } }, `Add these ${r.steps.length} steps to my goal`)),
        r.links?.length > 0 && h('ul', {}, r.links.map(l => h('li', {}, h('button', { className: 'plain link', title: l.url, onclick: () => desk.openLink(l.url) }, l.title), h('small', {}, ' ' + new URL(l.url).hostname.replace(/^www\./, ''))))),
        j.status === 'failed' ? h('button', { className: 'btn', onclick: () => { j.status = 'waiting'; save(); renderView(); pump(); } }, 'Try again')
          : addForm(j.status === 'question' ? 'Type your answer' : 'Ask for a change', v => reply(j, v))],
      j.status !== 'working' && h('button', { className: 'plain', onclick: () => { S.jobs = S.jobs.filter(x => x !== j); save(); renderView(); } }, 'Remove')));
}
function aiView() {
  const mine = S.jobs.filter(inArea), todo = mine.filter(j => j.status !== 'done'), done = mine.filter(j => j.status === 'done').reverse();
  return [h('h1', {}, 'AI to do'), addForm('Give Claude a job', addJob),
    !hasKey && h('div', { className: 'edit' }, h('p', {}, 'Add a job, then use the buttons under it to do it with your normal Claude account. With a paid Claude key, jobs are done by themselves.'), h('button', { className: 'plain', onclick: () => openSettings() }, 'Add a key')),
    h('ul', {}, todo.length ? todo.map(jobRow) : h('li', { className: 'empty' }, 'Try "Write an email asking Sam to meet on Tuesday" or "Find a quiet restaurant in London for a client lunch".')),
    done.length > 0 && h('h1', { className: 'sub' }, 'Done by Claude'), done.length > 0 && h('ul', {}, done.map(jobRow))].filter(Boolean);
}
async function saveKey(value, message) {
  const r = await desk.setKey(value); hasKey = await desk.hasKey();
  message.textContent = { saved: 'Connected. Claude will start on your list.', removed: 'Disconnected.', invalid: 'That does not look like a Claude key. It should start with sk-ant-.', unavailable: "Your laptop's secure storage is not available, so the key was not saved." }[r];
  refreshAi(); pump();
}

/* ---------- date column ---------- */
function renderDate() {
  const d = new Date();
  $('#weekday').textContent = fmt(d, { weekday: 'long' });
  $('#daynum').textContent = d.getDate();
  $('#month').textContent = fmt(d, { month: 'long', year: 'numeric' });
  const first = new Date(d.getFullYear(), d.getMonth(), 1), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const due = new Set(S.tasks.filter(t => !t.done && shown(t)).map(t => t.due));
  $('#cal').replaceChildren(...[...'MTWTFSS'].map(x => h('span', {}, x)), ...Array.from({ length: (first.getDay() + 6) % 7 }, () => h('span')),
    ...Array.from({ length: days }, (_, i) => { const x = addDays(first, i), k = key(x);
      return h('button', { className: (k === today ? 'now ' : '') + (due.has(k) || eventsOn(k).length ? 'has' : ''), 'aria-label': fmt(x, { day: 'numeric', month: 'long' }), onclick: () => { if (!on('Calendar')) return; week = monday(x); monthShift = 0; S.tab = 'Calendar'; S.calView = 'Week'; save(); render(); } }, i + 1); }));
  $('#focus').value = S.focus[today] || '';
}
function tickClock() {
  const d = new Date();
  $('#clock').textContent = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (key(d) !== today) { today = key(d); week = monday(d); render(); }
}
function render() { document.documentElement.dataset.cover = coverOf(S.area); renderCrest(); renderDate(); renderLists(); renderView(); }

/* ---------- dialogs ---------- */
const dlg = $('#dlg');
function dialog(title, ...body) { dlg.replaceChildren(h('h1', {}, title), ...body.filter(Boolean)); if (!dlg.open) dlg.showModal(); }
const closeBtn = (label = 'Close') => h('button', { className: 'plain', onclick: () => dlg.close() }, label);
function confirmBox(q, yes, fn) { dialog(q, h('div', { className: 'row' }, h('button', { className: 'btn', onclick: () => { dlg.close(); fn(); } }, yes), closeBtn('Keep it'))); }

// Look inside a file without leaving the list. Press View again to fold it away.
function peekBits(key, name) {
  const box = h('div', { className: 'peek', hidden: true });
  const btn = h('button', { type: 'button', className: 'plain view', 'aria-expanded': 'false', 'aria-label': `View ${name}`, onclick: async () => {
    const show = box.hidden; btn.setAttribute('aria-expanded', String(show)); btn.textContent = show ? 'Hide' : 'View'; box.hidden = !show;
    if (!show) return;
    box.replaceChildren(h('p', { className: 'soft' }, 'Opening'));
    const r = await desk.peek('look', key).catch(() => null);
    if (!r) return box.replaceChildren(h('p', {}, 'This file has moved or cannot be read.'));
    box.replaceChildren(...[r.picture && h('img', { src: r.picture, alt: `Preview of ${name}` }), r.text && h('pre', {}, r.text),
      !r.picture && !r.text && h('p', {}, r.canOpen ? 'No preview for this one. Open it to see what is inside.' : 'No preview for this kind of file.'),
      h('p', { className: 'soft' }, `${r.type || 'File'}, ${size(r.size)}, last changed ${fmt(new Date(r.changed), { day: 'numeric', month: 'long', year: 'numeric' })}`),
      h('div', { className: 'row' }, r.canOpen && h('button', { type: 'button', className: 'plain', onclick: () => desk.peek('open', key) }, 'Open it'), h('button', { type: 'button', className: 'plain', onclick: () => desk.peek('show', key) }, 'Show me where it is'))].filter(Boolean));
    box.scrollIntoView({ block: 'nearest' });
  } }, 'View');
  return [btn, box];
}
async function openTidy(message) {
  const { files, errors, canUndo } = await desk.scan();
  const picked = new Set(files.map(f => f.id));
  const go = h('button', { className: 'btn', onclick: async () => {
    go.disabled = true;
    const r = await desk.move([...picked]);
    openTidy(`Moved ${r.moved} ${r.moved === 1 ? 'file' : 'files'} into folders.` + (r.failed.length ? ` These could not be moved, probably because they are open: ${r.failed.join(', ')}.` : ''));
  } });
  const label = () => { go.textContent = `Move ${picked.size} ${picked.size === 1 ? 'file' : 'files'}`; go.disabled = !picked.size; };
  label();
  const groups = [...new Set(files.map(f => f.group))];
  dialog('Tidy my files',
    message && h('p', {}, message),
    h('p', {}, files.length ? 'These loose files in your Desktop, Downloads, Documents and Pictures will move into a folder for their type, in the same place. Not sure what one is? Press View. Untick anything you want to leave. Nothing is deleted.' : 'Your Desktop, Downloads, Documents and Pictures have no loose files to sort.'),
    errors.length > 0 && h('p', {}, `No access to ${errors.join(' and ')}. Allow Desk Planner in your laptop's privacy settings, then try again.`),
    files.length > 0 && h('div', { className: 'files' }, groups.map(g => [h('h3', {}, g), ...files.filter(f => f.group === g).map(f => { const [view, box] = peekBits(f.id, f.name); return [h('div', { className: 'line' }, h('label', {}, h('input', { type: 'checkbox', checked: true, onchange: e => { e.target.checked ? picked.add(f.id) : picked.delete(f.id); label(); } }), f.name, h('small', {}, f.place)), view), box]; })])),
    h('div', { className: 'row' }, files.length > 0 && go,
      canUndo && h('button', { className: 'plain', onclick: async () => { const r = await desk.undo(); openTidy(`Put ${r.restored} ${r.restored === 1 ? 'file' : 'files'} back.` + (r.left ? ` ${r.left} could not be put back.` : '')); } }, 'Undo last tidy'),
      h('button', { className: 'plain', onclick: () => openDuplicates() }, 'Find duplicate files'), closeBtn()));
}
const size = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const count = n => `${n.toLocaleString('en-GB')} ${n === 1 ? 'file' : 'files'}`;
const SHOW = 200;
let searching = false;
desk.onDupProgress(n => { const p = $('#dupCount'); if (p) p.textContent = `${count(n)} looked at so far.`; });
async function openDuplicates(message) {
  if (searching) return;
  searching = true;
  dialog('Looking for duplicates', h('p', { id: 'dupCount' }, 'Checking your personal folders. This can take several minutes if you have a lot of files.'));
  let r; try { r = await desk.findDuplicates(); } finally { searching = false; }
  const groups = r.groups.slice(0, SHOW), sizes = new Map(), picked = new Set();
  for (const g of groups) g.forEach((f, i) => { sizes.set(f.path, f.size); if (i) picked.add(f.path); });
  const go = h('button', { className: 'btn', onclick: async () => {
    go.disabled = true; go.textContent = 'Moving to the bin';
    const x = await desk.removeDuplicates([...picked]);
    openDuplicates(`Moved ${count(x.removed)} to the bin (${size(x.freed)}). Empty the bin when you're sure.` + (x.failed.length ? ` Left alone because they changed or are in use: ${x.failed.join(', ')}.` : ''));
  } });
  const label = () => { go.textContent = `Move ${count(picked.size)} to the bin (${size([...picked].reduce((a, p) => a + sizes.get(p), 0))})`; go.disabled = !picked.size; };
  label();
  const pathBits = p => { const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')); return [p.slice(i + 1), p.slice(0, i)]; };
  dialog('Duplicate files', message && h('p', {}, message),
    h('p', {}, groups.length ? 'Each set below has exactly the same contents. Ticked copies go to the bin; at least one in each set always stays.' : `No duplicates found. ${count(r.checked)} checked.`),
    r.groups.length > SHOW && h('p', {}, `Showing the ${SHOW} biggest sets of ${r.groups.length}. Search again afterwards for the rest.`),
    r.errors.length > 0 && h('p', {}, `No access to ${r.errors.join(', ')}. Allow Desk Planner in your laptop's privacy settings to include them.`),
    groups.length > 0 && h('div', { className: 'files' }, groups.map(g => {
      const boxes = g.map((f, i) => h('input', { type: 'checkbox', checked: i > 0, onchange: e => {
        if (e.target.checked && boxes.every(b => b.checked)) { e.target.checked = false; return; } // never the last copy
        e.target.checked ? picked.add(f.path) : picked.delete(f.path); label();
      } }));
      return [h('h3', {}, `${pathBits(g[0].path)[0]}, ${size(g[0].size)}`), g.map((f, i) => { const [n, d] = pathBits(f.path); const [view, box] = peekBits(f.path, n); return [h('div', { className: 'line' }, h('label', { className: 'dup' }, boxes[i], h('span', {}, n, h('em', {}, d))), view), box]; })];
    })),
    h('div', { className: 'row' }, groups.length > 0 && go, h('button', { className: 'plain', onclick: () => openTidy() }, 'Back to tidying'), closeBtn()));
}
const covers = (now, set) => h('div', { className: 'covers' }, Object.entries(COVERS).map(([k, n]) => h('button', { 'data-cover': k, 'aria-pressed': String(now === k), onclick: () => { set(k); save(); render(); } }, n)));
const settingsTabs = page => h('div', { className: 'chips' }, ['General', ...areas()].map(p => h('button', { 'aria-pressed': String(p === page), onclick: () => openSettings(p) }, p)));
async function openSettings(page = 'General') {
  if (page !== 'General') return profileSettings(page);
  const on = await desk.getLogin();
  dialog('Settings', settingsTabs(page), h('label', {}, 'My name', h('input', { className: 'line', value: S.name, maxLength: 40, oninput: e => { S.name = e.target.value.trim(); save(); renderCrest(); renderLists(); } })),
    h('p', {}, 'Profiles'), choices(AREAS), h('p', {}, 'Pages'), choices(PAGES), h('p', { className: 'soft' }, 'Anything you turn off is kept and comes back when you turn it on.'),
    h('p', {}, 'Home cover'), covers(S.cover, k => { S.cover = k; openSettings(); }),
    h('label', { className: 'files' }, h('input', { type: 'checkbox', checked: on, onchange: async e => { e.target.checked = await desk.setLogin(e.target.checked); } }), ' Open when my laptop starts'),
    h('p', {}, `Press ${desk.mac ? 'Command + Option + P' : 'Ctrl + Alt + P'} to bring the planner in front of your other windows.`),
    updateSettings(),
    ...claudeSettings(),
    ...feedbackSettings(),
    h('div', { className: 'row' }, closeBtn()));
}
function profileSettings(a, note = '') {
  const p = S.profiles[a], mine = cal.links.filter(l => l.area === a), msg = h('p', { role: 'status' }, note), mailMsg = h('p', { role: 'status' });
  const link = h('input', { placeholder: 'Paste a calendar link', 'aria-label': 'Calendar link', autocomplete: 'off' });
  const pick = h('div', { className: 'picks' });
  const setMail = m => { p.mail = m; save(); profileSettings(a); refreshMail(); };
  dialog('Settings', settingsTabs(a), h('p', {}, `${a} cover`), covers(p.cover, k => { p.cover = k; profileSettings(a); }),
    h('h1', { className: 'sub' }, 'Email'), h('p', {}, p.mail ? `Linked: ${p.mail.address || p.mail.name}` : 'Uses the accounts in your Mac\'s Mail app, so your password stays there.'), mailMsg, pick,
    h('div', { className: 'row' }, h('button', { className: 'plain', onclick: async () => {
      mailMsg.textContent = 'Looking in Mail. Choose OK if your Mac asks.';
      const r = await desk.mailAccounts();
      mailMsg.textContent = r.error || (r.accounts.length ? `Which one is your ${a.toLowerCase()} email?` : 'No accounts in Mail yet. Add them in System Settings > Internet Accounts, then try again.');
      pick.replaceChildren(...(r.accounts || []).map(m => h('button', { className: 'plain', onclick: () => setMail(m) }, m.address || m.name)));
    } }, p.mail ? 'Change account' : 'Choose account'), p.mail && h('button', { className: 'plain', onclick: () => setMail(null) }, 'Unlink')),
    h('h1', { className: 'sub' }, 'Calendars'),
    ...mine.map(l => h('div', { className: 'row' }, h('span', {}, l.host, l.error && h('small', { className: 'late' }, ' ' + l.error)), h('button', { className: 'plain', onclick: async () => { await desk.removeCalendar(l.id); cal = await desk.getCalendar(); render(); profileSettings(a); } }, 'Unlink'))),
    h('form', { onsubmit: async e => { e.preventDefault(); if (!link.value.trim()) return; msg.textContent = 'Checking that calendar.';
      const err = await desk.addCalendar(a, link.value); if (err) { msg.textContent = err; return; } cal = await desk.getCalendar(); render(); profileSettings(a, 'Calendar linked.'); } }, link, h('button', { className: 'wide' }, 'Link')), msg,
    h('details', {}, h('summary', {}, 'Where do I find my calendar link?'), h('ul', {},
      h('li', {}, 'Google: calendar.google.com, Settings, choose the calendar, then copy "Secret address in iCal format".'),
      h('li', {}, 'Outlook: outlook.com, Settings, Calendar, Shared calendars, publish it, then copy the ICS link.'),
      h('li', {}, 'iCloud: Calendar app, right-click the calendar, Share, tick Public Calendar, then copy the link. Anyone with that link can see it.'),
      h('li', {}, 'University timetable: look for "subscribe" or "export to calendar" and copy the link.'))),
    h('label', {}, `How Claude should sign my ${a.toLowerCase()} emails`, h('textarea', { className: 'about', value: p.about, maxLength: 600, placeholder: { Business: 'My name, job title and business', University: 'My name, course and student number', Personal: 'My first name' }[a], oninput: e => { p.about = e.target.value; save(); } })),
    h('div', { className: 'row' }, closeBtn()));
}
function updateSettings() {
  const msg = h('span', {}, 'The planner checks for updates by itself.');
  return h('div', { className: 'row' }, msg, h('button', { className: 'plain', onclick: async () => {
    msg.textContent = 'Checking.'; const s = await desk.checkUpdate();
    msg.textContent = { current: `You have the latest version (${s.build}).`, ready: 'An update is ready. Close this and choose Update now.', download: 'The next version needs a fresh download.', error: 'Could not check. Try again later.' }[s.state];
  } }, 'Check for updates'));
}
desk.onUpdate(s => {
  const u = $('#update'); u.hidden = !['ready', 'download'].includes(s.state); if (u.hidden) return;
  u.replaceChildren(h('p', {}, s.state === 'ready' ? 'New version ready' + (s.notes ? ': ' + s.notes : '') : 'A bigger update needs a fresh download. Ask for it in your Claude chat.'),
    ...(s.state === 'ready' ? [h('button', { onclick: () => { desk.saveNow(S); desk.applyUpdate(); } }, 'Update now')] : []));
});
function claudeSettings() {
  const msg = h('p', { role: 'status' }, hasKey ? 'Claude is connected.' : 'You can use your normal Claude account without a key: each job has buttons for it. To have jobs done by themselves, paste a key from platform.claude.com. That is charged separately for each job, so set a monthly limit there.');
  const key = h('input', { type: 'password', placeholder: hasKey ? 'Paste a new key to replace it' : 'sk-ant-...', 'aria-label': 'Claude key', autocomplete: 'off' });
  return [h('h1', { className: 'sub' }, 'Claude'), msg,
    h('form', { onsubmit: e => { e.preventDefault(); const v = key.value; key.value = ''; if (v.trim()) saveKey(v, msg); } }, key, h('button', { className: 'wide' }, 'Connect')),
    h('div', { className: 'row' }, h('button', { className: 'plain', onclick: () => desk.openLink('https://platform.claude.com/settings/keys') }, 'Get a key'),
      hasKey && h('button', { className: 'plain', onclick: () => saveKey('', msg) }, 'Disconnect')),
    h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: S.aiCalendar, onchange: e => { S.aiCalendar = e.target.checked; save(); } }), 'Let Claude see my next two weeks of calendar events when it does a job'),
    h('label', {}, 'About me, for every job I give Claude', h('textarea', { className: 'about', value: S.about, maxLength: 1000, placeholder: 'My name, my business, what I study', oninput: e => { S.about = e.target.value; save(); } }))];
}

/* ---------- start ---------- */
document.querySelectorAll('[data-list]').forEach(f => f.addEventListener('submit', e => {
  e.preventDefault(); const i = f.querySelector('input'); addTask(i.value, { list: f.dataset.list }); i.value = ''; }));
document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => desk.open(b.dataset.open)));
$('#focus').addEventListener('input', e => { S.focus[today] = e.target.value; save(); });
$('#focus').addEventListener('keydown', e => e.key === 'Enter' && e.target.blur());
$('#tidyBtn').addEventListener('click', () => openTidy());
$('#crest').addEventListener('click', () => openSettings());
$('#setBtn').addEventListener('click', () => openSettings(isHome() ? 'General' : S.area));
$('#quick').addEventListener('submit', e => { e.preventDefault(); const i = $('#quick input'); addTask(i.value, { list: 'must', area: $('#quick select').value }); i.value = ''; });
desk.onCalendar(c => { cal = c; renderDate(); if (!editing) { renderLists(); if (['Overview', 'Calendar'].includes(S.tab)) renderView(); } });
desk.onInsets(i => { for (const s of ['left', 'right', 'bottom']) { const p = 'padding' + s[0].toUpperCase() + s.slice(1); document.body.style[p] = ''; if (i[s]) document.body.style[p] = parseFloat(getComputedStyle(document.body)[p]) + i[s] + 'px'; } });
for (const j of S.jobs) if (j.status === 'working') j.status = 'waiting'; // closed part-way through
cvStart(); welcome();
render(); desk.getCalendar().then(c => { cal = c; render(); }); refreshMail(); setInterval(refreshMail, 5 * 60e3);
setInterval(() => { if (isHome() && !editing) { renderHome(); if (S.name) $('#greet').textContent = greeting(); if (S.tab === 'Overview') renderView(); } }, 60e3);
desk.hasKey().then(k => { hasKey = k; if (['AI to do', 'CVs'].includes(S.tab)) renderView(); pump(); });
tickClock(); setInterval(tickClock, 5000); save();
desk.ready();
