import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4174);
const root = path.resolve(process.env.LANDING_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'landing'));

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

export function createStaticServer(landingRoot = root) {
  return http.createServer((request, response) => {
    let pathname;
    try {
      const url = new URL(request.url || '/', `http://${host}`);
      pathname = decodeURIComponent(url.pathname);
      if (pathname.includes('\0')) throw new URIError('NUL byte in path');
    } catch {
      response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
      return;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.resolve(landingRoot, relative);
    if (file !== landingRoot && !file.startsWith(`${landingRoot}${path.sep}`)) {
      response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Forbidden');
      return;
    }
    fs.realpath(landingRoot, (rootError, realRoot) => {
      if (rootError) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Not found');
        return;
      }
      fs.realpath(file, (fileError, realFile) => {
        if (fileError) {
          response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          response.end('Not found');
          return;
        }
        const resolvedRelative = path.relative(realRoot, realFile);
        if (!resolvedRelative || resolvedRelative === '..' || resolvedRelative.startsWith(`..${path.sep}`) || path.isAbsolute(resolvedRelative)) {
          response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
          response.end('Forbidden');
          return;
        }
        fs.stat(realFile, (statError, stats) => {
          if (statError || !stats.isFile()) {
            response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
            response.end('Not found');
            return;
          }
          response.writeHead(200, {
            'content-type': contentTypes[path.extname(realFile)] || 'application/octet-stream',
            'content-length': stats.size,
            'cache-control': 'no-store',
          });
          if (request.method === 'HEAD') {
            response.end();
            return;
          }
          fs.createReadStream(realFile).pipe(response);
        });
      });
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const server = createStaticServer();
  server.listen(port, host, () => {
    console.log(`Landing static server listening on http://${host}:${port} from ${root}`);
  });
}
