import { copyFile } from 'node:fs/promises';
import { verifyDiveRecordings } from './dive-replay.mjs';

verifyDiveRecordings();

for (const asset of ['cast.html', 'dive.html', 'dive.css', 'style.css', 'shaft.svg', 'wisp.svg', 'hook.svg', 'gutfin.svg', 'shardback.svg', 'chain-eater.svg']) {
  await copyFile(asset, `dist/${asset}`);
}
await copyFile('dive.html', 'dist/index.html');
await copyFile('node_modules/pixi.js/dist/pixi.min.js', 'dist/pixi-vendor.js');
await copyFile('node_modules/phaser/dist/phaser.min.js', 'dist/phaser-vendor.js');
