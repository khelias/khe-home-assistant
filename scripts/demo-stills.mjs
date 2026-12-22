// The demo cameras' pictures (demo/stills/*.webp): the made-up demo house in Foto, seen from each
// of its cameras, by day and night, summer and winter. Rerun after a change to the demo house or
// the engine's look, on a machine with a GPU (Playwright's Chromium, WebGPU):
//   node scripts/demo-stills.mjs [OUTDIR]
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const OUT = process.argv[2] || join(ROOT, 'demo', 'stills');
const SIZE = { width: 1280, height: 720 };
const FOV = 56;
// moved off the model's own place, which is behind the carport's beam or against the wall
const VIEWS = {
  'camera.test_drive': { pos: [-0.9, 2.3, -0.95], look: [-0.12, -0.99], pitch: 13 },
  'camera.test_garden': { pos: [-0.45, 2.6, 10.6], look: [0.82, 0.57], pitch: 12 },
};
const SUN = { day: 32, night: -10 };

const model = JSON.parse(readFileSync(join(ROOT, 'demo', 'model.json'), 'utf8'));
const cameras = model.devices.filter((d) => d.type === 'camera').map((d) => d.entity);
const missing = cameras.filter((e) => !VIEWS[e]);
if (missing.length) throw new Error(`no view for ${missing.join(', ')}`);

const PAGE = `<!doctype html><meta charset="utf-8"><style>body{margin:0}#v{position:relative;width:${SIZE.width}px;height:${SIZE.height}px}</style><div id="v"></div>
<script type="module">
import { createViewer } from './house3d.js';
const q = new URLSearchParams(location.search), model = await (await fetch('./model.json')).json();
const v = await createViewer(document.getElementById('v'), model, { theme: 'photo', assets: './assets/', quality: 'high', car: 'away', weather: 'clear',
  sun: Number(q.get('sun')), off: ['markers', 'fans', 'future', ...(q.get('season') === 'summer' ? ['winter'] : [])] });
if (!v.failed) v.setLayer('winter', q.get('season') === 'winter');
window.shot = async ({ pos, look, pitch }) => {
  const c = v.camera, k = v.controls, n = Math.hypot(...look);
  Object.assign(k, { enableDamping: false, minDistance: 0.01, maxDistance: 1e4, minPolarAngle: 0, maxPolarAngle: Math.PI });
  Object.assign(c, { fov: ${FOV}, near: 0.05 });
  c.updateProjectionMatrix();
  c.position.set(...pos);
  k.target.set(pos[0] + look[0] / n, pos[1] - Math.tan(pitch * Math.PI / 180), pos[2] + look[1] / n);
  k.update();
  v.invalidate();
  // textures and the season's crossfade settle
  await new Promise((r) => setTimeout(r, 1500));
  const img = new Image();
  img.src = v.snapshot(${SIZE.width});
  await img.decode();
  const out = Object.assign(document.createElement('canvas'), { width: ${SIZE.width}, height: ${SIZE.height} });
  out.getContext('2d').drawImage(img, 0, 0);
  return out.toDataURL('image/webp', 0.8).split(',')[1];
};
window.ready = v.failed ? 'failed' : 'ok';
</script>`;
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  const path = normalize(new URL(req.url, 'http://localhost').pathname);
  if (path === '/') { res.setHeader('content-type', 'text/html'); res.end(PAGE); return; }
  try {
    const body = readFileSync(path === '/model.json' ? join(ROOT, 'demo', path) : join(ROOT, 'house3d', path));
    res.setHeader('content-type', TYPES[extname(path)] || 'application/octet-stream');
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  mkdirSync(OUT, { recursive: true });
  // two at a time: each holds the whole scene on the GPU
  for (const season of ['summer', 'winter']) {
    await Promise.all(Object.entries(SUN).map(async ([time, sun]) => {
      const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });
      await page.goto(`http://127.0.0.1:${server.address().port}/?season=${season}&sun=${sun}`);
      await page.waitForFunction(() => window.ready, null, { timeout: 120_000 });
      if (await page.evaluate(() => window.ready) !== 'ok') throw new Error('the engine did not start');
      for (const entity of cameras) {
        const name = `${entity.replace(/^camera\./, '')}-${season}-${time}.webp`;
        const bytes = Buffer.from(await page.evaluate((view) => window.shot(view), VIEWS[entity]), 'base64');
        writeFileSync(join(OUT, name), bytes);
        console.log(`${name} ${Math.round(bytes.length / 1024)} KB`);
      }
      await page.close();
    }));
  }
} finally {
  await browser.close();
  server.close();
}
