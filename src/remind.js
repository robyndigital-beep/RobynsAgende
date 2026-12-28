// Reminders. On a laptop: a notification at the right minute. On an iPhone: through the Mac's own Reminders app,
// which iCloud copies to the phone, so the alert comes even when the laptop is shut.
const osa = require('./mail').osa;
const LIST = 'Desk Planner', N = 9;
const SYNC = `on mk(y, mo, d, s)
set t to current date
set day of t to 1
set year of t to (y as integer)
set month of t to (mo as integer)
set day of t to (d as integer)
set time of t to (s as integer)
return t
end mk
on run argv
set out to ""
set f to character id 31
set r to character id 30
tell application "Reminders"
if not (exists list "${LIST}") then make new list with properties {name:"${LIST}"}
set L to list "${LIST}"
repeat with i from 1 to (count of argv) by ${N}
set op to item i of argv
set k to item (i + 1) of argv
set rid to item (i + 2) of argv
set res to "gone"
try
if op is "add" then
set w to my mk(item (i + 3) of argv, item (i + 4) of argv, item (i + 5) of argv, item (i + 6) of argv)
set x to make new reminder at end of reminders of L with properties {name:(item (i + 7) of argv), body:(item (i + 8) of argv), remind me date:w}
set res to id of x
else
set x to first reminder of L whose id is rid
if op is "del" then delete x
if op is "done" then set completed of x to true
if op is "set" then
set w to my mk(item (i + 3) of argv, item (i + 4) of argv, item (i + 5) of argv, item (i + 6) of argv)
set name of x to item (i + 7) of argv
set body of x to item (i + 8) of argv
set remind me date of x to w
end if
set res to rid
end if
on error number n
if n is -1743 then error number -1743
end try
set out to out & k & f & res & r
end repeat
end tell
return out
end run`;
const parts = ms => { const d = new Date(ms); return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours() * 3600 + d.getMinutes() * 60].map(String); };
const sig = x => [x.at, x.title, x.note].join('|');

// What has to change on the phone. have: { key: { id, sig } }, want: [{ key, at, title, note }], done: keys ticked off in the planner.
function changes(have, want, done, now = Date.now()) {
  const ops = [], keys = new Set(want.map(x => x.key));
  for (const x of want) {
    const h = have[x.key];
    if (!h) { if (x.at > now) ops.push(['add', x]); } // never add an alert for a time that has gone
    else if (h.sig !== sig(x)) ops.push(['set', x, h.id]);
  }
  for (const [key, h] of Object.entries(have)) if (!keys.has(key)) ops.push([done.includes(key) ? 'done' : 'del', { key }, h.id]);
  return ops;
}
async function toPhone(have, want, done, run = osa, saved = () => {}) {
  const ops = changes(have, want, done);
  for (let i = 0; i < ops.length; i += 20) {
    const some = ops.slice(i, i + 20);
    const out = await run(SYNC, some.flatMap(([op, x, id = '']) => [op, x.key, id, ...(x.at ? parts(x.at) : ['', '', '', '']), x.title || '', x.note || '']));
    const got = new Map(out.split('\x1e').filter(Boolean).map(l => l.split('\x1f')));
    for (const [op, x] of some) {
      if (op === 'del' || op === 'done') delete have[x.key];
      else if (op === 'set') have[x.key].sig = sig(x); // if it was deleted on the phone, leave it deleted
      else if (got.has(x.key) && got.get(x.key) !== 'gone') have[x.key] = { id: got.get(x.key), sig: sig(x) };
    }
    saved(have);
  }
  return ops.length;
}
// Laptop alerts that are due. A laptop that was asleep still shows anything from the last two hours, once.
const due = (want, shown, now = Date.now()) => want.filter(x => x.at <= now && x.at > now - 2 * 36e5 && !shown[x.key + x.at]);
module.exports = { changes, toPhone, due, osa };
