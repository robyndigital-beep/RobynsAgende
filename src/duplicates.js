// Finds files whose contents are exactly the same. Only reads; removal goes through the bin.
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto');
// Folders that are really one item (photo libraries, apps, projects): never look inside.
const PACKAGE = /\.(app|bundle|photoslibrary|photolibrary|aplibrary|imovielibrary|fcpbundle|tvlibrary|musiclibrary|logicx|band|lrdata|rtfd|pages|numbers|key|framework)$/i;

async function walk(place, root, out, progress) {
  const queue = [root];
  while (queue.length) {
    const dir = queue.pop();
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { if (dir === root) out.errors.push(place); continue; }
    // Code projects and installed programs contain identical files on purpose.
    if (entries.some(e => e.name === '.git' || e.name === 'node_modules' || /\.dll$/i.test(e.name))) continue;
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name.startsWith('~$')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!PACKAGE.test(e.name)) queue.push(p); continue; }
      if (!e.isFile() || /^(desktop\.ini|thumbs\.db)$/i.test(e.name)) continue;
      let s; try { s = await fsp.stat(p, { bigint: true }); } catch { continue; }
      // No blocks on disk means it lives only in OneDrive or iCloud; reading it would download it.
      if (!s.size || !s.blocks) continue;
      const inode = `${s.dev}:${s.ino}`;
      if (s.ino && out.seen.has(inode)) continue; // the same file reached twice
      out.seen.add(inode);
      out.files.push({ path: p, place, size: Number(s.size), time: Number(s.mtimeMs) });
      if (out.files.length % 500 === 0) progress(out.files.length);
    }
  }
}
async function hash(p, limit) {
  const h = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(p, limit ? { end: limit - 1 } : {})) h.update(chunk);
  return h.digest('hex');
}
async function split(files, keyOf) {
  const m = new Map();
  for (const f of files) {
    let k; try { k = await keyOf(f); } catch { continue; }
    m.has(k) ? m.get(k).push(f) : m.set(k, [f]);
  }
  return [...m.values()].filter(g => g.length > 1);
}
// Best one to keep comes first: filed away, without a "copy" name, oldest.
const looksCopied = f => /( \(\d+\)|[ -]copy( \d+)?)$/i.test(path.parse(f.path).name) || /^copy of /i.test(path.basename(f.path));
const rank = (a, b) => (a.place === 'Downloads') - (b.place === 'Downloads') || looksCopied(a) - looksCopied(b) || a.time - b.time;

async function find(places, progress = () => {}) {
  const out = { files: [], seen: new Set(), errors: [] };
  for (const { name, dir } of places) await walk(name, dir, out, progress);
  const groups = [];
  for (const sameSize of await split(out.files, f => f.size))
    for (const sameStart of await split(sameSize, f => hash(f.path, 65536)))
      groups.push(...(sameStart[0].size <= 65536 ? [sameStart] : await split(sameStart, f => hash(f.path))));
  for (const g of groups) g.sort(rank);
  groups.sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
  return { groups, errors: out.errors, checked: out.files.length };
}
// Rechecks contents at the last moment and always leaves at least one copy in every group.
async function remove(groups, paths, trash) {
  const wanted = new Set(paths); let removed = 0, freed = 0; const failed = [];
  for (const g of groups) {
    const go = g.filter(f => wanted.has(f.path)); if (!go.length) continue;
    let kept; for (const f of g.filter(f => !wanted.has(f.path))) { try { kept = await hash(f.path); break; } catch {} }
    for (const f of go) {
      try {
        if (!kept || await hash(f.path) !== kept) throw new Error('changed');
        await trash(f.path); removed++; freed += f.size;
      } catch { failed.push(path.basename(f.path)); }
    }
  }
  return { removed, freed, failed };
}
module.exports = { find, remove };
