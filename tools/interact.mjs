import { chromium } from 'playwright-core';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('[err]', m.text().slice(0, 300)); });
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Make me a pasta recipe for 4' }).click();
await page.waitForTimeout(3500);
const proj = (x, y, z) => page.evaluate(([x, y, z]) => { const { camera } = window.__ember; const v = camera.position.clone().set(x, y, z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, [x, y, z]);
// flick the scroll upward with the mouse
const [sx, sy] = await proj(0, 1.1, -0.42);
await page.mouse.move(sx, sy);
await page.mouse.down();
for (let i = 1; i <= 6; i++) { await page.mouse.move(sx, sy - i * 40); await page.waitForTimeout(16); }
await page.mouse.up();
await page.waitForTimeout(300);
console.log('after flick phase:', await page.evaluate(() => window.__ember.useApp.getState().phase));
await page.waitForTimeout(5000);
console.log('phase:', await page.evaluate(() => window.__ember.useApp.getState().phase));
await page.screenshot({ path: `${out}/i1-risen.png` });
// find a 3D follow-up button: search uikit text objects for the first Button label
const target = await page.evaluate(() => {
  const { scene, useApp } = window.__ember;
  const st = useApp.getState();
  const panels = st.answers[st.current].root.props.panels;
  const btn = panels.flatMap((p) => p.props.children ?? []).find((c) => c?.typeName === 'Button');
  let found = null;
  scene.traverse((o) => {
    if (found || o.constructor.name !== 'Container$1') return;
    const txt = o.children.find((c) => c.constructor.name === 'Text$1');
    const t = txt?.properties?.peek?.()?.text ?? txt?.properties?.value?.text;
    if (t === btn.props.label) found = o;
  });
  if (!found) return { label: btn.props.label, found: false };
  const p = found.getWorldPosition(found.position.clone());
  return { label: btn.props.label, found: true, p: p.toArray() };
});
console.log('button', JSON.stringify(target));
if (target.found) {
  const [bx, by] = await proj(...target.p);
  await page.mouse.click(bx, by);
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => { const s = window.__ember.useApp.getState(); return { phase: s.phase, q: s.answers[s.current]?.question, leaving: s.leaving }; });
  console.log('after follow-up click:', JSON.stringify(st));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/i2-transition.png` });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/i3-followup.png` });
}
// phone layout
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/i4-phone.png` });
await browser.close();
