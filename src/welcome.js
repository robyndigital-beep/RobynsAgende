/* The person's name on the cover, and the welcome shown the first time the planner opens. */
const firstName = () => S.name.split(/\s+/)[0];
function greeting() { const t = new Date().getHours(); return `Good ${t < 12 ? 'morning' : t < 18 ? 'afternoon' : 'evening'}, ${firstName()}`; }
const initials = name => { const w = name.trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? [w[0], w.at(-1)] : w).map(x => [...x][0].toUpperCase()).join(''); };
const crest = name => h('span', { className: 'crest' + (initials(name).length > 1 ? ' two' : '') }, h('span', {}, initials(name)));
function renderCrest() { const c = $('#crest'); c.hidden = !S.name; if (S.name) { c.replaceChildren(crest(S.name)); c.setAttribute('aria-label', `${S.name}'s settings`); } }

/* Turn profiles or pages on and off. At least one profile always stays on. */
function choices(all, after = render) {
  const box = h('div', { className: 'choices' });
  const draw = () => box.replaceChildren(...all.map(x => h('button', { type: 'button', role: 'checkbox', 'aria-checked': String(on(x)), onclick: () => {
    const last = AREAS.includes(x) && on(x) && areas().length === 1; if (last) return;
    S.off = on(x) ? [...S.off, x] : S.off.filter(y => y !== x);
    if (S.area !== 'Home' && !on(S.area)) S.area = 'Home';
    save(); draw(); after();
  } }, x)));
  draw(); return box;
}

