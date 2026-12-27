// Serves the finished site on this computer only: node site/serve.js [8601]
import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIST = fileURLToPath(new URL('dist/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

export const serve = (port) =>
  new Promise((resolve) => {
    const server = createServer(({ url }, response) => {
      const path = normalize(decodeURIComponent(new URL(url, 'http://localhost').pathname));
      const file = join(
        DIST,
        path.endsWith('/') || path.endsWith('\\') ? join(path, 'index.html') : path,
      );
      if (!file.startsWith(DIST) || !extname(file) || !existsSync(file))
        return response.writeHead(404).end();
      response.writeHead(200, {
        'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      });
      createReadStream(file).pipe(response);
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || 8601;
  await serve(port);
  console.log(`http://127.0.0.1:${port}/`);
}
