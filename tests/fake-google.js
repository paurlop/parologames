// Un Google de mentira para los tests: /auth devuelve a la web con un código y /token lo cambia por un id_token.
import http from 'node:http';
import crypto from 'node:crypto';

export async function startFakeGoogle({ port = 0 } = {}) {
  const codes = new Map();
  const g = { who: { sub: '1001', given_name: 'Ana' }, claims: {}, seen: null };
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/quien') { g.who = { sub: u.searchParams.get('sub'), given_name: u.searchParams.get('n') }; return res.end('ok'); }
    if (u.pathname === '/auth') {
      g.seen = Object.fromEntries(u.searchParams);
      const as = /^(\w[\w-]*):(\w+)$/.exec(req.headers['x-persona'] || ''); // para varias personas a la vez
      const who = as ? { sub: as[1], given_name: as[2] } : g.who;
      const code = crypto.randomUUID();
      codes.set(code, { ...g.seen, who });
      const back = new URL(g.seen.redirect_uri);
      back.searchParams.set('code', code); back.searchParams.set('state', g.seen.state);
      res.writeHead(302, { location: back.href }); return res.end();
    }
    let body = ''; for await (const c of req) body += c;
    const p = new URLSearchParams(body);
    const c = codes.get(p.get('code')); codes.delete(p.get('code'));
    const okPkce = c && crypto.createHash('sha256').update(p.get('code_verifier') || '').digest('base64url') === c.code_challenge;
    res.setHeader('content-type', 'application/json');
    if (!okPkce || p.get('client_secret') !== 'secreto' || p.get('redirect_uri') !== c.redirect_uri) { res.statusCode = 400; return res.end('{"error":"invalid_grant"}'); }
    const claims = { iss: 'https://accounts.google.com', aud: c.client_id, exp: Math.floor(Date.now() / 1000) + 3600, nonce: c.nonce, ...c.who, ...g.claims };
    res.end(JSON.stringify({ id_token: `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }));
  });
  await new Promise((ok) => { srv.listen(port, '127.0.0.1', ok); });
  g.url = `http://127.0.0.1:${srv.address().port}`;
  g.close = () => new Promise((ok) => { srv.closeAllConnections(); srv.close(ok); });
  return g;
}
