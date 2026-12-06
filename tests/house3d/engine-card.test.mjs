// Tests of house3d-card.js on the synthetic fixture: markers and room chips, its two languages,
// the hero's sizing and layer switches, the winter season, the future items' text and the
// loading picture. The dashboard cards' tests are tests/cards/cards.test.mjs. The set-up is in
// engine-harness.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { E, seasonOn, seasonWindow, resolveStyle, model, futureItem, sunDirection } from './engine-harness.mjs';

const card = await import(new URL('house3d-card.js', E));

test('card: importRetry tries again on a new URL after a failure', async () => {
  const urls = [], waits = [];
  const load = async url => { urls.push(url); if (urls.length === 1) throw new Error('fetch failed'); return { mod: url }; };
  const { result, seen } = await (async () => {
    const seen = [], orig = console.error;
    console.error = (...a) => seen.push(a.map(String).join(' '));
    try { return { result: await card.importRetry(load, n => `./house3d.js?v=1${n ? `&r=${n}` : ''}`, { wait: async ms => waits.push(ms) }), seen }; } finally { console.error = orig; }
  })();
  assert.deepEqual(result, { mod: './house3d.js?v=1&r=1' });
  assert.deepEqual(urls, ['./house3d.js?v=1', './house3d.js?v=1&r=1']);
  assert.notEqual(urls[0], urls[1]);
  assert.deepEqual(waits, [2000]);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^house3d: loading \.\/house3d\.js\?v=1 failed: fetch failed/);
  // two failures reject with the last error
  const quiet = console.error;
  console.error = () => {};
  try {
    await assert.rejects(card.importRetry(async () => { throw new Error('down'); }, n => `u${n}`, { wait: async () => {} }), /down/);
  } finally { console.error = quiet; }
});

