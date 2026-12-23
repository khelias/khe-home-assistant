// The house page (ADR-023) in a real browser on the demo's made-up house: its five places open, scroll and point at their
// charts, every control calls the service it says, and it stands without its states, on a phone and beside a panel.
import { execFileSync } from 'node:child_process';
import { expect, test as base, type Page } from '@playwright/test';

const page_ = JSON.parse(execFileSync('python3', ['-I', '-c', `
import json, sys
sys.path.insert(0, 'scripts')
import dashboard_demo
print(json.dumps(dashboard_demo.demo_trial(json.load(open('demo/model.json')))['views'][0]['cards'][0]))
`], { encoding: 'utf8', maxBuffer: 1 << 26 }));

const HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style><script type="module">
  import { createSim } from './sim.js';
  import { createRecorder } from './recorder.js';
  import * as cards from './khe-cards.js';
  const read = f => fetch(f).then(r => r.json()), [data, spec, conf] = await Promise.all([read('states.json'), read('recorder.json'), read('trial.json')]);
  const recorder = createRecorder(spec, cards), gone = new URLSearchParams(location.search).has('gone');
  for (const [e, s] of Object.entries(recorder.dated(Date.now(), { comma: true, levels: data.levels, hinnang: data.hinnang }))) if (data.states[e]) Object.assign(data.states[e], { state: s.state, attributes: { ...data.states[e].attributes, ...s.attributes } });
  if (gone) for (const s of Object.values(data.states)) Object.assign(s, { state: 'unavailable', attributes: {} });
  const sim = createSim(data), calls = window.calls = [];
  const hass = () => ({
    states: sim.states, config: { latitude: 58.6, longitude: 25, time_zone: spec.zone }, themes: { darkMode: true },
    callWS: m => (gone ? Promise.reject(new Error('gone')) : recorder.callWS(m)),
    callService: (d, s, data, target) => { calls.push({ service: d + '.' + s, data }); return Promise.resolve(sim.callService(d, s, data, target)); }
  });
  const el = window.page = document.createElement('khe-house-page');
  el.setConfig(conf);
  el.hass = hass();
  sim.subscribe(() => { el.hass = hass(); });
  // what a tap asks of HA, kept instead of run
  document.body.addEventListener('hass-action', ev => { const t = ev.detail.config.tap_action; calls.push({ service: t.perform_action || t.action, entity: ev.detail.config.entity, target: t.target?.entity_id, data: t.data, confirm: t.confirmation?.text, path: t.navigation_path || t.url_path }); });
  document.body.addEventListener('hass-toggle-menu', () => calls.push({ service: 'menu' }));
  window.sim = sim;
  document.body.append(el);
  // the house itself only where a test is about it: it takes a software GPU a while
  if (new URLSearchParams(location.search).has('house')) import('./house3d-card.js');
</script>`;

const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { delete (Navigator.prototype as { gpu?: unknown }).gpu; });
    await page.route('**/trial.html*', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
    await page.route('**/trial.json', (r) => r.fulfill({ json: page_ }));
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

const SIZES = [{ width: 390, height: 844 }, { width: 375, height: 667 }, { width: 1480, height: 924 }];
const PLACES = ['toad', 'kliima', 'energia', 'ou'];
const calls = (page: Page): Promise<any[]> => page.evaluate(() => (window as any).calls.splice(0));
const press = (page: Page, k: string): Promise<void> => page.locator(`khe-house-page [data-k="${k}"]`).click();

// the page's own contents, before and without the 3D view, which demo.spec.ts draws
async function open(page: Page, query = ''): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/trial.html${query}`);
  await expect(page.locator('khe-house-page nav button')).toHaveCount(5);
}

test('the house flies between the places and stands behind each', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?house');
  await expect.poll(() => page.evaluate(() => { const h = (window as any).page._house; return !!(h && h._view && !h._view.failed && !h._veil); }), { timeout: 150_000 }).toBe(true);
  for (const p of [...PLACES, 'maja']) {
    await press(page, `go-${p}`);
    await expect(page.locator(`khe-house-page nav [data-k="go-${p}"]`)).toHaveAttribute('aria-current', '');
    expect(await page.evaluate(() => (window as any).page._house._stage?.mode ?? (window as any).page._house.stage?.mode)).toBe(['toad', 'kliima'].includes(p) ? 'open' : 'roof');
  }
});

