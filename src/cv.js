/* CVs: information saved once, a questionnaire for each job, and an editor for every CV. */
const CV_FIELDS = { name: 'Full name', email: 'Email', phone: 'Phone', town: 'Town or city', linkedin: 'LinkedIn link' };
const newInfo = () => ({ name: '', email: '', phone: '', town: '', linkedin: '', about: '', education: [], experience: [], skills: '', extra: '' });
const newJob = () => ({ folder: '', role: '', company: '', advert: '', why: '', proud: '', hours: '', pages: '1' });
let cvPage = 'new', cvNote = '', cvTimers = new Map();
function cvStart() {
  S.cvInfo = { ...newInfo(), ...S.cvInfo }; S.cvJob = { ...newJob(), ...S.cvJob }; S.cvs ||= [];
  for (const c of S.cvs) if (c.status === 'writing') { c.status = 'failed'; c.error = 'The planner closed before Claude finished.'; }
  if (!S.cvInfo.name) cvPage = 'info';
}
const cvOpen = page => { cvPage = page; cvNote = ''; renderView(); $('#steps').scrollTop = 0; glide($('.cvmain')); };
const jobName = j => [j.role, j.company].filter(Boolean).join(' - ');
function field(label, o, k, { area, hint, list, type } = {}) {
  const i = h(area ? 'textarea' : 'input', { value: o[k] || '', placeholder: hint || '', oninput: () => { o[k] = i.value; save(); } });
  if (list) i.setAttribute('list', list); if (type) i.type = type; if (area) i.rows = area;
  return h('label', { className: 'field' }, h('span', {}, label), i);
}

/* ---------- my information ---------- */
function entryList(key, title, add, hints) {
  const items = S.cvInfo[key];
  return h('section', {}, h('h2', {}, title), items.map(x => h('div', { className: 'entry' },
    h('div', { className: 'pair' }, field(hints[0][0], x, 'what', { hint: hints[0][1] }), field(hints[1][0], x, 'where', { hint: hints[1][1] })),
    h('div', { className: 'pair' }, field('Dates', x, 'dates', { hint: 'Sept 2022 to June 2024' }), field(hints[2][0], x, 'detail', { area: 2, hint: hints[2][1] })),
    h('button', { className: 'plain', onclick: () => { items.splice(items.indexOf(x), 1); save(); renderView(); } }, 'Remove'))),
    h('button', { className: 'plain', onclick: () => { items.push({ what: '', where: '', dates: '', detail: '' }); save(); renderView(); } }, add));
}
function infoPage() {
  const o = S.cvInfo, msg = h('p', { role: 'status' }, cvNote);
  const bring = async e => {
    const b = e.target; b.disabled = true; msg.textContent = 'Choose the PDF. Claude then takes a minute to read it.';
    const r = await desk.importCv(); b.disabled = false;
    if (r.error) { msg.textContent = r.error; return; } if (!r.data) { msg.textContent = ''; return; }
    fill(r.data);
  };
  const fill = data => {
    // Add to what is there; never replace something already typed.
    for (const k of ['name', 'email', 'phone', 'town', 'linkedin', 'about', 'skills', 'extra']) o[k] ||= data[k] || '';
    const same = (a, b) => (a.what + a.where).toLowerCase().trim() === (b.what + b.where).toLowerCase().trim();
    let n = 0; for (const k of ['education', 'experience']) for (const x of data[k] || []) if (!o[k].some(y => same(x, y))) { o[k].push(x); n++; }
    save(); cvNote = `Added ${n} ${n === 1 ? 'entry' : 'entries'}. Check everything below is right.`; if (S.tab === 'CVs' && cvPage === 'info') renderView();
  };
  return [h('h1', {}, 'My information'), h('p', { className: 'soft' }, 'Fill this in once. Every CV is written only from what is here and your answers about the job.'),
    h('div', { className: 'import' }, h('p', {}, 'Bring it in from LinkedIn or an old CV. On your LinkedIn profile choose Resources or More, then Save to PDF. Claude reads the whole file, including any contact details in it.'),
      hasKey ? h('button', { className: 'btn', onclick: bring }, 'Choose PDF') : handBox('info', S.cvRef ||= id(), () => ({}), fill, 'paste it with Command + V, attach your PDF with the plus button'), h('div', {}, h('button', { className: 'plain', onclick: () => desk.openLink('https://www.linkedin.com/in/me/') }, 'Open my LinkedIn')), msg),
    h('section', {}, h('h2', {}, 'Contact details'), h('div', { className: 'pair' }, Object.entries(CV_FIELDS).map(([k, l]) => field(l, o, k)))),
    entryList('education', 'Education and qualifications', 'Add education or a qualification', [['Course or exams', 'A levels'], ['School, college or university', 'Name of school'], ['Grades and subjects', 'Biology B, PE A, Psychology B']]),
    entryList('experience', 'Experience', 'Add a job, placement or volunteering', [['Job title', 'Waitress'], ['Where', 'Name of employer'], ['What I did', 'Served up to 60 covers, handled the till, trained two new starters']]),
    h('section', {}, h('h2', {}, 'Everything else'), field('Skills', o, 'skills', { area: 2, hint: 'First aid, Excel, customer service' }),
      field('Certificates, languages, awards and interests', o, 'extra', { area: 3 }), field('Anything else about me', o, 'about', { area: 3 })),
    h('div', {}, h('button', { className: 'btn', onclick: () => cvOpen('new') }, 'Next: the job'))];
}

