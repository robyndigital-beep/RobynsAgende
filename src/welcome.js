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

function welcome() {
  if (S.name) return;
  const w = $('#welcome'), behind = [$('aside'), $('main')];
  S.area = 'Home'; w.hidden = false; for (const x of behind) x.inert = true;
  const page = (...kids) => { w.replaceChildren(h('div', { className: 'plate' }, ...kids)); w.querySelector('input,button.foil')?.focus(); };
  const next = (label, fn) => h('button', { className: 'foil', onclick: fn }, label);
  const back = fn => h('button', { className: 'quiet', onclick: fn }, 'Back');
  const askName = () => {
    const stamp = h('div', { className: 'stamp' }), go = next('Continue', () => { if (!input.value.trim()) return input.focus(); S.name = input.value.trim().replace(/\s+/g, ' '); askPages(); });
    const input = h('input', { value: S.name, maxLength: 40, 'aria-label': 'Your name', placeholder: 'Your name', autocomplete: 'off', spellcheck: false, oninput: () => draw(), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } } });
    const draw = () => { stamp.replaceChildren(crest(input.value)); go.disabled = !input.value.trim(); };
    draw(); page(stamp, h('h1', {}, 'Welcome', h('br'), 'What should we call you?'), input, h('p', {}, 'Your name goes on the cover, and Claude will use it when it helps you.'), go);
  };
  const askPages = () => page(h('h1', {}, `What would you like in it, ${firstName()}?`),
    h('h2', {}, 'Parts of my life'), choices(AREAS, () => {}), h('h2', {}, 'Pages'), choices(PAGES, () => {}),
    h('p', {}, 'Choose only what you will use. You can change this in Settings.'), h('div', { className: 'pairs' }, back(askName), next('Continue', askCover)));
  const askCover = () => page(h('div', { className: 'stamp' }, crest(S.name)), h('h1', {}, 'Choose your cover'),
    covers(S.cover, k => { S.cover = k; askCover(); }), h('div', { className: 'pairs' }, back(askPages), next('Open my planner', open)));
  const open = () => {
    save(); desk.saveNow(S); render(); for (const x of behind) x.inert = false;
    w.classList.add('opening'); let shut = false;
    const done = () => { if (!shut) { shut = true; w.hidden = true; w.replaceChildren(); w.classList.remove('opening'); $('#focus').focus(); } };
    w.addEventListener('animationend', done, { once: true }); setTimeout(done, 1500);
  };
  askName();
}
