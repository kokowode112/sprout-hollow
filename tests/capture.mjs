// Sprout Hollow — headless screenshot + play-test driver (Node 22, no npm deps).
// Launches the Playwright-bundled Chromium over CDP, serves game/ with serve.ts,
// captures the four staged screenshots as JPEGs, then plays the real game with
// dispatched pointer/keyboard events and asserts the loop works end to end.
//
//   node tests/capture.mjs [port]
// Screenshots land in screenshots/ (each re-tried at lower quality until <= 256 KiB).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.argv[2] ?? 8080);
const DEBUG_PORT = 9223;
const CHROME =
  process.env.CHROME_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;

const SHOTS = [
  { name: '1-start.jpg', query: '?shot=start&seed=1' },
  { name: '2-play.jpg', query: '?shot=play&seed=1' },
  { name: '3-harvest.jpg', query: '?shot=harvest&seed=1' },
  { name: '4-end.jpg', query: '?shot=end&seed=1' },
];

const failures = [];
function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

/** Width x height of a JPEG buffer, from its SOF0/SOF2 marker. */
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(url, timeoutMs = 15000) {
  const start = Date.now();
  for (;;) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // Not up yet.
    }
    if (Date.now() - start > timeoutMs) return false;
    await sleep(250);
  }
}

/** Minimal CDP client over the built-in WebSocket. */
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.requests = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.consoleErrors.push(`exception: ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description ?? ''}`);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      } else if (msg.method === 'Network.requestWillBeSent') {
        this.requests.push(msg.params.request.url);
      }
    };
  }

  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(`page error: ${result.exceptionDetails.text} ${result.exceptionDetails.exception?.description ?? ''}`);
    return result.result.value;
  }

  async waitFor(expression, timeoutMs = 15000) {
    const start = Date.now();
    for (;;) {
      if (await this.evaluate(expression).catch(() => false)) return true;
      if (Date.now() - start > timeoutMs) return false;
      await sleep(200);
    }
  }
}

