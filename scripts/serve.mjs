import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const site = new URL('../dist/', import.meta.url);
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', rgbe: 'application/octet-stream', webp: 'image/webp', mp3: 'audio/mpeg', json: 'application/json', txt: 'text/plain; charset=utf-8' };

export async function serve(port = 0, host = '127.0.0.1') {
  const server = createServer(async (request, response) => {
    let path = request.url.split('?', 1)[0];
    if (path === '/') path = '/index.html';
    const asset = /^\/([\w-]+\.(html|js|css|svg|webp|rgbe|mp3|json|txt))$/.exec(path);
    if (asset) {
      try {
        const body = await readFile(new URL(asset[1], site));
        response.writeHead(200, { 'Content-Type': mime[asset[2]], 'Cache-Control': 'no-store' });
        response.end(body);
        return;
      } catch { /* Missing build asset */ }
    }
    response.writeHead(404).end();
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.GRAVEHOOK_HOST ?? '127.0.0.1';
  const server = await serve(Number(process.env.PORT ?? 4173), host);
  console.log(`Gravehook is running at http://${host}:${server.address().port}/`);
}