test('card: roomChips from the markers, alert and on parts first, counts past one', () => {
  const ms = [
    { id: 'sensor.a_temp', icon: 'sensor', room: 'r1', state: 'idle', value: '21,2°' },
    { id: 'climate.a_floor', icon: 'climate', room: 'r1', state: 'on', value: '23,0°' },
    { id: 'light.a1', icon: 'light', room: 'r1', state: 'on' },
    { id: 'light.a2', icon: 'light', room: 'r1', state: 'on' },
    { id: 'light.a3', icon: 'light', room: 'r1', state: 'idle' },
    { id: 'binary_sensor.a_motion', icon: 'motion', room: 'r1', state: 'on' },
    { id: 'binary_sensor.b_door', icon: 'door', room: 'r2', state: 'alert' },
    { id: 'climate.c_floor', icon: 'climate', room: 'r3', state: 'on', value: '22,5°' },
    { id: 'water_heater.c_boiler', icon: 'climate', room: 'r3', state: 'idle', value: '48,0°' },
    { id: 'binary_sensor.x_motion', icon: 'motion', room: 'carport', state: 'on' },
    { id: 'binary_sensor.d_smoke', icon: 'smoke', room: 'r4', state: 'alert' },
    { id: 'sensor.d_temp', icon: 'sensor', room: 'r4', state: 'idle', value: '20,0°' }
  ];
  const chips = card.roomChips(ms, model.rooms);
  assert.deepEqual(chips.map(c => c.room), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'], 'house rooms only, not the carport');
  const [r1, r2, r3, r4] = chips;
  assert.deepEqual(r1.parts.map(q => [q.icon, q.text]), [['motion', undefined], ['light', '2'], ['climate', '21,2°']], 'motion before the temperature');
  assert.equal(r1.state, 'on');
  assert.equal(r1.parts[1].label, '2 valgustit põleb');
  assert.deepEqual(r1.ids, ['binary_sensor.a_motion', 'light.a1', 'light.a2'], 'the counted markers, not the heating climate unit');
  assert.deepEqual(r2.parts.map(q => q.icon), ['door']);
  assert.equal(r2.state, 'alert');
  assert.deepEqual(r2.ids, ['binary_sensor.b_door']);
  assert.deepEqual(r3.parts.map(q => q.text), ['22,5°'], 'a climate unit\'s, not the boiler\'s');
  assert.equal(r3.state, 'idle', 'heating alone is no activity');
  assert.deepEqual(r3.ids, []);
  assert.deepEqual(r4.parts.map(q => [q.icon, q.state, q.label]), [['smoke', 'alert', 'suitsuandur annab häiret'], ['climate', undefined, 'temperatuur 20,0°']]);
  assert.equal(r4.state, 'alert');
  assert.deepEqual(r4.ids, ['binary_sensor.d_smoke']);
  const none = card.roomChips([], model.rooms).find(c => c.room === 'r4');
  assert.deepEqual(none, { room: 'r4', parts: [], state: 'idle', ids: [] });
});

test('card: roomChips on the test house\'s own devices', () => {
  const ms = model.devices.map(d => card.toMarker(d, d.type === 'motion' ? { state: 'on' } : undefined));
  const r1 = card.roomChips(ms, model.rooms).find(c => c.room === 'r1');
  assert.equal(r1.parts.find(q => q.icon === 'motion').text, '2', 'the kitchen and the living room sensors');
});

test('card: toMarker passes a light\'s fixture through, as it does a role, on and off', () => {
  const d = model.devices.find(x => x.fixture);
  assert.ok(d, 'the test house binds a lamp to a light');
  const on = card.toMarker(d, { state: 'on', attributes: { brightness: 128 } });
  assert.equal(on.fixture, d.fixture);
  assert.equal(on.state, 'on');
  assert.ok(Math.abs(on.level - 128 / 255) < 1e-9);
  assert.equal(card.toMarker(d, { state: 'off' }).fixture, d.fixture, 'off keeps it, so the lamp stays bound and dark');
  assert.equal(card.toMarker(d, { state: 'unavailable' }).fixture, d.fixture, 'unavailable keeps it too');
  assert.equal(card.toMarker(d, undefined).fixture, d.fixture, 'a missing state keeps it too');
  const plain = model.devices.find(x => !x.fixture && x.type === 'light');
  assert.ok(plain, 'the test house has an unbound light');
  assert.equal(card.toMarker(plain, { state: 'on' }).fixture, undefined);
});

test('card: roomChips and toMarker in English with language en, Estonian by default', () => {
  const ms = [
    { id: 'light.a1', icon: 'light', room: 'r1', state: 'on' },
    { id: 'light.a2', icon: 'light', room: 'r1', state: 'on' },
    { id: 'binary_sensor.b_door', icon: 'door', room: 'r2', state: 'alert' },
    { id: 'binary_sensor.d_smoke', icon: 'smoke', room: 'r4', state: 'alert' },
    { id: 'sensor.d_temp', icon: 'sensor', room: 'r4', state: 'idle', value: '20.0°' },
    { id: 'alarm_control_panel.e', icon: 'alarm', room: 'r5', state: 'on' }
  ];
  const [r1, r2, , r4, r5] = card.roomChips(ms, model.rooms, 'en');
  assert.equal(r1.parts[0].label, '2 lights on');
  assert.equal(r2.parts[0].label, 'door open');
  assert.deepEqual(r4.parts.map(q => q.label), ['smoke alarm going off', 'temperature 20.0°']);
  assert.equal(r5.parts[0].label, 'armed');
  assert.equal(card.roomChips(ms, model.rooms)[0].parts[0].label, '2 valgustit põleb');
  const d = { entity: 'sensor.t', type: 'sensor', room: 'r1', pos: [0, 0, 0], name: 't' };
  assert.equal(card.toMarker(d, { state: '21.44' }, new Date(), 'en').value, '21.4°');
  assert.equal(card.toMarker(d, { state: '21.44' }).value, '21,4°');
});

test('card: both languages have the same strings', () => {
  const shape = o => Object.keys(o).sort().map(k => (o[k] && typeof o[k] === 'object' ? [k, shape(o[k])] : k));
  assert.deepEqual(shape(card.TEXT.en), shape(card.TEXT.et));
});

test('card: motionGlow lights a room while motion is on and 15 minutes after', () => {
  const now = new Date('2026-10-17T21:00:00Z'), ago = min => new Date(now - min * 60000).toISOString();
  assert.equal(card.motionGlow({ state: 'on', last_changed: ago(60) }, now), 0.8);
  assert.equal(card.motionGlow({ state: 'off', last_changed: ago(5) }, now), 0.8);
  assert.equal(card.motionGlow({ state: 'off', last_changed: ago(20) }, now), 0);
  assert.equal(card.motionGlow({ state: 'unavailable', last_changed: ago(1) }, now), 0);
  assert.equal(card.motionGlow(undefined, now), 0);
  const d = { entity: 'binary_sensor.m', type: 'motion', room: 'r1', pos: [0, 0, 0], name: 'm' };
  assert.equal(card.toMarker(d, { state: 'off', last_changed: ago(5) }, now).glow, 0.8);
  assert.equal(card.toMarker(d, { state: 'off', last_changed: ago(5) }, now).state, 'idle');
  assert.equal('glow' in card.toMarker(d, { state: 'off', last_changed: ago(20) }, now), false);
});

test('card: featureText gives the facts, the date in Estonian, and the PV line by day and at night', () => {
  const pv = futureItem('pv'), tub = futureItem('tub');
  const t = card.featureText(pv, '2026-10-14', null);
  assert.equal(t.title, 'Päikesejaam');
  assert.equal(t.sub, 'Plaan · hinnang 14. oktoober 2026');
  assert.deepEqual(t.facts, pv.facts);
  assert.equal(t.empty, null);
  assert.equal(t.pv, null, 'no sun, no line');
  const none = card.featureText(tub, '2026-10-14', null);
  assert.deepEqual(none.facts, []);
  assert.equal(none.empty, 'Numbreid pole veel lisatud.');
  assert.equal(card.featureText(tub, undefined, null).sub, 'Plaan');
  assert.equal(card.featureText({ ...tub, as_of: '2026-12-06' }, '2026-10-14', null).sub, 'Plaan · hinnang 6. detsember 2026', 'an item\'s own date wins');
  assert.equal(card.featureText({ ...tub, as_of: '2026-12-06' }, '2026-10-14', null, 'en').sub, 'Plan · estimate of 6 December 2026');
  const day = new Date(2026, 5, 21, 13, 0), night = new Date(2026, 5, 21, 23, 45);
  assert.equal(card.featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: true }).pv, 'Praegu selge taevaga kuni 4,2 kW');
  assert.equal(card.featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: false }).pv, '21. juuni kell 13:00 selge taevaga kuni 4,2 kW');
  assert.equal(card.featureText(pv, null, { kw: 0, alt: -3, time: night, live: true }).pv, 'Praegu on päike loojunud');
  assert.equal(card.featureText(pv, null, { kw: 0, alt: -3, time: night, live: false }).pv, '21. juuni kell 23:45 on päike loojunud');
});

test('card: featureText in English', () => {
  const pv = futureItem('pv'), tub = futureItem('tub');
  assert.equal(card.featureText(pv, '2026-10-14', null, 'en').sub, 'Plan · estimate of 14 October 2026');
  assert.equal(card.featureText(tub, '2026-10-14', null, 'en').empty, 'No figures added yet.');
  assert.equal(card.featureText(tub, undefined, null, 'en').sub, 'Plan');
  const day = new Date(2026, 5, 21, 13, 0), night = new Date(2026, 5, 21, 23, 45);
  assert.equal(card.featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: true }, 'en').pv, 'Now up to 4.2 kW under a clear sky');
  assert.equal(card.featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: false }, 'en').pv, '21 June at 13:00 up to 4.2 kW under a clear sky');
  assert.equal(card.featureText(pv, null, { kw: 0, alt: -3, time: night, live: false }, 'en').pv, '21 June at 23:45 the sun has set');
});

test('card: heroSize keeps the default without a height and sizes the rows for one', () => {
  assert.deepEqual(card.heroSize({}), { height: null, rows: 8 });
  assert.deepEqual(card.heroSize(undefined), { height: null, rows: 8 });
  assert.deepEqual(card.heroSize({ height: 'tall' }), { height: null, rows: 8 });
  assert.deepEqual(card.heroSize({ height: 300 }), { height: 300, rows: 5 });
  assert.deepEqual(card.heroSize({ height: 248 }), { height: 248, rows: 4 });
  assert.deepEqual(card.heroSize({ height: 249.6 }), { height: 250, rows: 5 });
});

