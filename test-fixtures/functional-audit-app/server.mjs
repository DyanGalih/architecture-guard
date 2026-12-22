import { randomUUID } from 'node:crypto';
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

const maxBodyBytes = 1024;
const sessionCookie = 'fixture_session';
const uuidPattern = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const sessionPattern = new RegExp(`(?:^|;\\s*)${sessionCookie}=(${uuidPattern})(?:;|$)`);

const readSession = request => sessionPattern.exec(request.headers.cookie || '')?.[1];

const readForm = async request => {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) return null;
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
};

const accountPage = content => `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Fixture Account</title></head>
  <body><main>${content}</main></body>
</html>`;

const signInForm = (error = '') => accountPage(`
  <h1>Sign in</h1>
  <form method="post" action="/sign-in">
    <label for="code">Sign-in code</label>
    <input id="code" name="code" type="password" autocomplete="off" required${error ? ' aria-invalid="true" aria-describedby="code-error"' : ''}>
    ${error ? `<p id="code-error" role="alert">${error}</p>` : ''}
    <button type="submit">Sign in</button>
  </form>`);

const signedInPage = accountPage(`
  <h1>Signed in</h1>
  <form method="post" action="/sign-out"><button type="submit">Sign out</button></form>`);

export function createFixtureServer({ signInCode = process.env.FIXTURE_SIGN_IN_CODE } = {}) {
  const sessions = new Set();

  const sendHtml = (response, status, body, headers = {}) => {
    response.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...headers });
    response.end(body);
  };

  const signIn = async (request, response) => {
    if (!signInCode) {
      sendHtml(response, 503, accountPage('<p>Sign-in is unavailable</p>'));
      return;
    }
    const form = await readForm(request);
    if (!form) {
      sendHtml(response, 413, accountPage('<p>Request is too large</p>'), { connection: 'close' });
      return;
    }
    if (form.get('code') !== signInCode) {
      sendHtml(response, 401, signInForm('Code not recognised'));
      return;
    }
    const session = randomUUID();
    sessions.add(session);
    response.writeHead(303, {
      location: '/account',
      'set-cookie': `${sessionCookie}=${session}; HttpOnly; SameSite=Strict; Path=/`,
    });
    response.end();
  };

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

    if (url.pathname === '/account' && request.method === 'GET') {
      sendHtml(response, 200, sessions.has(readSession(request)) ? signedInPage : signInForm());
      return;
    }

    if (url.pathname === '/sign-in' && request.method === 'POST') {
      signIn(request, response).catch(() => response.destroy());
      return;
    }

    if (url.pathname === '/sign-out' && request.method === 'POST') {
      sessions.delete(readSession(request));
      response.writeHead(303, { location: '/account' });
      response.end();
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
