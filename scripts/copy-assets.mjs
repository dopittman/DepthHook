import { copyFile } from 'node:fs/promises';
import { fixtures, validateFixtures } from '../dist/fixture.js';

validateFixtures(fixtures);

for (const asset of ['index.html', 'style.css', 'shaft.svg', 'wisp.svg', 'hook.svg', 'gutfin.svg', 'shardback.svg', 'chain-eater.svg']) {
  await copyFile(asset, `dist/${asset}`);
}
await copyFile('node_modules/pixi.js/dist/pixi.min.js', 'dist/pixi-vendor.js');
await copyFile('node_modules/phaser/dist/phaser.min.js', 'dist/phaser-vendor.js');