test('card: stretchBox keeps a stretching hero in the box its rows gave it', () => {
  assert.equal(card.stretchBox({ height: 300, stretch: true }), 312);
  assert.equal(card.stretchBox({ height: 300 }), null);
  assert.equal(card.stretchBox({ stretch: true }), null);
  assert.equal(card.stretchBox(undefined), null);
  assert.equal(card.stretchBox({ height: 300, stretch: 'beside' }), 312);
});

// a hero section two columns wide on a four-column view, sections in page coordinates
const own = { left: 32, right: 856, top: 80, bottom: 500 };
const rect = (left, top, bottom) => ({ left, right: left + 400, top, bottom });

test('card: besideBottoms with `true` takes the sections starting on the hero\'s row', () => {
  const rects = [rect(888, 81, 686), rect(1320, 79, 599), rect(888, 694, 900), rect(1320, 80, 80)];
  assert.deepEqual(card.besideBottoms(own, rects, true), [686, 599]);
});

test('card: besideBottoms with \'beside\' takes the sections right of the hero from its top down', () => {
  const elekter = rect(888, 80, 300), juhtimine = rect(1320, 80, 420), kliima = rect(888, 428, 640);
  assert.deepEqual(card.besideBottoms(own, [elekter, juhtimine, kliima], 'beside'), [300, 420, 640]);
  // Kliima in the hero's third row starts below the hero's section until the hero has grown:
  // measured in the demo at 1720 x 900, the section ending at 618 and Kliima starting at 650
  const short = { left: 16, right: 844, top: 65, bottom: 618 };
  assert.deepEqual(card.besideBottoms(short, [rect(876, 65, 618), rect(1306, 65, 581), rect(876, 650, 915)], 'beside'), [618, 581, 915]);
  // left of the hero, overlapping it, above it, or hidden (0 high): ignored
  const left = { left: 0, right: 24, top: 80, bottom: 900 };
  const over = { left: 600, right: 1000, top: 80, bottom: 900 };
  assert.deepEqual(card.besideBottoms(own, [left, over, rect(888, 40, 900), rect(888, 200, 200)], 'beside'), []);
});

test('card: stretchHeight floors, so a hero half a pixel short of the sections beside it cannot creep', () => {
  assert.equal(card.stretchHeight({ min: 312, top: 80, rest: 109, beside: [686.6], bottom: 796 }), 497);
  assert.equal(card.stretchHeight({ min: 312, top: 80.4, rest: 109, beside: [686], bottom: 796 }), 496);
});

test('card: stretchHeight follows the tallest section on its row, within the screen and over its minimum', () => {
  const at = { min: 312, top: 80, rest: 109 };
  assert.equal(card.stretchHeight({ ...at, beside: [], bottom: 796 }), 312);
  assert.equal(card.stretchHeight({ ...at, beside: [686, 599], bottom: 796 }), 497);
  assert.equal(card.stretchHeight({ ...at, beside: [1100], bottom: 796 }), 607);
  assert.equal(card.stretchHeight({ ...at, beside: [400], bottom: 796 }), 312);
  assert.equal(card.stretchHeight({ ...at, beside: [686], bottom: 366 }), 312);
});

test('card: a stretching hero leaves its grid rows at auto', () => {
  const el = Object.create(card.House3dCard.prototype);
  el._config = { height: 300, stretch: true };
  assert.deepEqual(el.getGridOptions(), { columns: 'full', rows: 'auto' });
  el._config = { height: 300, stretch: 'beside' };
  assert.deepEqual(el.getGridOptions(), { columns: 'full', rows: 'auto' });
  el._config = { height: 300 };
  assert.deepEqual(el.getGridOptions(), { columns: 'full', rows: 5 });
});

test('card: heroMount puts a hero in Foto at its light tier with its layers as given, and leaves any other card as stored', () => {
  const stored = { surroundings: true, garden: false };
  assert.deepEqual(card.heroMount(true, 'simple', stored),
    { style: 'photo', quality: 'low', layers: { future: false, surroundings: true, garden: false }, snowfall: false, ao: false });
  assert.deepEqual(card.heroMount(false, 'simple', stored),
    { style: 'simple', layers: { future: false, surroundings: true, garden: false }, snowfall: true, ao: true });
  assert.deepEqual(card.heroMount(false, 'real', undefined), { style: 'real', layers: { future: false }, snowfall: true, ao: true });
  assert.deepEqual(stored, { surroundings: true, garden: false });
  // the season's defaults sit under the switches
  assert.deepEqual(card.heroMount(true, 'simple', {}, { winter: true }), { style: 'photo', quality: 'low', layers: { future: false, winter: true }, snowfall: false, ao: false });
  assert.deepEqual(card.heroMount(true, 'simple', { winter: false }, { winter: true }).layers.winter, false);
});

test('card: a winter switch holds for its season window only, the other switches as they were', () => {
  const d = (y, m, day) => seasonWindow(new Date(y, m - 1, day, 12));
  const stored = card.storeLayer({ trees: false }, 'winter', false, d(2026, 11, 5));
  assert.deepEqual(stored, { trees: false, winter: { on: false, window: '2026-11' } });
  assert.deepEqual(card.resolveLayers(stored, d(2027, 1, 20)), { trees: false, winter: false });
  assert.deepEqual(card.resolveLayers(stored, d(2027, 11, 5)), { trees: false }, 'dropped next year');
  assert.deepEqual(card.resolveLayers(stored, d(2027, 5, 1)), { trees: false }, 'dropped in the gap');
  // a new switch drops the expired one; a plain boolean for the seasonal layer is never taken
  assert.deepEqual(card.storeLayer(stored, 'trees', true, d(2027, 11, 5)), { trees: true });
  assert.deepEqual(card.resolveLayers({ winter: true }, d(2026, 11, 5)), {});
});

