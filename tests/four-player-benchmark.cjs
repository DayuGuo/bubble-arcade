'use strict';

// Optional end-to-end benchmark. Install Playwright and its Chromium browser,
// then run node tests/four-player-benchmark.cjs. PLAYWRIGHT_MODULE can point to
// an existing installation. SCREENSHOT may name a PNG file for the live HUD.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { fork } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(process.env.BUBBLE_BENCH_ROOT || path.join(__dirname, '..'));
const waves = 16;
const seats = [0, 1, 2, 3];
const all = (pages, task) => Promise.all(pages.map(task));
const directions = [[1, 0, 'ArrowRight'], [-1, 0, 'ArrowLeft'], [0, 1, 'ArrowDown'], [0, -1, 'ArrowUp']];

// Delay each incoming API request once, then delay each outgoing SSE chunk or
// command reply independently. Rate and connection count remain unrestricted.
async function delayedProxy(port, ms) {
  const server = http.createServer((req, res) => {
    const delay = req.url.startsWith('/api/') ? ms : 0;
    let upstream;
    const pending = new Set();
    const later = fn => {
      const timer = setTimeout(() => { pending.delete(timer); fn(); }, delay);
      pending.add(timer);
    };
    later(() => {
      upstream = http.request({ hostname: '127.0.0.1', port, method: req.method,
        path: req.url, headers: req.headers }, reply => {
        later(() => { res.writeHead(reply.statusCode, reply.headers); res.flushHeaders(); });
        reply.on('data', chunk => later(() => res.write(chunk)));
        reply.on('end', () => later(() => res.end()));
        reply.on('error', () => res.destroy());
      });
      upstream.on('error', () => res.destroy());
      req.pipe(upstream);
    });
    res.on('close', () => { pending.forEach(clearTimeout); upstream?.destroy(); });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function openRoom(browser, base) {
  const pages = await all(seats, async () => {
    const page = await browser.newPage({ viewport: { width: 1366, height: 960 } });
    page.setDefaultTimeout(12000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.goto(base);
    return page;
  });
  const host=pages[0], lan=host.getByRole('button',{name:'局域网模式',exact:true});
  if (process.env.BUBBLE_LAN_HOST==='1' && await lan.count()) {
    await lan.click();
    await host.locator('#lan-host-local').click();
  } else {
    await host.locator('#settings-open').click();
    await host.locator('label:has([name="room-mode"][value="four"])').click();
    await host.locator('#start').click();
  }
  await pages[0].waitForFunction(() => BubbleNet.session?.code);
  const code = await pages[0].evaluate(() => BubbleNet.session.code);
  // Assign seats in order. Loading HTML can finish before the app posts join.
  for (const [index,guest] of pages.slice(1).entries()) {
    await guest.goto(base + '/?room=' + code);
    await guest.waitForFunction(seat => BubbleNet.session?.seat === seat, index+1);
  }
  await ready(pages);
  await pages[0].locator('#start').click();
  await all(pages, page => page.waitForFunction(() => {
    const room = BubbleNet.state;
    return room?.phase === 'playing' && !room.game.countdown && !room.direct &&
      room.game.players.length === 4 && room.game.players.every(p => !p.bot) &&
      !document.hidden && document.hasFocus() && !document.querySelector('dialog[open]');
  }));
  return pages;
}

async function ready(pages) {
  await all(pages, (page, seat) => page.waitForFunction(seat => {
    const room = BubbleNet.state;
    return BubbleNet.status === 'connected' && BubbleNet.session.seat === seat &&
      ['four','lan'].includes(room?.mode) && room.players.length === 4 && room.players.every(p => p.connected);
  }, seat));
}

function quantiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const q = n => Math.round(sorted[Math.ceil(sorted.length * n) - 1] * 10) / 10;
  return { n: sorted.length, p50Ms: q(.5), p95Ms: q(.95) };
}

async function movementLatency(pages) {
  const samples = [];
  await all(pages, page => page.evaluate(() => {
    const now = () => performance.timeOrigin + performance.now();
    window.addEventListener('keydown', e => {
      if (window.probe && e.code === probe.key && !e.repeat) probe.sent = now();
    }, true);
    function observe(players, kind) {
      const p = window.probe;
      if (!p) return;
      const time = now();
      for (const player of players) {
        if (!p[kind][player.id] && (player.x - p.x[player.id]) * p.sign[player.id] > .02) {
          p[kind][player.id] = time;
        }
      }
    }
    BubbleNet.on('state', room => {
      if (room.game) observe(room.game.players, 'state');
    });
    const draw = BubbleArt.drawBoard;
    BubbleArt.drawBoard = (canvas, visible, options) => {
      draw(canvas, visible, options);
      window.drawnX = visible.players.map(p => p.x);
      observe(visible.players, 'canvas');
    };
  }));
  for (let wave = 0; wave < waves; wave++) {
    // Wait for release to reach the authority AND interpolation to finish before
    // arming the next direction. Old rendered positions must not trip its probe.
    await all(pages, page => page.waitForFunction(() => BubbleNet.state.game.players.every(p =>
      !p.moving && Math.abs(p.x - window.drawnX?.[p.id]) < .001)));
    // Sample different positions within both 20 and 30 Hz server cycles. A
    // key sent right after every stop snapshot otherwise biases the baseline.
    await new Promise(resolve => setTimeout(resolve, (wave * 17 + 5) % 53));
    const signs = await pages[0].evaluate(() => BubbleNet.state.game.players.map(p =>
      p.x < (p.id < 2 ? 2.5 : BubbleNet.state.game.width - 2.5) ? 1 : -1));
    const keys = signs.map(n => n > 0 ? 'ArrowRight' : 'ArrowLeft');
    await all(pages, (page, seat) => page.evaluate(({ signs, key }) => {
      window.probe = { x: BubbleNet.state.game.players.map(p => p.x), sign: signs, key, state: {}, canvas: {} };
    }, { signs, key: keys[seat] }));
    await all(pages, (page, seat) => page.keyboard.down(keys[seat]));
    await all(pages, page => page.waitForFunction(() => Object.keys(probe.canvas).length === 4));
    await all(pages, (page, seat) => page.keyboard.up(keys[seat]));
    const times = await all(pages, page => page.evaluate(() => window.probe));
    for (const from of seats) for (const to of seats.filter(n => n !== from)) {
      const state = times[to].state[from] - times[from].sent;
      const canvas = times[to].canvas[from] - times[from].sent;
      assert.ok(Number.isFinite(state) && state >= 0 && canvas >= state, 'Invalid observation order');
      samples.push({ key: 'P' + (from + 1) + '→P' + (to + 1), state, canvas });
    }
    await all(pages, page => page.waitForFunction(() => BubbleNet.state.game.players.every(p => !p.moving)));
  }
  const summary = kind => {
    const pairs = {};
    for (const sample of samples) (pairs[sample.key] ||= []).push(sample[kind]);
    return { combined: quantiles(samples.map(s => s[kind])),
      pairs: Object.fromEntries(Object.entries(pairs).map(([key, values]) => [key, quantiles(values)])) };
  };
  return { state: summary('state'), canvas: summary('canvas'),
    lastHttpRttMs: await all(pages, page => page.evaluate(() => BubbleNet.transport.rttMs)) };
}

// Breadth-first navigation over the actual arena. Send ordinary keyboard events
// and observe the browser's authoritative position, including at every turn.
function route(tiles, start, target) {
  const queue = [{ x: start[0], y: start[1], steps: [] }], seen = new Set([start.join()]);
  for (const { x, y, steps } of queue) {
    if (x === target[0] && y === target[1]) return steps;
    for (const [dx, dy, key] of directions) {
      const nx = x + dx, ny = y + dy, cell = [nx, ny].join();
      if (tiles[ny]?.[nx] !== '.' || seen.has(cell)) continue;
      seen.add(cell);
      queue.push({ x: nx, y: ny, steps: [...steps, { x: nx, y: ny, dx, dy, key }] });
    }
  }
  throw Error('No walkable path to ' + target);
}

async function walk(page, target) {
  const { tiles, start } = await page.evaluate(() => {
    const game = BubbleNet.state.game, p = game.players[BubbleNet.session.seat];
    return { tiles: game.tiles, start: [Math.floor(p.x), Math.floor(p.y)] };
  });
  const steps = route(tiles, start, target);
  for (const [i, step] of steps.entries()) {
    if (steps[i + 1]?.key === step.key) continue;
    await page.keyboard.down(step.key);
    try {
      await page.waitForFunction(({ x, y, dx, dy }) => {
        const p = BubbleNet.state.game.players[BubbleNet.session.seat];
        return (dx ? (p.x - x - .5) * dx : (p.y - y - .5) * dy) >= -.27;
      }, step, { timeout: 5500 });
    } catch (cause) {
      const pos = await page.evaluate(() => {
        const p = BubbleNet.state.game.players[BubbleNet.session.seat];
        return { seat: p.id, x: p.x, y: p.y };
      });
      throw Error('Walk failed ' + JSON.stringify({ pos, step, target }), { cause });
    } finally { await page.keyboard.up(step.key); }
    await page.waitForFunction(() => !BubbleNet.state.game.players[BubbleNet.session.seat].moving);
  }
}

// Independently read the replicated game and the visible inventory elements.
async function inventories(pages) {
  const views = await all(pages, page => page.evaluate(() => {
    const room = BubbleNet.state;
    const rows = [...document.querySelectorAll('#field-inventory .pickup-row')];
    return { game: room.game.players.map(p => p.pickups), totals: room.game.players.map(p => p.items),
      floor: room.game.items, hud: rows.sort((a, b) => a.dataset.seat - b.dataset.seat)
        .map(row => Object.fromEntries([...row.querySelectorAll('[data-item]')].map(slot =>
          [slot.dataset.item, Number(slot.querySelector('b').textContent)]))) };
  }));
  for (const view of views) {
    assert.deepEqual(view.hud, view.game, 'HUD disagrees with replicated counts');
    assert.deepEqual(view.totals, view.game.map(counts => Object.values(counts).reduce((a, b) => a + b, 0)));
    assert.deepEqual(view, views[0], 'Players disagree about item counts or remaining floor items');
  }
  return views[0];
}

async function pickups(pages, screenshot) {
  const before = await inventories(pages);
  await all(pages, page => page.evaluate(() => {
    const key = item => item.x + ',' + item.y;
    const remaining = new Set(BubbleNet.state.game.items.map(key));
    window.pickupTimes = {};
    BubbleNet.on('state', room => {
      if (!room.game || !remaining.size) return;
      const floor = new Set(room.game.items.map(key));
      const now = performance.timeOrigin + performance.now();
      for (const tile of remaining) {
        if (floor.has(tile)) continue;
        window.pickupTimes[tile] = now;
        remaining.delete(tile);
      }
    });
  }));
  const approach = [[3, 2], [3, 8], [9, 2], [9, 8]];
  await all(pages, (page, seat) => walk(page, approach[seat]));
  await Promise.all([walk(pages[0], [5, 5]), walk(pages[2], [7, 5])]);
  await Promise.all([walk(pages[0], [6, 5]), walk(pages[2], [6, 5])]);
  await walk(pages[3], [6, 7]);
  await all(pages, page => page.waitForFunction(() => BubbleNet.state.game.items.length === 0));
  const after = await inventories(pages);
  for (const type of Object.keys(after.game[0])) {
    const expected = before.floor.filter(item => item.type === type).length;
    assert.ok(expected > 0);
    assert.equal(after.game.reduce((n, counts) => n + counts[type], 0), expected, type);
  }
  assert.deepEqual(after.game.map(p => p.capacity), [1, 0, 1, 0]);
  assert.deepEqual(after.game.map(p => p.speed), [0, 1, 0, 1]);
  assert.deepEqual(after.game.map(p => p.power), [1, 0, 1, 0]);
  assert.equal(after.game[0].needle + after.game[2].needle, 1, 'Single contested needle');
  const times = await all(pages, page => page.evaluate(() => window.pickupTimes));
  const spreads = before.floor.map(item => {
    const seen = times.map(view => view[[item.x, item.y].join()]);
    assert.ok(seen.every(Number.isFinite), 'Each browser must observe every pickup');
    return Math.max(...seen) - Math.min(...seen);
  });
  if (screenshot) {
    await Promise.all([walk(pages[0], [3, 5]), walk(pages[2], [9, 5])]);
    await pages[0].locator('#arena').scrollIntoViewIfNeeded();
    await pages[0].screenshot({ path: screenshot });
  }
  await Promise.all(pages.slice(2).map(page => page.reload()));
  await ready(pages);
  await all(pages, page => page.waitForFunction(() => BubbleNet.state?.game?.items.length === 0));
  assert.deepEqual(await inventories(pages), after, 'Seat or inventory changed across reload');
  if (await pages[0].evaluate(() => BubbleNet.state.phase === 'paused')) {
    await pages[0].evaluate(() => BubbleNet.resume());
  }
  await all(pages, page => page.waitForFunction(() => BubbleNet.state.phase === 'playing'));
  return { perSeat: after.game, total: after.totals, contestedNeedleWinner: after.game[0].needle ? 'P1' : 'P3',
    reconnectSeats: ['P3', 'P4'], pickupArrivalSpread: quantiles(spreads) };
}

async function run() {
  const server = fork(path.join(root, 'server.cjs'), [], { cwd: root,
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  let proxy, browser;
  try {
    const [{ port }] = await Promise.race([once(server, 'message'), once(server, 'exit').then(([code]) => {
      throw Error('Server exited before listening (' + code + ')');
    })]);
    browser = await chromium.launch({ args: ['--disable-background-timer-throttling',
      '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
    for (const link of ['loopback', 'delayed']) {
      if (link === 'delayed') proxy = await delayedProxy(port, 40);
      const base = 'http://127.0.0.1:' + (proxy?.address().port || port);
      const pages = await openRoom(browser, base);
      const latency = await movementLatency(pages);
      const sync = await pickups(pages, link === 'loopback' && process.env.SCREENSHOT);
      console.log(JSON.stringify({ link, lanHosted:process.env.BUBBLE_LAN_HOST==='1',
        delayEachWayMs: proxy ? 40 : 0, chromium: browser.version(), latency, sync }));
      await all(pages, p => p.context().close());
    }
  } finally {
    await browser?.close();
    proxy?.close(); proxy?.closeAllConnections();
    server.kill();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
