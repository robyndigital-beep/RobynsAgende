// Turns a CV into a PDF in Documents > CVs > (type of work).
const { BrowserWindow, app, shell } = require('electron');
const fs = require('fs'), path = require('path');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const font = (name, file, weight) => `@font-face{font-family:${name};font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'fonts', file)).toString('base64')})}`;
const list = a => Array.isArray(a) ? a : [];

function html(d) {
  const entry = e => `<div class="e"><div class="t"><b>${esc(e.title)}</b><span>${esc(e.dates)}</span></div>${e.place ? `<p class="o">${esc(e.place)}</p>` : ''}${list(e.bullets).filter(Boolean).length ? `<ul>${list(e.bullets).filter(Boolean).map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</div>`;
  return `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>${esc(d.name)} CV</title><style>
${font('Display', 'cormorant-garamond-latin-500-normal.woff2', 500)}${font('Text', 'jost-latin-400-normal.woff2', 400)}${font('Text', 'jost-latin-500-normal.woff2', 500)}
*{margin:0;box-sizing:border-box}body{font:400 10.5pt/1.42 Text,Arial,sans-serif;color:#222}
h1{font:500 27pt/1.05 Display,serif}.c{margin:3pt 0 10pt;color:#444}h2{font:500 14pt/1.2 Display,serif;border-bottom:.6pt solid #888;margin:12pt 0 5pt;padding-bottom:1pt;break-after:avoid}
.e{margin-bottom:7pt;break-inside:avoid}.t{display:flex;justify-content:space-between;gap:14pt}.t b{font-weight:500}.t span{white-space:nowrap}.o{color:#444}ul{padding-left:13pt;margin-top:2pt}li{margin-bottom:1.5pt}
</style><h1>${esc(d.name)}</h1><p class="c">${list(d.contact).filter(Boolean).map(esc).join(' &nbsp;|&nbsp; ')}</p>${d.summary ? `<p>${esc(d.summary)}</p>` : ''}
${list(d.sections).map(s => `<h2>${esc(s.heading)}</h2>${list(s.entries).map(entry).join('')}`).join('')}</html>`;
}
const root = () => path.join(app.getPath('documents'), 'CVs');
const safe = s => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || 'Untitled';
const inside = f => typeof f === 'string' && f && !path.relative(root(), path.join(root(), f)).startsWith('..') && f.endsWith('.pdf') ? path.join(root(), f) : null;

let queue = Promise.resolve();
const save = req => queue = queue.then(() => write(req), () => write(req)); // one at a time
async function write({ folder, name, file, doc }) {
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  const tmp = path.join(app.getPath('temp'), `desk-planner-cv-${process.pid}.html`);
  try {
    fs.writeFileSync(tmp, html(doc), { mode: 0o600 });
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', margins: { top: 0.6, bottom: 0.6, left: 0.7, right: 0.7 }, preferCSSPageSize: false });
    const dir = path.join(root(), safe(folder)), old = inside(file);
    fs.mkdirSync(dir, { recursive: true });
    let to = path.join(dir, safe(name) + '.pdf');
    for (let n = 2; to !== old && fs.existsSync(to); n++) to = path.join(dir, `${safe(name)} (${n}).pdf`);
    fs.writeFileSync(to, pdf);
    if (old && old !== to && fs.existsSync(old)) { fs.rmSync(old); try { fs.rmdirSync(path.dirname(old)); } catch {} } // renamed: drop our earlier copy
    return { file: path.relative(root(), to), pages: (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length };
  } catch (e) { return { error: /EPERM|EACCES/.test(e.code) ? 'Your Mac blocked saving to Documents. Allow Desk Planner in System Settings > Privacy & Security > Files and Folders.' : 'Could not save the PDF. Close it if it is open, then try again.' }; }
  finally { w.destroy(); fs.rmSync(tmp, { force: true }); }
}
module.exports = {
  save,
  open: f => { const p = inside(f); if (p && fs.existsSync(p)) return shell.openPath(p); },
  show: f => { const p = inside(f); if (p && fs.existsSync(p)) shell.showItemInFolder(p); else { fs.mkdirSync(root(), { recursive: true }); shell.openPath(root()); } },
  bin: async f => { const p = inside(f); if (p && fs.existsSync(p)) await shell.trashItem(p); },
};