test('card: the minute check turns winter on from 31 October to 1 November, unless a switch holds it', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  try {
    const mod = { seasonOn, seasonWindow }, calls = [];
    const el = Object.create(card.House3dCard.prototype);
    Object.assign(el, { _heroLayers: {}, _isHero: false, _mod: mod, _view: { setLayer: (id, on) => calls.push([id, on]) } });
    el._season = seasonOn(new Date(2026, 9, 31, 23, 59));
    el._window = seasonWindow(new Date(2026, 9, 31, 23, 59));
    el._checkSeason(new Date(2026, 9, 31, 23, 59));
    assert.deepEqual(calls, []);
    el._checkSeason(new Date(2026, 10, 1, 0, 0));
    assert.deepEqual(calls, [['winter', true]]);
    el._checkSeason(new Date(2026, 10, 1, 0, 1));
    assert.equal(calls.length, 1, 'once per change');
    // a switch flipped in the new window holds
    calls.length = 0;
    el._season = false;
    el._writeLayers(card.storeLayer({}, 'winter', false, seasonWindow(new Date(2026, 10, 1, 0, 1))));
    el._checkSeason(new Date(2026, 10, 1, 0, 2));
    assert.deepEqual(calls, []);
  } finally { delete globalThis.localStorage; }
});

test('card: the time sliders\' day sets the winter layer, Praegu brings today\'s back, a switch holds', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  try {
    const mod = { seasonOn, seasonWindow }, calls = [], today = seasonOn(new Date());
    const otherSeason = new Date(new Date().getFullYear(), today ? 6 : 0, 15, 12);
    const el = Object.create(card.House3dCard.prototype);
    Object.assign(el, { _heroLayers: {}, _isHero: false, _mod: mod, _season: today, _window: seasonWindow(new Date()), _syncTime() {},
      _view: { setLayer: (id, on) => calls.push([id, on]), setTime() {} } });
    // the in-memory copy behind localStorage keeps an earlier test's switch
    el._writeLayers({});
    el._setTime(otherSeason);
    assert.deepEqual(calls, [['winter', !today]]);
    el._setTime(null);
    assert.deepEqual(calls, [['winter', !today], ['winter', today]]);
    // a switch flipped today holds whatever day the sliders show
    calls.length = 0;
    el._writeLayers(card.storeLayer({}, 'winter', today, seasonWindow(new Date())));
    el._setTime(otherSeason);
    assert.deepEqual(calls, []);
    // a kept January slider over 31 March to 1 April: today's window ends and its switch with it
    calls.length = 0;
    Object.assign(el, { _time: new Date(2026, 0, 15, 12), _season: true, _window: seasonWindow(new Date(2026, 2, 31, 12)) });
    el._writeLayers(card.storeLayer({}, 'winter', false, el._window));
    el._checkSeason(new Date(2026, 2, 31, 23, 59));
    assert.deepEqual(calls, []);
    el._checkSeason(new Date(2026, 3, 1, 0, 0));
    assert.deepEqual(calls, [['winter', true]]);
  } finally { delete globalThis.localStorage; }
});

test('card: the hero mounts with the season\'s default and no snowfall, keeping its switch to itself', () => {
  const mod = { seasonOn, seasonWindow }, now = new Date(2026, 11, 15, 12);
  const el = Object.create(card.House3dCard.prototype);
  Object.assign(el, { _heroLayers: {}, _isHero: true, _mod: mod, _view: { setLayer() {} }, _renderLayers() {} });
  const start = card.heroMount(true, 'simple', card.resolveLayers(el._readLayers(), seasonWindow(now)), { winter: mod.seasonOn(now) });
  assert.deepEqual(start, { style: 'photo', quality: 'low', layers: { future: false, winter: true }, snowfall: false, ao: false });
  el._switchLayer('winter', false);
  assert.deepEqual(card.resolveLayers(el._heroLayers, seasonWindow(new Date())), { winter: false });
});

test('card: a hero keeps its layer switches to itself and a full view stores them', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  try {
    const el = Object.create(card.House3dCard.prototype);
    el._heroLayers = {};
    el._isHero = true;
    el._writeLayers({ ...el._readLayers(), garden: true });
    assert.equal(store.size, 0);
    assert.deepEqual(el._readLayers(), { garden: true });
    el._isHero = false;
    el._writeLayers({ ...el._readLayers(), garden: true });
    assert.equal(store.size, 1);
  } finally { delete globalThis.localStorage; }
});

// _fit on a stand-in element: Node has no DOM, so only the sizing logic runs
function fitted(attrs, hero) {
  const el = Object.create(card.House3dCard.prototype);
  const props = {};
  el.style = { height: '', setProperty: (k, v) => { props[k] = v; }, removeProperty: k => { delete props[k]; } };
  Object.defineProperty(el, 'isConnected', { value: true });
  el.hasAttribute = a => attrs.includes(a);
  el.getBoundingClientRect = () => ({ top: 100 });
  if (hero) el.style.setProperty('--house3d-height', `${hero}px`);
  globalThis.window = { innerHeight: 900 };
  try { el._fit(); } finally { delete globalThis.window; }
  return { height: el.style.height, props };
}

test('card: a hero keeps its height outside a panel view, and a panel view still fills the screen', () => {
  assert.deepEqual(fitted(['hero'], 300), { height: '', props: { '--house3d-height': '300px' } });
  assert.equal(fitted(['panel'], null).height, '800px');
  assert.equal(fitted(['panel', 'hero'], 300).height, '800px');
});

test('card: a finger on the house is the house\'s, a hero\'s too: nothing hands its swipes to the page', () => {
  const src = readFileSync(new URL('house3d-card.js', E), 'utf-8');
  assert.doesNotMatch(src, /canvas \{ touch-action: pan-y/);
  assert.match(readFileSync(new URL('house3d.js', E), 'utf-8'), /\.h3d-stage canvas \{[^}]*touch-action: none;/);
  assert.match(src, /:host \{ display: block; height: var\(--house3d-height, 480px\); \}/);
});

test('card: a browser that picked no style gets Foto, and a stored pick stands', async () => {
  // a fresh module copy, so no earlier test's in-memory style answers
  const fresh = await import(new URL('house3d-card.js?fresh-style', E));
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  try {
    assert.equal(fresh.readStyle(), 'photo');
    store.set('house3d-style', 'simple');
    assert.equal(fresh.readStyle(), 'simple');
  } finally { delete globalThis.localStorage; }
});

test('card: in Foto the poster waits for the look\'s textures, then is taken at the next settle', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  try {
    const el = Object.create(card.House3dCard.prototype);
    Object.assign(el, { _isHero: true, _style: 'photo', _posterDue: true, _posterLook: true, _view: { snapshot: () => 'data:image/png;base64,AAAA' } });
    el._savePoster();
    assert.equal(store.size, 0, 'no picture before the textures');
    el._posterLook = false;
    el._savePoster();
    assert.equal(store.get(card.posterKey(true, 'photo')), 'data:image/png;base64,AAAA');
    assert.equal(el._posterDue, false);
  } finally { delete globalThis.localStorage; }
});

