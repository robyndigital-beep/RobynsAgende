// Talks to the Mac's own Mail app, so no email password ever reaches this app.
const { execFile } = require('child_process');
const F = '\x1f', R = '\x1e';
const HEAD = 'set f to character id 31\nset r to character id 30\nset out to ""\n';
const ACCOUNTS = `on run argv
${HEAD}tell application "Mail"
repeat with a in (every account whose enabled is true)
set addr to ""
try
set addr to item 1 of (email addresses of a as list)
end try
set out to out & (name of a) & f & addr & r
end repeat
end tell
return out
end run`;
// Looks only at the newest 40 messages in each chosen inbox.
const INBOX = `on run argv
if application "Mail" is not running then return "CLOSED"
${HEAD}set nowDate to current date
tell application "Mail"
repeat with mb in (every mailbox of inbox)
set acc to name of (account of mb)
if argv contains acc then
set out to out & "A" & f & acc & f & (unread count of mb) & r
set n to count of messages of mb
if n > 40 then set n to 40
repeat with i from 1 to n
try
set m to message i of mb
if (read status of m is false) or (flagged status of m is true) then
set out to out & "M" & f & acc & f & (message id of m) & f & (subject of m) & f & (sender of m) & f & (((nowDate - (date received of m)) div 60) as text) & f & (flagged status of m) & r
end if
end try
end repeat
end if
end repeat
end tell
return out
end run`;
const DRAFT = `on run argv
set {addrTo, subj, body, addrFrom} to argv
tell application "Mail"
set m to make new outgoing message with properties {subject:subj, content:body, visible:true}
if addrFrom is not "" then set sender of m to addrFrom
if addrTo is not "" then tell m to make new to recipient at end of to recipients with properties {address:addrTo}
activate
end tell
end run`;
function osa(script, args = []) {
  return new Promise((ok, no) => execFile('/usr/bin/osascript', ['-e', script, ...args], { timeout: 60000, maxBuffer: 1 << 24 },
    (e, out, err) => e ? no(new Error(/-1743|not allowed|not authori[sz]ed/i.test(err) ? 'denied' : 'failed')) : ok(out.replace(/\n$/, ''))));
}
const rows = s => s.split(R).filter(Boolean).map(l => l.split(F));
async function accounts(run = osa) { return rows(await run(ACCOUNTS)).map(([name, address]) => ({ name, address })); }
async function inbox(names, run = osa) {
  const out = await run(INBOX, names);
  if (out === 'CLOSED') return null;
  const boxes = {};
  for (const [kind, acc, ...x] of rows(out)) {
    const b = boxes[acc] ??= { unread: 0, messages: [] };
    if (kind === 'A') b.unread += +x[0] || 0;
    else b.messages.push({ id: x[0], subject: x[1] || 'No subject', from: x[2].replace(/\s*<[^>]*>\s*$/, '').replace(/^"|"$/g, '') || x[2],
      bulk: /no-?_?reply|newsletter|notification|marketing|mailer|news@|offers@/i.test(x[2]), minutes: +x[3] || 0, flagged: x[4] === 'true' });
  }
  for (const b of Object.values(boxes)) b.messages.sort((p, q) => q.flagged - p.flagged || p.bulk - q.bulk || p.minutes - q.minutes);
  return boxes;
}
const draft = (e, from, run = osa) => run(DRAFT, [e.to, e.subject, e.body, from || '']);
module.exports = { accounts, inbox, draft, osa };
