const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {once} = require('node:events');
const {createHash} = require('node:crypto');
const {loadStatic} = require('../static.cjs');

test('content versions cover scripts, styles, art and music and revalidate across encodings', async t => {
  const root = path.join(__dirname, '..');
  const serve = loadStatic(root);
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
  const home = await fetch(origin+'index.html');
  assert.equal(home.headers.get('cache-control'), 'no-cache');
  const html = await home.text();
  const links = [...html.matchAll(/(?:href|src)="([\w.-]+\.(?:css|js))\?v=([a-f0-9]{24})"/g)];
  assert(links.some(([,name]) => name === 'style.css'));
  assert(links.some(([,name]) => name === 'atlas.js'));
  assert(links.some(([,name]) => name === 'app.js'));
  for (const [,name,version] of links) {
    const resource = await fetch(origin+name+'?v='+version);
    assert.match(resource.headers.get('cache-control'), /immutable/);
    const hash = createHash('sha256').update(Buffer.from(await resource.arrayBuffer())).digest('hex');
    assert.equal(hash.slice(0, 24), version, name);
  }
  const loader = await fetch(origin+'atlas.js', {headers: {'Accept-Encoding':'gzip'}});
  assert.equal(loader.headers.get('cache-control'), 'no-cache');
  assert.equal(loader.headers.get('content-encoding'), 'gzip');
  assert.equal(loader.headers.get('vary'), 'Accept-Encoding');
  const source = await loader.text();
  const checked = await fetch(origin+'atlas.js', {headers: {
    'Accept-Encoding':'identity', 'If-None-Match':loader.headers.get('etag'),
  }});
  assert.equal(checked.status, 304);
  const versions = JSON.parse(source.split('\n')[0].slice('window.BubbleArtVersions='.length,-1));
  for (const name of ['assets/art/shore.webp', 'assets/art/cast.webp', 'assets/music/garden.mp3', 'assets/music/rush.mp3']) {
    const media = await fetch(origin + name + '?v=' + versions[name]);
    if (name.endsWith('.webp')) assert.equal(media.headers.get('content-type'), 'image/webp');
    assert.match(media.headers.get('cache-control'), /immutable/);
    assert.deepEqual(Buffer.from(await media.arrayBuffer()), fs.readFileSync(path.join(root,name)));
    for (const suffix of ['', '?v=previous-release']) {
      const nonVersioned = await fetch(origin + name + suffix, {method:'HEAD'});
      assert.equal(nonVersioned.headers.get('cache-control'), 'no-cache');
      assert.equal(nonVersioned.headers.get('etag'), media.headers.get('etag'));
      assert.equal(await nonVersioned.text(), '');
    }
  }
  assert.equal((await fetch(origin+'server.cjs')).status, 404);
});

test('updating the offline page mid-download keeps the body and validator on the same version', async t => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bubble-site-'));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'assets/music'), {recursive:true});
  fs.mkdirSync(path.join(root,'assets/art'));
  for (const track of ['garden','rush']) fs.writeFileSync(path.join(root,'assets/music',track+'.mp3'),'');
  const file = '泡泡大作战.html', current = path.join(root,file), staged = path.join(root,'next.html');
  fs.writeFileSync(current,'round-one');
  fs.utimesSync(current,new Date(1600000000000),new Date(1600000000000));
  fs.writeFileSync(staged,'round-two');
  const serve = loadStatic(root,[]);
  const server = http.createServer((req,res) => {
    // The packager publishes by renaming the new file over the previous one.
    const writeHead = res.writeHead;
    res.writeHead = function (...args) {
      if (fs.existsSync(staged)) fs.renameSync(staged,current);
      return writeHead.apply(this,args);
    };
    serve(req,res,file).catch(err=>res.destroy(err));
  });
  server.listen(0,'127.0.0.1');
  t.after(() => {server.closeAllConnections(); server.close();});
  await once(server,'listening');
  const url = 'http://127.0.0.1:'+server.address().port;
  const first = await fetch(url);
  assert.equal(await first.text(),'round-one');
  const second = await fetch(url,{headers:{'If-None-Match':first.headers.get('etag')}});
  assert.equal(second.status,200);
  assert.equal(await second.text(),'round-two');
});