// Things arrive one after another from the side you are heading to.
function glide(box, way = 1) {
  if (!box || calm.matches) return;
  [...box.children].slice(0, 9).forEach((x, i) => x.animate([{ opacity: 0, transform: `translateX(${36 * way}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, delay: i * 32, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
}
const IDEAS = ['Build my savings', 'Grow my business', 'Do well in my studies', 'Get a new job', 'Get fitter'];

function welcome() {
  if (S.name) return;
  const w = $('#welcome'), behind = [$('aside'), $('main')], old = S.goals[0];
  const goal = { name: old?.name || '', money: old ? !!old.target : null, target: old?.target || '', saved: old?.saved || '', by: old?.by || '', span: old?.by ? 'date' : null, know: null, steps: ['', '', ''] };
  S.area = 'Home'; w.hidden = false; for (const x of behind) x.inert = true;
  const bar = h('i'), track = h('div', { className: 'track', role: 'progressbar', 'aria-label': 'Questions answered', 'aria-valuemin': 0, 'aria-valuemax': 7 }, bar), holder = h('div', { className: 'holder' });
  w.replaceChildren(holder, track);

  let at = 0;
  const go = n => { const way = Math.sign(n - at); at = n; draw(way); };
  async function draw(way = 0) {
    const plate = h('div', { className: 'plate' }, ...pages[at]().flat().filter(Boolean)), last = holder.firstElementChild;
    bar.style.width = `${(at + 1) / pages.length * 100}%`; track.setAttribute('aria-valuenow', at + 1);
    if (last && way && !calm.matches) { last.inert = true; await last.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-44 * way}px)` }], { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished; }
    holder.replaceChildren(plate); w.scrollTop = 0; if (way) glide(plate, way);
    (plate.querySelector('input') || plate.querySelector('button.foil'))?.focus({ preventScroll: true });
  }
  const next = (label, fn) => h('button', { className: 'foil', onclick: fn }, label);
  const feet = (forward, skip) => h('div', { className: 'pairs' }, at > 0 && h('button', { className: 'quiet', onclick: () => go(at === 5 && !goal.name ? 1 : at - 1) }, 'Back'), forward, skip);
  const enter = fn => e => { if (e.key === 'Enter') { e.preventDefault(); fn(); } };
  const pick = (value, options, set, cls = 'big') => h('div', { className: `choices ${cls}`, role: 'radiogroup' }, options.map(([v, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(value === v), onclick: () => { set(v); draw(); } }, label)));

  const pages = [
    () => {
      const stamp = h('div', { className: 'stamp' }), on = () => { if (!input.value.trim()) return input.focus(); S.name = input.value.trim().replace(/\s+/g, ' '); go(1); }, button = next('Continue', on);
      const input = h('input', { value: S.name, maxLength: 40, 'aria-label': 'Your name', placeholder: 'Your name', autocomplete: 'off', spellcheck: false, oninput: () => show(), onkeydown: enter(on) });
      const show = () => { stamp.replaceChildren(crest(input.value)); button.disabled = !input.value.trim(); }; show();
      return [stamp, h('h1', {}, 'Welcome', h('br'), 'What should we call you?'), input, h('p', {}, 'Your name goes on the cover, and Claude will use it when it helps you.'), button];
    },
    () => {
      const on = () => { goal.name = input.value.trim(); if (!goal.name) return input.focus(); if (/£|sav(e|ing)|million|money/i.test(goal.name)) goal.money ??= true; go(2); }, button = next('Continue', on);
      const input = h('input', { value: goal.name, maxLength: 120, 'aria-label': 'My goal', placeholder: 'My biggest goal', autocomplete: 'off', oninput: () => { button.disabled = !input.value.trim(); }, onkeydown: enter(on) });
      button.disabled = !goal.name;
      return [h('h1', {}, `What are you working towards, ${firstName()}?`), input,
        h('div', { className: 'choices ideas' }, IDEAS.map(x => h('button', { type: 'button', onclick: () => { input.value = x; button.disabled = false; input.focus(); } }, x))),
        feet(button, h('button', { className: 'quiet', onclick: () => { goal.name = ''; go(5); } }, 'Skip for now'))];
    },
    () => {
      const num = (k, label, hint) => h('label', {}, label, h('input', { value: goal[k] ? gbp(goal[k]) : '', inputMode: 'decimal', placeholder: hint, oninput: e => { goal[k] = Math.max(0, money(e.target.value)); msg.textContent = ''; }, onkeydown: enter(on) }));
      const msg = h('p', { className: 'late', role: 'status' });
      const on = () => { if (goal.money && !goal.target) { msg.textContent = 'Add the amount you want to reach, like 10000.'; return holder.querySelector('input').focus(); } go(3); }, button = next('Continue', on);
      button.disabled = goal.money === null;
      return [h('h1', {}, 'How will you know you are there?'), pick(goal.money, [[true, 'I reach an amount of money'], [false, 'I tick off every step']], v => { goal.money = v; }),
        goal.money && h('div', { className: 'sums' }, num('target', 'I want to reach', '£10,000'), num('saved', 'I have so far', '£0')), msg, feet(button)];
    },
    () => {
      const spans = [[3, '3 months'], [6, '6 months'], [12, '1 year'], [60, '5 years'], ['date', 'Choose a date'], ['none', 'No date']];
      const set = v => { goal.span = v; const d = new Date(); if (v === 'none') goal.by = ''; else if (v !== 'date') { d.setMonth(d.getMonth() + v); goal.by = key(d); } };
      const on = () => go(4), button = next('Continue', on); button.disabled = !goal.span;
      return [h('h1', {}, 'When would you like to get there?'), pick(goal.span, spans, set),
        goal.span === 'date' && h('input', { type: 'date', value: goal.by, min: today, 'aria-label': 'Date', oninput: e => { goal.by = e.target.value; } }),
        goal.span && goal.span !== 'date' && goal.by && h('p', {}, `That is ${fmt(fromKey(goal.by), { day: 'numeric', month: 'long', year: 'numeric' })}.`), feet(button)];
    },
    () => {
      const on = () => go(5), button = next('Continue', on); button.disabled = goal.know === null;
      const line = (x, i) => h('input', { value: x, maxLength: 200, 'aria-label': `Step ${i + 1}`, placeholder: ['The first thing to do', 'Then', 'And after that'][i] || 'Another step', oninput: e => { goal.steps[i] = e.target.value; }, onkeydown: enter(() => {
        const all = [...holder.querySelectorAll('.lines input')]; if (all[i + 1]) all[i + 1].focus(); else if (goal.steps[i].trim() && all.length < 7) { goal.steps.push(''); draw().then(() => [...holder.querySelectorAll('.lines input')].at(-1).focus()); } else button.focus(); }) });
      return [h('h1', {}, 'Do you know the steps to get there?'), pick(goal.know, [['yes', 'Yes, I know them'], ['no', 'Not yet, help me']], v => { goal.know = v; }),
        goal.know === 'yes' && h('div', { className: 'lines' }, goal.steps.map(line)),
        goal.know === 'yes' && h('p', {}, 'Keep each one small enough to tick off. You can add more later.'),
        goal.know === 'no' && h('p', {}, 'We will put a request in AI to do, ready for Claude to suggest your steps.'), feet(button)];
    },
    () => [h('h1', {}, `What would you like in it, ${firstName()}?`), h('h2', {}, 'Parts of my life'), choices(AREAS, () => {}), h('h2', {}, 'Pages'), choices(PAGES, () => {}),
      h('p', {}, 'Choose only what you will use. You can change this in Settings.'), feet(next('Continue', () => go(6)))],
    () => [h('div', { className: 'stamp' }, crest(S.name)), h('h1', {}, 'Choose your cover'), covers(S.cover, k => { S.cover = k; draw(); }), feet(next('Open my planner', open))],
  ];

  function keepGoal() {
    if (!goal.name) return;
    const g = old || { id: id(), area: '' }; if (!old) S.goals.push(g);
    Object.assign(g, { name: goal.name, target: goal.money ? goal.target || 0 : 0, by: goal.by });
    if (goal.money && (goal.saved || 0) !== (g.saved || 0)) { const n = (goal.saved || 0) - (g.saved || 0); (g.log ||= []).push({ d: today, n }); }
    g.saved = goal.money ? goal.saved || 0 : g.saved || 0;
    S.stepsGoal = g.id;
    if (goal.know === 'yes') for (const text of goal.steps.map(x => x.trim()).filter(Boolean)) S.tasks.push({ id: id(), text, list: 'todo', area: spare(), goal: g.id, due: '', done: '' });
    const help = goal.know === 'no' && on('AI to do');
    if (help) { const j = { id: id(), text: stepsRequest(g), status: 'waiting', area: '', turns: [], result: null, goal: g.id }; S.jobs.push(j); openJob = j.id; }
    S.tab = help ? 'AI to do' : on('Steps') ? 'Steps' : 'Overview';
  }
  let opened = false;
  const open = () => {
    if (opened) return; opened = true;
    keepGoal(); save(); desk.saveNow(S); render(); pump(); for (const x of behind) x.inert = false;
    w.classList.add('opening'); let shut = false;
    const done = () => { if (!shut) { shut = true; w.hidden = true; w.replaceChildren(); w.classList.remove('opening'); } };
    w.addEventListener('animationend', done, { once: true }); setTimeout(done, 1500);
  };
  draw();
}
