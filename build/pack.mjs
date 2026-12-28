// Usage: node build/pack.mjs win32 x64 | darwin arm64 | darwin x64
import fs from 'fs';
import { packager } from '@electron/packager';
const [platform, arch] = process.argv.slice(2);
const out = await packager({ dir: 'stage', out: 'dist', platform, arch, overwrite: true, asar: { unpack: '**/*.node' }, prune: false,
  icon: platform === 'win32' ? 'build/icon.ico' : 'build/icon.icns', appBundleId: 'uk.deskplanner.app', appCategoryType: 'public.app-category.productivity',
  extendInfo: { NSAppleEventsUsageDescription: 'Desk Planner shows your important emails and opens drafts in Mail.' }, electronVersion: JSON.parse(fs.readFileSync('node_modules/electron/package.json')).version });
console.log(out);