test('card: a poster is kept per hero or full view and per style', () => {
  const keys = [true, false].flatMap(h => ['simple', 'real', 'photo'].map(s => card.posterKey(h, s)));
  assert.equal(new Set(keys).size, 6);
  keys.forEach(k => assert.match(k, /^house3d-poster:/));
});

test('card: Foto is a stored, lit style the hero always shows, with its word in both languages', () => {
  const store = new Map([['house3d-style', 'photo']]);
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  try {
    let remounts = 0;
    const el = Object.create(card.House3dCard.prototype);
    Object.assign(el, { _isHero: false, _style: 'simple', _time: null, _mod: { resolveStyle }, _view: {}, _remount() { remounts++; } });
    assert.equal(el._lit(), false);
    // a scene's Päris gives way to the stored Foto when it ends
    el.setScene({ style: 'real', time: '2026-06-21T12:00:00' });
    assert.equal(el._style, 'real');
    el.clearScene();
    assert.equal(el._style, 'photo');
    assert.equal(el._lit(), true, 'Foto has the sun and its sliders');
    assert.equal(remounts, 2);
    el._restyle('simple');
    el._restyle('photo');
    assert.equal(store.get('house3d-style'), 'photo');
    assert.equal(card.heroMount(true, 'real').style, 'photo');
    assert.equal(card.heroMount(false, 'photo').style, 'photo');
    for (const lang of ['et', 'en']) assert.ok(card.TEXT[lang].photo, lang);
  } finally { delete globalThis.localStorage; }
});

test('card: a poster reads back only as an image, and a failed write keeps the newer one in memory', () => {
  const store = new Map(), full = { value: false };
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { if (full.value) throw new Error('quota'); store.set(k, v); }
  };
  try {
    const key = card.posterKey(false, 'real') + ':test';
    assert.equal(card.readPoster(key), null);
    store.set(key, 'not an image');
    assert.equal(card.readPoster(key), null, 'a stored value that is no image is ignored');
    card.writePoster(key, 'data:image/jpeg;base64,AAA');
    assert.equal(card.readPoster(key), 'data:image/jpeg;base64,AAA');
    full.value = true;
    card.writePoster(key, 'data:image/jpeg;base64,BBB');
    assert.equal(card.readPoster(key), 'data:image/jpeg;base64,BBB', 'the newer picture wins over the stored one');
  } finally {
    delete globalThis.localStorage;
  }
});

test('card: cameraRing walks round the house, right of a viewer looking out next, unplaced cameras last', () => {
  // a 10 x 10 house centred on (5, 5): plan x grows east, z south, so clockwise from above is
  // north, east, south, west
  const at = (x, z) => [x, 2, z];
  const devices = [
    { entity: 'camera.south', pos: at(5, 12) },
    { entity: 'light.x', pos: at(5, 5) },
    { entity: 'camera.loose' },
    { entity: 'camera.north', pos: at(5, -2) },
    { entity: 'camera.west', pos: at(-2, 5) },
    { entity: 'camera.east', pos: at(12, 5) }
  ];
  const centre = card.houseCentre([{ rects: [[0, 0, 10, 10]] }, { floor: 'paving', rects: [[10, 0, 30, 4]] }]);
  assert.deepEqual(centre, [5, 5]);
  assert.deepEqual(card.cameraRing(devices, 'camera.north', centre), ['camera.north', 'camera.east', 'camera.south', 'camera.west', 'camera.loose']);
  // the last of the ring is the one to the left
  assert.deepEqual(card.cameraRing(devices, 'camera.east', centre), ['camera.east', 'camera.south', 'camera.west', 'camera.loose', 'camera.north']);
  // without a centre the cameras' own middle, here the same
  assert.deepEqual(card.cameraRing(devices, 'camera.north'), card.cameraRing(devices, 'camera.north', centre));
  assert.deepEqual(card.cameraRing(devices, 'light.x', centre), []);
  assert.deepEqual(card.cameraRing(devices, 'camera.gone', centre), []);
  assert.equal(card.houseCentre([]), null);
  // the fixture's two cameras walk to each other
  assert.deepEqual(card.cameraRing(model.devices, 'camera.test_garden', card.houseCentre(model.rooms)), ['camera.test_garden', 'camera.test_drive']);
});

test('card: a camera with a look outdoors is drawn ahead on its fan, its pos stays the camera', () => {
  const cam = { entity: 'camera.a', type: 'camera', pos: [1, 2.6, 1], look: [1, 0], room: 'oues' };
  const rooms = new Set(['hall']), at = (d, st = { state: 'idle' }) => card.toMarker(d, st, new Date(), 'et', rooms).at;
  const m = card.toMarker(cam, { state: 'idle' }, new Date(), 'et', rooms);
  assert.deepEqual(m.pos, [1, 2.6, 1]);
  assert.deepEqual(m.at, [4, 2.6, 1]);
  assert.deepEqual(at({ ...cam, room: undefined }), [4, 2.6, 1], 'one with no room too');
  assert.equal(at({ ...cam, look: undefined }), undefined);
  assert.equal(at({ ...cam, room: 'hall' }), undefined, 'an indoor camera stays at its device');
  assert.deepEqual(at({ ...cam, look: [0, 4] }), [1, 2.6, 4]);
  assert.deepEqual(at({ ...cam, look: [0, 0] }), [1, 2.6, 1]);
  assert.equal(at({ entity: 'light.a', type: 'light', pos: [1, 2, 1], look: [1, 0] }, { state: 'off' }), undefined);
});

test('card: the weather forecast picks the sky, clear or overcast, null for anything else', () => {
  for (const state of ['sunny', 'clear-night', 'partlycloudy', 'windy']) assert.equal(card.skyOf({ state }), 'clear', state);
  for (const state of ['cloudy', 'fog', 'rainy', 'pouring', 'snowy', 'snowy-rainy', 'hail', 'lightning', 'lightning-rainy', 'windy-variant']) {
    assert.equal(card.skyOf({ state }), 'overcast', state);
  }
  for (const st of [{ state: 'unavailable' }, { state: 'exceptional' }, undefined]) assert.equal(card.skyOf(st), null);
});

