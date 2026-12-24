// Host the encrypted relay yourself. Runs on Node 22+, Vercel, or any server using web Request/Response.
import { clientAddress, handleRelay, memoryStore, redisStore } from '../dist/relay/syncRelay.js';
export { memoryStore, redisStore };
const MAX = 32768;
/** Lets listed origins call a relay on another domain. Never "*": the list is the policy. */
function cors(origin, allowed) {
  return origin && allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600', vary: 'Origin' } : { vary: 'Origin' };
}
async function answer({ method, headers, origin, readBody, store, allowedOrigins, client }) {
  if (method !== 'POST') return [405, { error: 'POST required' }];
  if (origin && !allowedOrigins.includes(origin)) return [403, { error: 'Origin rejected' }];
  if (String(headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') return [415, { error: 'JSON required' }];
  if (Number(headers['content-length'] || 0) > MAX) return [413, { error: 'Request too large' }];
  let input; try { const text = await readBody(); if (text === null) return [413, { error: 'Request too large' }]; input = JSON.parse(text); } catch { return [400, { error: 'Invalid JSON' }]; }
  try { const r = await handleRelay(input, store, { client }); return [r.status, r.body]; }
  catch (error) { const code = /^RELAY_[A-Z_]{3,40}$/.test(error?.code || '') ? error.code : 'RELAY_ERROR'; console.error('[fibercontinuity-relay]', code); return [503, { error: 'Relay unavailable', code, now: Date.now() }]; }
}
/** For fetch-style servers (Next.js route handlers, Hono, Bun, Deno). */
export function createRelayHandler({ store, allowedOrigins, clientKey }) {
  return async request => {
    const headers = Object.fromEntries(request.headers), allowed = allowedOrigins || [new URL(request.url).origin], extra = cors(headers.origin, allowed);
    if (request.method === 'OPTIONS') return new Response(null, { status: extra['access-control-allow-origin'] ? 204 : 403, headers: extra });
    const [status, body] = await answer({ method: request.method, headers, origin: headers.origin, store, allowedOrigins: allowed,
      client: clientKey ? clientKey(request) : clientAddress(headers), readBody: async () => { const t = await request.text(); return Buffer.byteLength(t) > MAX ? null : t; } });
    return new Response(JSON.stringify(body), { status, headers: { ...extra, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  };
}
/** For node:http, Express and the Vite dev server. Mount it at your relay path. */
export function createNodeRelay({ store, allowedOrigins, trustProxy = false }) {
  return async (req, res) => {
    const host = req.headers.host, own = [`https://${host}`, ...(/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || '') ? [`http://${host}`] : [])], allowed = allowedOrigins || own, extra = cors(req.headers.origin, allowed);
    if (req.method === 'OPTIONS') { res.writeHead(extra['access-control-allow-origin'] ? 204 : 403, extra); res.end(); return; }
    const [status, body] = await answer({ method: req.method, headers: req.headers, origin: req.headers.origin, store, allowedOrigins: allowed,
      // Forwarding headers can be forged unless your own proxy sets them.
      client: trustProxy ? clientAddress(req.headers) : clientAddress({ 'x-real-ip': req.socket?.remoteAddress }),
      readBody: async () => { let t = ''; for await (const c of req) { t += c; if (Buffer.byteLength(t) > MAX) return null; } return t; } });
    res.writeHead(status, { ...extra, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body));
  };
}
