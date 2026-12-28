/* What to be reminded of: to-dos with a day, and calendar events. main.js decides how the alert reaches the person. */
const WHERE = desk.mac ? [['off', 'No reminders'], ['laptop', 'On this laptop'], ['phone', 'On my iPhone and this laptop']] : [['off', 'No reminders'], ['laptop', 'On this laptop']];
const LEADS = [[0, 'when it starts'], [10, '10 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, 'the day before']];
const TAG = 'AGENDE: '; // every alert starts with this
let calReady = false, remindProblem = '';
const atTime = (k, t) => { const d = fromKey(k), [a, b] = (t || '09:00').split(':'); d.setHours(+a, +b, 0, 0); return d.getTime(); };
function reminderList(now = Date.now()) {
  const R = S.remind, far = now + 60 * 864e5, soon = now + 14 * 864e5;
  const tasks = S.tasks.filter(t => t.due && !t.done && on(t.area)).map(t => ({ key: 't' + t.id, at: atTime(t.due, t.time || R.at), title: TAG + t.text, note: t.area })).filter(x => x.at < far);
  const events = cal.events.filter(e => on(e.area)).map(e => {
    const starts = e.allDay ? atTime(e.from, R.at) : e.start, at = e.allDay ? starts : e.start - R.lead * 6e4;
    return { key: 'e' + e.area + e.title + e.start, at, over: e.allDay ? atTime(e.to, '23:59') : e.end, title: TAG + e.title, note: [e.allDay ? 'All day' : fmt(new Date(e.start), { weekday: 'long' }) + ' at ' + time(e.start), e.place, e.area].filter(Boolean).join(', ') };
  }).filter(x => x.over >= now && x.at < soon).slice(0, 80).map(({ over, ...x }) => x);
  return [...tasks.sort((a, b) => a.at - b.at).slice(0, 120), ...events];
}
async function planReminders() {
  if (!calReady) return; // until the calendars are read, events would look cancelled
  const R = S.remind;
  remindProblem = await desk.remind(R.where, R.where === 'off' ? [] : reminderList(), S.tasks.filter(t => t.done).map(t => 't' + t.id)).catch(() => '');
  const p = $('#remindMsg'); if (p && remindProblem) p.textContent = remindProblem;
}
function reminderSettings() {
  const R = S.remind, msg = h('p', { id: 'remindMsg', role: 'status', className: 'soft' }, remindProblem);
  const redo = () => { save(); openSettings(); };
  return [h('h1', { className: 'sub' }, 'Reminders'), h('label', {}, 'Remind me', select(R.where, WHERE, v => { R.where = v; remindProblem = ''; redo(); })),
    ...(R.where === 'off' ? [] : [
      R.where === 'phone' && h('p', { className: 'soft' }, 'Uses the Reminders app. Your iPhone needs the same Apple account, with Reminders turned on in iCloud. Alerts come even when this laptop is shut.'),
      R.where === 'laptop' && h('p', { className: 'soft' }, 'Alerts show while the planner is open and the laptop is awake.'),
      h('label', {}, 'Calendar events', select(String(R.lead), LEADS.map(([n, l]) => [String(n), l]), v => { R.lead = +v; save(); })),
      h('label', {}, 'To-dos without a time', h('input', { type: 'time', value: R.at, onchange: e => { R.at = e.target.value || '09:00'; save(); } })),
      h('div', { className: 'row' }, h('button', { className: 'plain', onclick: async e => {
        e.target.disabled = true; msg.textContent = 'Setting it up'; const r = await desk.remindTest(R.where); e.target.disabled = false;
        msg.textContent = r === 'denied' ? 'Reminders access is off. Turn it on in System Settings > Privacy & Security > Automation > Desk Planner.' : r ? 'Could not reach the Reminders app. Open Reminders, then try again.' : R.where === 'phone' ? 'Sent. Your phone should alert you within two minutes.' : 'Sent. It should be on your screen now.';
      } }, 'Send a test reminder'))]), msg].filter(Boolean);
}