test('card: hass sets the sky once per change, the season\'s while the sliders pick a time', () => {
  const skies = [];
  const el = Object.create(card.House3dCard.prototype);
  Object.assign(el, { _config: { weather: 'weather.home' }, _time: null, _sky: null, _sunSet: true, _pushed: true, _devices: [], _states: new Map(),
    _view: { setSky: k => skies.push(k), setTime() {} } });
  const hass = state => ({ states: { 'weather.home': { state } } });
  el.hass = hass('sunny');
  el.hass = hass('sunny');
  el.hass = hass('partlycloudy');
  assert.deepEqual(skies, ['clear'], 'once per change of sky');
  el.hass = hass('snowy');
  assert.deepEqual(skies, ['clear', 'overcast']);
  Object.assign(el, { _checkSeason() {}, _syncTime() {} });
  el._setTime(new Date(2026, 6, 15, 12));
  assert.deepEqual(skies, ['clear', 'overcast', null], 'a picked time shows the season');
  el.hass = hass('sunny');
  assert.equal(skies.length, 3, 'and holds it while the forecast changes');
  el._setTime(null);
  assert.deepEqual(skies, ['clear', 'overcast', null, 'clear']);
  el._config = {};
  el.hass = hass('sunny');
  assert.equal(skies.at(-1), null, 'no weather in the config, the season');
});

test('card: cameraStillUrl adds a time to the picture, null without one', () => {
  const st = pic => ({ state: 'idle', attributes: pic ? { entity_picture: pic } : {} });
  assert.equal(card.cameraStillUrl(st('/api/camera_proxy/camera.a?token=x'), 5), '/api/camera_proxy/camera.a?token=x&t=5');
  assert.equal(card.cameraStillUrl(st('/still.jpg'), 5), '/still.jpg?t=5');
  assert.equal(card.cameraStillUrl(st(null), 5), null);
  assert.equal(card.cameraStillUrl(undefined, 5), null);
});

test('card: the camera panel has its words in both languages', () => {
  for (const lang of ['et', 'en']) {
    const t = card.TEXT[lang];
    for (const k of ['prevCamera', 'nextCamera', 'fullScreen', 'noStill']) assert.ok(t[k], `${lang} ${k}`);
    assert.match(t.stillAt('14:32'), /14:32/);
  }
});

test('card: an overlay is made once its element is defined, gets hass, and goes back into its box after a re-render', async () => {
  let define;
  const defined = new Promise(r => { define = r; }), made = [];
  const fake = tag => ({ tag, parentNode: null, setConfig(c) { this.config = c; }, remove() { this.parentNode = null; } });
  const boxOf = () => ({ kids: [], appendChild(n) { n.parentNode = this; this.kids.push(n); } });
  const doc = globalThis.document;
  globalThis.customElements = { whenDefined: tag => (tag === 'khe-chips-card' ? defined : Promise.reject(new Error(tag))) };
  globalThis.document = { createElement: tag => { const e = fake(tag); made.push(e); return e; } };
  try {
    const el = Object.create(card.House3dCard.prototype);
    let box = boxOf();
    el.shadowRoot = { querySelector: q => (q === '.corner .overlay' ? box : null) };
    const conf = { type: 'custom:khe-chips-card', part: 'compact' };
    el._makeOverlay(conf);
    const hass = { states: {} };
    el.hass = hass;
    await Promise.resolve();
    assert.equal(made.length, 0, 'nothing is made before the element is defined');
    define();
    await defined;
    await Promise.resolve();
    assert.equal(made.length, 1);
    const ov = made[0];
    assert.deepEqual([ov.tag, ov.config, ov.hass], ['khe-chips-card', conf, hass]);
    assert.equal(ov.parentNode, box);
    // later states reach it before the 3D view exists
    const next = { states: { a: 1 } };
    el.hass = next;
    assert.equal(ov.hass, next);
    // a re-render's new box takes the same element
    box = boxOf();
    el._placeOverlay();
    assert.equal(ov.parentNode, box);
    assert.equal(made.length, 1);
    // a new config of the same type reconfigures that element
    const conf2 = { ...conf, language: 'en' };
    el._makeOverlay(conf2);
    assert.deepEqual([made.length, el._overlay, ov.config], [1, ov, conf2]);
    // a config replaced before its element was defined makes nothing for the old one
    const el2 = Object.create(card.House3dCard.prototype);
    el2.shadowRoot = { querySelector: () => null };
    let later;
    globalThis.customElements = { whenDefined: () => new Promise(r => { later = r; }) };
    el2._makeOverlay(conf);
    el2._makeOverlay(undefined);
    later();
    await Promise.resolve(); await Promise.resolve();
    assert.equal(made.length, 1);
    assert.equal(el2._overlay, null);
    // an overlay that cannot be made or configured leaves the hero without it
    const warn = console.warn;
    console.warn = () => {};
    try {
      globalThis.customElements = { whenDefined: () => Promise.reject(new SyntaxError('not a valid name')) };
      el2._makeOverlay({ type: 'chips' });
      await Promise.resolve(); await Promise.resolve();
      assert.equal(el2._overlay, null);
      el._overlay.setConfig = () => { throw new Error('bad config'); };
      el._makeOverlay({ ...conf, language: 'xx' });
      assert.equal(el._overlay, null);
    } finally { console.warn = warn; }
  } finally { delete globalThis.customElements; globalThis.document = doc; }
});

