'use strict';

const {isIP} = require('node:net');

function canonicalIP(address) {
  const family = isIP(address);
  if (!family || address.includes('%')) return null;
  const host = family === 4 ? '::ffff:' + address : address;
  return new URL('http://[' + host + ']').hostname;
}

function roomClientResolver(config = '') {
  const proxies = new Set();
  for (const entry of config.split(',')) {
    if (!entry.trim()) continue;
    const address = canonicalIP(entry.trim());
    if (!address) throw new Error('TRUSTED_PROXY_IPS 只接受以逗号分隔的代理 IP 地址。');
    proxies.add(address);
  }
  return function roomClientIP(req) {
    const remote = req.socket.remoteAddress;
    if (!proxies.size) return remote;
    const peer = canonicalIP(remote) || remote;
    const chain = req.headers['x-forwarded-for'];
    if (!proxies.has(peer) || typeof chain !== 'string') return peer;
    let ip = peer;
    // Each known proxy appended its client to the right of the previous hops.
    for (const hop of chain.split(',').reverse()) {
      if (!proxies.has(ip)) break;
      ip = canonicalIP(hop.trim());
      if (!ip) return peer;
    }
    return ip;
  };
}
module.exports = {roomClientResolver};
