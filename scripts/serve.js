import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', csv: 'text/csv' };
const allowed = /^\/(index\.html|src\/(?:[a-z]+\/)?[a-z-]+\.(?:js|css)|data\/synthetic\/(?:history|snapshot)\.csv)$/;

export function server(prefix = '/') {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(req.method) || !req.url.startsWith(prefix)) return res.writeHead(404).end();
    const path = req.url === prefix ? '/index.html' : '/' + req.url.slice(prefix.length);
    if (!allowed.test(path)) return res.writeHead(404).end();
    try {
      const bytes = await readFile(new URL('..' + path, import.meta.url));
      res.writeHead(200, { 'Content-Type': mime[path.split('.').at(-1)] + '; charset=utf-8' }).end(bytes);
    } catch { res.writeHead(404).end(); }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.argv[2] ?? 8080);
  server().listen(port, '127.0.0.1', () => console.log('Open http://127.0.0.1:' + port + '/'));
}
