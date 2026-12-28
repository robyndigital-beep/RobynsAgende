/* The laptop's side of sharing with a phone. Nothing leaves the laptop until the person sets a phone up. */
let linked = false, doc = {}, linkTimer, linking = false, linkAgain = false, linkedAt = 0, waiting = false;
const phoneEvents = (now = Date.now()) => calReady ? cal.events.filter(e => e.end >= now - 7 * 864e5 && e.start <= now + 60 * 864e5 || e.allDay && e.to >= today && e.start <= now + 60 * 864e5).slice(0, 600)
  .map(({ title, place, area, allDay, start, end, from, to }) => ({ title, place, area, allDay, start, end, from, to })) : null;
function linkSoon() { if (linked) { clearTimeout(linkTimer); linkTimer = setTimeout(linkNow, 3000); } }
const busyTyping = () => editing || editGoal || dlg.open || document.activeElement?.matches('input,textarea,select') || !$('#welcome').hidden;
async function linkNow() {
  if (!linked) return false;
  if (linking) { linkAgain = true; return false; }
  linking = true; clearTimeout(linkTimer);
  try {
    Sync.note(doc, S, phoneEvents());
    const got = await desk.phoneSync(doc);
    if (!got || !linked) return false;
    Sync.note(doc, S, phoneEvents()); // anything typed while that was happening
    doc = Sync.merge(doc, got); linkedAt = Date.now();
    if (Sync.apply(S, doc)) { desk.save(S); planReminders(); if (busyTyping()) waiting = true; else render(); }
    if (!Sync.same(doc, got)) linkAgain = true;
    return true;
  } finally { linking = false; if (linkAgain) { linkAgain = false; linkSoon(); } }
}
async function linkStart() {
  const p = await desk.phoneGet(); if (!p.on) return;
  linked = true; doc = p.doc || {};
  if (!LOADED) { Sync.apply(S, doc); render(); } // the planner file was lost: take the shared copy, never wipe it
  linkNow();
}
setInterval(() => linkNow(), 5 * 60e3);
setInterval(() => { if (waiting && !busyTyping()) { waiting = false; render(); } }, 3000);
addEventListener('focus', () => { if (Date.now() - linkedAt > 15e3) linkNow(); });

function phoneSettings() {
  const msg = h('p', { role: 'status', className: 'soft' });
  const show = async () => {
    const p = await desk.phoneShow();
    dialog('My phone', h('p', {}, 'Point your phone camera at this square and open the link. The page shows you how to add the planner to your Home Screen.'), h('img', { className: 'qr', src: p.qr, alt: 'Code to scan with your phone' }),
      h('p', {}, 'If the planner asks for a code, type this:'), h('p', { className: 'code' }, p.code), h('p', { className: 'soft' }, 'Keep this private. Anyone with it can see your planner.'),
      h('div', { className: 'row' }, h('button', { className: 'plain', onclick: () => openSettings() }, 'Back'), closeBtn()));
  };
  return [h('h1', { className: 'sub' }, 'My phone'),
    h('p', { className: 'soft' }, linked ? 'Your to-dos, goals, notes and calendar are shared with your phone. They are scrambled before they leave, so only your own devices can read them.' : 'See and change your to-dos, goals and notes on your phone, and check your calendar. Everything is scrambled before it leaves this laptop, so only your own devices can read it.'),
    h('div', { className: 'row' }, linked ? [h('button', { className: 'plain', onclick: show }, 'Show my code'), h('button', { className: 'plain', onclick: () => confirmBox('Disconnect every phone? The shared copy is deleted. Nothing on this laptop changes.', 'Disconnect', async () => {
      if (await desk.phoneOff()) { linked = false; doc = {}; openSettings(); } else dialog('That did not work', h('p', {}, 'Check your internet, then try again.'), h('div', { className: 'row' }, closeBtn())); }) }, 'Disconnect my phones')]
      : h('button', { className: 'btn', onclick: async e => {
        e.target.disabled = true; msg.textContent = 'Getting it ready';
        if (!await desk.phoneOn()) { msg.textContent = "Your laptop's secure storage is not available, so this cannot be set up safely."; return; }
        linked = true; if (await linkNow()) return show();
        msg.textContent = 'Could not get online. Check your internet, then try again.'; e.target.disabled = false;
      } }, 'Set up my phone')), msg];
}
