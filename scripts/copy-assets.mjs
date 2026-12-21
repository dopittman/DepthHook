import { copyFile } from 'node:fs/promises';

for (const asset of ['index.html', 'style.css']) {
  await copyFile(asset, `dist/${asset}`);
}
