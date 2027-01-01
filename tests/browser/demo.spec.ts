// The public demo in a real browser: the house page opens and its places are addresses, the stories play over it, and the 3D
// card mounts and draws in its two looks, opens and closes its sheets, switches a layer and keeps the next load's picture.
import { expect, test as base, type Locator, type Page } from '@playwright/test';

// every test fails on a page error or a console error, a CSP violation among them
const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    // WebGL2, as the tablet and phones without WebGPU draw
    await page.addInitScript(() => { delete (Navigator.prototype as { gpu?: unknown }).gpu; });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

const card = (page: Page): Locator => page.locator('house3d-card:visible').first();

/** The card's viewer is in, drawing, and its loading picture gone. */
async function drawn(c: Locator): Promise<void> {
  await expect.poll(() => c.evaluate((el: any) => (el._view && !el._view.failed && !el._veil ? el._view.backend : null)), { timeout: 150_000 }).toBe('WebGL2');
}

/** A point of the view (page pixels) where a tap would do `what`, searched on a grid. */
async function tapPoint(c: Locator, what: 'room' | 'none'): Promise<{ x: number; y: number }> {
  const point = await c.evaluate((el: any, kind: string) => {
    const r = el.shadowRoot.querySelector('.view').getBoundingClientRect();
    const spots: [number, number][] = [];
    for (let fy = 0.2; fy < 0.9; fy += 0.04) for (let fx = 0.05; fx < 0.7; fx += 0.03) spots.push([fx * r.width, fy * r.height]);
    // for a room, from the middle of the view out
    if (kind === 'room') spots.sort(([a, b], [c2, d]) => Math.hypot(a - r.width / 2, b - r.height / 2) - Math.hypot(c2 - r.width / 2, d - r.height / 2));
    for (const [x, y] of spots) {
      const tap = el._view.pick(x, y);
      // only where the canvas itself takes the pointer: not under a bar, a sheet or the corner
      const top = el.shadowRoot.elementFromPoint(r.left + x, r.top + y);
      if (kind in tap && top?.tagName === 'CANVAS') return { x: r.left + x, y: r.top + y };
    }
    return null;
  }, what);
  expect(point, `a point that taps ${what}`).not.toBeNull();
  return point!;
}

const still = (page: Page) => page.waitForTimeout(1500);

// a house that draws nothing and keeps what the demo asks of it, for the tests that are not about it: the real one takes a
// software GPU a while
const STUB = `customElements.define('house3d-card', class extends HTMLElement {
  setConfig(c) { this.config = c; } setScene(s) { (this.scenes ??= []).push(s.time); } clearScene() { (this.scenes ??= []).push(null); }
});`;
const stub = (page: Page) => page.route('**/house3d-card.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: STUB }));
// loads the real 3D house: Chromium draws it on a Mac on GitHub, since its software GPU takes minutes over it
const HOUSE = { tag: '@house' };
const WINTER = new Date('2026-12-23T10:00:00Z');
const SIZES = [{ width: 390, height: 844 }, { width: 1480, height: 924 }];
const places = (page: Page) => page.locator('khe-house-page nav button');
const here = (page: Page) => page.locator('khe-house-page nav [aria-current]');
const hash = (page: Page) => expect.poll(() => page.evaluate(() => location.hash));
const hit = (page: Page, sel: string) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });

for (const size of SIZES) for (const [lang, words, scenarios] of [['et', ['Maja', 'Toad', 'Kliima', 'Energia', 'Õu'], 'Stsenaariumid'], ['en', ['House', 'Rooms', 'Climate', 'Energy', 'Yard'], 'Scenarios']] as const) {
  test(`the demo opens with the house page, its places are addresses: ${size.width} px, ${lang}`, async ({ page }) => {
    await stub(page);
    await page.clock.setFixedTime(WINTER);
    await page.setViewportSize(size);
    await page.goto(`/index.html?lang=${lang}`);
    // what khe.ee's page around the demo hears
    await page.evaluate(() => { const w = window as any; w.heard = []; addEventListener('hashchange', () => w.heard.push(location.hash)); });
    await expect(places(page)).toHaveText([...words]);
    await expect(here(page)).toHaveText(words[0]);
    await expect(page.locator('.scene-open')).toHaveText(scenarios);
    expect(await hit(page, '.scene-open'), 'the scenarios are not under the page').toBe(true);
    // clear of everything the front page says
    const over = await page.evaluate(() => {
      const root = document.querySelector('khe-house-page')!.shadowRoot!, b = document.querySelector('.scene-open')!.getBoundingClientRect();
      return [...root.querySelectorAll('.wx span, .wx button, .who button, .vals *, .front *, nav button')].filter((el) => el.childElementCount === 0 && el.textContent!.trim()).filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }).map((el) => el.textContent);
    });
    expect(over).toEqual([]);
    for (const [i, k] of (['toad', 'kliima', 'energia', 'ou'] as const).entries()) {
      await page.locator(`khe-house-page [data-k="go-${k}"]`).click();
      await hash(page).toBe(`#${k}`);
      expect(await page.evaluate(() => (window as any).heard.at(-1))).toBe(`#${k}`);
      await expect(here(page)).toHaveText(words[i + 1]);
      await expect(page.locator('.scene-open')).toBeHidden();
    }
  });
}

test('an address of a page the house page replaced opens the place that took its contents', async ({ page }) => {
  await stub(page);
  for (const [old, place] of [['soojuspump', 'Kliima'], ['pergola', 'Õu'], ['valve', 'Toad'], ['kodu', 'Maja'], ['energia', 'Energia']]) {
    await page.goto('about:blank');
    await page.goto(`/index.html#${old}`);
    await expect(here(page)).toHaveText(place);
  }
});

test('the settings open over the page, lead to their pages and back, and its menu opens the drawer', async ({ page }) => {
  await stub(page);
  await page.setViewportSize(SIZES[0]);
  await page.goto('/index.html');
  await page.locator('khe-house-page [data-k="set"]').click();
  await expect(page.locator('khe-house-page .set')).toBeVisible();
  await expect(page.locator('.scene-open')).toBeHidden();
  await page.locator('khe-house-page .set button', { hasText: 'Ventilatsioon' }).click();
  await hash(page).toBe('#komfovent-seaded');
  await expect(page.locator('khe-house-page')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('khe-house-page')).toBeVisible();
  if (await page.locator('khe-house-page .set').isHidden()) await page.locator('khe-house-page [data-k="set"]').click();
  await page.locator('khe-house-page .set button', { hasText: 'Home Assistant' }).click();
  await page.locator('dialog[open] [data-act="scenarios"]').click();
  await expect(page.locator('dialog[open] [data-scenario]')).toHaveCount(8);
  // a story closes the settings it was started from
  await page.locator('[data-scenario="0"]').click();
  await expect(page.locator('khe-house-page .set')).toBeHidden();
  await page.locator('[data-scene="stop"]').click();
  await page.locator('[data-scene="restart"]').click();
  // and so does the drawer's way home
  await page.locator('khe-house-page [data-k="set"]').click();
  await page.locator('khe-house-page .set button', { hasText: 'Home Assistant' }).click();
  await page.locator('dialog[open] a[data-act="close"]').click();
  await expect(page.locator('khe-house-page .set')).toBeHidden();
  await expect(here(page)).toHaveText('Maja');
});

test('a link to a page only the real house has says so', async ({ page }) => {
  await stub(page);
  await page.goto('/index.html#energia');
  await page.locator('khe-house-page .sheet button', { hasText: 'Kõik mõõtjad' }).click();
  await expect(page.locator('.toast')).toBeVisible();
  await hash(page).toBe('#energia');
});

