// Local dev server. POST /chat (plain text), POST /ui (OpenUI Lang).
import { createServer } from 'node:http';
import { handle, HttpError } from './app.js';

// Only the allowed profile; never the default credential chain.
process.env.AWS_PROFILE = process.env.EMBER_AWS_PROFILE ?? 'actionbox-app';
if (!['actionbox-app', 'actionbox-dev'].includes(process.env.AWS_PROFILE)) throw new Error('Refusing AWS profile ' + process.env.AWS_PROFILE);
const PORT = Number(process.env.PORT ?? 8787);

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); // local dev only
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return void res.writeHead(204).end();
  if (req.method !== 'POST') return void res.writeHead(405).end();
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64 * 1024) return void res.writeHead(413).end();
  }
  try {
    const stream = await handle(req.url ?? '', body, req.socket.remoteAddress ?? 'local');
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    for await (const text of stream) res.write(text);
    res.end();
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 502;
    if (!(error instanceof HttpError)) console.error(error);
    if (!res.headersSent) res.writeHead(status, { 'content-type': 'text/plain' });
    res.end(error instanceof HttpError ? error.message : 'Upstream error');
  }
});

server.listen(PORT, () => console.log(`Ember backend on http://localhost:${PORT}`));
