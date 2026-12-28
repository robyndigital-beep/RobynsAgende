// Sorts loose files into folders by type. Only ever moves; never deletes or overwrites.
const fs = require('fs'), path = require('path');
const GROUPS = {
  Documents: 'pdf doc docx odt rtf txt md pages epub',
  Spreadsheets: 'xls xlsx csv numbers ods',
  Presentations: 'ppt pptx key odp',
  Pictures: 'jpg jpeg png gif webp heic heif tif tiff bmp svg',
  Design: 'psd ai indd fig sketch xd eps afdesign afphoto',
  Video: 'mp4 mov avi mkv webm m4v',
  Audio: 'mp3 wav m4a aac flac ogg',
  Archives: 'zip rar 7z tar gz',
  Installers: 'exe msi dmg pkg msix',
};
const byExt = {};
for (const [g, exts] of Object.entries(GROUPS)) for (const e of exts.split(' ')) byExt[e] = g;

const kindOf = p => byExt[path.extname(p).slice(1).toLowerCase()] || '';
function scan(places) {
  const files = [], errors = [];
  for (const { name, dir } of places) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { errors.push(name); continue; }
    for (const e of entries) {
      if (!e.isFile() || e.name.startsWith('.') || e.name.startsWith('~$')) continue;
      const group = byExt[path.extname(e.name).slice(1).toLowerCase()];
      if (group && group !== name) files.push({ id: files.length, place: name, dir, name: e.name, group });
    }
  }
  return { files, errors };
}
function freePath(dir, name) {
  const { name: base, ext } = path.parse(name);
  let p = path.join(dir, name);
  for (let n = 2; fs.existsSync(p); n++) p = path.join(dir, `${base} (${n})${ext}`);
  return p;
}
function move(files) {
  const moved = [], failed = [];
  for (const f of files) {
    try {
      const dest = path.join(f.dir, f.group);
      fs.mkdirSync(dest, { recursive: true });
      const from = path.join(f.dir, f.name), to = freePath(dest, f.name);
      fs.renameSync(from, to);
      moved.push({ from, to });
    } catch { failed.push(f.name); }
  }
  return { moved, failed };
}
function undo(moves) {
  let restored = 0; const left = [];
  for (const m of [...moves].reverse()) {
    try {
      fs.renameSync(m.to, freePath(path.dirname(m.from), path.basename(m.from)));
      restored++;
      try { fs.rmdirSync(path.dirname(m.to)); } catch {} // only succeeds when empty
    } catch { if (fs.existsSync(m.to)) left.unshift(m); }
  }
  return { restored, left };
}
module.exports = { kindOf, scan, move, undo };
