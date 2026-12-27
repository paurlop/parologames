// Entrar con Google: OpenID Connect con código de autorización, todo en el servidor (la web no carga ningún script de Google).
// Solo se pide «openid profile»: ni el correo ni permisos sobre la cuenta.
import crypto from 'node:crypto';

const rnd = () => crypto.randomBytes(24).toString('base64url');

/** @param {any} config */
export function createGoogle(config) {
  const { clientId, clientSecret, authUrl, tokenUrl, issuers } = config.google;
  const redirectUri = `${config.siteOrigin}/entrar/google/vuelta`;
  return {
    /** Dirección a la que mandar a la persona y lo que hay que recordar hasta que vuelva. */
    start() {
      const keep = { s: rnd(), n: rnd(), c: rnd() + rnd() };
      const u = new URL(authUrl);
      u.search = new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid profile', state: keep.s, nonce: keep.n,
        code_challenge: crypto.createHash('sha256').update(keep.c).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
      }).toString();
      return { url: u.href, keep };
    },
    /** Cambia el código por la identidad. El token llega directamente de Google por HTTPS, así que basta con comprobar sus datos. */
    async finish(code, keep) {
      const res = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: keep.c }),
        signal: AbortSignal.timeout(10_000),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || typeof body.id_token !== 'string') throw new Error(`google token ${res.status} ${String(body.error || '').slice(0, 60)}`);
      const t = JSON.parse(Buffer.from(body.id_token.split('.')[1] || '', 'base64url').toString('utf8'));
      const now = Date.now() / 1000;
      if (!issuers.includes(t.iss) || t.aud !== clientId || t.nonce !== keep.n || !(t.exp > now - 60) || typeof t.sub !== 'string' || !/^[\w.-]{1,255}$/.test(t.sub)) throw new Error('google token no válido');
      // eslint-disable-next-line no-control-regex
      const name = String(t.given_name || t.name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) || 'Jugador';
      return { sub: t.sub, name };
    },
  };
}
