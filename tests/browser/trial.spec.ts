// The house page (ADR-023) in a real browser on the demo's made-up house: its five places open, scroll and point at their
// charts, every control calls the service it says, and it stands without its states, on a phone and beside a panel.
import { execFileSync } from 'node:child_process';
import { expect, test as base, type Page } from '@playwright/test';

const page_ = JSON.parse(execFileSync('python3', ['-I', '-c', `
import json, sys
sys.path.insert(0, 'scripts')
import dashboard_demo
model = json.load(open('demo/model.json'))
page = dashboard_demo.demo_config(model, old=True)['views'][0]['cards'][0]
page['house']['model'] = model
print(json.dumps(page))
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
  // a house that draws nothing and keeps what the page asks of it
  if (new URLSearchParams(location.search).has('stub')) customElements.define('house3d-card', class extends HTMLElement { setConfig() {} set stage(s) { this.last = s; } get stage() { return this.last; } });
  document.body.addEventListener('hass-more-info', ev => calls.push({ service: 'more-info', entity: ev.detail.entityId }));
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

// loads the real 3D house: Chromium draws it on a Mac on GitHub, since its software GPU takes minutes over it
const HOUSE = { tag: '@house' };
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

test('the house flies between the places and stands behind each', HOUSE, async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?house');
  await expect.poll(() => page.evaluate(() => { const h = (window as any).page._house; return !!(h && h._view && !h._view.failed && !h._veil); }), { timeout: 150_000 }).toBe(true);
  for (const p of [...PLACES, 'maja']) {
    await press(page, `go-${p}`);
    await expect(page.locator(`khe-house-page nav [data-k="go-${p}"]`)).toHaveAttribute('aria-current', '');
    expect(await page.evaluate(() => (window as any).page._house._stage?.mode ?? (window as any).page._house.stage?.mode)).toBe(['toad', 'kliima'].includes(p) ? 'open' : 'roof');
  }
  // the page's own ground shows until the house does
  expect(await page.evaluate(() => getComputedStyle((window as any).page._house.shadowRoot.querySelector('.wrap')).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  // a marker opens HA's dialog, a camera its picture over the house
  await calls(page);
  const camera = page_.ou.cameras.list[0].entity, light = page_.ou.pergola.light.entity;
  await page.evaluate((id) => (window as any).page._house._open(id), light);
  expect(await calls(page)).toMatchObject([{ service: 'more-info', entity: light }]);
  await page.evaluate((id) => (window as any).page._house._open(id), camera);
  await expect(page.locator('khe-house-page house3d-card .campanel')).toBeVisible();
  expect(await calls(page)).toEqual([]);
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
        const clear = () => sheet.evaluate((el) => {
          for (const s of [el, el.closest('.scroll')!]) s.scrollTop = s.scrollHeight;
          const end = [...el.querySelectorAll('.sec')].at(-1)!.getBoundingClientRect().bottom, nav = (el.getRootNode() as ShadowRoot).querySelector('nav')!.getBoundingClientRect();
          return innerWidth < innerHeight ? nav.top - end : innerHeight - end;
        });
        await expect.poll(clear, { message: p }).toBeGreaterThanOrEqual(0);
      }
      await press(page, 'go-maja');
      await press(page, 'set');
      await expect(page.locator('khe-house-page .set')).toBeVisible();
      expect(await page.locator('khe-house-page .set').innerText()).not.toMatch(/undefined|NaN|null/);
      await press(page, 'x');
    }
  });
}

/** Every button of the four places pressed in turn: what each asked for first, by its key. */
async function pressAll(page: Page): Promise<Record<string, any>> {
  const did: Record<string, any> = {};
  for (const p of PLACES) {
    await press(page, `go-${p}`);
    await page.waitForTimeout(300);
    await calls(page);
    const keys = await page.locator('khe-house-page .sheet').evaluate((el) => [...el.querySelectorAll<HTMLButtonElement>('.body button[data-k]:not(:disabled)')].map((b) => b.dataset.k!));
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
  return did;
}

for (const size of SIZES) test(`every control calls the service it says, asking first where today asks, at ${size.width}x${size.height}`, async ({ page }) => {
  await page.setViewportSize(size);
  await open(page);
  const did = await pressAll(page);
  const c = page_, own = (k: string): any => { expect(did, k).toHaveProperty(k); return did[k]; };
  // Toad: the light, the TV and the alarm, which HA's own dialog arms
  const turns = (k: string, entity: string): void => { const d = own(k); expect(d.service, k).toMatch(/^homeassistant\.turn_(on|off)$/); expect(d.data, k).toEqual({ entity_id: entity }); };
  turns('light-on', c.toad.light.entity);
  for (const k of ['a0', 'a1']) expect(own(k).service).toBe('more-info');
  expect(own('tvre')).toMatchObject({ service: 'more-info' });
  const { tv } = c.toad, power = did['tvoff'] ?? own('tvon');
  expect(power).toMatchObject('tvoff' in did ? { service: 'media_player.turn_off', confirm: tv.buttons.power_off.confirmation.text } : { service: 'media_player.turn_on' });
  // a light's whites, but for the one it has now
  for (const [k, { tone, tones }] of [['light', c.toad.light], ['pergola', c.ou.pergola.light]] as const) {
    const asked = tones.map((t: string) => [did[`${k}-tone-${t}`], t]).filter(([d]: any) => d);
    expect(asked.length, k).toBeGreaterThanOrEqual(tones.length - 1);
    for (const [d, t] of asked) expect(d).toMatchObject({ service: `${tone.split('.')[0]}.select_option`, data: { entity_id: tone, option: t } });
  }
  // Kliima: both price rules, the boost and the ventilation's modes ask as today
  turns('hauto', c.kliima.heating.auto.entity);
  turns('wauto', c.kliima.water.auto.entity);
  expect(own('boost')).toMatchObject({ service: 'water_heater.set_operation_mode', confirm: c.kliima.water.boost.start.confirmation.text });
  const modes = c.kliima.air.modes.map((m: any, i: number) => [did[`vm${i}`], m]).filter(([d]: any) => d);
  expect(modes.length).toBeGreaterThanOrEqual(2);
  for (const [d, m] of modes) expect(d).toMatchObject({ service: 'select.select_option', data: { option: m.option }, confirm: m.confirm });
  // Õu: the roof's three commands, the light, both rules, a camera
  expect(['roof0', 'roof1', 'roof2'].map((k) => own(k).service)).toEqual(['cover.open_cover', 'cover.stop_cover', 'cover.close_cover']);
  for (const i of [0, 1, 2]) expect(own(`roof${i}`).data).toEqual({ entity_id: c.ou.pergola.roof });
  turns('pergola-on', c.ou.pergola.light.entity);
  turns('rule0', c.ou.rules[0].entity);
  turns('rule1', c.ou.rules[1].entity);
  expect(own('cam0')).toMatchObject({ service: 'navigate', path: c.ou.cameras.list[0].tap_action.navigation_path });
  expect(own('all')).toMatchObject({ service: 'navigate', path: '/energy' });
});

test('with nothing known nothing is written', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?gone');
  const did = await pressAll(page);
  // what is left leads to a page or to HA's dialog, which says why
  const wrote = Object.entries(did).filter(([, d]) => !['more-info', 'navigate', 'url'].includes(d.service)).map(([k]) => k);
  expect(wrote).toEqual([]);
});

test('the TV on: turning it off and each profile ask as today', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  const { tv } = page_.toad;
  await page.evaluate((e) => { const w = window as any, s = w.sim.states; w.page.hass = { ...w.page.hass, states: { ...s, [e]: { ...s[e], state: 'on' } } }; }, tv.entity);
  await press(page, 'go-toad');
  await calls(page);
  await press(page, 'tvoff');
  for (const i of tv.profiles.keys()) await press(page, `tp${i}`);
  const [off, ...profiles] = await calls(page);
  expect(off).toMatchObject({ service: 'media_player.turn_off', confirm: tv.buttons.power_off.confirmation.text });
  expect(profiles.map((p) => [p.service, p.confirm])).toEqual(tv.profiles.map((p: any) => [p.tap_action.perform_action, p.tap_action.confirmation.text]));
});

test('the front page leads on, and the bin is put away on its evening', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  const place = () => page.evaluate(() => (window as any).page._place);
  for (const [k, to] of [['price', 'energia'], ...page_.front.values.map((_: unknown, i: number) => [`v${i}`, 'kliima'])]) {
    await press(page, k);
    expect(await place(), k).toBe(to);
    await press(page, 'go-maja');
  }
  await press(page, 'p0');
  expect(await calls(page)).toMatchObject([{ service: 'more-info', entity: page_.front.people[0].entity }]);
  // any hour of any day is the bin's
  const { bin } = page_.front, button = page.locator('khe-house-page [data-k="bin"]');
  const bin_ = (state: string) => page.evaluate(([e, v]) => { const el = (window as any).page, s = (window as any).sim.states; el.hass = { ...el.hass, states: { ...s, [e!]: { ...s[e!], state: v } } }; }, [bin.entity, state]);
  await bin_('on');
  await expect(button).toHaveCount(0);
  await bin_('off');
  await page.evaluate(async (b) => {
    const el = (window as any).page, hass = el.hass;
    for (let day = 0; day < 7 && !el.shadowRoot.querySelector('[data-k="bin"]'); day++) {
      el.setConfig({ ...el._config, front: { ...el._config.front, bin: { ...b, day, from: 0 } } });
      el.hass = hass;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
  }, bin);
  await button.click();
  expect(await calls(page)).toMatchObject([{ service: 'input_boolean.turn_on', target: bin.entity }]);
});

test('the page is dark until its house says its look, after coming back too', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const ground = () => page.locator('khe-house-page .page').evaluate((el) => getComputedStyle(el).getPropertyValue('--ground').trim());
  await expect.poll(ground).not.toBe('');
  const dark = await ground();
  await page.evaluate(() => { (window as any).page._house.dispatchEvent(new CustomEvent('house3d-look', { detail: { look: 'baked', night: false }, bubbles: true, composed: true })); });
  await expect.poll(ground).not.toBe(dark);
  await page.evaluate(() => { const el = (window as any).page; el.remove(); document.body.append(el); });
  await expect.poll(ground).toBe(dark);
});

test('put back by the tab of HA it opens on its front, and with a place in the address there', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const back = (hash: string) => page.evaluate((h) => { const el = (window as any).page; el.remove(); history.replaceState(null, '', `/trial.html${h}`); document.body.append(el); return el._place; }, hash);
  await press(page, 'go-energia');
  expect(await back('#energia')).toBe('energia');
  expect(await back('')).toBe('maja');
  await expect(page.locator('khe-house-page nav [data-k="go-maja"]')).toHaveAttribute('aria-current', '');
});

test("the settings lead to today's settings pages and to HA's own menu", async ({ page }) => {
  await page.setViewportSize(SIZES[1]);
  await open(page);
  await press(page, 'set');
  const links = page_.settings.links.map((l: any) => l.path);
  for (const i of links.keys()) {
    await press(page, `l${i}`);
    // the old pages are left with the panel closed
    if (page_.settings.links[i].leaves) await press(page, 'set');
  }
  expect(links).toContain('/lovelace/kodu');
  expect((await calls(page)).map((c) => [c.service, c.path])).toEqual(links.map((p: string) => ['navigate', p]));
  await press(page, 'menu');
  expect(await calls(page)).toEqual([{ service: 'menu' }]);
});

// what the 3D card sends when the car is tapped; whether the page took it
const tapCar = (page: Page): Promise<boolean> => page.evaluate(() => !(window as any).page.shadowRoot.querySelector('house3d-card').dispatchEvent(new CustomEvent('house3d-car', { bubbles: true, composed: true, cancelable: true })));

test("a tap on the car opens its panel over any place, and every way back closes it", async ({ page }) => {
  for (const size of [SIZES[0], SIZES[2]]) {
    await page.setViewportSize(size);
    await open(page, '?stub');
    const panel = page.locator('khe-house-page .set'), place = page.locator('khe-house-page .page');
    const stage = () => page.evaluate(() => { const s = (window as any).page.shadowRoot.querySelector('house3d-card').stage; return [s.place.azimuth, s.mode]; });
    expect(await tapCar(page)).toBe(true);
    await expect(panel).toContainText('Lukustamata');
    await expect(panel).toHaveAttribute('aria-label', 'Auto');
    expect(await panel.innerText()).not.toMatch(/undefined|NaN|null/);
    await expect(page.locator('khe-house-page .front')).toBeHidden();
    await press(page, 'x');
    await expect(panel).toBeHidden();
    await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
    // the open rooms close their roof while the car is looked at
    await press(page, 'go-kliima');
    expect((await stage())[1]).toBe('open');
    await tapCar(page);
    await expect(panel).toBeVisible();
    expect((await stage())[1]).toBe('roof');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect.poll(async () => (await stage())[1]).toBe('open');
    // from the settings it takes their entry: one step back closes both
    await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
    await press(page, 'set');
    await press(page, 'car');
    await expect(panel).toContainText('Lukustamata');
    await page.evaluate(() => history.back());
    await expect(panel).toBeHidden();
    await expect(place).toHaveAttribute('data-place', 'kliima');
    await tapCar(page);
    await press(page, 'go-maja');
    await expect(panel).toBeHidden();
    await expect(place).toHaveAttribute('data-place', 'maja');
  }
});

test('the car locks after a question, its button goes once it is locked, and what is wrong is named', async ({ page }) => {
  await page.setViewportSize(SIZES[2]);
  await open(page, '?stub');
  const panel = page.locator('khe-house-page .set'), set = (e: string, s: string) => page.evaluate(([a, b]) => (window as any).sim.set(a, b), [e, s]);
  await tapCar(page);
  await calls(page);
  await press(page, 'lock');
  expect(await calls(page)).toMatchObject([{ service: 'lock.lock', target: 'lock.demo_car', confirm: 'Kas lukustada auto?' }]);
  await set('lock.demo_car', 'locked');
  await expect(panel).toContainText('Lukus');
  await expect(page.locator('khe-house-page [data-k="lock"]')).toHaveCount(0);
  await set('binary_sensor.demo_car_washer', 'on');
  await expect(panel).toContainText('kontrolli: aknapesuvedelik');
  await set('binary_sensor.demo_car_tyres', 'unknown');
  await expect(panel).toContainText('pole teada');
  await set('lock.demo_car', 'unavailable');
  await expect(panel).toContainText('Auto ei vasta');
  await expect(panel).toContainText('uksed ja aknad kinni');
  await expect(page.locator('khe-house-page [data-k="lock"]')).toHaveCount(0);
});

test('the car opened over a sheet drawn down or a page put back leaves the place as it was', async ({ page }) => {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await open(page, '?stub');
    const panel = page.locator('khe-house-page .set'), place = page.locator('khe-house-page .page');
    await press(page, 'go-ou');
    await page.evaluate(() => (window as any).page._lower(true));
    await expect(place).toHaveClass(/down/);
    await tapCar(page);
    await expect(panel).toBeVisible();
    await expect(place).not.toHaveClass(/down/);
    // the panel can be read to its end, over the places' buttons on a phone
    const left = await panel.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      const wide = el.closest('.page')!.classList.contains('wide'), nav = el.closest('.page')!.querySelector('nav')!.getBoundingClientRect().top;
      return (wide ? el.getBoundingClientRect().bottom : nav) - el.querySelector('.slot:last-child .sec')!.lastElementChild!.getBoundingClientRect().bottom;
    });
    expect(left).toBeGreaterThanOrEqual(0);
    // HA takes the page out and puts it back, as on a way to another view
    await page.evaluate(() => { const el = (window as any).page, at = el.parentNode; el.remove(); at.append(el); });
    await expect(panel).toContainText('Lukustamata');
    await press(page, 'x');
    await expect(panel).toBeHidden();
    await expect(place).toHaveAttribute('data-place', 'ou');
    await expect(place).not.toHaveClass(/down/);
  }
});

test("what is tapped or drawn beside the car's panel leaves the place under it alone", async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const place = page.locator('khe-house-page .page');
  const house = (type: string, detail: unknown) => page.evaluate(([t, d]) => { (window as any).page._house.dispatchEvent(new CustomEvent(t as string, { detail: d, bubbles: true, composed: true })); }, [type, detail] as const);
  const room = () => page.evaluate(() => (window as any).page._house.stage.room);
  await press(page, 'go-toad');
  const id = page_.house.model.rooms[0].id;
  await house('house3d-room', { room: id });
  expect(await room()).toBe(id);
  await tapCar(page);
  expect(await room()).toBe(null);
  await house('house3d-room', { room: null });
  await press(page, 'x');
  await expect.poll(room).toBe(id);
  await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
  await press(page, 'go-ou');
  await tapCar(page);
  await house('house3d-item', { id: page_.house.model.future.items[0].id });
  expect(await page.locator('khe-house-page .scroll').evaluate((el) => getComputedStyle(el).overflowY)).toBe('hidden');
  await press(page, 'x');
  await expect(page.locator('khe-house-page .set')).toBeHidden();
  await expect(place).not.toHaveClass(/down/);
});

test('late in the evening the unlocked car is said in every place, and a tap there opens it', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.clock.setSystemTime(new Date('2026-11-12T22:10:00+02:00'));
  await open(page, '?stub');
  const pill = page.locator('khe-house-page [data-k="car-late"]'), set = (e: string, s: string) => page.evaluate(([a, b]) => (window as any).sim.set(a, b), [e, s]);
  await expect(pill).toHaveCount(0);
  await set('device_tracker.test_car', 'home');
  await expect(pill).toHaveText('Auto lukustamata');
  for (const p of PLACES) {
    await press(page, `go-${p}`);
    await expect(pill).toBeVisible();
  }
  await press(page, 'car-late');
  await expect(page.locator('khe-house-page .set')).toHaveAttribute('aria-label', 'Auto');
  await set('lock.demo_car', 'locked');
  await expect(pill).toHaveCount(0);
});

test('a page without a car leaves the tap on it alone', async ({ page }) => {
  await page.route('**/trial.json', (r) => r.fulfill({ json: { ...page_, car: undefined } }));
  await open(page, '?stub');
  expect(await tapCar(page)).toBe(false);
  await expect(page.locator('khe-house-page .set')).toBeHidden();
  await press(page, 'set');
  await expect(page.locator('khe-house-page [data-k="car"]')).toHaveCount(0);
});

test('a finger pulls the sheet up from anywhere on it', async ({ page, browserName }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  await press(page, 'go-energia');
  const sheet = page.locator('khe-house-page .sheet'), scroll = page.locator('khe-house-page .scroll');
  // what WebKit on a phone needs to scroll it, which no desktop browser shows: a sideways pixel of its own
  expect(await sheet.evaluate((el) => [el.scrollWidth - el.clientWidth, getComputedStyle(el).overflowX, el.scrollHeight - el.clientHeight])).toEqual([1, 'scroll', 0]);
  if (browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  for (const at of ['.big b', '.plot']) {
    // asked again until it holds: the drag before still rolls on
    await expect.poll(() => page.evaluate(() => { const p = (window as any).page; p._lower(false); return new Promise((r) => setTimeout(() => r(p._el.scroll.scrollTop - p._drop), 150)); })).toBe(0);
    const from = await scroll.evaluate((el) => el.scrollTop);
    const box = (await sheet.locator(at).first().boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 15; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 10 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop), { message: at }).toBeGreaterThan(from + 80);
  }
});

test('a sheet over the whole house rests it, and a room is gone into and left', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const stage = (): Promise<any> => page.evaluate(() => (window as any).page._house.stage);
  const scroll = (to: number) => page.locator('khe-house-page .scroll').evaluate((el, y) => { el.scrollTop = y; }, to);
  const tap = (room: string | null) => page.evaluate((r) => { (window as any).page._house.dispatchEvent(new CustomEvent('house3d-room', { detail: { room: r }, bubbles: true, composed: true })); }, room);
  await press(page, 'go-toad');
  await scroll(1e5);
  await expect.poll(async () => (await stage()).covered).toBe(true);
  await scroll(await page.evaluate(() => (window as any).page._drop));
  await expect.poll(async () => (await stage()).covered).toBe(false);
  await tap('r1');
  expect((await stage()).room).toBe('r1');
  const { turn } = await stage();
  await tap(null);
  expect(await stage()).toMatchObject({ room: null, turn: turn + 1 });
  // a room is a place of Toad alone
  await press(page, 'go-kliima');
  await tap('r1');
  expect((await stage()).room).toBe(null);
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
  for (const [width, height, left] of [[1480, 924, 0], [1480, 924, 256], [1280, 800, 0], [1024, 768, 0], [844, 390, 0]]) {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.evaluate((l) => { document.body.style.paddingLeft = `${l}px`; window.dispatchEvent(new Event('resize')); }, left);
    for (const [p, down] of [...PLACES.flatMap((p) => [[p, false], [p, true]]), ['maja', false]] as [string, boolean][]) {
      if (down) await page.locator('khe-house-page .grip').click();
      else await press(page, `go-${p}`);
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

test("a notification's address opens its place on the page already open, over the settings and a history sheet too", async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const place = page.locator('khe-house-page .page');
  // as HA's navigate() does it
  const to = (hash: string) => page.evaluate((h) => { history.pushState(null, '', `${location.pathname}${location.search}${h}`); window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } })); }, hash);
  await to('#energia');
  await expect(place).toHaveAttribute('data-place', 'energia');
  await press(page, 'set');
  await to('#kliima');
  await expect(place).toHaveAttribute('data-place', 'kliima');
  await expect(page.locator('khe-house-page .set')).toBeHidden();
  await press(page, 'room');
  await to('#energia');
  await expect(place).toHaveAttribute('data-place', 'energia');
  await expect(page.locator('khe-house-page dialog[open]')).toHaveCount(0);
  await page.evaluate(() => history.back());
  await expect(place).toHaveAttribute('data-place', 'kliima');
});

test('a step back closes what lies on top, then goes to the place before, and only then leaves the page', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.goto('/trial.json');
  await open(page, '?stub');
  const place = page.locator('khe-house-page .page'), sheet = page.locator('khe-house-page dialog[open]'), panel = page.locator('khe-house-page .set');
  const back = () => page.evaluate(() => history.back());
  await press(page, 'go-kliima');
  await press(page, 'go-energia');
  await back();
  await expect(place).toHaveAttribute('data-place', 'kliima');
  await press(page, 'room');
  await expect(sheet).toBeVisible();
  await back();
  await expect(sheet).toHaveCount(0);
  await expect(place).toHaveAttribute('data-place', 'kliima');
  // closed by hand it leaves no entry behind
  await press(page, 'room');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
  await back();
  await expect(place).toHaveAttribute('data-place', 'maja');
  await press(page, 'set');
  await back();
  await expect(panel).toBeHidden();
  await press(page, 'set');
  await press(page, 'x');
  await expect.poll(() => page.evaluate(() => history.state)).toBe(null);
  // a place opened from the settings takes their entry
  await press(page, 'set');
  await press(page, 'go-ou');
  await back();
  await expect(place).toHaveAttribute('data-place', 'maja');
  await expect(panel).toBeHidden();
  await back();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/trial.json');
});

test('what is pressed while a layer closes is not undone, and the settings close on every step back', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const place = page.locator('khe-house-page .page'), panel = page.locator('khe-house-page .set'), sheet = page.locator('khe-house-page dialog[open]');
  const state = () => page.evaluate(() => history.state?.kheOver ?? 0);
  // both presses in one moment, before the step back has been made
  const both = (a: string, b: string) => page.evaluate(([a, b]) => { for (const k of [a, b]) (window as any).page.shadowRoot.querySelector(`[data-k="${k}"]`).click(); }, [a, b]);
  await press(page, 'set');
  await both('x', 'go-ou');
  await expect(place).toHaveAttribute('data-place', 'ou');
  await page.waitForTimeout(700);
  await expect(place).toHaveAttribute('data-place', 'ou');
  await page.evaluate(() => history.back());
  await expect(place).toHaveAttribute('data-place', 'maja');
  // a step forward onto the settings' old entry, and the settings opened there
  await press(page, 'set');
  await press(page, 'x');
  await expect.poll(state).toBe(0);
  await page.evaluate(() => history.forward());
  await page.waitForTimeout(300);
  await expect(panel).toBeHidden();
  await press(page, 'set');
  await page.evaluate(() => history.back());
  await expect(panel).toBeHidden();
  // one of HA's dialogs closed over another keeps the settings open under both
  await press(page, 'set');
  await page.evaluate(() => { history.pushState({ dialog: 'a' }, ''); history.pushState({ dialog: 'b' }, ''); history.back(); });
  await page.waitForTimeout(300);
  await expect(panel).toBeVisible();
  await page.evaluate(() => history.back());
  await page.waitForTimeout(300);
  await expect(panel).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(panel).toBeHidden();
  // a scenario moves on from under a sheet
  await press(page, 'go-kliima');
  await press(page, 'room');
  await expect(sheet).toBeVisible();
  await page.evaluate(() => (window as any).page.goTo('energia'));
  await expect(place).toHaveAttribute('data-place', 'energia');
  await expect(sheet).toHaveCount(0);
  await page.evaluate(() => history.back());
  await expect(place).toHaveAttribute('data-place', 'maja');
});

test("a sheet's way on to HA's own dialog waits until the sheet has left the history", async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '#kliima');
  await press(page, 'room');
  await calls(page);
  const length = await page.evaluate(() => { const w = window as any; w.page.addEventListener('hass-action', () => { w.stateThen = history.state; }); return history.length; });
  await page.locator('khe-house-page dialog [data-s="more"]').click();
  await expect.poll(() => calls(page)).toMatchObject([{ service: 'more-info' }]);
  expect(await page.evaluate(() => [(window as any).stateThen, history.length])).toEqual([null, length]);
  // and the controls answer at once again
  await press(page, 'boost');
  expect((await calls(page)).length).toBe(1);
});

test('the front page\'s hot water opens Kliima at the hot water, the others at its top', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  await press(page, 'v0');
  const boost = page.locator('khe-house-page [data-k="boost"]'), nav = page.locator('khe-house-page nav');
  await expect.poll(async () => (await boost.boundingBox())!.y + 48 < (await nav.boundingBox())!.y).toBe(true);
  await expect.poll(async () => (await page.locator('khe-house-page [data-k="tank"]').boundingBox())!.y).toBeGreaterThan(0);
  await press(page, 'go-maja');
  await press(page, 'v1');
  await expect.poll(() => page.evaluate(() => { const p = (window as any).page; return p._el.scroll.scrollTop - p._drop; })).toBe(0);
});

test('a drizzle too small to round is not called 0 mm', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  const rain = page_.ou.weather.rain;
  await page.evaluate((id) => { const el = (window as any).page, h = el.hass; el.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state: '0.03' } } }; }, rain);
  await press(page, 'go-ou');
  await expect(page.locator('khe-house-page .sheet .big').first()).toContainText('<0,1 mm');
  // a word instead of a number is written as it is, and is not called dry
  await page.evaluate((id) => { const el = (window as any).page, h = el.hass; el.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state: 'None' } } }; }, rain);
  await expect(page.locator('khe-house-page .sheet .big').first()).toContainText('None');
  await expect(page.locator('khe-house-page .sheet .big').first()).not.toContainText('Kuiv');
});

test("the TV's line says its running session's length only when it is not all of today", async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?stub');
  await press(page, 'go-toad');
  const { tv } = page_.toad, said = page.locator('khe-house-page [data-k="tvh"] small');
  const before = (seconds: number) => page.evaluate(([e, list, s]) => {
    const el = (window as any).page, h = el.hass, now = Math.floor(Date.now() / 1000), day = new Date().toLocaleDateString('sv', { timeZone: h.config.time_zone });
    el.hass = { ...h, states: { ...h.states, [e as string]: { ...h.states[e as string], state: 'on' }, [list as string]: { state: day, attributes: { seansid: [{ app: 'A', start: now - 1300, end: now - 1300 + (s as number) }, { app: 'B', start: now - 600, end: null }] } } } };
  }, [tv.entity, tv.sessions, seconds] as const);
  await before(1);
  await expect(said).toHaveText(/^alates \d\d:\d\d$/);
  await before(300);
  await expect(said).toHaveText(/^10 min, alates \d\d:\d\d$/);
  // the picked day's list, today's here: a session of a minute or more by the clock, the running one first
  await press(page, 'tw6');
  const lines = page.locator('khe-house-page .lane').filter({ hasText: '–' });
  await expect(lines).toHaveText([/^\d\d:\d\d–praeguB10 min$/, /^\d\d:\d\d–\d\d:\d\dA5 min$/]);
});

test('what is wrong or armed pushes the front page\'s values down instead of covering them', async ({ page }) => {
  await page.setViewportSize(SIZES[2]);
  await open(page);
  const gap = () => page.locator('khe-house-page').evaluate((el) => { const q = (s: string) => el.shadowRoot!.querySelector(s)!.getBoundingClientRect(); return q('.vals').top - q('.wx').bottom; });
  await expect(page.locator('khe-house-page .pills button').first()).toBeVisible();
  await expect.poll(gap).toBeGreaterThanOrEqual(8);
});

test('the sheet goes down in every place, and Õu keeps the house\'s time, season and layers there', HOUSE, async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page, '?house');
  const at = (f: string): Promise<any> => page.evaluate((k) => { const p = (window as any).page; return ({ low: p._low, up: p._el.scroll.scrollTop - p._drop, when: p._ui.when ?? null, inset: p._house?.stage?.inset.bottom, layers: p._house?.scene?.layers, time: p._house?._time?.getHours() ?? null, season: p._house?.scene?.season, today: p._house?.scene?.today } as any)[k]; }, f);
  await expect.poll(() => at('layers'), { timeout: 60000 }).toBeTruthy();
  const sheet = page.locator('khe-house-page .sheet'), strip = page.locator('khe-house-page .mdl');
  for (const p of PLACES) {
    await press(page, `go-${p}`);
    await expect.poll(() => at('up')).toBe(0);
    const inset = await at('inset');
    await sheet.locator('.grab').click();
    await expect.poll(() => at('low'), { message: p }).toBe(true);
    await expect.poll(() => at('inset')).toBeLessThan(inset - 60);
    if (p === 'ou') continue;
    await expect(strip).toBeHidden();
    // the place's own button brings it back up
    await press(page, `go-${p}`);
    await expect.poll(() => at('up')).toBe(0);
    await expect.poll(() => at('low')).toBe(false);
  }
  await expect(strip).toBeVisible();
  // clear of the places' buttons
  expect(await strip.evaluate((el) => (el.getRootNode() as ShadowRoot).querySelector('nav')!.getBoundingClientRect().top - el.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
  const slider = strip.locator('.sl'), box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + 20, { steps: 4 });
  await page.mouse.up();
  expect(await at('time')).toBeGreaterThanOrEqual(17);
  await expect(page.locator('khe-house-page .wx .t')).toBeHidden();
  const other = (await at('today')) === 'summer' ? 'autumn' : 'summer';
  await press(page, `m-${other}`);
  await expect.poll(() => at('season')).toBe(other);
  await press(page, 'm-bare');
  await expect.poll(() => at('season')).toBe('bare');
  // another place stands in the present
  await press(page, 'go-kliima');
  expect([await at('when'), await at('season'), await at('low')]).toEqual([null, await at('today'), false]);
  await press(page, 'go-ou');
  await expect.poll(() => at('up')).toBe(0);
  await sheet.locator('.grab').click();
  await expect.poll(() => at('low')).toBe(true);
  await press(page, `m-${other}`);
  await press(page, 'm-future');
  await expect(strip.locator('[data-k="m-future"]')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => { const h = (window as any).page._house; h.dispatchEvent(new CustomEvent('house3d-item', { detail: { id: h._config.model.future.items[0].id }, bubbles: true, composed: true })); });
  await expect(strip.locator('.item h2')).not.toBeEmpty();
  await press(page, 'm-shut');
  await expect(strip.locator('.ctrl')).toBeVisible();
  // a story told meanwhile gives its own hour back to the house
  await page.evaluate(() => { const h = (window as any).page._house; h.setScene({ time: new Date(new Date().setHours(3, 0, 0, 0)) }); });
  await press(page, 'm-now');
  expect(await at('time')).toBe(3);
  await page.evaluate(() => (window as any).page._house.clearScene());
  await press(page, `m-${other}`);
  // left alone it comes back up by itself, not before
  await page.evaluate(() => (window as any).page._idle());
  expect(await at('low')).toBe(true);
  await page.evaluate(() => { const p = (window as any).page; p._touched = Date.now() - 6 * 60e3; p._idle(); });
  await expect.poll(() => at('low')).toBe(false);
  expect(await at('season')).toBe(await at('today'));
  await sheet.locator('.grab').click();
  await expect.poll(() => at('low')).toBe(true);
  // up again the house stands in the present; a layer stays as it was switched
  await sheet.locator('.grab').click();
  await expect.poll(() => at('low')).toBe(false);
  expect([await at('when'), await at('time'), await at('season')]).toEqual([null, null, await at('today')]);
  await expect(page.locator('khe-house-page .wx .t')).toBeVisible();
  await expect.poll(async () => (await at('layers')).find((l: any) => l.id === 'future').on).toBe(true);
});

// `how` stands in for HA: it takes the call and says nothing, refuses it, or passes it on
const ha = (page: Page, how: 'silent' | 'refuse' | 'pass'): Promise<void> => page.evaluate((h) => {
  const el = (window as any).page, w = window as any;
  w.answer = h;
  if (w.real) return;
  w.real = el.hass.callService;
  const wrap = (hass: any) => ({ ...hass, callService: (...a: any[]) => { if (w.answer === 'pass') return w.real(...a); w.calls.push({ service: `${a[0]}.${a[1]}`, data: a[2] }); return w.answer === 'refuse' ? Promise.reject(new Error('no')) : Promise.resolve(); } });
  w.sim.subscribe(() => { el.hass = wrap(el.hass); });
  el.hass = wrap(el.hass);
}, how);
const turn = (page: Page, entity: string, on: boolean): Promise<void> => page.evaluate(([e, v]) => { (window as any).sim.callService('homeassistant', v ? 'turn_on' : 'turn_off', { entity_id: e }); }, [entity, on] as const);

test('a switch moves at once, and goes back when nobody answers', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.clock.install();
  await open(page);
  await press(page, 'go-ou');
  await page.clock.runFor(500);
  const rule = page_.ou.rules[0], sw = page.locator('khe-house-page [data-k="rule0"]'), said = page.locator('khe-house-page .ctl', { has: page.locator('[data-k="rule0"]') }).locator('small');
  const state = (): Promise<string> => page.evaluate((e) => (window as any).sim.states[e].state, rule.entity);
  const was = (await state()) === 'on', flip = String(!was), back = String(was);
  await ha(page, 'silent');
  await calls(page);
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', flip);
  expect(await calls(page)).toEqual([{ service: `homeassistant.turn_${was ? 'off' : 'on'}`, data: { entity_id: rule.entity } }]);
  await page.clock.runFor(34_000);
  await expect(sw).toHaveAttribute('aria-checked', flip);
  await page.clock.runFor(1_500);
  await expect(sw).toHaveAttribute('aria-checked', back);
  await expect(said).toHaveText('Ei õnnestunud');
  // late, but it came: the switch says what is, and nothing of a failure
  await turn(page, rule.entity, !was);
  await page.clock.runFor(100);
  await expect(sw).toHaveAttribute('aria-checked', flip);
  await expect(said).not.toHaveText('Ei õnnestunud');
  // pressed, and the place left before the answer: it is no failure to come back to
  await sw.click();
  await press(page, 'go-maja');
  await turn(page, rule.entity, was);
  await page.clock.runFor(40_000);
  await press(page, 'go-ou');
  await page.clock.runFor(500);
  await expect(sw).toHaveAttribute('aria-checked', back);
  await expect(said).not.toHaveText('Ei õnnestunud');
  await calls(page);
  // refused it goes back at once, and says so for a minute
  await ha(page, 'refuse');
  await sw.click();
  await page.clock.runFor(100);
  await expect(sw).toHaveAttribute('aria-checked', back);
  await expect(said).toHaveText('Ei õnnestunud');
  await page.clock.runFor(61_000);
  await expect(said).not.toHaveText('Ei õnnestunud');
  // answered it stays
  await ha(page, 'pass');
  await sw.click();
  await page.clock.runFor(40_000);
  await expect(sw).toHaveAttribute('aria-checked', flip);
  await expect(said).not.toHaveText('Ei õnnestunud');
  // pressed again before the answer both are written, and the answer to the first does not move it back
  await ha(page, 'silent');
  await calls(page);
  await sw.click();
  await sw.click();
  const [first, second] = was ? ['on', 'off'] : ['off', 'on'];
  expect((await calls(page)).map((c) => c.service)).toEqual([`homeassistant.turn_${first}`, `homeassistant.turn_${second}`]);
  await turn(page, rule.entity, first === 'on');
  await page.clock.runFor(100);
  await expect(sw).toHaveAttribute('aria-checked', flip);
  await turn(page, rule.entity, second === 'on');
  await page.clock.runFor(40_000);
  await expect(sw).toHaveAttribute('aria-checked', flip);
  await expect(said).not.toHaveText('Ei õnnestunud');
});

test('one light has one press on its way: its brightness and its tone take over from its switch', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.clock.install();
  await open(page);
  await press(page, 'go-toad');
  await page.clock.runFor(500);
  const { entity, tone, tones } = page_.toad.light, sw = page.locator('khe-house-page [data-k="light-on"]'), said = page.locator('khe-house-page .ctl', { has: page.locator('[data-k="light-on"]') });
  const at = (t: string) => page.locator(`khe-house-page [data-k="light-tone-${t}"]`);
  const state = (e: string, v: string): Promise<void> => page.evaluate(([id, to]) => { const el = (window as any).page, st = el.hass.states; el.hass = { ...el.hass, states: { ...st, [id!]: { ...st[id!], state: to } } }; }, [e, v]);
  await turn(page, entity, true);
  await state(tone, tones[0]);
  await page.clock.runFor(100);
  await ha(page, 'silent');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await page.locator('khe-house-page [data-sl="light"]').press('ArrowRight');
  await page.clock.runFor(100);
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await at(tones[3]).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  // a press that lights it stands while its brightness and its tone are asked for
  await turn(page, entity, false);
  await page.clock.runFor(100);
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await page.locator('khe-house-page [data-sl="light"]').press('ArrowRight');
  await at(tones[2]).click();
  await page.clock.runFor(100);
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await turn(page, entity, true);
  await at(tones[3]).click();
  // the lamps change one by one: for a moment the tone is none of them, and what was pressed stands
  await state(tone, 'unknown');
  await page.clock.runFor(100);
  await expect(at(tones[3])).toHaveAttribute('aria-pressed', 'true');
  await expect(at(tones[3])).toBeEnabled();
  await page.clock.runFor(36_000);
  await expect(said).toContainText('Ei õnnestunud');
  await state(tone, tones[3]);
  await page.clock.runFor(100);
  await expect(said).not.toContainText('Ei õnnestunud');
});

test('Õu says what falls now, what may, and nothing of a chart without rain', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.clock.install();
  await open(page, '?stub');
  await press(page, 'go-ou');
  const big = page.locator('khe-house-page .sheet .big').first(), plot = page.locator('khe-house-page [data-plot="rain"]'), { rain, entity } = page_.ou.weather;
  // the forecast's first hour as given, the rest dry; it is asked for once an hour, so an hour goes by
  const weather = async (now: string, first: object) => { await page.clock.fastForward('01:00:00'); await page.evaluate(([id, w, v, f]) => {
    const el = (window as any).page, t0 = Math.floor(Date.now() / 36e5) * 36e5, st = el.hass.states;
    const forecast = Array.from({ length: 24 }, (_, i) => ({ datetime: new Date(t0 + i * 36e5).toISOString(), condition: 'cloudy', precipitation: 0, temperature: 3, ...(i ? {} : (f as object)) }));
    const real = el.hass.callWS;
    el.hass = { ...el.hass, states: { ...st, [id as string]: { ...st[id as string], state: v } }, callWS: (m: any) => (m.type === 'call_service' && m.domain === 'weather' ? Promise.resolve({ response: { [w as string]: { forecast } } }) : real(m)) };
  }, [rain, entity, now, first] as const); await page.clock.runFor(200); };
  await weather('0.4', { condition: 'rainy', precipitation: 0.4 });
  await expect(big).toContainText('Sajab');
  await expect(plot).toBeVisible();
  // an hour is picked, and the forecast that comes next has no rain to pick from
  await plot.click();
  await page.mouse.move(0, 0);
  await page.clock.runFor(100);
  await expect(big).toContainText('Kell');
  await weather('0', {});
  await expect(big).toContainText('Kuiv');
  await expect(big).not.toContainText('Kell');
  await expect(plot).toHaveCount(0);
  await weather('0', { condition: 'snowy' });
  await expect(big).toContainText('Võib sadada');
});

test('the roof says what it was sent, for ten minutes', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await page.clock.install();
  await open(page);
  await press(page, 'go-ou');
  await page.clock.runFor(500);
  const said = page.locator('khe-house-page [role="status"]');
  await expect(said).toHaveText('Katus ei teata, kas ta on lahti või kinni.');
  await press(page, 'roof2');
  await page.clock.runFor(100);
  await expect(said).toHaveText(/^Sulge: käsk saadetud \d\d:\d\d$/);
  await ha(page, 'refuse');
  await press(page, 'roof0');
  await page.clock.runFor(100);
  await expect(said).toHaveText('Ava: ei õnnestunud');
  await page.clock.runFor(11 * 60e3);
  await expect(said).toHaveText('Katus ei teata, kas ta on lahti või kinni.');
});

test('each part of the alarm says how it stands and leads to its dialog', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  await press(page, 'go-toad');
  const a = page_.toad.alarms[0].entity, row = page.locator('khe-house-page [data-k="a0"]');
  for (const [s, text] of [['disarmed', 'valvest maas'], ['armed_night', 'öö valves'], ['armed_vacation', 'valves'], ['pending', 'sisenemise viivitus'], ['triggered', 'häire'], ['unavailable', 'pole teada']]) {
    await page.evaluate(([e, v]) => { const el = (window as any).page, st = el.hass.states; el.hass = { ...el.hass, states: { ...st, [e!]: { ...st[e!], state: v } } }; }, [a, s]);
    await expect(row.locator('small'), s).toHaveText(text!);
  }
  await calls(page);
  await row.click();
  expect(await calls(page)).toMatchObject([{ service: 'more-info', entity: a }]);
});

test('the front marks the devices but the one whose value it says, and a switch in the settings takes them off for good', async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  const marks = (): Promise<any> => page.evaluate(() => { const p = (window as any).page, { markers, unmarked } = p._house.stage; return [markers, unmarked]; });
  await open(page, '?stub');
  const front = [page_.front.outdoor.entity], devices: any[] = page_.house.model.devices, yard = devices.filter((d) => !page_.house.model.rooms.some((r: any) => r.id === d.room) && d.type !== 'motion').map((d) => d.entity);
  expect(await marks()).toEqual([true, front]);
  await press(page, 'set');
  await press(page, 'marks');
  await expect(page.locator('khe-house-page [data-k="marks"]')).toHaveAttribute('aria-checked', 'false');
  expect(await marks()).toEqual([false, front]);
  await press(page, 'x');
  // Toad marks the rooms' all the same, and none of the yard's but its motion
  expect(yard).toEqual(expect.arrayContaining(devices.filter((d) => ['camera', 'cover'].includes(d.type)).map((d) => d.entity)));
  await press(page, 'go-toad');
  await expect.poll(marks).toEqual([true, yard]);
  await open(page, '?stub');
  await press(page, 'go-maja');
  await expect.poll(marks).toEqual([false, front]);
});

test('a wide screen puts the panel aside by its button, and a phone on its side too', async ({ page }) => {
  for (const size of [SIZES[2], { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await open(page, '?stub');
    const grip = page.locator('khe-house-page .grip'), sheet = page.locator('khe-house-page .sheet'), inset = (): Promise<any> => page.evaluate(() => (window as any).page._house.stage.inset);
    await expect(grip).toBeHidden();
    await press(page, 'go-kliima');
    expect((await inset()).right).toBeGreaterThan(100);
    await grip.click();
    await expect(sheet).toBeHidden();
    expect((await inset()).right ?? 0).toBe(0);
    await grip.click();
    await expect(sheet).toBeVisible();
    // another place comes with its panel
    await grip.click();
    await press(page, 'go-ou');
    await expect(sheet).toBeVisible();
  }
});

test('the front stands closer on a large screen, and flies when the page grows into one', async ({ page }) => {
  const stage = (): Promise<any> => page.evaluate(() => { const { place, home, turn } = (window as any).page._house.stage; return { place, home, turn }; });
  await page.setViewportSize({ width: 1200, height: 800 });
  await open(page, '?stub');
  const small = await stage();
  expect(small).toMatchObject({ place: 'home', home: true });
  await page.setViewportSize({ width: 1480, height: 924 });
  await expect.poll(async () => (await stage()).turn).toBeGreaterThan(small.turn);
  const large = await stage();
  expect(large).toMatchObject({ place: { azimuth: 25, elevation: 27 }, home: true });
  // a size that keeps the framing keeps the camera where the hand left it
  await page.setViewportSize({ width: 1600, height: 924 });
  await page.waitForTimeout(300);
  expect((await stage()).turn).toBe(large.turn);
});

test('a finger drawn up or down over a slider leaves it as it was', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'touch by CDP');
  await page.setViewportSize(SIZES[2]);
  await open(page);
  await press(page, 'go-ou');
  await calls(page);
  const box = (await page.locator('khe-house-page [data-sl="pergola"]').boundingBox())!, x = box.x + box.width / 2, y = box.y + 20;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i, y: y + i * 6 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(await calls(page)).toEqual([]);
  expect(await page.evaluate(() => (window as any).page._holding)).toBe(false);
});

test('put back by HA the sheet stands as the page opens, and an item tapped with the sheet up brings it down', HOUSE, async ({ page }) => {
  await page.setViewportSize(SIZES[1]);
  await open(page, '?house');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const at = (): Promise<any> => page.evaluate(() => { const p = (window as any).page; return { low: p._low, up: Math.round(p._el.scroll.scrollTop - p._drop), when: p._ui.when ?? null, item: p._ui.item ?? null }; });
  const ready = () => expect.poll(() => page.evaluate(() => !!(window as any).page._house?._view), { timeout: 60000 }).toBe(true);
  await press(page, 'go-ou');
  await ready();
  await page.evaluate(() => { const h = (window as any).page._house; h.dispatchEvent(new CustomEvent('house3d-item', { detail: { id: h._config.model.future.items[0].id }, bubbles: true, composed: true })); });
  await expect(page.locator('khe-house-page .item h2')).toBeVisible();
  await expect.poll(async () => { const { low, up } = await at(); return low && up < 0; }).toBe(true);
  await press(page, 'm-shut');
  await page.evaluate(() => (window as any).page._moment({ q: 88 }));
  // what is wrong is still said over the house in another hour
  expect(await page.evaluate(() => { const p = (window as any).page, el = document.createElement('span'); el.className = 'pills'; p._page.classList.add('then'); p._el.wx.append(el); const v = getComputedStyle(el).visibility; el.remove(); return v; })).toBe('visible');
  await page.evaluate(() => { const p = (window as any).page; p.remove(); document.body.append(p); });
  await expect.poll(at).toEqual({ low: false, up: 0, when: null, item: null });
  await ready();
  expect(await page.evaluate(() => (window as any).page._house._time)).toBe(null);
});

test('the strip on a wide screen and on a phone on its side: whole, clear of the places, the time ending with it', HOUSE, async ({ page }) => {
  for (const size of [SIZES[2], { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await open(page, '?house');
    await expect.poll(() => page.evaluate(() => !!(window as any).page._house?.scene), { timeout: 60000 }).toBe(true);
    await press(page, 'go-ou');
    const grip = page.locator('khe-house-page .grip'), sheet = page.locator('khe-house-page .sheet'), strip = page.locator('khe-house-page .mdl');
    await grip.click();
    await expect(strip.locator('.sl')).toBeVisible();
    await expect(sheet.locator('.body')).toBeHidden();
    const [box, nav, way] = await Promise.all([sheet, page.locator('khe-house-page nav'), grip].map(async (l) => (await l.boundingBox())!));
    const apart = (a: any, b: any) => a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height;
    expect([box!.y >= 0, box!.y + box!.height <= size.height, apart(box, nav), apart(box, way)], `${size.width}x${size.height}`).toEqual([true, true, true, true]);
    await press(page, 'm-summer');
    await press(page, 'm-winter');
    await strip.locator('.sl').press('ArrowRight');
    expect(await page.evaluate(() => (window as any).page._house._time !== null)).toBe(true);
    await grip.click();
    await expect(sheet.locator('.body')).toBeVisible();
    expect(await page.evaluate(() => (window as any).page._house._time)).toBe(null);
  }
});
