/* Keeps the laptop and the phone the same. Used by both.
   Every to-do, goal, note and setting is a record with the time it last changed; the newest wins, record by record.
   Records are scrambled (AES-GCM) with a key made from the pairing code before they leave the device. */
(root => {
  const sub = globalThis.crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
  const LISTS = { task: 'tasks', goal: 'goals', note: 'notes' }, YEAR = 365 * 864e5;
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0 or 1, which look alike
  const newCode = () => { let s = ''; for (const b of globalThis.crypto.getRandomValues(new Uint8Array(24))) s += ABC[b & 31]; return s; };
  const cleanCode = s => { const c = String(s).split('#').pop().toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 24 && [...c].every(x => ABC.includes(x)) ? c : ''; };
  const showCode = c => c.match(/.{4}/g).join(' ');
  async function keys(code) {
    const base = await sub.importKey('raw', enc.encode(code), 'HKDF', false, ['deriveBits', 'deriveKey']), how = info => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('desk-planner'), info: enc.encode(info) });
    const bits = new Uint8Array(await sub.deriveBits(how('place'), base, 256));
    return { place: [...bits].map(b => b.toString(16).padStart(2, '0')).join(''), key: await sub.deriveKey(how('lock'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
  }
  async function lock(key, doc) {
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(doc))));
    const all = new Uint8Array(12 + body.length); all.set(iv); all.set(body, 12); return all;
  }
  async function unlock(key, buf) { const a = new Uint8Array(buf); return JSON.parse(dec.decode(await sub.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, key, a.slice(12)))); }

  const copy = x => JSON.parse(JSON.stringify(x));
  function snapshot(S, events) {
    const r = {};
    for (const [k, list] of Object.entries(LISTS)) for (const x of S[list]) r[`${k}/${x.id}`] = x;
    for (const [d, v] of Object.entries(S.focus)) r['focus/' + d] = v;
    r['set/name'] = S.name; r['set/off'] = S.off; r['set/cover'] = S.cover;
    r['set/covers'] = Object.fromEntries(Object.entries(S.profiles).map(([a, p]) => [a, p.cover]));
    if (events) r.events = events; // only the laptop reads the calendars
    return r;
  }
  // Write down what changed on this device since last time.
  function note(doc, S, events, now = Date.now()) {
    const snap = snapshot(S, events); let n = 0;
    const put = (k, x) => { doc[k] = { ...x, t: Math.max(now, (doc[k]?.t || 0) + 1) }; n++; };
    for (const [k, v] of Object.entries(snap)) if (!doc[k] || doc[k].gone || JSON.stringify(doc[k].v) !== JSON.stringify(v)) put(k, { v: copy(v ?? null) });
    for (const k of Object.keys(doc)) if (!doc[k].gone && !(k in snap) && k.split('/')[0] in LISTS) put(k, { gone: 1 });
    return n;
  }
  const newer = (a, b) => !a ? b : !b ? a : a.t !== b.t ? (a.t > b.t ? a : b) : JSON.stringify(a) >= JSON.stringify(b) ? a : b;
  function merge(a, b, now = Date.now()) {
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = newer(a[k], b[k]); if (!(x.gone && x.t < now - YEAR)) out[k] = x; }
    return out;
  }
  const same = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => b[x] && a[x].t === b[x].t && JSON.stringify(a[x]) === JSON.stringify(b[x])); };
  // Put the merged records into the planner. Objects are changed in place, because boxes on screen are holding them.
  function apply(S, doc) {
    let n = 0;
    for (const [kind, list] of Object.entries(LISTS)) {
      const has = new Map(S[list].map(x => [x.id, x]));
      for (const [k, r] of Object.entries(doc)) {
        if (!k.startsWith(kind + '/')) continue;
        const x = has.get(k.slice(kind.length + 1));
        if (r.gone) { if (x) { S[list].splice(S[list].indexOf(x), 1); n++; } }
        else if (!x) { S[list].push(copy(r.v)); n++; }
        else if (JSON.stringify(x) !== JSON.stringify(r.v)) { for (const p of Object.keys(x)) delete x[p]; Object.assign(x, copy(r.v)); n++; }
      }
    }
    const set = (now, k, fn) => { if (doc[k] && JSON.stringify(now) !== JSON.stringify(doc[k].v)) { fn(copy(doc[k].v)); n++; } };
    for (const k of Object.keys(doc)) if (k.startsWith('focus/')) set(S.focus[k.slice(6)], k, v => { S.focus[k.slice(6)] = v; });
    set(S.name, 'set/name', v => { S.name = v; }); set(S.off, 'set/off', v => { S.off = v; }); set(S.cover, 'set/cover', v => { S.cover = v; });
    const covers = doc['set/covers']?.v || {};
    for (const [a, c] of Object.entries(covers)) if (S.profiles[a] && S.profiles[a].cover !== c) { S.profiles[a].cover = c; n++; }
    return n;
  }
  // One round: fetch, merge, send back if there is anything new here. Resolves to the merged records, or null if the shared copy is gone.
  async function round(site, k, doc, { make = false, memo = {}, fetch = globalThis.fetch.bind(globalThis) } = {}) {
    const url = `${site}/shared/${k.place}`;
    for (let tries = 0; tries < 5; tries++) {
      const got = await fetch(url, { headers: memo.tag ? { 'x-have': memo.tag } : {}, cache: 'no-store', signal: AbortSignal.timeout(20000) });
      let there = memo.doc;
      if (got.status === 404) { if (!make) return null; there = {}; memo.tag = ''; }
      else if (got.status === 200) { there = await unlock(k.key, await got.arrayBuffer()); memo.tag = got.headers.get('x-tag'); memo.doc = there; }
      else if (got.status !== 204) throw new Error('Could not reach the shared copy');
      doc = merge(doc, there);
      if (memo.tag && same(doc, there)) return doc;
      const put = await fetch(url, { method: 'PUT', body: await lock(k.key, doc), headers: { 'x-have': memo.tag || 'none', 'content-type': 'application/octet-stream' }, signal: AbortSignal.timeout(20000) });
      if (put.ok) { memo.tag = put.headers.get('x-tag'); memo.doc = copy(doc); return doc; }
      if (put.status !== 409) throw new Error('Could not save the shared copy');
      memo.tag = ''; // the other device got there first: read it and go again
    }
    throw new Error('Too busy');
  }
  const api = { newCode, cleanCode, showCode, keys, lock, unlock, note, merge, apply, same, round };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sync = api;
})(globalThis);