for (const size of SIZES) {
  test(`every place opens and fits at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page);
    for (const gone of [false, true]) {
      if (gone) await open(page, '?gone');
      for (const p of PLACES) {
        await press(page, `go-${p}`);
        const sheet = page.locator('khe-house-page .sheet');
        await expect(sheet.locator('.sec').first()).toBeVisible();
        const said = await sheet.innerText();
        expect(said).not.toMatch(/undefined|NaN|null|\[object/);
        // nothing is wider than the place it stands in
        expect(await sheet.evaluate((el) => [...el.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !e.closest('svg')).map((e) => e.className))).toEqual([]);
        // the last of it can be scrolled to, clear of the places' buttons
        const last = sheet.locator('.sec').last();
        await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
      }
      await press(page, 'go-maja');
      await press(page, 'set');
      await expect(page.locator('khe-house-page .set')).toBeVisible();
      expect(await page.locator('khe-house-page .set').innerText()).not.toMatch(/undefined|NaN|null/);
      await press(page, 'x');
    }
  });
}

test('every control calls the service it says, asking first where today asks', async ({ page }) => {
  await page.setViewportSize(SIZES[2]);
  await open(page);
  const did: Record<string, any> = {};
  for (const p of PLACES) {
    await press(page, `go-${p}`);
    await page.waitForTimeout(300);
    await calls(page);
    const keys = await page.locator('khe-house-page .sheet').evaluate((el) => [...el.querySelectorAll<HTMLButtonElement>('button[data-k]:not(:disabled)')].map((b) => b.dataset.k!));
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) {
      // a choice can take others away: those of the next choice are pressed as they come
      const b = page.locator(`khe-house-page .sheet [data-k="${k}"]`);
      if (!(await b.count()) || (await b.isDisabled())) continue;
      await b.click({ timeout: 5000 });
      // what the press changed is drawn on the next frame
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const c = await calls(page);
      if (c.length) did[k] = c[0];
      const dialog = page.locator('khe-house-page dialog[open]');
      if (await dialog.count()) await page.keyboard.press('Escape');
      if (await page.evaluate((q) => (window as any).page._place !== q, p)) await press(page, `go-${p}`);
    }
  }
  const c = page_, own = (k: string): any => { expect(did, k).toHaveProperty(k); return did[k]; };
  // Toad: the light, the TV and the alarm, which HA's own dialog arms
  expect(own('light-on')).toMatchObject({ service: 'toggle', entity: c.toad.light.entity });
  for (const k of ['a00', 'a13']) expect(own(k).service).toBe('more-info');
  // Kliima: both price rules, the boost and the ventilation's modes ask as today
  expect(own('hauto')).toMatchObject({ service: 'toggle', entity: c.kliima.heating.auto.entity });
  expect(own('wauto')).toMatchObject({ service: 'toggle', entity: c.kliima.water.auto.entity });
  expect(own('boost')).toMatchObject({ service: 'water_heater.set_operation_mode', confirm: c.kliima.water.boost.start.confirmation.text });
  const modes = c.kliima.air.modes.map((m: any, i: number) => [did[`vm${i}`], m]).filter(([d]: any) => d);
  expect(modes.length).toBeGreaterThanOrEqual(2);
  for (const [d, m] of modes) expect(d).toMatchObject({ service: 'select.select_option', data: { option: m.option }, confirm: m.confirm });
  // Õu: the roof's three commands, the light, both rules, a camera
  expect(['roof0', 'roof1', 'roof2'].map((k) => own(k).service)).toEqual(['cover.open_cover', 'cover.stop_cover', 'cover.close_cover']);
  expect(own('pergola-on')).toMatchObject({ service: 'toggle', entity: c.ou.pergola.light.entity });
  expect(own('rule0')).toMatchObject({ service: 'toggle', entity: c.ou.rules[0].entity });
  expect(own('rule1')).toMatchObject({ service: 'toggle', entity: c.ou.rules[1].entity });
  expect(own('cam0')).toMatchObject({ service: 'navigate', path: c.ou.cameras.list[0].tap_action.navigation_path });
  expect(own('all')).toMatchObject({ service: 'navigate', path: '/energy' });
});

test('the shift is written once the taps settle, and a slider when it is let go', async ({ page }) => {
  await page.setViewportSize(SIZES[2]);
  await open(page);
  await press(page, 'go-kliima');
  const shift = page_.kliima.heating.shift, was = await page.evaluate((e) => Number((window as any).sim.states[e].state), shift);
  await calls(page);
  await press(page, 'shift1');
  await press(page, 'shift1');
  expect(await calls(page)).toEqual([]);
  await expect.poll(() => calls(page), { timeout: 5000 }).toEqual([{ service: 'input_number.set_value', data: { entity_id: shift, value: was + 2 } }]);
  await press(page, 'go-ou');
  const box = (await page.locator('khe-house-page [data-sl="pergola"]').boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  expect(await calls(page)).toEqual([]);
  await page.mouse.up();
  const [c] = await calls(page);
  expect(c).toMatchObject({ service: 'light.turn_on', target: page_.ou.pergola.light.entity });
  expect(Math.abs(c.data.brightness_pct - 50)).toBeLessThanOrEqual(1);
  // let go outside in one move, the slider is done: passing over it later writes nothing
  await page.mouse.move(box.x + 10, box.y + 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, box.y - 60);
  await page.mouse.up();
  await calls(page);
  await page.mouse.move(box.x + 30, box.y + 20);
  await page.mouse.move(box.x + 90, box.y + 20);
  expect(await page.evaluate(() => (window as any).page._holding)).toBe(false);
  expect(await calls(page)).toEqual([]);
});

test("the places' buttons leave the people's and the settings free, beside HA's sidebar and on a phone on its side", async ({ page }) => {
  for (const [width, height, left] of [[1480, 924, 0], [1480, 924, 256], [1024, 768, 0], [844, 390, 0]]) {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.evaluate((l) => { document.body.style.paddingLeft = `${l}px`; window.dispatchEvent(new Event('resize')); }, left);
    for (const p of [...PLACES, 'maja']) {
      await press(page, `go-${p}`);
      const [nav, who] = await Promise.all(['nav', '.who'].map((s) => page.locator(`khe-house-page ${s}`).boundingBox()));
      const apart = nav!.x >= who!.x + who!.width || who!.x >= nav!.x + nav!.width || nav!.y >= who!.y + who!.height || who!.y >= nav!.y + nav!.height;
      expect(apart, `${p} at ${width}x${height}, ${left} from the left`).toBe(true);
    }
  }
});

test('Escape closes the settings, but not under a dialog of HA that closes itself', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  await press(page, 'set');
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'dialog'; document.body.append(b); b.focus(); });
  await page.keyboard.press('Escape');
  await expect(page.locator('khe-house-page .set')).toBeVisible();
  await page.evaluate(() => document.getElementById('dialog')!.remove());
  await page.keyboard.press('Escape');
  await expect(page.locator('khe-house-page .set')).toBeHidden();
});

test('a chart says the slot under the pointer, a tap keeps it and opens it as a period', async ({ page }) => {
  await page.setViewportSize(SIZES[2]);
  await open(page);
  await press(page, 'go-energia');
  await press(page, 'kind-week');
  await press(page, 'back');
  const plot = page.locator('khe-house-page [data-plot="per"]'), said = page.locator('khe-house-page .sheet .big').first();
  await expect(plot).toBeVisible();
  // the period's own numbers are in, not the last ones'
  await page.waitForTimeout(500);
  const whole = await said.innerText(), box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + 30);
  await expect(said).not.toHaveText(whole);
  await page.mouse.move(box.x + box.width * 0.5, box.y - 200);
  await expect.poll(() => said.innerText()).toBe(whole);
  await page.mouse.click(box.x + box.width * 0.5, box.y + 30);
  await page.mouse.move(box.x + box.width * 0.5, box.y - 200);
  await expect.poll(() => said.innerText()).not.toBe(whole);
  await press(page, 'open');
  await expect(page.locator('khe-house-page [data-k="kind-day"]')).toHaveAttribute('aria-pressed', 'true');
});

test('the address opens a place and each history sheet closes back to it', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '#kliima');
  await expect(page.locator('khe-house-page .page')).toHaveAttribute('data-place', 'kliima');
  await press(page, 'room');
  await expect(page.locator('khe-house-page dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('khe-house-page dialog[open]')).toHaveCount(0);
  await press(page, 'go-energia');
  expect(new URL(page.url()).hash).toBe('#energia');
});
