const test = require('node:test');
const assert = require('node:assert/strict');
const {roomClientResolver} = require('../client-ip.cjs');

test('room quotas distinguish players behind configured proxies only', () => {
  const resolve = roomClientResolver('127.0.0.1, ::1, 192.0.2.10');
  const req = (remote, hops) => ({socket: {remoteAddress:remote}, headers: {'x-forwarded-for':hops}});
  const first = req('::ffff:127.0.0.1', '198.51.100.7, 192.0.2.10');
  const second = req('::1', '198.51.100.8, 192.0.2.10');
  assert.notEqual(resolve(first), resolve(second));
  assert.equal(resolve(first), resolve(req('127.0.0.1', '198.51.100.7')));
  assert.equal(resolve(first), resolve(req('127.0.0.1', '203.0.113.3, 198.51.100.7')));
  assert.equal(resolve(first), resolve(req('198.51.100.7')));
  assert.equal(resolve(req('192.0.2.20', '198.51.100.8')), resolve(req('192.0.2.20')));
  assert.equal(resolve(req('::1', 'unknown')), resolve(req('::1')));
  assert.equal(roomClientResolver()(first), first.socket.remoteAddress);
  assert.throws(() => roomClientResolver('not-an-ip'));
});
