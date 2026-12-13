// Serve only known build outputs and emulate Netlify's SPA fallback locally.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../build/showcase');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html' };
const files = fs.readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
const allowed = new Set(files.map(name => '/' + name));
const server = http.createServer((request, response) => {
  const name = request.url.split('?')[0];
  const file = allowed.has(name) ? name : '/index.html';
  const type = types[path.extname(file)] || 'text/plain';
  fs.readFile(path.join(root, file), (error, data) => {
    if (error) return response.writeHead(404).end();
    response.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; connect-src 'none'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    response.end(data);
  });
});
server.listen(Number(process.env.PORT || 4187), '127.0.0.1', () => {
  console.log('SN Magazine showcase: http://127.0.0.1:' + server.address().port);
});
