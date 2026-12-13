'use strict';

const http = require('node:http');
const {loadStatic} = require('./static.cjs');

const serve = loadStatic(__dirname);

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, {Allow: 'GET, HEAD'}).end();
    return;
  }
  let url, file;
  try {
    url = new URL(req.url, 'http://localhost');
    file = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
  } catch {
    res.writeHead(400).end();
    return;
  }
  try {
    if (!await serve(req, res, file, url.searchParams.get('v'))) res.writeHead(404).end();
  } catch (err) {
    if (!res.headersSent) res.writeHead(err.code === 'ENOENT' ? 404 : 500);
    res.end();
  }
});

if (require.main === module) {
  server.listen(Number(process.env.PORT || 4173), process.env.HOST || '0.0.0.0', () => {
    const {port} = server.address();
    process.send?.({port});
    console.log('Bubble Arcade · http://localhost:' + port);
  });
}
module.exports = {server};
