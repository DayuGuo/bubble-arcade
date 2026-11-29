'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createGame } = require('./game.js');

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST || '0.0.0.0';
const publicOrigin = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : null;
const maps = new Set(['harbor', 'garden', 'market', 'reef', 'snow', 'ruins', 'orchard', 'lava']);
const modes = new Set(['versus', 'duo']);
const files = new Set(['index.html', 'app.js', 'game.js', 'draw.js', 'hero.js', 'style.css', 'net.js', '泡泡大作战.html']);
const rooms = new Map();
const quotas = new Map();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const graceMs = 90_000;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(condition, status, message) {
  if (!condition) throw new HttpError(status, message);
}
function code() {
  return Array.from({length: 6}, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
}
function newSeat() {
  return {
    token: crypto.randomBytes(24).toString('base64url'), stream: null, offlineSince: Date.now(),
    epoch: 0, seq: 0, dx: 0, dy: 0, drops: 0, lastInput: 0, blockedSince: 0,
    budgetAt: Date.now(), budget: 55,
  };
}
function newRoom(mode, map) {
  let id;
  do { id = code(); } while (rooms.has(id));
  const room = {
    code: id, mode, map, phase: 'lobby', reason: null, round: 0, turn: 0, revision: 0,
    seats: [newSeat(), null], game: null, sounds: [], soundId: 0,
    createdAt: Date.now(), activeAt: Date.now(), tickAt: performance.now(), idleBroadcastAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}
function publicState(room) {
  return {
    code: room.code, phase: room.phase, reason: room.reason, map: room.map, mode: room.mode,
    round: room.round, turn: room.turn, revision: room.revision,
    players: room.seats.map((s, seat) => ({ seat, occupied: !!s, connected: !!s?.stream })),
    // Snapshot terrain stays self-contained so reconnects and slow readers
    // recover from any single frame without tracking a missed delta.
    game: room.game && {...room.game, tiles:room.game.tiles.map(row=>row.join(''))}, sounds: room.sounds,
  };
}
function writeEvent(res, name, data) {
  return res.write('event: ' + name + '\ndata: ' + JSON.stringify(data) + '\n\n');
}
function broadcast(room) {
  room.revision++;
  const packet = 'event: state\ndata: ' + JSON.stringify(publicState(room)) + '\n\n';
  for (const s of room.seats) {
    if (!s?.stream || s.blockedSince) continue;
    if (!s.stream.write(packet)) s.blockedSince = Date.now();
  }
}
function clearInput(s) {
  if (s) { s.dx = 0; s.dy = 0; s.drops = 0; s.lastInput = 0; }
}
function changePhase(room, phase, reason = null) {
  room.phase = phase;
  room.reason = reason;
  room.turn++;
  room.tickAt = performance.now();
  room.seats.forEach(clearInput);
}
function closeRoom(room, why) {
  rooms.delete(room.code);
  for (const s of room.seats) {
    if (!s?.stream) continue;
    const res = s.stream;
    s.stream = null;
    writeEvent(res, 'closed', {why});
    res.end();
  }
}
function removeGuest(room) {
  const s = room.seats[1];
  room.seats[1] = null;
  if (s?.stream) { writeEvent(s.stream, 'closed', {why:'left'}); s.stream.end(); s.stream = null; }
  room.game = null;
  room.sounds = [];
  changePhase(room, 'lobby');
  broadcast(room);
}
function renewSeatQuota(s, now) {
  s.budget = Math.min(55, s.budget + (now - s.budgetAt) * .04);
  s.budgetAt = now;
  check(s.budget >= 1, 429, '操作过快，请稍后再试。');
  s.budget--;
}
function bothConnected(room) {
  return room.seats.every(s => s?.stream);
}
function validateOptions(options) {
  check(modes.has(options.mode) && maps.has(options.map), 400, '地图或模式无效。');
}
function connectStream(req, res, room, s) {
  renewSeatQuota(s,Date.now());
  const prev = s.stream;
  s.stream = res;
  s.epoch++;
  s.seq = 0;
  s.offlineSince = 0;
  s.blockedSince = 0;
  clearInput(s);
  if (prev) { writeEvent(prev, 'closed', {why:'replaced'}); prev.end(); }
  res.writeHead(200, {
    'Content-Type':'text/event-stream; charset=utf-8', 'Cache-Control':'no-store, no-transform',
    'X-Accel-Buffering':'no', Connection:'keep-alive',
  });
  req.socket.setNoDelay(true);
  res.flushHeaders();
  writeEvent(res, 'welcome', {epoch:s.epoch});
  broadcast(room);
  res.on('drain', () => { if (s.stream === res) s.blockedSince = 0; });
  res.on('close', () => {
    if (s.stream !== res || !rooms.has(room.code) || !room.seats.includes(s)) return;
    s.stream = null;
    s.offlineSince = Date.now();
    clearInput(s);
    if (room.phase === 'playing') changePhase(room, 'paused', 'disconnect');
    broadcast(room);
  });
}

function input(room, seat, data) {
  const s = room.seats[seat];
  if (room.phase !== 'playing' || room.game.countdown > 0 || data.epoch !== s.epoch || !s.stream || data.turn !== room.turn) return;
  check(Number.isSafeInteger(data.seq) && data.seq > 0 && [-1,0,1].includes(data.dx) &&
    [-1,0,1].includes(data.dy) && typeof data.drop === 'boolean', 400, '按键数据无效。');
  if (data.seq <= s.seq) return;
  s.seq = data.seq;
  s.dx = data.dx; s.dy = data.dy;
  if (data.drop) s.drops = Math.min(3, s.drops + 1);
  s.lastInput = Date.now();
}
function action(room, seat, command, data) {
  if (command === 'input') { input(room, seat, data); return; }
  if (command === 'leave') {
    if (seat === 0) closeRoom(room, 'host-left'); else removeGuest(room);
    return;
  }
  if (['configure','start','lobby'].includes(command)) check(seat === 0,403,'请由房主操作。');
  switch (command) {
  case 'configure': {
    check(room.phase === 'lobby', 409, '请先返回房间大厅。');
    const next = {mode:data.mode ?? room.mode, map:data.map ?? room.map};
    validateOptions(next); room.mode = next.mode; room.map = next.map;
    break;
  }
  case 'start':
    check(['lobby','ended'].includes(room.phase), 409, '对局正在进行。');
    check(bothConnected(room), 409, '请等待两名玩家上线。');
    room.round++;
    room.sounds = [];
    room.game = createGame({
      mode:room.mode, map:room.map, sound(name, detail) {
        room.sounds.push({id:++room.soundId,name,detail:detail ?? null});
        if (room.sounds.length > 16) room.sounds.shift();
      },
    });
    changePhase(room, 'playing');
    break;
  case 'lobby':
    check(['ended','paused','lobby'].includes(room.phase), 409, '请先暂停游戏。');
    room.game = null; room.sounds = []; changePhase(room,'lobby');
    break;
  case 'pause':
    if (room.phase === 'paused') return;
    check(room.phase === 'playing', 409, '当前没有进行中的对局。');
    changePhase(room, 'paused', 'manual');
    break;
  case 'resume':
    if (room.phase === 'playing') return;
    check(room.phase === 'paused' && bothConnected(room), 409, '两名玩家都在线时才能继续。');
    changePhase(room, 'playing');
    break;
  default: throw new HttpError(404,'没有这个操作。');
  }
  broadcast(room);
}

function tick() {
  const now = Date.now(), mono = performance.now();
  for (const room of rooms.values()) {
    const owner = room.seats[0], guest = room.seats[1];
    if ((owner.offlineSince && now-owner.offlineSince > graceMs) ||
      now-room.activeAt > 45*60_000 || now-room.createdAt > 4*60*60_000) {
      closeRoom(room, 'expired'); continue;
    }
    if (guest?.offlineSince && now-guest.offlineSince > graceMs) removeGuest(room);
    for (const s of room.seats) {
      if (s?.blockedSince && now - s.blockedSince > 10_000) s.stream?.destroy();
    }
    if (room.phase !== 'playing') {
      if (now - room.idleBroadcastAt >= 5000) { broadcast(room); room.idleBroadcastAt = now; }
      continue;
    }
    const inputs = room.seats.map(s => {
      if (now-s.lastInput > 750) clearInput(s);
      const move = {dx:s.dx, dy:s.dy, drop:s.drops>0};
      if (move.drop) s.drops--;
      return move;
    });
    const countingDown = room.game.countdown > 0;
    room.game.update(Math.min(.15, (mono-room.tickAt)/1000), inputs);
    // An input sent before GO may arrive afterward. Roll the input generation
    // so only commands from clients that have seen an active frame can apply.
    if (countingDown && !room.game.countdown) room.turn++;
    room.tickAt = mono;
    if (room.game.result) changePhase(room,'ended');
    broadcast(room);
  }
}

function lanOrigin() {
  const interfaces = Object.entries(os.networkInterfaces()).flatMap(([name,entries]) =>
    (entries || []).filter(i => i.family === 'IPv4' && !i.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))
      .map(i=>({name,ip:i.address})));
  function rank(n) { return /^(wl|wlan|wifi|en|eth)/i.test(n) ? 2 : /docker|br-|tailscale|veth|tun|virbr/i.test(n) ? 0 : 1; }
  interfaces.sort((a,b)=>rank(b.name)-rank(a.name));
  return interfaces[0] ? 'http://' + interfaces[0].ip + ':' + server.address().port : null;
}
function json(res, status, value) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
async function body(req) {
  check((req.headers['content-type'] || '').split(';')[0].trim() === 'application/json', 415, '请使用 JSON 数据。');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= 4096, 413, '发送的数据过大。');
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch { /* Respond with the same message for malformed or non-object JSON. */ }
  throw new HttpError(400, '数据格式无效。');
}
function seatReply(req, room, seat) {
  const local = ['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(
    new URL('http://' + req.headers.host).hostname);
  const localPeer = ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  return {code:room.code, seat, token:room.seats[seat].token,
    lanOrigin:local && localPeer && req.headers['x-lan-invite']==='1' ? lanOrigin() : null, publicOrigin, state:publicState(room)};
}
function authorize(req,room) {
  const header = req.headers.authorization || '';
  const seat = room.seats.findIndex(s => s && header === 'Bearer ' + s.token);
  check(seat !== -1, 401, '座位已失效，请重新加入。');
  return seat;
}
function roomQuota(req) {
  const ip = req.socket.remoteAddress, now = Date.now();
  let quota = quotas.get(ip);
  if (!quota || now >= quota.until) {
    check(quotas.size < 4096 || quota,429,'服务器繁忙，请稍后再试。');
    quota = {count:0,until:now+60_000};
    quotas.set(ip,quota);
  }
  check(++quota.count <= 35,429,'操作过快，请稍后再试。');
}
async function route(req, res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','same-origin');
  const url = new URL(req.url, 'http://local');
  const pathname = decodeURIComponent(url.pathname);
  if (!pathname.startsWith('/api/')) {
    check(req.method==='GET' || req.method==='HEAD', 405,'请求方式无效。');
    const file = pathname==='/' ? 'index.html' : pathname.slice(1);
    check(files.has(file), 404, '文件不存在。');
    const data = await fs.readFile(path.join(__dirname,file));
    const ext = path.extname(file);
    const mime = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css'}[ext];
    res.writeHead(200,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-cache','Content-Length':data.length});
    res.end(req.method==='HEAD' ? undefined : data);
    return;
  }
  // Browser POSTs are same-origin only. Authentication uses per-seat bearer
  // credentials; the publicly shareable room code never grants host controls.
  check(!req.headers.origin || new URL(req.headers.origin).host===req.headers.host ||
    (publicOrigin && req.headers.origin === publicOrigin), 403,'只接受本页面的操作。');
  if (pathname === '/api/rooms' && req.method === 'POST') {
    roomQuota(req);
    const data = await body(req);
    const options = {mode:data.mode ?? 'versus', map:data.map ?? 'harbor'};
    validateOptions(options);
    check(rooms.size < 128,503,'房间已满，请稍后再试。');
    const room = newRoom(options.mode, options.map);
    json(res,201,seatReply(req,room,0)); return;
  }
  const match = /^\/api\/rooms\/([A-Z2-9]{6})\/(join|seat|stream|input|configure|start|pause|resume|lobby|leave)$/.exec(pathname);
  check(match,404,'请求地址无效。');
  const [,id,command] = match, room = rooms.get(id);
  if(command==='join')roomQuota(req);
  check(room,404,'房间不存在或已过期。');
  if (command === 'join' && req.method === 'POST') {
    await body(req);
    check(rooms.get(id)===room,404,'房间已关闭。');
    check(!room.seats[1] && room.phase==='lobby',409,'房间已满或对局已开始。');
    room.seats[1] = newSeat(); room.activeAt = Date.now();
    broadcast(room); json(res,201,seatReply(req,room,1)); return;
  }
  const seat = authorize(req,room), actor = room.seats[seat];
  if (command==='stream' && req.method==='GET') {connectStream(req,res,room,actor);return;}
  if (command==='seat' && req.method==='GET') {json(res,200,seatReply(req,room,seat));return;}
  check(req.method==='POST',405,'请求方式无效。');
  renewSeatQuota(actor,Date.now());
  const data = await body(req);
  check(rooms.get(id)===room && room.seats[seat]===actor,409,'房间状态已改变，请重新加入。');
  action(room,seat,command,data); room.activeAt = Date.now();
  json(res,200,{ok:true});
}
const server = http.createServer({requestTimeout:12_000,headersTimeout:10_000}, (req,res)=>{
  route(req,res).catch(error=>{
    if (!res.headersSent && !res.destroyed) json(res,error.status || 400,{error:error.status ? error.message : '请求未能完成。'});
    else if (!res.destroyed) res.end();
  });
});
server.maxConnections = 1024;
server.keepAliveTimeout = 5000;
const ticker = setInterval(tick,50);
const cleaner = setInterval(()=>{const now=Date.now();for(const [ip,v] of quotas)if(now>=v.until)quotas.delete(ip);},60_000);
server.on('close',()=>{clearInterval(ticker); clearInterval(cleaner);});
server.listen(port,host,()=>{
  process.send?.({type:'listening',port:server.address().port});
  console.log('Bubble Arcade: http://localhost:' + server.address().port);
  if(lanOrigin())console.log('LAN: ' + lanOrigin());
});
