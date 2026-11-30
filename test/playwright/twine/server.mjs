import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

if (!process.env.TWINE_WEB_DIR) {
  throw new Error('Set TWINE_WEB_DIR to the extracted Twine web release directory.');
}

const root = resolve(process.env.TWINE_WEB_DIR);
const format = resolve('dist/format.js');
const icon = resolve('dist/icon.svg');
await access(resolve(root, 'index.html'));
await access(format);
await access(icon);
const contentTypes = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

createServer(async (request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
  } catch {
    response.writeHead(400).end('Invalid URL');
    return;
  }

  const file = pathname === '/snowman/format.js'
    ? format
    : pathname === '/snowman/icon.svg'
      ? icon
      : resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (file !== format && file !== icon && !file.startsWith(root + sep)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    }).end(body);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') {
      response.writeHead(404).end('Not found');
    } else {
      console.error(error);
      response.writeHead(500).end('File read failed');
    }
  }
}).listen(4178, '127.0.0.1', () => {
  console.log('Twine test server listening at http://127.0.0.1:4178/');
});
