/* Goals come in four kinds, because not every goal is about money.
   steps: tick things off. habit: so many times a week. number: from where I am to where I want to be. money: savings. */
const KIND = { steps: 'I tick off every step', habit: 'I do it regularly', number: 'I reach a number', money: 'I reach an amount of money' };
const kindOf = g => g.kind || (g.target ? 'money' : 'steps');
const plain = s => { const n = parseFloat(String(s).replace(/[£,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
const amount = (g, n) => kindOf(g) === 'money' ? gbp(n) : Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 }) + (g.unit ? (g.unit === '%' ? '%' : ' ' + g.unit) : '');
const goalTasks = g => S.tasks.filter(t => t.goal === g.id);
const weekOf = d => { const m = monday(d); return [0, 1, 2, 3, 4, 5, 6].map(n => key(addDays(m, n))); };
const daysDone = (g, d = new Date()) => weekOf(d).filter(k => g.days?.includes(k)).length;
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n === 7 ? 'every day' : `${n} times`;
function goalPart(g) { // how far along, 0 to 1
  const k = kindOf(g), tasks = goalTasks(g);
  const p = k === 'money' ? g.saved / g.target : k === 'number' ? (g.saved - g.start) / (g.target - g.start) : k === 'habit' ? daysDone(g) / (g.times || 3) : tasks.filter(t => t.done).length / tasks.length;
  return Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
}
function goalSays(g) { // [the bold part, the rest]
  const k = kindOf(g), tasks = goalTasks(g);
  if (k === 'money') return [gbp(g.saved || 0), g.target ? ` of ${gbp(g.target)}` : ' saved'];
  if (k === 'number') return Number.isFinite(g.target) ? [amount(g, g.saved || 0), `, aiming for ${amount(g, g.target)}`] : ['', ''];
  if (k === 'habit') return [`${daysDone(g)} of ${g.times || 3}`, ' this week'];
  return tasks.length ? [String(tasks.filter(t => t.done).length), ` of ${tasks.length} steps`] : ['', ''];
}
function setKind(g, k) {
  g.kind = k;
  if (k === 'habit') { g.times ||= 3; g.days ||= []; }
  if (k === 'number') { g.unit ||= ''; g.saved ||= 0; g.start ??= g.saved; }
  if (k === 'money') g.saved = Math.max(0, g.saved || 0);
}
// The parts of a goal that depend on its kind, for editing.
function goalFields(g) {
  const k = kindOf(g), field = (label, prop, hint, blank) => h('label', {}, label, h('input', { value: g[prop] ?? '', placeholder: hint, inputMode: 'decimal', oninput: e => { const n = plain(e.target.value); g[prop] = Number.isFinite(n) ? n : blank; save(); } }));
  return [h('label', {}, 'I am there when', select(k, Object.entries(KIND), v => { setKind(g, v); if (v === 'number' && !g.target) g.target = null; if (v === 'money') g.target ||= 0; save(); render(); })),
    k === 'money' && [field('£ now', 'saved', '0', 0), field('£ goal', 'target', '10000', 0)],
    k === 'number' && [h('label', {}, 'Counted in', h('input', { value: g.unit || '', maxLength: 20, placeholder: 'books, km, %', oninput: e => { g.unit = e.target.value.trim(); save(); } })), field('Started at', 'start', '0', 0), field('Now', 'saved', '0', 0), field('Aiming for', 'target', '24', null)],
    k === 'habit' && h('label', {}, 'Each week', select(String(g.times || 3), [1, 2, 3, 4, 5, 6, 7].map(n => [String(n), n === 7 ? 'Every day' : times(n)[0].toUpperCase() + times(n).slice(1)]), v => { g.times = +v; save(); }))];
}
// Monday to Sunday, ticked with one press.
function dayTicks(g) {
  return h('div', { className: 'ticks', role: 'group', 'aria-label': `Days I did it: ${g.name}` }, weekOf(new Date()).map(k => h('button', { type: 'button', disabled: k > today, 'aria-pressed': String(!!g.days?.includes(k)), 'aria-label': fmt(fromKey(k), { weekday: 'long' }),
    onclick: () => { g.days = g.days?.includes(k) ? g.days.filter(x => x !== k) : [...(g.days || []), k]; save(); render(); } }, fmt(fromKey(k), { weekday: 'narrow' }))));
}
const kept = (g, back) => daysDone(g, addDays(new Date(), -7 * back)) >= (g.times || 3);
function runOfWeeks(g) { let n = 0, back = 1; while (back < 520 && kept(g, back)) { n++; back++; } return n + (kept(g, 0) ? 1 : 0); }

/* ---------- the staircase ---------- */
function climbOf(g) {
  const k = kindOf(g); let from = 0;
  if (k === 'money' && g.target) return milestones(g.target).map(m => { const s = { top: short(m), fill: (g.saved - from) / (m - from) }; from = m; return s; });
  if (k === 'number' && Number.isFinite(g.target) && g.target !== g.start) {
    const gap = g.target - g.start, whole = Number.isInteger(gap) && Number.isInteger(g.start), n = whole && Math.abs(gap) < 8 ? Math.abs(gap) : 6, dp = whole && Math.abs(gap) >= 6 ? 0 : 2;
    const stops = [...new Set(Array.from({ length: n }, (_, i) => +(g.start + gap * (i + 1) / n).toFixed(dp)))]; from = g.start;
    return stops.map(m => { const s = { top: amount({ kind: 'number', unit: g.unit === '%' ? '%' : '' }, m), fill: (g.saved - from) / (m - from) }; from = m; return s; });
  }
  if (k === 'habit') { // the last seven weeks and this one
    return [7, 6, 5, 4, 3, 2, 1, 0].filter(b => b === 0 || (g.days || []).some(d => d <= weekOf(addDays(new Date(), -7 * b))[6])).map(b => {
      const d = addDays(new Date(), -7 * b), n = daysDone(g, d);
      return { top: `${n} of ${g.times || 3}`, label: b === 0 ? '' : fmt(monday(d), { day: 'numeric', month: 'short' }), fill: n / (g.times || 3), now: b === 0, tag: 'This week' };
    });
  }
  const tasks = goalTasks(g), done = tasks.filter(t => t.done).length, ordered = [...tasks].sort((a, b) => !!b.done - !!a.done);
  return ordered.slice(Math.max(0, Math.min(done - 2, ordered.length - 7))).slice(0, 7).map(t => ({ top: '', label: t.text, fill: t.done ? 1 : 0 }));
}

/* ---------- money ---------- */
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
  const marked = steps.findIndex(s => s.now), now = marked >= 0 ? marked : steps.findIndex(s => s.fill < 1);
  return h('ol', { className: 'stairs' }, steps.map((s, i) => {
    const block = h('div', { className: 'block' }, h('div', { className: 'fill' })), li = h('li', { className: s.fill >= 1 ? 'reached' : i === now ? 'next' : '' },
      h('span', { className: 'cap' }, i === now && h('em', {}, s.tag || 'Next step'), h('b', {}, s.top), s.label && h('small', {}, s.label)), block);
    block.style.height = 14 + 62 * (i + 1) / steps.length + '%'; block.firstChild.style.height = Math.max(0, Math.min(1, s.fill)) * 100 + '%';
    return li;
  }));
}
function savingsBox(g) {
  const log = g.log ||= [];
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

/* ---------- the two boxes under it ---------- */
function progressBox(g) {
  const k = kindOf(g);
  if (k === 'money' && g.target) return savingsBox(g);
  if (k === 'habit') return h('section', {}, h('h1', {}, 'This week'), dayTicks(g), h('p', { className: 'soft' }, 'Press a day when you have done it.'));
  if (k === 'number' && Number.isFinite(g.target)) {
    const log = g.log ||= [];
    return h('section', {}, h('h1', {}, 'My progress'), addForm(`Where am I now${g.unit ? `, in ${g.unit === '%' ? 'percent' : g.unit}` : ''}?`, v => { const n = plain(v); if (!Number.isFinite(n)) return; log.push({ d: today, v: n, was: g.saved }); g.saved = n; save(); render(); }),
      h('ul', {}, log.slice(-4).reverse().map((x, i) => h('li', { className: 'saving' }, h('span', {}, fmt(fromKey(x.d), { day: 'numeric', month: 'short', year: 'numeric' })), h('b', {}, amount(g, x.v)),
        i === 0 ? h('button', { className: 'plain', 'aria-label': `Undo ${amount(g, x.v)}`, onclick: () => { log.pop(); g.saved = x.was; save(); render(); } }, 'Undo') : h('span', {})))),
      h('p', { className: 'soft' }, `Started at ${amount(g, g.start)}.`));
  }
  return h('section', {}, h('h1', {}, 'How I measure it'), h('p', { className: 'soft' }, k === 'steps' ? 'You climb a stair each time you tick off a step.' : 'Add what you are aiming for to see your progress.'),
    h('div', {}, h('button', { className: 'plain', onclick: () => { editGoal = g.id; S.tab = 'Goals'; save(); render(); turnPage(); } }, 'Measure it another way')));
}
const byWhen = g => h('label', { className: 'by' }, 'I want to get there by', h('input', { type: 'date', value: g.by || '', min: today, onchange: e => { g.by = e.target.value; save(); renderView(); } }));
function aheadBox(g) {
  const k = kindOf(g), m = g.by && g.by > today ? monthsTo(g.by) : 0, span = m >= 24 ? Math.round(m / 12) + ' years' : m + (m === 1 ? ' month' : ' months');
  if (k === 'money' && g.target) return takesBox(g);
  if (k === 'habit') {
    const left = (g.times || 3) - daysDone(g), run = runOfWeeks(g);
    return h('section', {}, h('h1', {}, 'Keeping it up'), h('p', {}, left > 0 ? [h('b', {}, String(left)), ` more this week to keep to ${times(g.times || 3)}${g.times === 7 ? '' : ' a week'}`] : 'Done for this week. Anything more is a bonus.'),
      run > 0 && h('p', {}, h('b', {}, String(run)), run === 1 ? ' week kept so far' : ' weeks kept in a row'), h('p', {}, h('b', {}, String(g.days?.length || 0)), g.days?.length === 1 ? ' time in total' : ' times in total'));
  }
  if (k === 'number' && Number.isFinite(g.target)) {
    const left = Math.round(Math.abs(g.target - g.saved) * 100) / 100;
    if (goalPart(g) >= 1) return h('section', {}, h('h1', {}, 'You did it'), h('p', {}, `You have reached ${amount(g, g.target)}.`));
    return h('section', {}, h('h1', {}, 'What it takes'), h('p', {}, h('b', {}, amount(g, left)), ' to go'), byWhen(g), m > 0 && h('p', {}, 'About ', h('b', {}, amount(g, Math.ceil(left / m * 10) / 10)), ` a month for ${span}`));
  }
  const left = goalTasks(g).filter(t => !t.done).length;
  return h('section', {}, h('h1', {}, 'What it takes'), left > 0 && h('p', {}, h('b', {}, String(left)), left === 1 ? ' step to go' : ' steps to go'), byWhen(g),
    m > 0 && left > 0 && h('p', {}, left > m ? ['About ', h('b', {}, String(Math.ceil(left / m))), ` a month for ${span}`] : ['About one step every ', h('b', {}, Math.round(m / left) === 1 ? 'month' : Math.round(m / left) + ' months')]));
}
function stepsRequest(g) {
  const k = kindOf(g), tasks = goalTasks(g);
  const how = k === 'money' && g.target ? ` I have ${gbp(g.saved)} of ${gbp(g.target)}.` : k === 'number' && Number.isFinite(g.target) ? ` I am at ${amount(g, g.saved)} and aiming for ${amount(g, g.target)}.` : k === 'habit' ? ` I want to do it ${times(g.times || 3)}${g.times === 7 ? '' : ' a week'}.` : '';
  return `Give me the steps to reach my goal: ${g.name}.` + how + (g.by ? ` I want to get there by ${fmt(fromKey(g.by), { month: 'long', year: 'numeric' })}.` : '') + (tasks.length ? ` Already on my list: ${tasks.map(t => t.text).join('; ')}.` : '');
}