/* ---------- the questionnaire ---------- */
function jobPage() {
  const j = S.cvJob, folders = [...new Set(S.cvs.map(c => c.job.folder))], msg = h('p', { role: 'status', className: 'late' });
  const make = withClaude => {
    if (!S.cvInfo.name.trim() || !(S.cvInfo.education.length + S.cvInfo.experience.length)) { msg.textContent = 'Add your name and at least one job or qualification in My information first.'; return; }
    if (!j.role.trim() || !j.folder.trim()) { msg.textContent = 'Fill in the job title and the type of work.'; return; }
    const c = { id: id(), job: { ...j, folder: j.folder.trim(), role: j.role.trim(), company: j.company.trim() }, made: today, status: 'ready', doc: plainCv(), questions: [], file: '' };
    S.cvs.push(c); S.cvJob = { ...newJob(), folder: '' }; save(); cvOpen(c.id);
    withClaude ? askCv(c) : savePdf(c);
  };
  return [h('h1', {}, 'The job I am going for'),
    h('div', { className: 'pair' }, field('Type of work (this names the folder)', j, 'folder', { list: 'cvFolders', hint: 'Sports science' }), field('Job title', j, 'role', { hint: 'Sports science assistant' }), field('Company', j, 'company'),
      h('label', { className: 'field' }, h('span', {}, 'Length'), select(j.pages, [['1', 'One page'], ['2', 'Two pages']], v => { j.pages = v; save(); }))),
    h('datalist', { id: 'cvFolders' }, folders.map(f => h('option', { value: f }))),
    field('Paste the job advert', j, 'advert', { area: 5, hint: 'The more of the advert you paste, the better the match' }),
    field('Why do I want this job?', j, 'why', { area: 2 }), field('What am I proudest of that fits it?', j, 'proud', { area: 2 }), field('When can I work or start?', j, 'hours', { hint: 'Weekends and two weekdays, from January' }), msg,
    h('div', { className: 'row start' }, h('button', { className: 'btn', onclick: () => make(true) }, 'Write my CV'), h('button', { className: 'plain', onclick: () => make(false) }, 'Make a plain one without Claude')),
    h('p', { className: 'soft' }, 'Claude is sent your education, experience, skills and these answers, but not your name or contact details.')];
}
function plainCv() {
  const o = S.cvInfo, lines = s => s.split(/[\n;]+/).map(x => x.trim()).filter(Boolean), commas = s => s.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
  const rows = a => a.filter(x => x.what || x.where).map(x => ({ title: x.what, place: x.where, dates: x.dates, bullets: lines(x.detail) })), block = b => [{ title: '', place: '', dates: '', bullets: b }];
  return { name: o.name, contact: [o.town, o.phone, o.email, o.linkedin].filter(Boolean), summary: o.about, sections: [
    { heading: 'Experience', entries: rows(o.experience) }, { heading: 'Education and qualifications', entries: rows(o.education) },
    { heading: 'Skills', entries: commas(o.skills).length ? block(commas(o.skills)) : [] }, { heading: 'More about me', entries: lines(o.extra).length ? block(lines(o.extra)) : [] }].filter(s => s.entries.length) };
}
const cvReq = (c, change) => {
  const { education, experience, skills, extra, about } = S.cvInfo;
  return { info: { education, experience, skills, extra, about }, job: c.job, ...(change ? { change, current: { summary: c.doc.summary, sections: c.doc.sections } } : {}) };
};
function useCv(c, data) {
  c.before = c.written ? JSON.stringify(c.doc) : null; Object.assign(c.doc, { summary: data.summary, sections: data.sections });
  c.questions = data.questions; c.status = 'ready'; c.written = true; save(); cvRefresh(c); savePdf(c);
}
async function askCv(c, change) {
  if (!hasKey) { c.status = 'handoff'; c.change = change || ''; c.ref = id(); save(); cvRefresh(c); return; }
  c.status = 'writing'; c.error = ''; save(); cvRefresh(c);
  const r = await desk.writeCv(cvReq(c, change)).catch(() => ({ error: 'Something went wrong. Try again.' }));
  if (!S.cvs.includes(c)) return;
  if (r.data) return useCv(c, r.data);
  c.status = 'failed'; c.error = r.error; c.retry = change || ''; save(); cvRefresh(c);
}
const cvRefresh = c => { if (S.tab !== 'CVs') return; if (cvPage === c.id) renderView(); else $('.cvlist')?.replaceWith(cvList()); };