test('a story draws its own walk alone, and starts from a quiet house', async ({ page }) => {
  await stub(page);
  await page.clock.install({ time: WINTER });
  await page.goto('/index.html');
  await expect(places(page)).toHaveCount(5);
  const trail = () => page.locator('khe-house-page').evaluate((el: any) => el.shadowRoot.querySelector('house3d-card').stage.trail);
  const tell = async (n: number) => { await page.locator('.scene-open').click(); await page.locator(`[data-scenario="${n}"]`).click(); };
  // away and armed: nobody has walked
  await tell(4);
  await page.clock.runFor(3000);
  await expect(here(page)).toHaveText('Toad');
  expect(await trail()).toBeNull();
  await page.clock.runFor(16_000);
  const walked = await trail();
  expect(walked).not.toBeNull();
  // told again right after another story, it draws the same line
  await page.locator('[data-scene="restart"]').click();
  await page.locator('khe-house-page [data-k="go-maja"]').click();
  await tell(1);
  await page.clock.runFor(31_000);
  await page.locator('[data-scene="close"]').click();
  await page.locator('khe-house-page [data-k="go-maja"]').click();
  await tell(4);
  await page.clock.runFor(3000);
  expect(await trail()).toBeNull();
  await page.clock.runFor(16_000);
  expect(await trail()).toEqual(walked);
});

test('a story moves between the places, waits where the visitor went, and ends', async ({ page }) => {
  await stub(page);
  await page.clock.install({ time: new Date('2026-12-23T10:00:00Z') });
  await page.setViewportSize(SIZES[0]);
  await page.goto('/index.html');
  await expect(places(page)).toHaveCount(5);
  const scenes = () => page.locator('khe-house-page').evaluate((el: any) => el.shadowRoot.querySelector('house3d-card').scenes);
  const tell = async () => { await page.locator('.scene-open').click(); await page.locator('[data-scenario="0"]').click(); await page.clock.runFor(100); };
  await tell();
  await expect(here(page)).toHaveText('Maja');
  expect((await scenes()).at(-1)).toBeTruthy();
  // the page starts right under the story's bar
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('khe-house-page')!.shadowRoot!.querySelector('.house')!.getBoundingClientRect().top - document.querySelector('.scene')!.getBoundingClientRect().bottom))).toBe(0);
  await page.clock.runFor(10_000);
  await expect(here(page)).toHaveText('Toad');
  await page.clock.runFor(25_000);
  await expect(page.locator('[data-scene="restart"]')).toBeVisible();
  await page.locator('[data-scene="restart"]').click();
  expect((await scenes()).at(-1)).toBe(null);
  await page.locator('khe-house-page [data-k="go-maja"]').click();
  await tell();
  await page.locator('khe-house-page [data-k="go-energia"]').click();
  await page.clock.runFor(12_000);
  await expect(here(page)).toHaveText('Energia');
});

test('"Back" closes a dialog and leaves what is under it', async ({ page }) => {
  await stub(page);
  await page.setViewportSize(SIZES[0]);
  // whole, since a page left while it loads says so as an error
  await page.goto('/index.html?lang=en', { waitUntil: 'networkidle' });
  await page.goto('/index.html');
  const settings = page.locator('khe-house-page .set'), open = page.locator('dialog[open]');
  // the browser tells of an open or a closed dialog a moment later
  const noticed = () => page.waitForTimeout(100);
  await expect(page.locator('khe-house-page')).toBeVisible();
  for (const name of ['drawer:not(.end)', 'scenarios', 'info', 'confirm']) {
    await page.evaluate(sel => (document.querySelector(sel) as HTMLDialogElement).showModal(), `dialog.${name}`);
    await noticed();
    await page.goBack();
    await expect(open).toHaveCount(0);
  }
  await page.locator('khe-house-page [data-k="set"]').click();
  await expect(settings).toBeVisible();
  for (const way of ['back', 'Escape']) {
    await page.locator('khe-house-page .set button', { hasText: 'Home Assistant' }).click();
    await expect(open).toBeVisible();
    await noticed();
    if (way === 'back') await page.goBack();
    else await page.keyboard.press(way);
    await expect(open).toHaveCount(0);
    await noticed();
    await expect(settings).toBeVisible();
  }
  await page.goBack();
  await expect(settings).toBeHidden();
  await expect(page).not.toHaveURL(/lang=en/);
  await page.goBack();
  await expect(page).toHaveURL(/lang=en/);
});

