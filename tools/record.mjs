// Records the Ember demo from a headless Chrome on the real GPU: video frames via the DevTools
// screencast, and the app's own WebAudio (fire, music, effects) via a MediaRecorder tap.
// Needs the dev server (it exposes window.__ember) on :5199 with VITE_API_URL set to the live backend.
// Writes out/frames/*.jpg, out/frames.json, out/audio.webm and out/captions.json. Then: python make-video.py
import { chromium } from 'playwright-core';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const URL_ = process.env.EMBER_URL ?? 'http://localhost:5199/';
const OUT = new URL('./out/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const FRAMES = `${OUT}frames/`;
rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
const W = 1920;
const H = 1016; // + a 64px caption bar = 1080p
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));

await page.addInitScript(() => {
  // the VR emulator only installs when the browser has no WebXR of its own
  try {
    delete Navigator.prototype.xr;
  } catch {}
  // tap every AudioContext's output into a recorder
  const orig = AudioNode.prototype.connect;
  window.__rec = { chunks: [], start: 0 };
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = orig.call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode) {
      const ctx = this.context;
      if (!ctx.__tap) {
        ctx.__tap = ctx.createMediaStreamDestination();
        const mr = new MediaRecorder(ctx.__tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 160000 });
        mr.ondataavailable = (e) => e.data.size && window.__rec.chunks.push(e.data);
        mr.start(500);
        window.__rec.start = Date.now();
        window.__rec.mr = mr;
      }
      orig.call(this, ctx.__tap);
    }
    return r;
  };
  // a visible cursor (headless screencasts have none)
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.id = 'demo-cursor';
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.6L16 20l-2.8 1.3-3.5-7.2L4 19z" fill="#fff8ec" stroke="#2a160a" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none', transform: 'translate(-3px,-2px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.5))', transition: 'scale .12s' });
    document.body.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => (c.style.scale = '0.82'), true);
    addEventListener('mouseup', () => (c.style.scale = '1'), true);
  });
});

await page.goto(URL_, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__ember);
await wait(2500);

// ---- screencast ----
const cdp = await page.context().newCDPSession(page);
const frames = [];
let n = 0;
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = `f${String(n++).padStart(5, '0')}.jpg`;
  writeFileSync(FRAMES + file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
const t0 = Date.now();
const now = () => (Date.now() - t0) / 1000;
const captions = [];
let open;
const caption = (text) => {
  if (open) open.end = now();
  open = { text, start: now() };
  captions.push(open);
};

// ---- helpers ----
const mouse = { x: W / 2, y: H / 2 };
const moveTo = async (x, y, steps = 28) => {
  await page.mouse.move(x, y, { steps });
  mouse.x = x;
  mouse.y = y;
};
const click = async (x, y) => {
  await moveTo(x, y);
  await wait(150);
  await page.mouse.click(x, y);
};
const project = (p) =>
  page.evaluate((p) => {
    const { camera } = window.__ember;
    const v = camera.position.clone().set(p[0], p[1], p[2]).project(camera);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  }, p);
/** World position of the uikit element whose text starts with `label` (the clickable container). */
const findLabel = (label) =>
  page.evaluate((label) => {
    let found = null;
    window.__ember.scene.traverse((o) => {
      if (found || !o.constructor.name.startsWith('Text')) return;
      const t = o.properties?.value?.text ?? o.properties?.peek?.()?.text;
      if (typeof t === 'string' && t.startsWith(label)) found = o.parent;
    });
    return found ? found.getWorldPosition(found.position.clone()).toArray() : null;
  }, label);
const clickLabel = async (label) => {
  const p = await findLabel(label);
  if (!p) return console.log('not found:', label);
  const [x, y] = await project(p);
  await click(x, y);
};
const state = () => page.evaluate(() => {
  const s = window.__ember.useApp.getState();
  const a = s.answers[s.current];
  return { phase: s.phase, root: a?.root ?? null, uiDone: a?.uiDone };
});
const until = async (fn, ms = 20000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await wait(200);
  }
  console.log('timeout waiting');
  return false;
};
const ask = async (q) => {
  const box = page.getByRole('textbox', { name: 'Your question' });
  const b = await box.boundingBox();
  await click(b.x + 60, b.y + b.height / 2);
  await box.pressSequentially(q, { delay: 45 });
  await wait(250);
  await page.keyboard.press('Enter');
};
const panelChildren = (root, type) => (root?.props?.panels ?? []).flatMap((p) => p.props.children ?? []).filter((c) => c?.typeName === type);

// ---- the demo ----
await page.mouse.move(mouse.x, mouse.y);
caption('A cozy cabin, a crackling fire. Ask it anything.');
await page.mouse.click(W * 0.5, H * 0.3); // starts the sound (browsers need a gesture)
await moveTo(W * 0.35, H * 0.4, 60);
await moveTo(W * 0.62, H * 0.45, 60);
await wait(800);