/* ---------- saving ---------- */
function changed(c) { save(); const s = $('#cvState'); if (s) s.textContent = 'Saving'; clearTimeout(cvTimers.get(c.id)); cvTimers.set(c.id, setTimeout(() => savePdf(c), 1500)); }
async function savePdf(c) {
  clearTimeout(cvTimers.get(c.id));
  const r = await desk.saveCv({ folder: c.job.folder, name: jobName(c.job), file: c.file, doc: c.doc });
  if (!S.cvs.includes(c)) { if (r.file) desk.binCv(r.file); return; }
  if (r.file) { c.file = r.file; c.pages = r.pages; } c.saveError = r.error || ''; save();
  const s = $('#cvState'); if (s && cvPage === c.id) s.textContent = savedText(c);
}
const savedText = c => c.saveError || (c.file ? `Saved in Documents > CVs > ${c.file.split(/[\\/]/).join(' > ')} (${c.pages} ${c.pages === 1 ? 'page' : 'pages'})` : '');

/* ---------- the editor: type straight onto the CV ---------- */
function edit(c, tag, cls, o, k, hint, keys = {}) {
  const e = h(tag, { className: cls, 'data-hint': hint, role: 'textbox', 'aria-label': hint, spellcheck: true, textContent: o[k] || '',
    oninput: () => { o[k] = e.textContent.replace(/\s*\n\s*/g, ' '); changed(c); },
    onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); keys.enter ? keys.enter() : e.blur(); } else if (ev.key === 'Backspace' && !e.textContent && keys.empty) { ev.preventDefault(); keys.empty(); } } });
  e.setAttribute('contenteditable', 'plaintext-only'); return e;
}
function paper(c) {
  const d = c.doc, redraw = focus => { changed(c); const n = paper(c); $('.paper').replaceWith(n); if (focus) n.querySelector(focus)?.focus(); };
  const small = (label, fn) => h('button', { className: 'tool', onclick: fn }, label);
  return h('div', { className: 'paper' }, edit(c, 'h1', '', d, 'name', 'Your name'),
    h('p', { className: 'contact' }, d.contact.map((_, i) => edit(c, 'span', '', d.contact, i, 'Contact detail', { empty: () => { d.contact.splice(i, 1); redraw(); } })), small('Add contact', () => { d.contact.push(''); redraw('.contact span:last-of-type'); })),
    edit(c, 'p', 'summary', d, 'summary', 'A short summary about you'),
    d.sections.map((s, si) => h('section', {}, h('div', { className: 'row' }, edit(c, 'h2', '', s, 'heading', 'Section heading'),
      h('span', { className: 'tools' }, si > 0 && small('Move up', () => { d.sections.splice(si - 1, 0, d.sections.splice(si, 1)[0]); redraw(); }), small('Add entry', () => { s.entries.push({ title: '', place: '', dates: '', bullets: [''] }); redraw(); }), small('Remove section', () => { d.sections.splice(si, 1); redraw(); }))),
      s.entries.map((x, xi) => { const bare = !x.title && !x.place && !x.dates && x.bullets.some(Boolean); return h('div', { className: 'item' },
        !bare && h('div', { className: 'row' }, edit(c, 'b', '', x, 'title', 'Title'), edit(c, 'span', 'dates', x, 'dates', 'Dates')), !bare && edit(c, 'p', 'place', x, 'place', 'Place'),
        h('ul', {}, x.bullets.map((_, bi) => h('li', {}, edit(c, 'div', `b${si}-${xi}-${bi}`, x.bullets, bi, 'Point', { enter: () => { x.bullets.splice(bi + 1, 0, ''); redraw(`.b${si}-${xi}-${bi + 1}`); }, empty: () => { x.bullets.splice(bi, 1); redraw(`.b${si}-${xi}-${Math.max(0, bi - 1)}`); } })))),
        h('span', { className: 'tools' }, !x.bullets.length && small('Add a point', () => { x.bullets.push(''); redraw(`.b${si}-${xi}-0`); }), small('Remove entry', () => { s.entries.splice(xi, 1); redraw(); }))); }))),
    small('Add section', () => { d.sections.push({ heading: '', entries: [{ title: '', place: '', dates: '', bullets: [''] }] }); redraw(); }));
}
function editPage(c) {
  const hand = c.status === 'handoff', busy = c.status === 'writing' || hand;
  return [h('div', { className: 'row' }, h('h1', {}, jobName(c.job)), !busy && h('div', { className: 'row' }, h('button', { className: 'btn', onclick: async () => { await savePdf(c); if (c.file) desk.openCv(c.file); } }, 'Open PDF'), h('button', { className: 'plain', onclick: () => desk.showCv(c.file) }, 'Show in folder'))),
    h('p', { className: 'soft', id: 'cvState', role: 'status' }, hand ? 'Use your normal Claude account to ' + (c.change ? `make this change: ${c.change}` : 'write this CV.') : busy ? 'Claude is writing this CV. You can use the rest of the planner while it works.' : savedText(c)),
    hand && h('div', { className: 'import' }, handBox('cv', c.ref, () => cvReq(c, c.change), d => useCv(c, d)), h('button', { className: 'plain', onclick: () => { c.status = 'ready'; save(); renderView(); savePdf(c); } }, c.change ? 'Leave the CV as it is' : 'Use a plain CV instead')),
    c.status === 'failed' && h('div', { className: 'import' }, h('p', {}, c.error), h('div', {}, h('button', { className: 'btn', onclick: () => askCv(c, c.retry) }, 'Try again'))),
    !busy && c.questions.length > 0 && h('div', { className: 'import' }, h('p', {}, h('b', {}, 'Worth adding or checking')), h('ul', {}, c.questions.map(q => h('li', {}, q))), h('button', { className: 'plain', onclick: () => { c.questions = []; save(); renderView(); } }, 'Hide these')),
    !busy && h('p', { className: 'soft' }, 'Click any words below to change them. Press Enter for a new point.'), !busy && paper(c),
    !busy && addForm('Ask Claude for a change', v => { if (v.trim()) askCv(c, v.trim()); }),
    !busy && h('div', { className: 'row' }, c.before ? h('button', { className: 'plain', onclick: () => { c.doc = JSON.parse(c.before); c.before = null; changed(c); renderView(); } }, 'Undo Claude\'s last change') : h('span'),
      h('button', { className: 'plain', onclick: () => confirmBox(`Delete the CV for ${jobName(c.job)}? Its PDF goes to the bin.`, 'Delete CV', () => { S.cvs.splice(S.cvs.indexOf(c), 1); clearTimeout(cvTimers.get(c.id)); desk.binCv(c.file); save(); cvOpen('new'); }) }, 'Delete CV'))];
}
function cvList() {
  const link = (page, text, extra) => h('button', { 'aria-current': String(cvPage === page), onclick: () => cvOpen(page) }, text, extra);
  return h('div', { className: 'cvlist' }, h('h1', {}, 'CVs'), link('new', 'New CV'), link('info', 'My information'),
    [...new Set(S.cvs.map(c => c.job.folder))].sort().map(f => [h('h2', {}, f), S.cvs.filter(c => c.job.folder === f).reverse().map(c => link(c.id, jobName(c.job), h('small', {}, c.status === 'writing' ? 'Claude is writing' : c.status === 'handoff' ? "Waiting for Claude's answer" : c.status === 'failed' ? 'Not finished' : fmt(fromKey(c.made), { day: 'numeric', month: 'short', year: 'numeric' }))))]));
}
function cvView() {
  const c = S.cvs.find(x => x.id === cvPage);
  return [h('div', { className: 'cvs' }, cvList(), h('div', { className: 'cvmain' }, (c ? editPage(c) : cvPage === 'info' ? infoPage() : jobPage())))];
}
