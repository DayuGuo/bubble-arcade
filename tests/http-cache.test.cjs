const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {once} = require('node:events');
const {loadStatic} = require('../static.cjs');

test('art cache addresses match the bytes and web scripts revalidate across encodings', async t => {
  const root = path.join(__dirname, '..');
  const serve = loadStatic(root, ['atlas.js']);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (!await serve(req, res, url.pathname.slice(1), url.searchParams.get('v'))) {
      res.writeHead(404); res.end();
    }
  });
  server.listen(0, '127.0.0.1');
  t.after(() => { server.closeAllConnections(); server.close(); });
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port + '/';
  const loader = await fetch(origin+'atlas.js', {headers: {'Accept-Encoding':'gzip'}});
  assert.equal(loader.headers.get('content-encoding'), 'gzip');
  assert.equal(loader.headers.get('vary'), 'Accept-Encoding');
  const source = await loader.text();
  const checked = await fetch(origin+'atlas.js', {headers: {
    'Accept-Encoding':'identity', 'If-None-Match':loader.headers.get('etag'),
  }});
  assert.equal(checked.status, 304);
  const versions = JSON.parse(source.split('\n')[0].slice('window.BubbleArtVersions='.length,-1));
  const name = 'assets/art/water.png';
  const art = await fetch(origin + name + '?v=' + versions[name]);
  assert.match(art.headers.get('cache-control'), /immutable/);
  assert.deepEqual(Buffer.from(await art.arrayBuffer()), fs.readFileSync(path.join(root,name)));
  for (const suffix of ['', '?v=previous-release']) {
    const nonVersioned = await fetch(origin + name + suffix, {method:'HEAD'});
    assert.equal(nonVersioned.headers.get('cache-control'), 'no-cache');
    assert.equal(nonVersioned.headers.get('etag'), art.headers.get('etag'));
    assert.equal(await nonVersioned.text(), '');
  }
  assert.equal((await fetch(origin+'server.cjs')).status, 404);
});
