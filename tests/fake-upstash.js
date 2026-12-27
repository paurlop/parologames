// La API REST de Upstash por encima de un redis-server de verdad (si está instalado), para probar los scripts Lua.
import http from 'node:http';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { freePort } from './helpers.js';

export const hasRedis = spawnSync('redis-server', ['--version']).status === 0;

/** Lee una respuesta RESP2 a partir de i. Devuelve [valor, siguiente] o null si aún falta. */
function parse(b, i) {
  const e = b.indexOf('\r\n', i);
  if (e < 0) return null;
  const line = b.toString('utf8', i + 1, e); const t = String.fromCharCode(b[i]); let at = e + 2;
  if (t === '+') return [line, at];
  if (t === '-') return [new Error(line), at];
  if (t === ':') return [Number(line), at];
  const n = Number(line);
  if (n < 0) return [null, at];
  if (t === '$') return b.length < at + n + 2 ? null : [b.toString('utf8', at, at + n), at + n + 2];
  const out = [];
  for (let k = 0; k < n; k++) { const r = parse(b, at); if (!r) return null; out.push(r[0]); at = r[1]; }
  return [out, at];
}

export async function startFakeUpstash() {
  const port = await freePort();
  const redis = spawn('redis-server', ['--port', String(port), '--save', '', '--appendonly', 'no'], { stdio: 'ignore' });
  let sock;
  for (let i = 0; i < 50 && !sock; i++) {
    sock = await new Promise((ok) => { const s = net.connect(port, '127.0.0.1', () => ok(s)); s.on('error', () => ok(null)); });
    if (!sock) await new Promise((ok) => { setTimeout(ok, 60); });
  }
  let buf = Buffer.alloc(0); const queue = [];
  sock.on('data', (d) => { buf = Buffer.concat([buf, d]); for (let r; buf.length && (r = parse(buf, 0));) { buf = buf.subarray(r[1]); queue.shift()(r[0]); } });
  const send = (cmd) => new Promise((ok) => {
    queue.push(ok);
    sock.write(`*${cmd.length}\r\n${cmd.map((a) => `$${Buffer.byteLength(String(a))}\r\n${a}\r\n`).join('')}`);
  });
  const wrap = (r) => (r instanceof Error ? { error: r.message } : { result: r });
  const srv = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    res.setHeader('content-type', 'application/json');
    const j = JSON.parse(body);
    if (req.url === '/pipeline') { const out = []; for (const c of j) out.push(wrap(await send(c))); return res.end(JSON.stringify(out)); }
    const out = wrap(await send(j));
    if (out.error) res.statusCode = 400;
    res.end(JSON.stringify(out));
  });
  await new Promise((ok) => { srv.listen(0, '127.0.0.1', ok); });
  return {
    url: `http://127.0.0.1:${srv.address().port}`, send,
    close: async () => { sock.destroy(); redis.kill(); srv.closeAllConnections(); await new Promise((ok) => { srv.close(ok); }); },
  };
}