test('a story started before the page was ever shown still has its own sky', async ({ page }) => {
  await stub(page);
  await page.goto('/index.html#maja-3d');
  await expect(page.locator('house3d-card')).toBeVisible();
  await page.locator('.toolbar [data-act="scenarios"]').click();
  await page.locator('[data-scenario="0"]').click();
  await expect(here(page)).toHaveText('Maja');
  await expect.poll(() => page.locator('khe-house-page').evaluate((el: any) => el.shadowRoot.querySelector('house3d-card')?.scenes?.at(-1))).toBeTruthy();
  // the address is the page's, not the view's it was started from
  await hash(page).toBe('');
});

test('the scenarios stand where the page has room, by the size of the page', async ({ page }) => {
  await stub(page);
  // wide by the page's own rule, and narrow by the window's
  await page.setViewportSize({ width: 800, height: 843 });
  await page.goto('/index.html');
  await expect.poll(() => page.locator('khe-house-page').evaluate((el) => el.shadowRoot!.querySelector('.page')!.classList.contains('wide'))).toBe(true);
  await expect.poll(() => page.locator('.scene-open').evaluate((el) => { const r = el.getBoundingClientRect(); return Math.round(r.left + r.width / 2); })).toBe(400);
});

/** The stubbed house says it is drawn, by day or by night, as the real card does. */
const look = (page: Page, night = false) => page.locator('khe-house-page').evaluate(async (el: any, dark) => {
  await customElements.whenDefined('house3d-card');
  while (!el.shadowRoot.querySelector('house3d-card')) await new Promise((r) => { setTimeout(r, 20); });
  const h = el.shadowRoot.querySelector('house3d-card');
  if (!h.shadowRoot) h.attachShadow({ mode: 'open' }).innerHTML = '<canvas></canvas><section class="campanel" hidden></section>';
  h.dispatchEvent(new CustomEvent('house3d-look', { detail: { look: 'baked', night: dark }, bubbles: true, composed: true }));
  return h.shadowRoot.querySelector('canvas').style.filter;
}, night);

for (const size of [...SIZES, { width: 800, height: 843 }]) for (const [lang, play] of [['et', 'Vaata, mis juhtub, kui keegi koju jõuab'], ['en', 'See what happens when someone comes home']] as const) {
  test(`a first visit is offered the coming-home story, until one has been played: ${size.width} px, ${lang}`, async ({ page }) => {
    await stub(page);
    await page.clock.install({ time: WINTER });
    await page.setViewportSize(size);
    await page.goto(`/index.html?lang=${lang}`);
    const welcome = page.locator('.welcome'), button = welcome.locator('button');
    await expect(places(page)).toHaveCount(5);
    await expect(welcome, 'not before the house is drawn').toBeHidden();
    await Promise.all([look(page), page.clock.runFor(200)]);
    await expect(button).toHaveText(play);
    await expect(button).toBeVisible();
    await expect.poll(() => hit(page, '.welcome button')).toBe(true);
    // clear of everything the front page says
    await expect.poll(() => page.evaluate(() => {
      const root = document.querySelector('khe-house-page')!.shadowRoot!, b = document.querySelector('.welcome button')!.getBoundingClientRect();
      return [...root.querySelectorAll('.wx span, .wx button, .who button, .front *, nav button')].filter((el) => el.childElementCount === 0 && el.textContent!.trim()).filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }).map((el) => el.textContent);
    })).toEqual([]);
    await page.locator('khe-house-page [data-k="go-toad"]').click();
    await expect(welcome).toBeHidden();
    await page.locator('khe-house-page [data-k="go-maja"]').click();
    await button.click();
    await expect(page.locator('.scene')).toBeVisible();
    await expect(welcome).toBeHidden();
    await page.clock.runFor(10_000);
    await expect(here(page)).toHaveText(lang === 'en' ? 'Rooms' : 'Toad');
    await page.goto(`/index.html?lang=${lang}`);
    await expect(page.locator('.scene-open')).toBeVisible();
    await Promise.all([look(page), page.clock.runFor(200)]);
    await expect(welcome).toBeHidden();
  });
}

