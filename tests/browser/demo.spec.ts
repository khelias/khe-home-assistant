// The built card in a real browser, on the public demo: it mounts and draws, taps open and close
// its sheets, Kihid switches a layer, the next load's picture lands in storage as a JPEG, the tablet
// hero shows a picture until it is touched, and the demo speaks English.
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

test('the demo cameras show their pictures, in the view and in a camera of its own', async ({ page }) => {
  const loaded = (sel: string) => expect.poll(() => page.locator(sel).evaluateAll((els) => els.map((el) => (el as HTMLImageElement).naturalWidth)));
  await page.goto('/index.html#kaamerad');
  await loaded('khe-cameras-card:visible .frame.live img').toEqual([1280, 1280]);
  await page.goto('/index.html#kaamera-test_drive');
  await loaded('.cam-stage:visible img').toEqual([1280]);
});

test("a demo camera's picture follows the clock, and a night scenario's own hour until it is over", async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-01T10:00:00Z'));
  await page.goto('/index.html');
  const picture = () => card(page).evaluate((el: any) => el._hass?.states['camera.test_drive'].attributes.entity_picture.match(/(\w+-\w+)\.webp/)?.[1]);
  await expect.poll(picture).toBe('summer-day');
  // dispatched: a pointer click waits for the button to rest, frame by frame, on a software GPU
  await page.locator('[data-scenario="2"]').dispatchEvent('click');
  await expect.poll(picture).toBe('winter-night');
  await page.locator('[data-scene="stop"]').dispatchEvent('click');
  await page.locator('[data-scene="restart"]').dispatchEvent('click');
  await expect.poll(picture).toBe('summer-day');
});

test('the 3D view mounts, a room tap opens its sheet and a tap on nothing closes it', async ({ page }) => {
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

test('Kihid switches a layer off and the browser keeps it', async ({ page }) => {
  await page.goto('/index.html#maja-3d');
  const c = card(page);
  await drawn(c);
  await c.locator('[data-act="layers"]').click();
  const trees = c.locator('.sheet [data-layer="trees"]');
  await expect(trees).toHaveAttribute('aria-checked', 'true');
  await expect(c.locator('.sheet [data-layer="fans"]')).toHaveAttribute('aria-checked', 'true');
  await trees.click();
  await expect(trees).toHaveAttribute('aria-checked', 'false');
  expect(await c.evaluate((el: any) => el._view.layers().find((l: any) => l.id === 'trees').on)).toBe(false);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('house3d-layers')!))).toMatchObject({ trees: false });
});

test('the picture for the next load lands in storage as a JPEG', async ({ page }) => {
  // reduced motion: no falling snow, so the view settles
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html#maja-3d');
  await drawn(card(page));
  await expect.poll(() => page.evaluate(() => localStorage.getItem('house3d-poster:full:photo')?.slice(0, 23)), { timeout: 60_000 }).toBe('data:image/jpeg;base64,');
});

test('the tablet hero shows its picture at home and goes live on a touch', async ({ page }) => {
  // a winter noon, when the sun is up and the pictures apply
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00Z'));
  await page.route('**/hero.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><style>body{margin:0;width:700px}</style><script type="module" src="./house3d-card.js"></script>' }));
  await page.goto('/hero.html');
  await page.waitForFunction(() => !!customElements.get('house3d-card'));
  // one hero to measure, as the operator reads data-hero-size off the tablet, then one with a set made for it
  const measured = await page.evaluate(async () => {
    const model = await (await fetch('./model.json')).json();
    const w = window as any;
    w.hero = (pictures?: unknown) => {
      document.body.replaceChildren();
      const el = document.createElement('house3d-card') as any;
      el.setConfig({ model, height: 600, home_margin: 0.04, ...(pictures ? { pictures } : {}) });
      const canvas = document.createElement('canvas');
      canvas.width = 8;
      canvas.height = 8;
      const jpeg = canvas.toDataURL('image/jpeg');
      el.hass = { states: {}, config: { latitude: 58.6, longitude: 25.0 }, callWS: async () => ({ url: jpeg }) };
      document.body.append(el);
    };
    w.hero();
    return true;
  });
  expect(measured).toBe(true);
  const first = card(page);
  await drawn(first);
  await expect.poll(() => first.evaluate((el: any) => el.dataset.homeCamera ?? null)).not.toBeNull();
  const pictures = await first.evaluate((el: any) => {
    const sun = el._view.sun(), [x, y, z] = sun.dir;
    const alt = Math.round((Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI / 2) * 2;
    return {
      dir: 'house3d',
      size: el.dataset.heroSize.split('x').map(Number),
      camera: JSON.parse(el.dataset.homeCamera),
      files: ['parked', 'away'].map((car) => `${car}-overcast-${alt}.jpg`),
    };
  });
  await page.evaluate((p) => (window as any).hero(p), pictures);
  const hero = card(page);
  await drawn(hero);
  await expect(hero.locator('.h3d-picture.on')).toBeVisible();
  const box = (await hero.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(hero.locator('.h3d-picture.on')).toHaveCount(0);
});

test('the English demo speaks English', async ({ page }) => {
  await page.goto('/index.html?lang=en#maja-3d');
  const c = card(page);
  await drawn(c);
  await expect(c.locator('.bar [data-mode="roof"]')).toHaveText('Roof on');
  await c.locator('[data-act="layers"]').click();
  await expect(c.locator('.sheet h2')).toHaveText('Layers');
  await expect(c.locator('.sheet [data-layer="trees"]')).toContainText('Trees');
});
