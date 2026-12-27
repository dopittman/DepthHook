import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises';
import { contentInventory } from './content-inventory.mjs';
import { createHash } from 'node:crypto';
import { verifyDiveRecordings } from './dive-replay.mjs';

verifyDiveRecordings();
for (const folder of ['Art/lighting','Art/materials']) {
  for (const name of await readdir(folder)) {
    if (/\.(webp|rgbe)$/.test(name)) await copyFile(folder + '/' + name, 'dist/' + name);
  }
}
const { vergeModels, regionalModels, sheetKey } = await import('../dist/creature-sprites.js');
for (const id of [...vergeModels, ...regionalModels]) {
  await copyFile('Art/creatures/' + id + '.webp', 'dist/' + sheetKey(id) + '.webp');
}

for (const asset of ['breach.mp3', 'town-winch.webp', 'verge-wisp.webp', 'brass-hook.webp', 'verge-shale.webp', 'cast.html', 'dive.html', 'dive.css', 'style.css', 'shaft.svg', 'wisp.svg', 'hook.svg', 'gutfin.svg', 'shardback.svg', 'chain-eater.svg']) {
  await copyFile(asset, `dist/${asset}`);
}
await copyFile('dive.html', 'dist/index.html');
await copyFile('dive.html', 'dist/demo.html');
await copyFile('node_modules/pixi.js/dist/pixi.min.js', 'dist/pixi-vendor.js');
await copyFile('node_modules/phaser/dist/phaser.min.js', 'dist/phaser-vendor.js');
await copyFile('node_modules/@dimforge/rapier2d-compat/dist/rapier.mjs', 'dist/rapier-vendor.js');
await copyFile('node_modules/@dimforge/rapier2d-compat/LICENSE', 'dist/rapier-LICENSE.txt');
await copyFile('node_modules/phaser/LICENSE.md', 'dist/phaser-LICENSE.txt');

await copyFile('node_modules/pixi.js/LICENSE', 'dist/pixi-LICENSE.txt');
const version = JSON.parse(await readFile('package.json', 'utf8')).version;
await writeFile('dist/content-inventory.json', JSON.stringify(contentInventory(), null, 2));
const compiled = new Set((await readdir('src')).filter(name=>name.endsWith('.ts')).map(name=>name.replace(/[.]ts$/,'.js')));
const files = (await readdir('dist')).filter(name => name === 'content-inventory.json' ||
  (name.endsWith('.js') ? compiled.has(name) || name.endsWith('-vendor.js') : /[.](html|css|svg|webp|rgbe|mp3|txt)$/.test(name))).sort();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const entries = await Promise.all(files.map(async file => ({ file, sha256: hash(await readFile('dist/' + file)) })));
const build = version + '-' + hash(JSON.stringify(entries)).slice(0, 12);
for (const name of ['dive.html', 'index.html', 'demo.html']) {
  const path = 'dist/' + name;
  const html = (await readFile(path, 'utf8')).replace('data-build-id>development build', 'data-build-id>' + build);
  await writeFile(path, html);
  entries.find(entry => entry.file === name).sha256 = hash(html);
}
await writeFile('dist/build-manifest.json', JSON.stringify({ build, saveSchema: 3, files: entries }, null, 2));