test('card: an overlay puts its box in the corner with the credit under it; without one the credit is as it was', () => {
  const credit = '<details class="credit"><summary></summary><span>ETAK</span></details>';
  assert.equal(card.cornerMarkup(credit, undefined), credit);
  assert.equal(card.cornerMarkup('', undefined), '');
  assert.equal(card.cornerMarkup(credit, { type: 'custom:khe-chips-card' }), `<div class="corner"><div class="overlay"></div>${credit}</div>`);
  // the credit leaves its own corner only inside .corner
  const css = readFileSync(new URL('house3d-card.js', E), 'utf-8');
  assert.match(css, /\.corner \.credit \{ position: relative;/);
});

// the tablet hero's pictures (ADR-019): a made-up set at 1000x600, as ha-dashboard.py writes it
const CAM = { position: [0, 11, -13], target: [7, 2, 3], fov: 38, aspect: 1000 / 600 };
const PICTURES = {
  dir: 'house3d', size: [1000, 600], camera: CAM,
  files: ['parked', 'away'].flatMap(car => [`${car}-clear-180-10.jpg`, `${car}-clear-185-10.jpg`, `${car}-overcast-10.jpg`, `${car}-overcast-12.jpg`])
};
const INDEX = card.pictureIndex(PICTURES);

test('card: pictureIndex reads the frames off the file names and skips anything else', () => {
  assert.deepEqual(INDEX.frames.slice(0, 3), [
    { car: 'parked', sky: 'clear', az: 180, alt: 10, file: 'parked-clear-180-10.jpg' },
    { car: 'parked', sky: 'clear', az: 185, alt: 10, file: 'parked-clear-185-10.jpg' },
    { car: 'parked', sky: 'overcast', alt: 10, file: 'parked-overcast-10.jpg' }
  ]);
  assert.equal(INDEX.frames.length, 8);
  assert.deepEqual(card.pictureIndex({ ...PICTURES, files: ['index.json', 'x.jpg', 'parked-clear-180--2.jpg', 7] }).frames,
    [{ car: 'parked', sky: 'clear', az: 180, alt: -2, file: 'parked-clear-180--2.jpg' }]);
  for (const p of [null, 'house3d', { ...PICTURES, dir: '' }, { ...PICTURES, files: 'x' }]) assert.equal(card.pictureIndex(p), null);
});
const sunAt = (az, alt) => ({ dir: sunDirection(alt, az, 0) });
const now = over => ({ sun: sunAt(181, 10.4), sky: 'clear', car: 'parked', size: [1000, 600], camera: CAM, winter: true, picked: false, ...over });
const fileOf = over => { const f = card.pickFrame(INDEX, now(over)); return f && f.file; };
const moved = (v, i, d) => v.map((x, k) => (k === i ? x + d : x));

test('card: pickFrame takes the clear grid cell and the overcast altitude, in each car state', () => {
  for (const car of ['parked', 'away']) {
    assert.equal(fileOf({ car }), `${car}-clear-180-10.jpg`);
    assert.equal(fileOf({ car, sun: sunAt(183.5, 9.2) }), `${car}-clear-185-10.jpg`);
    assert.equal(fileOf({ car, sun: sunAt(190, 10) }), `${car}-clear-185-10.jpg`, 'one cell away still picks');
    assert.equal(fileOf({ car, sky: 'overcast' }), `${car}-overcast-10.jpg`);
    assert.equal(fileOf({ car, sky: null, sun: sunAt(40, 11.2) }), `${car}-overcast-12.jpg`, 'the season\'s sky is overcast, at any azimuth');
  }
});

test('card: pickFrame gives the live scene for each case the set does not hold', () => {
  const cases = {
    'outside winter': { winter: false },
    'the sun below the horizon': { sun: sunAt(181, -0.5) },
    'no sun': { sun: null },
    'a picked time': { picked: true },
    'a size more than 1 % off': { size: [1011, 600] },
    'a height more than 1 % off': { size: [1000, 593] },
    'the camera 6 cm off': { camera: { ...CAM, position: moved(CAM.position, 0, 0.06) } },
    'the target 6 cm off': { camera: { ...CAM, target: moved(CAM.target, 2, 0.06) } },
    'the fov 0.2 degree off': { camera: { ...CAM, fov: 38.2 } },
    'no camera': { camera: null },
    'the car driving': { car: 'driving' },
    'two cells of azimuth from a frame': { sun: sunAt(195, 10) },
    'two cells of altitude from a frame': { sun: sunAt(181, 14.5) },
    'two cells of altitude from an overcast frame': { sky: 'overcast', sun: sunAt(181, 6.5) }
  };
  for (const [what, over] of Object.entries(cases)) assert.equal(card.pickFrame(INDEX, now(over)), null, what);
  assert.equal(card.pickFrame(null, now()), null, 'no index');
  assert.ok(fileOf({ size: [1009, 595] }), 'within 1 %');
  assert.ok(fileOf({ camera: { ...CAM, position: moved(CAM.position, 1, 0.04), fov: 38.05 } }), 'within 5 cm and 0.1 degree');
});

test('card: the poster waits for the picture on the tablet hero, for the look in Foto, for the first frame elsewhere', () => {
  const due = s => card.unveilDue({ first: true, photo: false, lookSettled: false, picture: 'none', ...s });
  assert.equal(due({ first: false }), false, 'never before the first frame');
  assert.equal(due({}), true, 'Päris and simple at the first frame');
  assert.equal(due({ photo: true }), false, 'Foto waits for its look');
  assert.equal(due({ photo: true, lookSettled: true }), true);
  assert.equal(due({ photo: true, lookSettled: true, picture: 'wait' }), false, 'a picture coming waits');
  assert.equal(due({ photo: true, picture: 'shown' }), true, 'the picture shown, the look does not matter');
  assert.equal(due({ photo: true, picture: 'failed' }), true, 'a failed picture at once');
  assert.equal(due({ photo: true, picture: 'none' }), false, 'no picture to show: Foto\'s rule');
});

// a card part-way through a mount, with a poster over a fake shadow root
function veiled(over = {}) {
  const gone = [];
  const el = Object.create(card.House3dCard.prototype);
  const poster = { classList: { add: c => gone.push(c) }, remove() {} };
  el.shadowRoot = { querySelector: q => (q === '.poster' ? poster : { classList: { remove() {} } }) };
  Object.assign(el, { _veil: { first: false, lookSettled: false, cap: 0 }, _style: 'photo', _posterLook: true, _pic: null, _posterDue: false, ...over });
  return { el, gone };
}

test('card: in Foto the poster goes once the look is in and the loop settles, at most 5 s after the first frame', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const look = veiled();
  look.el._onIdle();
  look.el._onFirstFrame();
  look.el._onIdle();
  assert.deepEqual(look.gone, [], 'an idle before the look is not the house ready');
  look.el._onLook();
  assert.deepEqual(look.gone, [], 'the look in, the frame showing it not yet');
  look.el._onIdle();
  assert.deepEqual(look.gone, ['gone']);
  t.mock.timers.tick(card.UNVEIL_CAP);
  assert.deepEqual(look.gone, ['gone'], 'once');

  const slow = veiled();
  slow.el._onFirstFrame();
  t.mock.timers.tick(card.UNVEIL_CAP - 1);
  assert.deepEqual(slow.gone, []);
  t.mock.timers.tick(1);
  assert.deepEqual(slow.gone, ['gone'], 'a look that never comes ends at the cap');

  const plain = veiled({ _style: 'real', _posterLook: false });
  plain.el._onFirstFrame();
  assert.deepEqual(plain.gone, ['gone'], 'Päris at the first frame');
});

