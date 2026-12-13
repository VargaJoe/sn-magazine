// Both settings are public. Accept a repository origin only, never URL credentials.
function settings(env) {
  const local = !env.NETLIFY && !env.CONTEXT;
  const raw = env.SN_SHOWCASE_REPOSITORY_URL || (local && 'http://127.0.0.1:51216');
  if (!raw) throw Error('Set SN_SHOWCASE_REPOSITORY_URL to the public HTTPS SenseNet origin.');
  const url = new URL(raw);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (loopback && !local) || (url.protocol !== 'https:' && !(local && loopback && url.protocol === 'http:'))) {
    throw Error('Expected an HTTPS SenseNet origin or a local loopback server.');
  }
  const root = env.SN_SHOWCASE_ROOT || '/Root/Content/Tavlat';
  if (!/^\/Root\/Content(?:\/[A-Za-z0-9_-]+)+$/.test(root)) throw Error('Invalid SN_SHOWCASE_ROOT.');
  return { origin: url.origin, root };
}

function headers(origin) {
  const remote = origin ? ' ' + origin : '';
  const csp = [
    "default-src 'self'", "connect-src " + (origin || "'none'"),
    "img-src 'self' data:" + remote, "style-src 'self'" + remote,
    "font-src 'self'" + remote, "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'",
  ].join('; ');
  return '/*\n  Content-Security-Policy: ' + csp + '\n';
}
module.exports = { settings, headers };
