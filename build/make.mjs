// node build/make.mjs [notes]  ->  stage/ (what goes in the app) and release/ (what installed planners fetch)
import { build } from 'esbuild';
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto';
const pkg = JSON.parse(fs.readFileSync('package.json')), n = pkg.deskBuild, out = 'stage/planner';
fs.rmSync('stage', { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
await build({ entryPoints: ['src/main.js'], outfile: `${out}/main.js`, bundle: true, platform: 'node', target: 'node22', external: ['electron', 'koffi'], logLevel: 'warning' });
for (const f of ['index.html', 'app.css', 'theme.css', 'app.js', 'cv.js', 'base.js', 'sync.js', 'link.js', 'goals.js', 'reminders.js', 'welcome.js', 'feedback.js', 'preload.js', 'tray.png', 'leather.png', 'fonts']) fs.cpSync(`src/${f}`, `${out}/${f}`, { recursive: true });
fs.writeFileSync(`${out}/build.json`, JSON.stringify({ build: n }));
fs.copyFileSync('src/boot.js', 'stage/boot.js');
fs.writeFileSync('stage/package.json', JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, main: 'boot.js', updates: pkg.updates }));
const files = {};
for (const f of fs.readdirSync(out, { recursive: true })) { const p = path.join(out, f); if (fs.statSync(p).isFile()) files[f] = fs.readFileSync(p).toString('base64'); }
const pack = zlib.gzipSync(JSON.stringify(files), { level: 9 });
fs.rmSync('release', { recursive: true, force: true }); fs.mkdirSync('release');
fs.writeFileSync(`release/planner-${n}.gz`, pack);
fs.writeFileSync('release/latest.json', JSON.stringify({ build: n, shell: 1, notes: process.argv[2] || '', sha256: crypto.createHash('sha256').update(pack).digest('hex') }, null, 1));
console.log('build', n, (pack.length / 1024 | 0) + ' KB');