test('the page\'s picture is lifted at night and left as it is by day', async ({ page }) => {
  await stub(page);
  await page.goto('/index.html#maja-3d');
  await expect(page.locator('house3d-card')).toBeVisible();
  await page.evaluate(() => { location.hash = 'maja'; });
  await expect(here(page)).toHaveText('Maja');
  expect(await look(page, true)).toContain('brightness');
  expect(await look(page, false)).toBe('');
});

test('the welcome leaves an open camera and a phone on its side alone', async ({ page }) => {
  await stub(page);
  await page.setViewportSize(SIZES[0]);
  await page.goto('/index.html');
  await look(page);
  const welcome = page.locator('.welcome');
  await expect(welcome).toBeVisible();
  const camera = (open: boolean) => page.locator('khe-house-page').evaluate((el: any, on) => { el.shadowRoot.querySelector('house3d-card').shadowRoot.querySelector('.campanel').hidden = !on; }, open);
  await camera(true);
  await expect(welcome).toBeHidden();
  await camera(false);
  await expect(welcome).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(welcome).toBeHidden();
});

test('in winter the house stands in its baked light, and a page over it stops its drawing', HOUSE, async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any, gl = WebGL2RenderingContext.prototype as any;
    w.draws = 0;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = gl[k]; gl[k] = function (...a: unknown[]) { w.draws++; return f.apply(this, a); }; }
  });
  await page.clock.setFixedTime(new Date('2026-12-23T18:00:00Z'));
  await page.goto('/index.html');
  await drawn(card(page));
  expect(await card(page).evaluate((el: any) => el._style)).toBe('baked');
  await page.evaluate(() => { location.hash = 'pergola-seaded'; });
  await expect(page.locator('khe-house-page')).toHaveCount(0);
  await still(page);
  const draws = () => page.evaluate(() => (window as any).draws);
  const before = await draws();
  await page.waitForTimeout(2000);
  expect(await draws()).toBe(before);
  await page.goBack();
  await expect.poll(draws).toBeGreaterThan(before);
  expect(await card(page).evaluate((el: any) => el._style)).toBe('baked');
});

test('a baked file that is not there leaves the house in Foto', HOUSE, async ({ page, errors }) => {
  await page.clock.setFixedTime(WINTER);
  await page.route('**/baked/*/geo.bin', (r) => r.fulfill({ status: 404 }));
  await page.goto('/index.html');
  await drawn(card(page));
  expect(await card(page).evaluate((el: any) => el._style)).toBe('photo');
  // the browser's own line about the missing file
  expect(errors.splice(0).filter((e) => !/404/.test(e))).toEqual([]);
});

for (const [season, day] of [['winter', '2026-12-23'], ['spring', '2026-04-15'], ['summer', '2026-07-01'], ['autumn', '2026-10-01']] as const) {
  test(`the house stands in the light of its season, also in a story dated in November: ${season}`, HOUSE, async ({ page }) => {
    const fetched: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/baked/')) fetched.push(r.url()); });
    await page.clock.setFixedTime(new Date(`${day}T10:00:00Z`));
    await page.goto('/index.html');
    const c = card(page);
    await drawn(c);
    const look = () => c.evaluate((el: any) => ({ style: el._style, shown: el._shown }));
    expect(await look()).toEqual({ style: 'baked', shown: season });
    const url = await c.evaluate((el: any, name) => (el._config.baked.seasons[name] ?? el._config.baked).url, season);
    expect(fetched.length).toBeGreaterThan(5);
    expect(fetched.filter((n) => !n.includes(url.slice(1, url.indexOf('{file}'))))).toEqual([]);
    await page.locator('.scene-open').dispatchEvent('click');
    await page.locator('[data-scenario="0"]').dispatchEvent('click');
    await expect(page.locator('.scene')).toBeVisible();
    await still(page);
    expect(await look()).toEqual({ style: 'baked', shown: season });
  });
}

