'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const http = require('node:http');
const path = require('node:path');
const {networkLanOrigins} = require('../lan-origins.cjs');

test('invites prefer the Mac Wi-Fi adapter over Ethernet and exclude tunnels and bridges', () => {
  const ipv4 = address=>({family:'IPv4',internal:false,address});
  const interfaces = {
    en0:[ipv4('10.0.5.2')],
    utun2:[ipv4('10.8.5.80')], bridge100:[ipv4('192.168.64.1')],
    en7:[ipv4('169.254.34.2'),ipv4('192.168.0.25'),ipv4('192.168.0.25')],
    lo0:[{family:'IPv4',internal:true,address:'127.0.0.1'}],
    awdl0:[{family:'IPv6',internal:false,address:'fe80::1'}],
  };
  assert.deepEqual(networkLanOrigins(interfaces,4352,'darwin',['en7']),[
    'http://192.168.0.25:4352','http://10.0.5.2:4352','http://169.254.34.2:4352',
  ]);
  assert.deepEqual(networkLanOrigins({eth0:[ipv4('203.0.113.1')],eth1:[ipv4('10.0.2.7')],
    wlp2s0:[ipv4('192.168.1.25')]},4173,'linux',[]),['http://192.168.1.25:4173','http://10.0.2.7:4173']);
});

test('recommend the active Wi-Fi IPv4 address over an alias and only advertise served addresses', () => {
  const ipv4 = address => ({family:'IPv4', internal:false, address});
  const interfaces = {en0:[ipv4('10.19.36.180'), ipv4('192.168.0.25')], en5:[ipv4('10.4.0.3')],
    utun4:[ipv4('100.64.1.18')]};
  const origins = options => networkLanOrigins(interfaces, 49473, 'darwin', ['en0'], options);
  assert.deepEqual(origins({primaryAddress:'192.168.0.25',boundAddress:'0.0.0.0'}), [
    'http://192.168.0.25:49473', 'http://10.19.36.180:49473', 'http://10.4.0.3:49473',
  ]);
  assert.deepEqual(origins({primaryAddress:'100.64.1.18',boundAddress:'10.4.0.3'}), ['http://10.4.0.3:49473']);
  assert.deepEqual(origins({boundAddress:'127.0.0.1'}), []);
});

test('network addresses are only shared with the local lobby, including on refresh', async t => {
  const lan='http://192.168.0.25:4173', publicUrl='https://rooms.example';
  const child=fork(path.resolve(__dirname,'../server.cjs'),[],{stdio:['ignore','ignore','inherit','ipc'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',LAN_URL:lan,PUBLIC_URL:publicUrl}});
  t.after(()=>child.kill());
  const [{port}]=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('Server did not start');})]);
  const origin='http://127.0.0.1:'+port;
  const seat=await (await fetch(origin+'/api/rooms',{method:'POST',body:'{}',
    headers:{'Content-Type':'application/json','X-Lan-Invite':'1'}})).json();
  assert.equal(seat.lanOrigin,lan);
  assert.deepEqual(seat.lanOrigins,[lan]);
  const endpoint=origin+'/api/rooms/'+seat.code+'/invite';
  const headers={Authorization:'Bearer '+seat.token,'X-Lan-Invite':'1'};
  assert.deepEqual(await (await fetch(endpoint,{headers})).json(),
    {lanOrigin:lan,lanOrigins:[lan],publicOrigin:publicUrl});
  assert.equal((await fetch(endpoint)).status,401);
  for (const override of [{'X-Lan-Invite':''},{Host:'rooms.example'},{'X-Forwarded-Proto':'https'}]) {
    // fetch enforces its own Host header; use the HTTP client to simulate the proxy.
    const [response]=await once(http.get(endpoint,{headers:{...headers,...override}}),'response');
    let body='';
    for await (const chunk of response) body+=chunk;
    assert.deepEqual(JSON.parse(body),{lanOrigin:null,lanOrigins:[],publicOrigin:publicUrl});
  }
});