// 1. pasta: scroll -> throw -> checklist + timer
await ask('Make me a pasta recipe for 4');
caption('Like every chatbot, it first answers with a wall of text...');
await until(async () => (await page.evaluate(() => { const s = window.__ember.useApp.getState(); return s.answers[s.current]?.chatDone; })));
await wait(1200);
caption('...so grab it and throw it into the fire.');
const [sx, sy] = await project([0, 1.1, -0.42]);
await moveTo(sx, sy + 40);
await page.mouse.down();
await wait(250);
await page.mouse.move(sx + 20, sy - 60, { steps: 4 });
await page.mouse.move(sx + 40, sy - 230, { steps: 5 });
await page.mouse.up();
await moveTo(W * 0.5, H * 0.55, 20);
await until(async () => (await state()).phase === 'burning');
caption('The fire takes the text, and OpenUI rebuilds it as a real interface.');
await until(async () => (await state()).phase === 'risen');
await wait(3600);
caption('Steps you can tick off...');
let st = await state();
const items = panelChildren(st.root, 'Checklist')[0]?.props?.items ?? [];
for (const it of items.slice(0, 3)) {
  await clickLabel(it.slice(0, 12));
  await wait(450);
}
caption('...and a timer you can actually start.');
await clickLabel('Start');
await wait(2600);

// 2. follow-up button -> live new panels
st = await state();
const btn = panelChildren(st.root, 'Button')[0];
caption('Tap a follow-up: old panels burn, new ones rise (live from Amazon Bedrock).');
if (btn) await clickLabel(btn.props.label.slice(0, 14));
await until(async () => (await state()).uiDone, 30000);
await wait(3500);

// 3. laptops -> table, using the Toss button
await ask('Compare 3 budget laptops for students');
caption('Comparisons...');
await wait(3200);
const toss = page.getByRole('button', { name: /Toss it into the fire/ });
const tb = await toss.boundingBox();
await click(tb.x + tb.width / 2, tb.y + tb.height / 2);
caption('...become tables.');
await until(async () => (await state()).phase === 'risen');
await wait(4200);

// 4. live budget question with the OpenUI drawer open
const code = page.getByRole('button', { name: /Show OpenUI/ });
const cb = await code.boundingBox();
await click(cb.x + cb.width / 2, cb.y + cb.height / 2);
await ask('How should I split a $3,000 monthly budget?');
caption('The model writes OpenUI Lang. It streams in while you read...');
await wait(4200);
const tb2 = await toss.boundingBox();
await click(tb2.x + tb2.width / 2, tb2.y + tb2.height / 2);
caption("...and OpenUI's streaming parser turns it into 3D panels: stats, bar charts, buttons.");
await until(async () => (await state()).phase === 'risen');
await wait(4500);
const hide = page.getByRole('button', { name: /Hide OpenUI/ });
const hb = await hide.boundingBox();
await click(hb.x + hb.width / 2, hb.y + hb.height / 2);

// 5. throw one panel back by its rod
caption('Done with a panel? Grab it and throw it back into the fire.');
const rod = await page.evaluate(() => {
  const s = window.__ember.useApp.getState();
  const p = window.__ember.panelWorldPos.get(`${s.current}:0`);
  return p ? [p.x, p.y + 0.03, p.z] : null;
});
if (rod) {
  const [rx, ry] = await project(rod);
  await moveTo(rx + 40, ry);
  await page.mouse.down();
  await wait(200);
  await page.mouse.move(W * 0.48, H * 0.62, { steps: 8 });
  await page.mouse.move(W * 0.5, H * 0.72, { steps: 3 });
  await page.mouse.up();
}
await wait(2600);
caption('Or burn it all and start over.');
const burn = page.getByRole('button', { name: /Burn it all/ });
const bb = await burn.boundingBox();
if (bb) await click(bb.x + bb.width / 2, bb.y + bb.height / 2);
await wait(2600);

// 6. VR
caption('The same cabin runs in VR: Quest, Vision Pro, and any WebXR headset.');
const vr = page.getByRole('button', { name: 'Enter VR' });
const vb = await vr.boundingBox();
await click(vb.x + vb.width / 2, vb.y + vb.height / 2);
await wait(1200);
await page.addStyleTag({ content: 'body > div:not(#root):not(:has(canvas)), #demo-cursor { display: none !important; }' });
await page.evaluate(() => void window.__ember.useApp.getState().ask('Plan a cozy 3-day trip to Tokyo'));
await wait(4200);
await page.evaluate(() => window.__ember.useApp.getState().throwScroll());
await until(async () => (await state()).phase === 'risen');
await wait(6000);
if (open) open.end = now();

// ---- finish ----
await cdp.send('Page.stopScreencast');
const audio = await page.evaluate(async () => {
  const r = window.__rec;
  if (!r.mr) return null;
  await new Promise((res) => {
    r.mr.onstop = res;
    r.mr.stop();
  });
  const buf = await new Blob(r.chunks, { type: 'audio/webm' }).arrayBuffer();
  let s = '';
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { start: r.start, b64: btoa(s) };
});
const first = frames[0].t * 1000;
writeFileSync(`${OUT}frames.json`, JSON.stringify({ frames, end: Date.now() / 1000 }));
writeFileSync(`${OUT}captions.json`, JSON.stringify(captions.map((c) => ({ ...c, start: c.start + (t0 - first) / 1000, end: (c.end ?? now()) + (t0 - first) / 1000 })), null, 1));
if (audio) {
  writeFileSync(`${OUT}audio.webm`, Buffer.from(audio.b64, 'base64'));
  writeFileSync(`${OUT}audio.json`, JSON.stringify({ offset: (audio.start - first) / 1000 }));
}
console.log(`frames: ${frames.length} over ${(frames.at(-1).t - frames[0].t).toFixed(1)}s, audio: ${audio ? 'yes' : 'no'}`);
await browser.close();
