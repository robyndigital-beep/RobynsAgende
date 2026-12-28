// Fetches newer versions of the planner. The saved lists, links and key live elsewhere and are never touched.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const boot = globalThis.deskBoot;
const NAME = /^(fonts\/)?[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/;
let status = { state: 'current' };

async function get(name) {
  const base = new URL(boot.source);
  if (base.protocol !== 'https:' && base.hostname !== '127.0.0.1') throw new Error('Updates must come over https');
  const r = await fetch(new URL(name, base), { signal: AbortSignal.timeout(60000), cache: 'no-store' });
  if (!r.ok) throw new Error(`Update server said ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
async function check() {
  if (!boot?.source || status.state === 'ready') return status;
  try {
    const m = JSON.parse(await get('latest.json'));
    if (!Number.isInteger(m.build) || m.build <= boot.build || boot.isBad(m.build)) return status = { state: 'current' };
    if (m.shell > boot.shell) return status = { state: 'download', notes: String(m.notes || '') };
    const pack = await get(`planner-${m.build}.gz`);
    if (crypto.createHash('sha256').update(pack).digest('hex') !== m.sha256) throw new Error('Update did not match its checksum');
    const files = JSON.parse(zlib.gunzipSync(pack, { maxOutputLength: 64e6 }));
    const dir = path.join(boot.root, String(m.build)), tmp = dir + '.tmp';
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(path.join(tmp, 'fonts'), { recursive: true });
    for (const [n, data] of Object.entries(files)) {
      if (!NAME.test(n)) throw new Error('Unexpected file in update');
      fs.writeFileSync(path.join(tmp, n), Buffer.from(data, 'base64'));
    }
    fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
    boot.install(m.build);
    for (const d of fs.readdirSync(boot.root)) if (/^\d+$/.test(d) && +d !== m.build && +d !== boot.build) fs.rmSync(path.join(boot.root, d), { recursive: true, force: true });
    return status = { state: 'ready', notes: String(m.notes || '') };
  } catch (e) { return { state: 'error', error: e.message }; }
}
module.exports = { check };