async function main() {
  const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: repo, stdio: 'ignore' });
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=1280,720',
    '--hide-scrollbars',
    '--no-sandbox',
    '--disable-gpu',
    'about:blank',
  ], { stdio: 'ignore' });
  try {
    if (!(await waitFor(`http://127.0.0.1:${PORT}/`))) throw new Error('serve.ts did not come up');
    if (!(await waitFor(`http://127.0.0.1:${DEBUG_PORT}/json/version`))) throw new Error('chrome did not come up');

    const target = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const cdp = new Cdp(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    // Force an exact 1280x720 viewport: --window-size alone leaves a shorter viewport.
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    // ---- screenshots ----
    for (const shot of SHOTS) {
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${shot.query}` });
      const ready = await cdp.waitFor('window.__shotReady === true', 15000);
      check(`shot ${shot.name} ready`, ready);
      let quality = 82;
      let data;
      for (;;) {
        const shotResult = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality });
        data = Buffer.from(shotResult.data, 'base64');
        if (data.length <= 262144 || quality <= 40) break;
        quality -= 12;
      }
      writeFileSync(join(repo, 'screenshots', shot.name), data);
      const size = jpegSize(data);
      check(`shot ${shot.name} is 1280x720`, size !== null && size.width === 1280 && size.height === 720, size ? `${size.width}x${size.height}` : 'unreadable');
      check(`shot ${shot.name} under 256 KiB`, data.length <= 262144, `${data.length} bytes at quality ${quality}`);
    }

    // ---- scripted play-test through real DOM events ----
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?seed=7` });
    const sproutReady = await cdp.waitFor('window.__sprout !== undefined', 15000);
    check('game boots', sproutReady);
    const play = await cdp.evaluate(`(async () => {
      const canvas = document.getElementById('game');
      const S = window.__sprout;
      const out = {};
      // Convert logical 1280x720 game coordinates to client pixels via the canvas rect.
      const rect = canvas.getBoundingClientRect();
      const toClient = (x, y) => ({ x: rect.left + (x / 1280) * rect.width, y: rect.top + (y / 720) * rect.height });
      const click = (x, y) => {
        const p = toClient(x, y);
        canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: p.x, clientY: p.y, bubbles: true }));
      };
      const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      const tick = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      // Pests are random: keep them off plot 0 so each click does the intended action.
      const clearPests = () => S.world.state.plots.forEach((p) => { p.pest = 0; });
      out.titleScreen = S.screen;
      click(640, 360); // start from the title screen
      await tick();
      out.afterStart = S.screen;
      // Pick the radish seed (slot 0) and plant it in plot 0.
      click(358, 640);
      await tick();
      out.toolAfterSeed = S.world.state.tool;
      const r0 = S.plotRect(0);
      click(r0.x + r0.w / 2, r0.y + r0.h / 2);
      await tick();
      out.planted = S.world.state.plots[0].crop;
      out.seedsAfterPlant = S.world.state.seeds.radish;
      // Water it with the can.
      key('KeyW');
      await tick();
      clearPests();
      click(r0.x + r0.w / 2, r0.y + r0.h / 2);
      await tick();
      out.watered = S.world.state.plots[0].watered;
      out.canAfterWater = S.world.state.canWater;
      // Two days on: the radish (2 days) is mature. Re-water first in case a
      // heatwave dried the soil overnight.
      key('KeyN'); await tick();
      key('KeyW'); await tick();
      clearPests();
      click(r0.x + r0.w / 2, r0.y + r0.h / 2);
      await tick();
      key('KeyN'); await tick();
      out.day = S.world.state.day;
      out.growth = S.world.state.plots[0].growth;
      // Harvest it (spring favours radish: 12 x 1.5 = 18 coins).
      clearPests();
      click(r0.x + r0.w / 2, r0.y + r0.h / 2);
      await tick();
      out.coinsAfterHarvest = S.world.state.coins;
      out.harvested = S.world.state.harvest.radish;
      // Refill at the pond, buy a seed in the shop.
      click(222, 642); await tick();
      out.canAfterRefill = S.world.state.canWater;
      click(1050, 268); await tick();
      out.seedsAfterBuy = S.world.state.seeds.radish;
      out.coinsAfterBuy = S.world.state.coins;
      return out;
    })()`);
    check('title screen shows first', play.titleScreen === 'title', play.titleScreen);
    check('click starts the game', play.afterStart === 'play', play.afterStart);
    check('seed pouch selects radish', play.toolAfterSeed === 'radish', play.toolAfterSeed);
    check('click plants the seed', play.planted === 'radish' && play.seedsAfterPlant === 3, `planted ${play.planted}, seeds ${play.seedsAfterPlant}`);
    check('can waters the plot', play.watered === true && play.canAfterWater === 5, `watered ${play.watered}, can ${play.canAfterWater}`);
    check('two days pass, radish matures', play.day === 3 && play.growth === 2, `day ${play.day}, growth ${play.growth}`);
    check('harvest pays 18 coins (favoured)', play.coinsAfterHarvest === 58 && play.harvested === 1, `coins ${play.coinsAfterHarvest}, harvested ${play.harvested}`);
    check('pond refills the can', play.canAfterRefill === 6, `can ${play.canAfterRefill}`);
    check('shop sells a seed', play.seedsAfterBuy === 4 && play.coinsAfterBuy === 54, `seeds ${play.seedsAfterBuy}, coins ${play.coinsAfterBuy}`);

    // ---- no console errors, no off-origin requests ----
    check('no page console errors or exceptions', cdp.consoleErrors.length === 0, cdp.consoleErrors.slice(0, 3).join(' | '));
    const offOrigin = cdp.requests.filter((u) => !u.startsWith(`http://127.0.0.1:${PORT}`) && !u.startsWith('data:'));
    check('no network requests off localhost', offOrigin.length === 0, offOrigin.slice(0, 3).join(', '));
  } finally {
    chrome.kill('SIGKILL');
    server.kill('SIGKILL');
  }
  console.log(failures.length === 0 ? '\ncapture: all checks passed' : `\ncapture: ${failures.length} check(s) failed`);
  process.exitCode = failures.length === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error(`capture: ${err.message}`);
  process.exitCode = 1;
});
