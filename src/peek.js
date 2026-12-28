// A look inside one file for the tidy and duplicates lists. Reads only; never runs anything.
const fs = require('fs'), path = require('path');
const { nativeImage, shell } = require('electron');
const { kindOf } = require('./tidy');
async function look(p) {
  const s = fs.statSync(p), ext = path.extname(p), kind = kindOf(p);
  const r = { kind: kind || 'Other', type: ext.slice(1).toUpperCase(), size: s.size, changed: s.mtimeMs, canOpen: canOpen(p), picture: '', text: '' };
  if (/^\.(txt|md|csv)$/i.test(ext)) {
    const fd = fs.openSync(p, 'r'), b = Buffer.alloc(1600);
    try { r.text = b.toString('utf8', 0, fs.readSync(fd, b, 0, b.length, 0)).replace(/\uFFFD+$/, ''); } finally { fs.closeSync(fd); }
    return r;
  }
  let img;
  try { img = await nativeImage.createThumbnailFromPath(p, { width: 900, height: 900 }); } catch {} // Quick Look on a Mac: pictures, PDFs, documents, video
  if ((!img || img.isEmpty()) && kind === 'Pictures' && s.size < 4e7) { img = nativeImage.createFromPath(p); if (!img.isEmpty() && img.getSize().width > 900) img = img.resize({ width: 900 }); }
  if (img && !img.isEmpty()) r.picture = img.toDataURL();
  return r;
}
const canOpen = p => !['', 'Installers', 'Archives'].includes(kindOf(p));
module.exports = { look, open: p => canOpen(p) ? shell.openPath(p) : '', show: p => shell.showItemInFolder(p) };