test('the demo cameras show their pictures, in Õu and in a camera of its own', async ({ page }) => {
  const loaded = (sel: string) => expect.poll(() => page.locator(sel).evaluateAll((els) => els.map((el) => (el as HTMLImageElement).naturalWidth)));
  await stub(page);
  await page.goto('/index.html#ou');
  // one large and one small: both are the picture itself
  await loaded('khe-house-page .cams img').toEqual([1280, 1280]);
  await page.goto('/index.html#kaamera-test_drive');
  await loaded('.cam-stage:visible img').toEqual([1280]);
});

test("a demo camera's picture follows the clock, and a night scenario's own hour until it is over", HOUSE, async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-01T10:00:00Z'));
  await page.goto('/index.html');
  const picture = () => card(page).evaluate((el: any) => el._hass?.states['camera.test_drive'].attributes.entity_picture.match(/(\w+-\w+)\.webp/)?.[1]);
  await expect.poll(picture).toBe('summer-day');
  // dispatched: a pointer click waits for the button to rest, frame by frame, on a software GPU
  await page.locator('[data-scenario="2"]').dispatchEvent('click');
  await expect.poll(picture).toBe('summer-night');
  await page.locator('[data-scene="stop"]').dispatchEvent('click');
  await page.locator('[data-scene="restart"]').dispatchEvent('click');
  await expect.poll(picture).toBe('summer-day');
});

test('the 3D view mounts, a room tap opens its sheet and a tap on nothing closes it', HOUSE, async ({ page }) => {
  await page.clock.setFixedTime(WINTER);
  await page.goto('/index.html#maja-3d');
  const c = card(page);
  await drawn(c);
  await c.locator('.bar [data-mode="open"]').click();
  await expect.poll(() => c.evaluate((el: any) => el._view.mode())).toBe('open');
  await still(page);
  const room = await tapPoint(c, 'room');
  await page.mouse.click(room.x, room.y);
  await expect(c.locator('.sheet')).toBeVisible();
  await expect(c.locator('.sheet h2')).not.toBeEmpty();
  // the camera moved in on the room: home again, where there is sky to tap
  await c.locator('.bar [data-act="reset"]').click();
  await still(page);
  const nothing = await tapPoint(c, 'none');
  await page.mouse.click(nothing.x, nothing.y);
  await expect(c.locator('.sheet')).toBeHidden();
});

test('Kihid switches a layer off and the browser keeps it', HOUSE, async ({ page, errors }) => {
  // Foto, which has every layer; dispatched, since a pointer click waits for the button to rest, frame by frame
  await page.route('**/baked/*/geo.bin', (r) => r.fulfill({ status: 404 }));
  await page.goto('/index.html#maja-3d');
  const c = card(page);
  await drawn(c);
  await c.locator('[data-act="layers"]').dispatchEvent('click');
  const trees = c.locator('.sheet [data-layer="trees"]');
  await expect(trees).toHaveAttribute('aria-checked', 'true');
  await expect(c.locator('.sheet [data-layer="fans"]')).toHaveAttribute('aria-checked', 'true');
  await trees.dispatchEvent('click');
  await expect(trees).toHaveAttribute('aria-checked', 'false');
  expect(await c.evaluate((el: any) => el._view.layers().find((l: any) => l.id === 'trees').on)).toBe(false);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('house3d-layers')!))).toMatchObject({ trees: false });
  // the browser's own line about the missing file
  expect(errors.splice(0).filter((e) => !/404/.test(e))).toEqual([]);
});

