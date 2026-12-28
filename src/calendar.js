// Reads subscribed calendar links (iCal). Read-only: nothing is ever written back.
const mod = require('ical.js'), ICAL = mod.default || mod;
const pad = n => String(n).padStart(2, '0');
const dayKey = t => `${t.year}-${pad(t.month)}-${pad(t.day)}`;

// A time in a named zone the file doesn't define, such as Europe/London.
function zoned(t, zone) {
  const want = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  try {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const offset = ms => { const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms; };
    return want - offset(want - offset(want));
  } catch { return null; }
}
function toMs(t, zone) {
  if (zone && t.zone === ICAL.Timezone.localTimezone) { const z = zoned(t, zone); if (z != null) return z; }
  return t.toJSDate().getTime();
}
function parse(text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text)), out = [], series = new Map();
  for (const c of root.getAllSubcomponents('vevent')) {
    const uid = c.getFirstPropertyValue('uid') || Math.random(), s = series.get(uid) || { changed: [] };
    c.hasProperty('recurrence-id') ? s.changed.push(c) : s.main = c;
    series.set(uid, s);
  }
  const add = (item, start, end) => {
    if (item.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    const base = { title: item.summary || 'Busy', place: item.location || '' };
    if (start.isDate) {
      const last = end && end.compare(start) > 0 ? end.clone() : start.clone();
      if (last.compare(start) > 0) last.adjust(-1, 0, 0, 0); // the end day is not included
      out.push({ ...base, allDay: true, from: dayKey(start), to: dayKey(last), start: new Date(start.year, start.month - 1, start.day).getTime() });
    } else {
      const zone = item.component.getFirstProperty('dtstart')?.getParameter('tzid');
      const a = toMs(start, zone), b = end ? toMs(end, zone) : a;
      if (b >= from && a <= to) out.push({ ...base, allDay: false, start: a, end: b });
    }
  };
  for (const { main, changed } of series.values()) {
    try {
      if (!main) { for (const c of changed) { const e = new ICAL.Event(c); add(e, e.startDate, e.endDate); } continue; }
      const ev = new ICAL.Event(main, { exceptions: changed, strictExceptions: false });
      if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate); continue; }
      const it = ev.iterator();
      for (let n = 0, t; n < 20000 && (t = it.next()); n++) {
        const at = t.toJSDate().getTime();
        if (at > to + 864e5) break;
        if (at < from - 32 * 864e5) continue;
        const o = ev.getOccurrenceDetails(t); add(o.item, o.startDate, o.endDate);
      }
    } catch { /* one broken event should not hide the rest */ }
  }
  return out.filter(e => !e.allDay || (new Date(e.to + 'T23:59').getTime() >= from && e.start <= to)).sort((a, b) => a.start - b.start);
}
function cleanUrl(raw) {
  let u; try { u = new URL(String(raw).trim().replace(/^webcals?:/i, 'https:')); } catch { throw new Error('That is not a link. It should start with https:// or webcal://.'); }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && u.hostname === '127.0.0.1')) throw new Error('That link is not secure. It should start with https:// or webcal://.');
  return u.href;
}
async function load(url, now = Date.now()) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(20000) }); } catch { throw new Error('Could not reach that calendar. Check your internet connection.'); }
  if (!res.ok) throw new Error('That calendar link no longer works. Copy a fresh one.');
  const text = await res.text();
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) throw new Error('That link opens a web page, not a calendar. Look for the one that ends in .ics.');
  return parse(text.replace(/^\uFEFF/, ''), now - 62 * 864e5, now + 400 * 864e5);
}
module.exports = { parse, cleanUrl, load };
