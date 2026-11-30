'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const os = require('node:os');
const {networkLanOrigins} = require('./lan-origins.cjs');
const {pipeline} = require('node:stream');
const {createGzip, constants} = require('node:zlib');
const {roomClientResolver} = require('./client-ip.cjs');
const {loadStatic, acceptsGzip} = require('./static.cjs');
const { createGame, mapIds, roomCapacities } = require('./game.js');
const peer = require('./peer.js');
const { publicState, peerEligible, peerReady, writeEvent, sendSignal, broadcast, heartbeat, resumeStream } = require('./room-stream.cjs');
const systemFiles = require('node:fs');
function virtualHost() {
  if (systemFiles.existsSync('/.dockerenv') || systemFiles.existsSync('/run/.containerenv')) return true;
  if (process.platform!=='linux') return false;
  try {
    const model=systemFiles.readFileSync('/sys/class/dmi/id/product_name','utf8');
    return /virtual|kvm|qemu|vmware|hvm|parallels|virtualbox|hyper-v|openstack/i.test(model) ||
      /\bhypervisor\b/.test(systemFiles.readFileSync('/proc/cpuinfo','utf8'));
  } catch {return false;}
}
const onVirtualHost=virtualHost();

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST || '0.0.0.0';
// The app and local launcher run the room on the player's own computer.
const lanHosted = process.env.BUBBLE_LAN_HOST === '1';
const publicOrigin = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : null;
const roomClientIP = roomClientResolver(process.env.TRUSTED_PROXY_IPS);
const maps = new Set(mapIds);
const emotes = new Set(['wave','heart','cheer','gg']);
const serveStatic = loadStatic(__dirname, ['index.html', 'app.js', 'game.js', 'draw.js', 'hero.js', 'style.css',
  'net.js', 'atlas.js', 'world-art.js', 'actors-art.js', 'object-art.js', 'peer.js', 'sync.js', 'music.js']);
