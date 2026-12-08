// End-to-end smoke test on the production build, phone and desktop:
//   overview → tap a zone in 3D → tap a free seat in 3D → "Adaugă în coș".
// Fails on any console error. Saves screenshots to screenshots/.
//
//   npm run build && npm run smoke
//
// Uses an installed Playwright (with its Chromium); WebGL runs on SwiftShader.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright nu este instalat. Instalează-l (npm i -D playwright && npx playwright install chromium) și reîncearcă.');
  process.exit(2);
}

const PORT = 4180;
const BASE = `http://localhost:${PORT}/`;
const OUT = new URL('../screenshots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
const stop = () => server.kill('SIGTERM');
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('vite preview did not start');
}

const VIEWPORTS = [
  { name: 'phone', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
];

const state = (page) =>
  page.evaluate(() => {
    const s = window.__demo.appStore.get();
    return { view: s.view, zone: s.selectedZone, seat: s.seatCode, inTransit: s.inTransit, intro: s.introPlaying, cart: s.cart.length };
  });

async function settle(page, predicate, label, timeout = 30000) {
  const t0 = Date.now();
  for (;;) {
    const s = await state(page);
    if (predicate(s)) return s;
    if (Date.now() - t0 > timeout) throw new Error(`${label}: timeout, state ${JSON.stringify(s)}`);
    await page.waitForTimeout(200);
  }
}

/** Screen position (CSS px) of a world point, from the live camera. */
const project = (page, p) =>
  page.evaluate(([x, y, z]) => {
    const { camera, gl } = window.__stage;
    const v = camera.position.clone().set(x, y, z).project(camera);
    const r = gl.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, behind: v.z > 1 };
  }, p);

async function tap(page, vp, x, y) {
  if (vp.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function shot(page, vp, step) {
  await page.screenshot({ path: `${OUT}${vp.name}-${step}.jpg`, type: 'jpeg', quality: 82 });
}

async function run(browser, vp) {
  const context = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__demo?.appStore.get().sceneReady, null, { timeout: 60000 });
  const text = await page.textContent('body');
  if (!text.includes('Demo – vizualizare orientativă, neafiliată oficial')) throw new Error('disclaimer missing');

  // Skip the intro with a tap, then wait for the overview.
  await tap(page, vp, vp.viewport.width / 2, vp.viewport.height * 0.4);
  await settle(page, (s) => !s.intro && !s.inTransit && s.view === 'overview', 'overview');
  await page.waitForTimeout(800);
  await shot(page, vp, '1-overview');

  // Tap the stalls (right half) in 3D.
  const target = await project(page, [3.2, 1.6, 14]);
  await tap(page, vp, target.x, target.y);
  const z = await settle(page, (s) => s.view === 'zone' && !s.inTransit, 'zone');
  await page.waitForTimeout(500);
  await shot(page, vp, '2-zone');

  // Tap the free seat of that zone nearest to the middle of the free screen area.
  const seats = await page.evaluate(async (zoneId) => {
    const res = await fetch('data/sala-mare.json');
    const data = await res.json();
    return data.seats.filter((s) => s.zone === zoneId && s.status === 'available').map((s) => ({ code: s.code, p: s.position }));
  }, z.zone);
  const aim = { x: vp.viewport.width / 2, y: vp.viewport.height * (vp.hasTouch ? 0.38 : 0.45) };
  let best = null;
  for (const s of seats) {
    const q = await project(page, [s.p[0], s.p[1] + 0.6, s.p[2]]);
    if (q.behind) continue;
    const d = Math.hypot(q.x - aim.x, q.y - aim.y);
    if (!best || d < best.d) best = { ...s, q, d };
  }
  if (!best) throw new Error('no free seat on screen');
  await tap(page, vp, best.q.x, best.q.y);
  const seated = await settle(page, (s) => s.view === 'seat' && !s.inTransit, 'seat');
  await page.waitForTimeout(800);
  await shot(page, vp, '3-seat');

  await page.getByRole('button', { name: 'Adaugă în coș' }).click();
  const after = await state(page);
  if (after.cart !== 1) throw new Error('cart did not update');
  await page.getByRole('button', { name: /Coș/ }).click();
  await page.waitForTimeout(400);
  await shot(page, vp, '4-cart');

  await context.close();
  return { zone: z.zone, seat: seated.seat, errors };
}

let failed = false;
try {
  await waitForServer();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const vp of VIEWPORTS) {
    try {
      const r = await run(browser, vp);
      const ok = r.errors.length === 0;
      failed ||= !ok;
      console.log(`${ok ? '✓' : '✗'} ${vp.name} ${vp.viewport.width}×${vp.viewport.height}: zona ${r.zone} → locul ${r.seat} → coș`);
      r.errors.forEach((e) => console.log(`   console.error: ${e}`));
    } catch (e) {
      failed = true;
      console.log(`✗ ${vp.name}: ${e.message}`);
    }
  }
  await browser.close();
} finally {
  stop();
}
process.exit(failed ? 1 : 0);
