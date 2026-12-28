/* Small helpers shared by the laptop and the phone. S, today and render belong to whichever one is running. */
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
const COVERS = { oxblood: 'Oxblood', emerald: 'Emerald', navy: 'Navy', black: 'Black', sage: 'Sage', camel: 'Camel', blush: 'Blush' };
const on = x => !S.off.includes(x);
const areas = () => AREAS.filter(on);
const spare = () => areas().at(-1); // where something goes when no profile was chosen
const isHome = () => S.area === 'Home';
const coverOf = a => a in S.profiles ? S.profiles[a].cover : S.cover;
const mark = a => h('i', { className: 'mark', 'data-cover': coverOf(a) });
const inArea = x => !x.area || (isHome() ? on(x.area) : x.area === S.area); // goals, notes and jobs without a profile show everywhere
const here = () => isHome() ? '' : S.area;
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
  const at = t.time ? ', ' + t.time : '';
  if (t.due === today) return 'Today' + at;
  if (t.due === key(addDays(new Date(), 1))) return 'Tomorrow' + at;
  return fmt(fromKey(t.due), { weekday: 'short', day: 'numeric', month: 'short' }) + at;
}
function select(value, options, onchange) {
  const s = h('select', { onchange: () => onchange(s.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value; return s;
}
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
const firstName = () => S.name.split(/\s+/)[0];
function greeting() { const t = new Date().getHours(); return `Good ${t < 12 ? 'morning' : t < 18 ? 'afternoon' : 'evening'}, ${firstName()}`; }
const initials = name => { const w = name.trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? [w[0], w.at(-1)] : w).map(x => [...x][0].toUpperCase()).join(''); };
const crest = name => h('span', { className: 'crest' + (initials(name).length > 1 ? ' two' : '') }, h('span', {}, initials(name)));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Things arrive one after another from the side you are heading to.
function glide(box, way = 1) {
  if (!box || calm.matches) return;
  [...box.children].slice(0, 9).forEach((x, i) => x.animate([{ opacity: 0, transform: `translateX(${36 * way}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, delay: i * 32, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
}
