// node build/phone.mjs  ->  phone/public (what the phone opens)
import fs from 'fs'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
const out = 'phone/public'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync('phone/src')) fs.copyFileSync(`phone/src/${f}`, `${out}/${f}`);
for (const f of ['base.js', 'sync.js', 'goals.js', 'theme.css', 'leather.png', 'fonts']) fs.cpSync(`src/${f}`, `${out}/${f}`, { recursive: true });
execFileSync('python3', ['build/phone-icon.py', out]);
const app = { name: 'My planner', short_name: 'Planner', display: 'standalone', background_color: '#4a1624', theme_color: '#4a1624', icons: [192, 512].flatMap(n => [{ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' }, { src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'maskable' }]) };
fs.writeFileSync(`${out}/apple.webmanifest`, JSON.stringify(app)); fs.writeFileSync(`${out}/app.webmanifest`, JSON.stringify({ id: '/', start_url: './', scope: './', ...app }));
const files = fs.readdirSync(out, { recursive: true }).filter(f => fs.statSync(`${out}/${f}`).isFile() && f !== 'sw.js').sort(), hash = crypto.createHash('sha256');
for (const f of files) hash.update(f).update(fs.readFileSync(`${out}/${f}`));
fs.writeFileSync(`${out}/sw.js`, fs.readFileSync(`${out}/sw.js`, 'utf8').replace('__V__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])));
console.log('phone app', files.length, 'files');
