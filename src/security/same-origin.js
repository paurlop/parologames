/** Solo deja pasar escrituras hechas desde la propia web. */
export function sameOrigin(config) {
  return (req, res, next) => {
    const origin = req.get('origin');
    const site = req.get('sec-fetch-site');
    if (origin ? origin === config.siteOrigin : site === 'same-origin') return next();
    next(Object.assign(new Error('cross-origin write'), { status: 403, code: 'CSRF_ORIGIN' }));
  };
}