test('winter without its snow, picked on the page, takes a house of its own', HOUSE, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-23T10:00:00Z'));
  await page.goto('/index.html');
  const c = card(page), shown = () => c.evaluate((el: any) => [el.scene?.season, el._style, el._shown, !!el._view]);
  await drawn(c);
  expect(await shown()).toEqual(['winter', 'baked', 'winter', true]);
  await page.locator('khe-house-page [data-k="go-ou"]').click();
  await page.locator('khe-house-page').evaluate((el: any) => el._lower(true));
  await expect.poll(() => page.locator('khe-house-page').evaluate((el: any) => el._low)).toBe(true);
  // dispatched: finding the button still moving into place, Playwright's click scrolls it to the middle, which pulls the
  // sheet back up and drops the season
  await page.locator('khe-house-page [data-k="m-bare"]').dispatchEvent('click');
  await expect.poll(shown).toEqual(['bare', 'baked', 'bare', true]);
  expect(await page.locator('khe-house-page').evaluate((el: any) => el._low)).toBe(true);
});

test('the picture for the next load lands in storage as a JPEG', HOUSE, async ({ page }) => {
  // reduced motion: no falling snow, so the view settles
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html#maja-3d');
  await drawn(card(page));
  await expect.poll(() => page.evaluate(() => localStorage.getItem('house3d-poster:full')?.slice(0, 23)), { timeout: 60_000 }).toBe('data:image/jpeg;base64,');
});

test('a baked set Home Assistant does not give leaves the hero in Foto', HOUSE, async ({ page }) => {
  // a winter noon, when the baked look is due
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00Z'));
  await page.route('**/hero.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><style>body{margin:0;width:700px}</style><script type="module" src="./house3d-card.js"></script>' }));
  await page.goto('/hero.html');
  await page.waitForFunction(() => !!customElements.get('house3d-card'));
  await page.evaluate(async () => {
    const model = await (await fetch('./model.json')).json(), w = window as any;
    w.asked = [];
    const el = document.createElement('house3d-card') as any;
    el.setConfig({ model, height: 600, baked: { dir: 'house3d/a1b2', model: 'hash' } });
    el.hass = { states: {}, config: { latitude: 58.6, longitude: 25.0 }, callWS: async (m: any) => { w.asked.push(m.media_content_id); throw new Error('no such file'); } };
    document.body.append(el);
  });
  const hero = card(page);
  await drawn(hero);
  expect(await page.evaluate(() => (window as any).asked[0])).toBe('media-source://media_source/local/house3d/a1b2/geo.json.png');
  await expect.poll(() => hero.evaluate((el: any) => el._style)).toBe('photo');
  await expect(hero.locator('canvas')).toHaveCount(1);
});

test('under /ha/demo/ the demo alone goes to the page around it, and stays put in its window', async ({ page }) => {
  // khe.ee's addresses, served from the build at the root
  await page.route('**/ha/demo/**', async (r) => r.fulfill({ response: await r.fetch({ url: r.request().url().replace('/ha/demo/', '/') }) }));
  await page.route(/\/ha\/\?/, (r) => r.fulfill({ contentType: 'text/html', body: '<iframe src="/ha/demo/?lang=en#kliima"></iframe>' }));
  await stub(page);
  await page.goto('/ha/demo/?lang=en&light#kliima');
  await expect(page).toHaveURL(/\/ha\/\?lang=en&light#kliima$/);
  const demo = page.frameLocator('iframe');
  await expect(demo.locator('.scene-open')).toHaveText('Scenarios');
  await expect(demo.locator('.d-about a')).toHaveAttribute('target', '_top');
  await expect(demo.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('the English demo speaks English', HOUSE, async ({ page }) => {
  await page.goto('/index.html?lang=en#maja-3d');
  const c = card(page);
  await drawn(c);
  await expect(c.locator('.bar [data-mode="roof"]')).toHaveText('Roof on');
  await c.locator('[data-act="layers"]').click();
  await expect(c.locator('.sheet h2')).toHaveText('Layers');
  await expect(c.locator('.sheet [data-layer="trees"]')).toContainText('Trees');
});