const rooms = new Map();
const quotas = new Map();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const graceMs = 90_000;
const firstLinkRetry = 1500;
const minInputFrameMs = 1000 / 60;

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
    epoch: 0, seq: 0, dropTotal:0, dx: 0, dy: 0, drops: 0, lastInput: 0, blockedSince: 0,
    budgetAt: Date.now(), budget: 55,
  };
}
function newRoom(mode, map, botSeats, lanMode) {
  let id;
  do { id = code(); } while (rooms.has(id));
  const room = {
    code: id, mode, map, lanMode, phase: 'lobby', reason: null, round: 0, turn: 0, revision: 0,
    seats: Array(roomCapacities[mode]).fill(null), botSeats: new Set(botSeats),
    link:0, linkRetryAt:0, linkRetryDelay:firstLinkRetry,
    lanHosted, direct:false, botHost:false, frame:0, handoff:null, game:null, sounds: [], soundId: 0,
    createdAt: Date.now(), activeAt: Date.now(), tickAt: performance.now(), idleBroadcastAt: Date.now(),
  };
  room.seats[0] = newSeat();
  rooms.set(id, room);
  return room;
}
function clearInput(s) {
  if (s) { s.dx = 0; s.dy = 0; s.drops = 0; s.lastInput = 0; }
}
function changePhase(room, phase, reason = null) {
  room.phase = phase;
  room.reason = reason;
  room.turn++;
  room.tickAt = performance.now();
  for (const s of room.seats) if (s) {clearInput(s); s.dropTotal=0;}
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
function resetLink(room, retry = false) {
  room.link++;
  room.linkRetryAt=0;
  room.linkRetryDelay=retry ? Math.min(60000,room.linkRetryDelay*2) : firstLinkRetry;
  for (const seat of room.seats) if (seat) {
    seat.ready = false;
    seat.pendingSignal = null;
  }
}
function removeGuest(room, seat) {
  resetLink(room);
  room.direct=false; room.botHost=false; room.handoff=null;
  const s = room.seats[seat];
  room.seats[seat] = null;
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
function allSeatsReady(room) {
  const allowVacancies = room.mode === 'lan' || room.mode === 'teams';
  return room.seats.every((s, i) => s ? !!s.stream : allowVacancies || room.botSeats.has(i));
}
function validateOptions(options) {
  check(typeof options.mode === 'string' && Object.hasOwn(roomCapacities, options.mode) && maps.has(options.map),
    400, '地图或模式无效。');
}
function connectStream(req, res, room, s) {
  renewSeatQuota(s,Date.now());
  const prev = s.stream;
  if (browserSimulated(room)) requestHandoff(room,'paused','disconnect');
  resetLink(room);
  // Repeated player paths and water timers compress across ticks. Flush each
  // event so a small movement still reaches the browser in this same tick.
  const gzip = acceptsGzip(req.headers['accept-encoding']);
  const output = gzip ? createGzip({level:1, windowBits:12, memLevel:4,
    flush:constants.Z_SYNC_FLUSH, highWaterMark:4096}) : res;
  s.stream = output;
  s.compact = req.headers['x-bubble-state'] === 'delta-v1';
  s.sentRevision = -1;
  s.epoch++;
  s.seq = 0; s.dropTotal=0;
  s.offlineSince = 0;
  s.blockedSince = 0;
  clearInput(s);
  if (prev) { writeEvent(prev, 'closed', {why:'replaced'}); prev.end(); }
  if (gzip) {
    res.setHeader('Content-Encoding', 'gzip');
    // A disconnect or stalled-seat timeout must release both streams.
    pipeline(output, res, () => {});
  }
  res.writeHead(200, {
    'Content-Type':'text/event-stream; charset=utf-8', 'Cache-Control':'no-store, no-transform',
    'X-Accel-Buffering':'no', Vary:'Accept-Encoding', Connection:'keep-alive',
  });
  req.socket.setNoDelay(true);
  res.flushHeaders();
  writeEvent(output, 'welcome', {epoch:s.epoch});
  broadcast(room);
  output.on('drain', () => resumeStream(room, s, output));
  res.on('close', () => {
    if (s.stream !== output || !rooms.has(room.code) || !room.seats.includes(s)) return;
    s.stream = null;
    s.offlineSince = Date.now();
    clearInput(s);
    resetLink(room);
    if (browserSimulated(room)) requestHandoff(room,'paused','disconnect');
    else if (room.phase === 'playing') changePhase(room, 'paused', 'disconnect');
    broadcast(room);
  });
}

function input(room, seat, data) {
  const s = room.seats[seat];
  if (browserSimulated(room) || room.phase !== 'playing' || room.game.countdown > 0 || data.epoch !== s.epoch || !s.stream || data.turn !== room.turn) return;
  check(Number.isSafeInteger(data.seq) && data.seq > 0 && [-1,0,1].includes(data.dx) &&
    [-1,0,1].includes(data.dy) && typeof data.drop === 'boolean', 400, '按键数据无效。');
  if (data.dropTotal!==undefined) check(Number.isSafeInteger(data.dropTotal) && data.dropTotal>=0,400,'按键数据无效。');
  if (data.seq <= s.seq) return;
  const changed = s.dx !== data.dx || s.dy !== data.dy ||
    (data.dropTotal !== undefined ? data.dropTotal > s.dropTotal : data.drop);
  s.seq = data.seq;
  s.dx = data.dx; s.dy = data.dy;
  if (data.dropTotal!==undefined) {
    s.drops=Math.min(3,s.drops+Math.max(0,data.dropTotal-s.dropTotal));
    s.dropTotal=Math.max(s.dropTotal,data.dropTotal);
  } else if (data.drop) s.drops = Math.min(3, s.drops + 1);
  s.lastInput = Date.now();
  if (changed) scheduleInputFrame(room);
}

// Give fresh controls the next simulation frame. Inputs from all seats share
// the timer, and held-direction refreshes stay on the ordinary room cadence.
function scheduleInputFrame(room) {
  if (room.inputFrame) return;
  const wait = Math.max(3, Math.ceil(minInputFrameMs - (performance.now() - room.tickAt)));
  const turn = room.turn;
  room.inputFrame = setTimeout(() => {
    room.inputFrame = null;
    if (rooms.get(room.code) === room && room.turn === turn && room.phase === 'playing' && !browserSimulated(room)) {
      advanceRoom(room, Date.now(), performance.now());
    }
  }, wait);
}
// Freeze direct producers before releasing the server simulation. Both seats
// retain a short journal so that a departing host can be recovered by its peer.
function requestHandoff(room, phase = 'playing', reason = null) {
  if (!browserSimulated(room)) return;
  if (room.handoff) {
    if (phase === 'paused') Object.assign(room.handoff,{phase,reason});
    return;
  }
  room.handoff={phase,reason,until:Date.now()+1800};
  for (const seat of room.seats) {
    if (seat?.stream) writeEvent(seat.stream,'handoff',{round:room.round});
  }
}
function finishHandoff(room) {
  const {phase,reason} = room.handoff;
  room.direct=false; room.botHost=false; room.handoff=null;
  if (phase==='playing' && !room.game.result) {
    resetLink(room);
    // Give server play time to settle after a failed or congested direct link.
    room.nextDirectAt=Date.now()+12000;
  }
  changePhase(room,room.game.result ? 'ended' : phase,room.game.result ? null : reason);
  broadcast(room);
}
function checkpoint(room, seat, data) {
  if (!browserSimulated(room) || room.round!==data.round || room.turn!==data.turn) return;
  check(seat===0 || room.handoff,403,'请由房主同步进度。');
  const {first,frames} = data;
  check(Number.isSafeInteger(first) && first >= 0 && first <= room.frame &&
    Array.isArray(frames) && frames.length <= peer.historySize &&
    frames.every(f=>Number.isInteger(f) && f>=0 && f<324),400,'同步进度无效。');
  // Bound CPU/time advances even if a seat sends forged batches.
  check(first+frames.length <= (performance.now()-room.directAt)*peer.hz/1000 + 6,400,'同步时间无效。');
  for (let i=room.frame-first; i<frames.length && !room.game.result; i++) {
    peer.advance(room.game,frames[i]);
    room.frame++;
  }
  room.lastCheckpoint=Date.now();
  if (room.game.result) {
    room.handoff={phase:'ended'}; finishHandoff(room);
  } else if (room.handoff && seat===0 && data.final && room.seats[0].epoch===room.directHostEpoch) {
    // Only the original host stream can confirm its journal is complete.
    // A replacement tab may have seen an older snapshot than the guest.
    finishHandoff(room);
  }
}
function peerCommand(room,seat,command,data) {
  const actor=room.seats[seat];
  if (command==='emote') {
    check(emotes.has(data.id),400,'表情无效。');
    check(!actor.lastEmote || Date.now()-actor.lastEmote>=1200,429,'稍等片刻再发表情。');
    actor.lastEmote=Date.now();
    for (const s of room.seats) if (s?.stream) writeEvent(s.stream,'emote',{id:data.id,seat});
    return;
  }
  if (command==='checkpoint') return checkpoint(room,seat,data);
  if (command==='fallback') {
    if (browserSimulated(room) && room.round===data.round && room.turn===data.turn) requestHandoff(room);
    return;
  }
  if (seat>1 || !peerEligible(room)) return;
  const other=room.seats[1-seat];
  if (data.link===room.link && actor.stream && other?.stream) {
    if (command==='ready') {
      // A failed channel cannot be revived by a late ready from the same
      // generation. Both clients wait for the server to issue the next one.
      if (room.linkRetryAt) return;
      if (data.retry===true && data.ready===false && data.rules===peer.rulesVersion) {
        actor.ready=false;
        room.linkRetryAt=Date.now()+room.linkRetryDelay;
        if (room.direct) requestHandoff(room);
        broadcast(room);
        return;
      }
      const ready = data.ready === true && data.rules === peer.rulesVersion;
      if (actor.ready !== ready) {
        actor.ready=ready;
        if (peerReady(room)) room.linkRetryDelay=firstLinkRetry;
        broadcast(room);
      }
    }
    else {
      const desc=data.description;
      check(desc?.type===(seat===0?'offer':'answer') && typeof desc.sdp==='string' &&
        desc.sdp.length<=16000 && !/^a=candidate:.* typ (?!host(?: |\r?$))/m.test(desc.sdp),
        400,'直连协商数据无效。');
      sendSignal(other,{link:room.link,description:{type:desc.type,sdp:desc.sdp}});
    }
  }
}
function browserSimulated(room) {
  return room.direct || room.botHost;
}
function chooseTransport(room, botReplay) {
  room.frame=0;
  room.handoff=null;
  room.direct=peerReady(room);
  // Solo-host replay only encodes the host's input. Vacancies and bots
  // cannot contribute any other human input to this round.
  room.botHost=botReplay===peer.rulesVersion && ['lan','three','four','teams'].includes(room.mode) &&
    !room.seats.slice(1).some(Boolean);
  room.directHostEpoch=room.seats[0].epoch;
  room.directAt=performance.now();
  room.lastCheckpoint=Date.now();
}
function action(room, seat, command, data) {
  if (['signal','ready','checkpoint','fallback','emote'].includes(command)) return peerCommand(room,seat,command,data);
  if (command==='ping') return;
  if (command === 'input') { input(room, seat, data); return; }
  if (command === 'leave') {
    if (seat === 0) closeRoom(room, 'host-left'); else removeGuest(room, seat);
    return;
  }
  if (['configure','start','lobby'].includes(command)) check(seat === 0,403,'请由房主操作。');
  switch (command) {
  case 'configure': {
    check(room.phase === 'lobby', 409, '请先返回房间大厅。');
    const next = {mode:data.mode ?? room.mode, map:data.map ?? room.map};
    validateOptions(next);
    check(room.lanMode ? ['lan','teams'].includes(next.mode) : next.mode !== 'lan',
      400, '请选择当前大厅支持的玩法。');
    const capacity = roomCapacities[next.mode];
    const editsBot = Object.hasOwn(data,'botSeat') || Object.hasOwn(data,'bot');
    if (editsBot) {
      check(Number.isInteger(data.botSeat) && data.botSeat>0 && data.botSeat<capacity &&
        typeof data.bot==='boolean', 400, '请选择有效的机器人席位。');
      check(!room.seats[data.botSeat], 409, '这个席位已由真人玩家占用。');
    }
    if (capacity !== room.seats.length) {
      check(!room.seats.slice(capacity).some(Boolean), 409, '目标房型容不下已入座的玩家。');
      room.seats = Array.from({length:capacity}, (_,i) => room.seats[i] ?? null);
      for (const i of room.botSeats) if (i>=capacity) room.botSeats.delete(i);
    }
    if (room.mode!==next.mode) resetLink(room);
    if (editsBot) {
      if (data.bot) room.botSeats.add(data.botSeat);
      else room.botSeats.delete(data.botSeat);
    }
    room.mode = next.mode; room.map = next.map;
    break;
  }
  case 'start':
    check(['lobby','ended'].includes(room.phase), 409, '对局正在进行。');
    check(allSeatsReady(room), 409, '请确认已入座的真人均已上线，且对战人数符合当前房型。');
    room.round++; room.nextDirectAt=0;
    room.sounds = [];
    chooseTransport(room,data.botReplay);
    room.game = createGame({seed:crypto.randomInt(1,0xffffffff),
      mode:room.mode, map:room.map, seats:room.seats.flatMap((s, i) => s ? [i] : []),
      botSeats:[...room.botSeats], sound(name, detail) {
        room.sounds.push({id:++room.soundId,name,detail:detail ?? null});
        if (room.sounds.length > 16) room.sounds.shift();
      },
    });
    changePhase(room, 'playing');
    break;
  case 'lobby':
    check(['ended','paused','lobby'].includes(room.phase), 409, '请先暂停游戏。');
    resetLink(room); room.game = null; room.sounds = []; changePhase(room,'lobby');
    break;
  case 'pause':
    if (room.phase === 'paused') return;
    check(room.phase === 'playing', 409, '当前没有进行中的对局。');
    if (browserSimulated(room)) {requestHandoff(room,'paused','manual'); return;}
    changePhase(room, 'paused', 'manual');
    break;
  case 'resume':
    if (room.phase === 'playing') return;
    check(room.phase === 'paused' && allSeatsReady(room), 409, '所有真人玩家都在线时才能继续。');
    chooseTransport(room,data.botReplay);
    changePhase(room, 'playing');
    break;
  default: throw new HttpError(404,'没有这个操作。');
  }
  broadcast(room);
}

function advanceRoom(room, now, mono) {
  clearTimeout(room.inputFrame);
  room.inputFrame = null;
  const inputs = room.seats.map(s => {
    if (!s) return {};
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
  // ICE can finish after Start. Consume queued inputs on the server first,
  // then give the browser an exact simulation boundary and a new input turn.
  else if (peerReady(room) && now>=(room.nextDirectAt || 0)) {
    chooseTransport(room);
    changePhase(room,'playing');
  }
  broadcast(room);
}

function tick() {
  const now = Date.now(), mono = performance.now();
  for (const room of rooms.values()) {
    const owner = room.seats[0];
    if ((owner.offlineSince && now-owner.offlineSince > graceMs) ||
      now-room.activeAt > 45*60_000 || now-room.createdAt > 4*60*60_000) {
      closeRoom(room, 'expired'); continue;
    }
    for (let seat=1; seat<room.seats.length; seat++) {
      const guest = room.seats[seat];
      if (guest?.offlineSince && now-guest.offlineSince > graceMs) removeGuest(room, seat);
    }
    for (const s of room.seats) {
      if (s?.blockedSince && now - s.blockedSince > 10_000) s.stream?.destroy();
    }
    if (browserSimulated(room)) {
      if (room.handoff && now>=room.handoff.until) finishHandoff(room);
      else if (now-room.lastCheckpoint>2800 || mono-room.directAt-room.frame*1000/peer.hz>3200) requestHandoff(room);
      heartbeat(room, now);
      continue;
    }
    // Renew only the handshake. Server gameplay keeps its input turn, clock
    // and pending actions until both clients confirm the replacement channel.
    if (room.linkRetryAt && now>=room.linkRetryAt) {
      resetLink(room,true);
      if (room.phase!=='playing') broadcast(room);
    }
    if (room.phase !== 'playing') {
      heartbeat(room, now);
      continue;
    }
    if (mono - room.tickAt >= minInputFrameMs) advanceRoom(room, now, mono);
  }
}

function lanOrigins() {
  // Container interfaces and loopback port forwards do not describe a
  // shareable address on the user's Wi-Fi. Support an explicit LAN origin.
  if (process.env.LAN_URL) return [new URL(process.env.LAN_URL).origin];
  if (onVirtualHost || !server.listening) return [];
  const {port, address:boundAddress} = server.address();
  const wifiInterfaces=(process.env.BUBBLE_WIFI_INTERFACES || '').split(',');
  return networkLanOrigins(os.networkInterfaces(), port, process.platform, wifiInterfaces, {
    primaryAddress:process.env.BUBBLE_PRIMARY_IPV4, boundAddress,
  });
}
function json(res, status, value) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
async function body(req, limit=4096) {
  check((req.headers['content-type'] || '').split(';')[0].trim() === 'application/json', 415, '请使用 JSON 数据。');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= limit, 413, '发送的数据过大。');
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch { /* Respond with the same message for malformed or non-object JSON. */ }
  throw new HttpError(400, '数据格式无效。');
}
function inviteOrigins(req) {
  const local = ['localhost','127.0.0.1','[::1]','0.0.0.0'].includes(
    new URL('http://' + req.headers.host).hostname);
  const localPeer = ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const proxied=req.headers.forwarded || req.headers.via || Object.keys(req.headers).some(name=>name.startsWith('x-forwarded-'));
  const origins = local && localPeer && !proxied && req.headers['x-lan-invite']==='1' ? lanOrigins() : [];
  return {lanOrigin:origins[0] || null, lanOrigins:origins, publicOrigin};
}
function seatReply(req, room, seat) {
  return {code:room.code, seat, token:room.seats[seat].token, ...inviteOrigins(req), state:publicState(room)};
}
function authorize(req,room) {
  const header = req.headers.authorization || '';
  const seat = room.seats.findIndex(s => s && header === 'Bearer ' + s.token);
  check(seat !== -1, 401, '座位已失效，请重新加入。');
  return seat;
}
function roomQuota(req) {
  const ip = roomClientIP(req), now = Date.now();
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
    if (pathname === '/lan-check') {
      // One HTTP response is enough to distinguish an unreachable host from
      // a game asset or room error. Opening this page does not take a seat.
      const code = url.searchParams.get('room') || '';
      const hasCode = /^[A-Z2-9]{6}$/.test(code);
      const destination = hasCode ? '/?room=' + code : '/';
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'});
      res.end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>连接测试 · 泡泡大作战</title><style>body{max-width:27rem;margin:14vh auto;padding:0 1.25rem;background:#fffaf0;color:#303448;font:1rem/1.6 system-ui,sans-serif}h1{font-size:1.5rem}a{color:#355947}</style>
<h1>已连到游戏服务器</h1><p>这台设备可以访问邀请地址。现在可以载入游戏。</p><a href="${destination}">${hasCode ? '进入房间 ' + code : '打开大厅'}</a></html>`);
      return;
    }
    const file = pathname==='/' ? 'index.html' : pathname.slice(1);
    check(await serveStatic(req, res, file, url.searchParams.get('v')), 404, '文件不存在。');
    return;
  }
  // Browser POSTs are same-origin only. Authentication uses per-seat bearer
  // credentials; the publicly shareable room code never grants host controls.
  check(!req.headers.origin || new URL(req.headers.origin).host===req.headers.host ||
    (publicOrigin && req.headers.origin === publicOrigin), 403,'只接受本页面的操作。');
  if (pathname === '/api/rooms' && req.method === 'POST') {
    roomQuota(req);
    const data = await body(req);
    const options = {mode:data.mode ?? 'versus', map:data.map ?? 'sakura'};
    validateOptions(options);
    check(rooms.size < 128,503,'房间已满，请稍后再试。');
    const botSeats = data.botSeats ?? [];
    check(Array.isArray(botSeats) && botSeats.length < roomCapacities[options.mode] &&
      botSeats.every(i => Number.isInteger(i) && i > 0 && i < roomCapacities[options.mode]) &&
      new Set(botSeats).size === botSeats.length, 400, '请选择有效的机器人席位。');
    const lanMode = options.mode === 'lan' || (options.mode === 'teams' && data.lanMode === true);
    const room = newRoom(options.mode, options.map, botSeats, lanMode);
    json(res,201,seatReply(req,room,0)); return;
  }
  const match = /^\/api\/rooms\/([A-Z2-9]{6})\/(join|seat|invite|stream|input|configure|start|pause|resume|lobby|leave|signal|ready|checkpoint|fallback|emote|ping)$/.exec(pathname);
  check(match,404,'请求地址无效。');
  const [,id,command] = match, room = rooms.get(id);
  if(command==='join')roomQuota(req);
  check(room,404,'房间不存在或已过期。');
  if (command === 'join' && req.method === 'POST') {
    await body(req);
    check(rooms.get(id)===room,404,'房间已关闭。');
    let seat = room.seats.findIndex((s, i) => !s && !room.botSeats.has(i));
    if (seat<0) seat = room.seats.indexOf(null);
    check(seat > 0 && room.phase==='lobby',409,'房间已满或对局已开始。');
    room.botSeats.delete(seat);
    room.seats[seat] = newSeat(); room.activeAt = Date.now();
    resetLink(room);
    broadcast(room); json(res,201,seatReply(req,room,seat)); return;
  }
  const seat = authorize(req,room), actor = room.seats[seat];
  if (command==='invite' && req.method==='GET') {json(res,200,inviteOrigins(req));return;}
  if (command==='stream' && req.method==='GET') {connectStream(req,res,room,actor);return;}
  if (command==='seat' && req.method==='GET') {json(res,200,seatReply(req,room,seat));return;}
  check(req.method==='POST',405,'请求方式无效。');
  renewSeatQuota(actor,Date.now());
  const data = await body(req,command==='signal' ? 20000 : 4096);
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
const ticker = setInterval(tick,lanHosted ? Math.round(1000/peer.hz) : 50);
const cleaner = setInterval(()=>{const now=Date.now();for(const [ip,v] of quotas)if(now>=v.until)quotas.delete(ip);},60_000);
server.on('close',()=>{clearInterval(ticker); clearInterval(cleaner);});
if (require.main===module) {
  server.listen(port,host,()=>{
    process.send?.({type:'listening',port:server.address().port});
    console.log('Bubble Arcade: http://localhost:' + server.address().port);
    for (const origin of lanOrigins()) console.log('LAN: ' + origin);
  });
}
module.exports = {server,lanOrigins};
