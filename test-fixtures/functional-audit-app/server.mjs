import http from 'node:http';
import { pathToFileURL } from 'node:url';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);

const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[character]));

export function createFixtureServer() {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || host}`);

    if (url.pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Functional Audit Fixture</title></head>
  <body>
    <main>
      <h1>Greeting Demo</h1>
      <form method="get" action="/greet">
        <label for="name">Your name</label>
        <input id="name" name="name" autocomplete="off">
        <button type="submit">Greet</button>
      </form>
    </main>
  </body>
</html>`);
      return;
    }

    if (url.pathname === '/greet') {
      const name = (url.searchParams.get('name') || '').trim();
      if (!name) {
        response.writeHead(400, { 'content-type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><html lang="en"><body><p id="error">Name is required</p></body></html>');
        return;
      }
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><html lang="en"><body><h1 id="greeting">Hello, ${escapeHtml(name)}!</h1></body></html>`);
      return;
    }

    if (url.pathname === '/api/greet') {
      const name = (url.searchParams.get('name') || '').trim();
      if (!name) {
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: 'Name is required' }));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ greeting: `Hello, ${name}!` }));
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'Not found' }));
  });

  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createFixtureServer();
  server.listen(port, host, () => {
    console.log(`Functional audit fixture listening on http://${host}:${port}`);
  });
}
