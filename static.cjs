'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {gzipSync} = require('node:zlib');
const {pipeline} = require('node:stream/promises');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
};

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 24);
}

function acceptsGzip(header = '') {
  return header.split(',').some(entry => {
    const [name, weight] = entry.trim().toLowerCase().split(/\s*;\s*q\s*=\s*/);
    return name === 'gzip' && (weight === undefined || Number(weight) > 0);
  });
}

function matchesTag(header = '', tag) {
  return header.split(',').some(value => {
    const candidate = value.trim();
    return candidate === '*' || candidate.replace(/^W\//, '') === '"' + tag + '"';
  });
}

function startResponse(req, res, type, size, tag, immutable = false) {
  res.setHeader('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.setHeader('ETag', 'W/"' + tag + '"');
  if (matchesTag(req.headers['if-none-match'], tag)) {
    res.writeHead(304).end();
    return false;
  }
  res.writeHead(200, {'Content-Type': type, 'Content-Length': size});
  if (req.method === 'HEAD') {
    res.end();
    return false;
  }
  return true;
}

// Cache the site and its compressed representations once for all visitors.
function loadStatic(root, scripts = ['index.html']) {
  const files = new Map();
  const versions = {};
  const art = fs.readdirSync(path.join(root, 'assets/art')).sort()
    .filter(name => /^[a-z][a-z0-9-]*\.(png|webp)$/.test(name)).map(name => 'assets/art/' + name);
  for (const file of [...art, 'assets/music/garden.mp3', 'assets/music/rush.mp3']) {
    const body = fs.readFileSync(path.join(root, file));
    const tag = digest(body);
    versions[file] = tag;
    files.set(file, {body, tag, mime: mime[path.extname(file)]});
  }
  function addText(file) {
    if (files.has(file)) return files.get(file).tag;
    let body = fs.readFileSync(path.join(root, file));
    if (file === 'index.html') {
      const links = /<script src="([\w.-]+\.js)"><\/script>|<link rel="stylesheet" href="([\w.-]+\.css)">/g;
      body = Buffer.from(body.toString().replace(links, (element, script, style) => {
        const name = script || style;
        return element.replace(name, name + '?v=' + addText(name));
      }));
    } else if (file === 'atlas.js') {
      const manifest = 'window.BubbleArtVersions=' + JSON.stringify(versions) + ';\n';
      body = Buffer.concat([Buffer.from(manifest), body]);
    }
    const tag = digest(body);
    files.set(file, {body, tag, compressed: gzipSync(body), mime: mime[path.extname(file)]});
    return tag;
  }
  for (const file of scripts) addText(file);
  // The standalone download already contains all PNGs. Stream it from disk so
  // browsers sharing the online game do not also reserve a copy in memory.
  const standalone = '泡泡大作战.html';
  return async function serve(req, res, file, version) {
    const asset = files.get(file);
    if (asset) {
      let bytes = asset.body;
      if (asset.compressed) {
        res.setHeader('Vary', 'Accept-Encoding');
        if (acceptsGzip(req.headers['accept-encoding'])) {
          bytes = asset.compressed;
          res.setHeader('Content-Encoding', 'gzip');
        }
      }
      const immutable = asset.mime !== mime['.html'] && version === asset.tag;
      if (startResponse(req,res,asset.mime,bytes.length,asset.tag,immutable)) res.end(bytes);
      return true;
    }
    if (file !== standalone) return false;
    // Keep the same open version if the packager replaces the path mid-request.
    const handle = await fs.promises.open(path.join(root, standalone), 'r');
    try {
      const stat = await handle.stat();
      if (startResponse(req,res,mime['.html'],stat.size,stat.size+'-'+stat.mtimeMs)) {
        await pipeline(handle.createReadStream(), res);
      }
    } finally {
      await handle.close();
    }
    return true;
  };
}

module.exports = {loadStatic, acceptsGzip};