// the tablet hero with a set of pictures on a fake view; resolve_media signs each file's URL
function tablet(over = {}) {
  const shown = [];
  const view = { mode: 'roof', carState: 'parked', sun: sunAt(181, 10.4), homeCamera: () => CAM, resets: 0,
    layers: [{ id: 'winter', on: true }, { id: 'trees', on: true }, { id: 'future', on: false }],
    setPicture: url => { shown.push(url); return Promise.resolve(true); }, reset() { this.resets++; }, setMode(m) { this.mode = m; } };
  const el = Object.create(card.House3dCard.prototype);
  el.shadowRoot = { querySelector: () => ({ clientWidth: 1000, clientHeight: 600 }) };
  Object.assign(el, {
    dataset: {}, _isHero: true, _config: { pictures: PICTURES }, _view: view, _sky: 'clear', _time: null,
    _atHome: false, _busy: false, _sheet: null, _posterFrom() {},
    _pic: { index: INDEX, file: null, state: 'wait', bad: new Set() },
    _hass: { callWS: async m => ({ url: `/media/${m.media_content_id.split('/').pop()}?authSig=s` }) },
    ...over
  });
  return { el, view, shown };
}
const settle = () => new Promise(r => setImmediate(r));

test('card: the tablet hero shows the picture at home and drops it on a move, a live thing, a picked time and a layer switched', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { el, view, shown } = tablet();
  const picture = '/media/parked-clear-180-10.jpg?authSig=s';
  el._onHome(true);
  await settle();
  assert.deepEqual(shown, [picture]);
  assert.equal(el._pic.state, 'shown');
  el._heroData();
  assert.equal(el.dataset.heroSize, '1000x600');
  assert.deepEqual(JSON.parse(el.dataset.homeCamera), CAM);
  el._pickPicture();
  await settle();
  assert.equal(shown.length, 1, 'the same frame is not fetched again');
  el._onHome(false);
  assert.equal(shown.at(-1), null, 'onHome(false) drops it');
  el._onHome(true);
  await settle();
  assert.equal(shown.at(-1), picture, 'back home it comes back, newly signed');
  el._onBusy(true);
  assert.equal(shown.at(-1), null, 'onBusy(true) drops it');
  el._onBusy(false);
  await settle();
  assert.equal(shown.at(-1), picture);
  el._time = new Date(2027, 0, 10, 12);
  el._pickPicture();
  assert.equal(shown.at(-1), null, 'a picked time drops it');
  el._time = null;
  el._pickPicture();
  await settle();
  assert.equal(shown.at(-1), picture);
  view.layers = [{ id: 'winter', on: true }, { id: 'trees', on: false }, { id: 'future', on: false }];
  el._pickPicture();
  assert.equal(shown.at(-1), null, 'a layer switched off drops it');
  view.layers = [{ id: 'winter', on: false }, { id: 'trees', on: true }, { id: 'future', on: false }];
  el._pickPicture();
  assert.equal(shown.at(-1), null, 'the winter layer off drops it');
  el._onHome(true);
});

test('card: the tablet hero waits on its picture, and a failed one unveils at once', async () => {
  const { el } = tablet({ _view: { ...tablet().view, setPicture: () => Promise.resolve(false) } });
  const gone = [];
  el.shadowRoot = { querySelector: q => (q === '.poster' ? { classList: { add: c => gone.push(c) }, remove() {} } : { clientWidth: 1000, clientHeight: 600, classList: { remove() {} } }) };
  el._veil = { first: true, lookSettled: false, cap: 0 };
  el._style = 'photo';
  const warn = console.warn;
  console.warn = () => {};
  try {
    el._atHome = true;
    el._veilCheck();
    assert.deepEqual(gone, [], 'waiting on the picture');
    el._pickPicture();
    await settle();
    assert.equal(el._pic.state, 'failed');
    assert.deepEqual(gone, ['gone']);
    let asked = 0;
    el._hass = { callWS: async () => { asked++; return { url: '/media/x.jpg' }; } };
    el._pickPicture();
    await settle();
    assert.equal(asked, 0, 'a failed frame is not asked for again');
  } finally { console.warn = warn; }
});

test('card: the tablet hero goes home two minutes after the last touch, not before', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { el, view } = tablet({ _pickPicture() {} });
  el._onHome(false);
  t.mock.timers.tick(card.HOME_AFTER - 1);
  assert.equal(view.resets, 0);
  t.mock.timers.tick(1);
  assert.equal(view.resets, 1);
  el._onHome(false);
  t.mock.timers.tick(card.HOME_AFTER / 2);
  el._idleHome();
  t.mock.timers.tick(card.HOME_AFTER / 2);
  assert.equal(view.resets, 1, 'a touch puts it off');
  view.mode = 'open';
  t.mock.timers.tick(card.HOME_AFTER / 2);
  assert.equal(view.resets, 2);
  assert.equal(view.mode, 'roof', 'with the roof on');
  el._onHome(false);
  el._onHome(true);
  t.mock.timers.tick(card.HOME_AFTER);
  assert.equal(view.resets, 2, 'home already: nothing to do');
  const other = tablet({ _pic: null, _pickPicture() {} });
  other.el._onHome(false);
  t.mock.timers.tick(card.HOME_AFTER);
  assert.equal(other.view.resets, 0, 'only the hero with pictures');
});

test('card: yardLook passes lights and tufts to the engine, real lights and tufts by default', () => {
  assert.deepEqual(card.yardLook({}), { lights: 'real', tufts: true });
  assert.deepEqual(card.yardLook({ lights: 'glow', tufts: false }), { lights: 'glow', tufts: false });
  assert.deepEqual(card.yardLook({ lights: 'other', tufts: 0 }), { lights: 'real', tufts: true }, 'only false and glow turn them off');
});
