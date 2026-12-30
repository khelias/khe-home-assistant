// The 3D card on the engine's made-up test house: markers and room chips, its two languages, the
// hero's sizing and layer switches, the winter season, the future items' text, the loading picture,
// the camera panel, the overlay, the house in baked light, and what changed with the engine (v1 to
// @khelias/house3d, ADR-021).
//
// The v1 card tests (tests/house3d/engine-card.test.mjs, 46) are all here, by the same names, with
// the viewer's getters now methods. One is narrower: "a finger on the house is the house's" also
// read the v1 engine's canvas CSS; the engine's touch-action is khe-house3d's to test.
import { isLit, seasonOn, seasonWindow as engineWindow, sunAt } from '@khelias/house3d/runtime';
import { LOOKS, SEASONS, seasonName, seasonWindow, type Look, type SeasonName } from '../../card/src/season.js';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NotGiven, askBaked, bakedFiles, bakedSets, bakedSource, mediaDirs, mediaId, sameSets, setStore, type Store } from '../../card/src/baked.js';
import { House3dCard } from '../../card/src/card.js';
import { carHome, carMove, startCar } from '../../card/src/car.js';
import { HOME_MARGIN, assetsUrl, cardLayers, heroMount, lightDevice, bakedLook, skyOf, viewerOptions, yardLook } from '../../card/src/config.js';
import { besideBottoms, cornerMarkup, heroSize, stretchBox, stretchHeight } from '../../card/src/layout.js';
import { importRetry } from '../../card/src/load.js';
import { cameraRing, cameraStillUrl, houseCentre, motionGlow, roomChips, showsLive, toMarker } from '../../card/src/markers.js';
import { posterKey, readPoster, writePoster } from '../../card/src/poster.js';
import { featureText } from '../../card/src/sheets.js';
import { resolveLayers, storeLayer, writeLayers } from '../../card/src/storage.js';
import { STYLE } from '../../card/src/style.js';
import { TEXT } from '../../card/src/text.js';
import { UNVEIL_CAP, unveilDue } from '../../card/src/unveil.js';
import { loadModel } from './helpers.js';

const model = loadModel('fixture-model.md');
const futureItem = (id: string) => model.future.items.find((it: any) => it.id === id);
const bare = (fields: Record<string, unknown> = {}): any => Object.assign(Object.create(House3dCard.prototype), fields);
const settle = () => new Promise((r) => setImmediate(r));

function storage(initial: [string, string][] = []) {
  const store = new Map(initial);
  const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  vi.stubGlobal('localStorage', fake);
  return { store, fake };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('importRetry tries again on a new URL after a failure', async () => {
  const urls: string[] = [], waits: number[] = [], seen: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((...a) => void seen.push(a.map(String).join(' ')));
  const load = async (url: string) => { urls.push(url); if (urls.length === 1) throw new Error('fetch failed'); return { mod: url }; };
  const result = await importRetry(load, (n) => `./house3d.js?v=1${n ? `&r=${n}` : ''}`, { wait: async (ms) => waits.push(ms) });
  expect(result).toEqual({ mod: './house3d.js?v=1&r=1' });
  expect(urls).toEqual(['./house3d.js?v=1', './house3d.js?v=1&r=1']);
  expect(waits).toEqual([2000]);
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatch(/^house3d: loading \.\/house3d\.js\?v=1 failed: fetch failed/);
  // two failures reject with the last error
  await expect(importRetry(async () => { throw new Error('down'); }, (n) => `u${n}`, { wait: async () => {} })).rejects.toThrow('down');
});

describe('markers and chips', () => {
  test('roomChips from the markers, alert and on parts first, counts past one', () => {
    const ms: any[] = [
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
      { id: 'sensor.d_temp', icon: 'sensor', room: 'r4', state: 'idle', value: '20,0°' },
    ];
    const chips = roomChips(ms, model.rooms);
    expect(chips.map((c) => c.room)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']);
    const [r1, r2, r3, r4] = chips as [any, any, any, any];
    expect(r1.parts.map((q: any) => [q.icon, q.text])).toEqual([['motion', undefined], ['light', '2'], ['climate', '21,2°']]);
    expect(r1.state).toBe('on');
    expect(r1.parts[1].label).toBe('2 valgustit põleb');
    expect(r1.ids).toEqual(['binary_sensor.a_motion', 'light.a1', 'light.a2']);
    expect(r2.parts.map((q: any) => q.icon)).toEqual(['door']);
    expect(r2.state).toBe('alert');
    expect(r2.ids).toEqual(['binary_sensor.b_door']);
    expect(r3.parts.map((q: any) => q.text)).toEqual(['22,5°']);
    expect(r3.state).toBe('idle');
    expect(r3.ids).toEqual([]);
    expect(r4.parts.map((q: any) => [q.icon, q.state, q.label])).toEqual([['smoke', 'alert', 'suitsuandur annab häiret'], ['climate', undefined, 'temperatuur 20,0°']]);
    expect(r4.state).toBe('alert');
    expect(r4.ids).toEqual(['binary_sensor.d_smoke']);
    expect(roomChips([], model.rooms).find((c) => c.room === 'r4')).toEqual({ room: 'r4', parts: [], state: 'idle', ids: [] });
  });

  test('roomChips on the test house\'s own devices', () => {
    const ms = model.devices.map((d: any) => toMarker(d, d.type === 'motion' ? { state: 'on' } : undefined));
    const r1 = roomChips(ms, model.rooms).find((c) => c.room === 'r1')!;
    expect(r1.parts.find((q) => q.icon === 'motion')!.text).toBe('2');
  });

  test('toMarker passes a light\'s fixture through, as it does a role, on and off', () => {
    const d = model.devices.find((x: any) => x.fixture);
    const on = toMarker(d, { state: 'on', attributes: { brightness: 128 } });
    expect(on.fixture).toBe(d.fixture);
    expect(on.state).toBe('on');
    expect(on.level).toBeCloseTo(128 / 255, 9);
    expect(toMarker(d, { state: 'off' }).fixture).toBe(d.fixture);
    expect(toMarker(d, { state: 'unavailable' }).fixture).toBe(d.fixture);
    expect(toMarker(d, undefined).fixture).toBe(d.fixture);
    const plain = model.devices.find((x: any) => !x.fixture && x.type === 'light');
    expect(toMarker(plain, { state: 'on' }).fixture).toBeUndefined();
  });

  test('roomChips and toMarker in English with language en, Estonian by default', () => {
    const ms: any[] = [
      { id: 'light.a1', icon: 'light', room: 'r1', state: 'on' },
      { id: 'light.a2', icon: 'light', room: 'r1', state: 'on' },
      { id: 'binary_sensor.b_door', icon: 'door', room: 'r2', state: 'alert' },
      { id: 'binary_sensor.d_smoke', icon: 'smoke', room: 'r4', state: 'alert' },
      { id: 'sensor.d_temp', icon: 'sensor', room: 'r4', state: 'idle', value: '20.0°' },
      { id: 'alarm_control_panel.e', icon: 'alarm', room: 'r5', state: 'on' },
    ];
    const [r1, r2, , r4, r5] = roomChips(ms, model.rooms, 'en') as any[];
    expect(r1.parts[0].label).toBe('2 lights on');
    expect(r2.parts[0].label).toBe('door open');
    expect(r4.parts.map((q: any) => q.label)).toEqual(['smoke alarm going off', 'temperature 20.0°']);
    expect(r5.parts[0].label).toBe('armed');
    expect(roomChips(ms, model.rooms)[0]!.parts[0]!.label).toBe('2 valgustit põleb');
    const d = { entity: 'sensor.t', type: 'sensor', room: 'r1', pos: [0, 0, 0] as [number, number, number], name: 't' };
    expect(toMarker(d, { state: '21.44' }, new Date(), 'en').value).toBe('21.4°');
    expect(toMarker(d, { state: '21.44' }).value).toBe('21,4°');
  });

  test('motionGlow lights a room while motion is on and 15 minutes after', () => {
    const now = new Date('2026-10-17T21:00:00Z'), ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
    expect(motionGlow({ state: 'on', last_changed: ago(60) }, now)).toBe(0.8);
    expect(motionGlow({ state: 'off', last_changed: ago(5) }, now)).toBe(0.8);
    expect(motionGlow({ state: 'off', last_changed: ago(20) }, now)).toBe(0);
    expect(motionGlow({ state: 'unavailable', last_changed: ago(1) }, now)).toBe(0);
    expect(motionGlow(undefined, now)).toBe(0);
    const d = { entity: 'binary_sensor.m', type: 'motion', room: 'r1', pos: [0, 0, 0] as [number, number, number], name: 'm' };
    expect(toMarker(d, { state: 'off', last_changed: ago(5) }, now).glow).toBe(0.8);
    expect(toMarker(d, { state: 'off', last_changed: ago(5) }, now).state).toBe('idle');
    expect('glow' in toMarker(d, { state: 'off', last_changed: ago(20) }, now)).toBe(false);
  });

  test('cameraRing walks round the house, right of a viewer looking out next, unplaced cameras last', () => {
    // a 10 x 10 house centred on (5, 5): plan x grows east, z south, so clockwise from above is
    // north, east, south, west
    const at = (x: number, z: number): [number, number, number] => [x, 2, z];
    const devices = [
      { entity: 'camera.south', pos: at(5, 12) },
      { entity: 'light.x', pos: at(5, 5) },
      { entity: 'camera.loose' },
      { entity: 'camera.north', pos: at(5, -2) },
      { entity: 'camera.west', pos: at(-2, 5) },
      { entity: 'camera.east', pos: at(12, 5) },
    ];
    const centre = houseCentre([{ rects: [[0, 0, 10, 10]] }, { floor: 'paving', rects: [[10, 0, 30, 4]] }]);
    expect(centre).toEqual([5, 5]);
    expect(cameraRing(devices, 'camera.north', centre)).toEqual(['camera.north', 'camera.east', 'camera.south', 'camera.west', 'camera.loose']);
    expect(cameraRing(devices, 'camera.east', centre)).toEqual(['camera.east', 'camera.south', 'camera.west', 'camera.loose', 'camera.north']);
    expect(cameraRing(devices, 'camera.north')).toEqual(cameraRing(devices, 'camera.north', centre));
    expect(cameraRing(devices, 'light.x', centre)).toEqual([]);
    expect(cameraRing(devices, 'camera.gone', centre)).toEqual([]);
    expect(houseCentre([])).toBeNull();
    // the fixture's two cameras walk to each other
    expect(cameraRing(model.devices, 'camera.test_garden', houseCentre(model.rooms))).toEqual(['camera.test_garden', 'camera.test_drive']);
  });

  test('a camera with a look outdoors is drawn ahead on its fan, its pos stays the camera', () => {
    const cam: any = { entity: 'camera.a', type: 'camera', pos: [1, 2.6, 1], look: [1, 0], room: 'oues' };
    const rooms = new Set(['hall']), at = (d: any, st = { state: 'idle' }) => toMarker(d, st, new Date(), 'et', rooms).at;
    const m = toMarker(cam, { state: 'idle' }, new Date(), 'et', rooms);
    expect(m.pos).toEqual([1, 2.6, 1]);
    expect(m.at).toEqual([4, 2.6, 1]);
    expect(at({ ...cam, room: undefined })).toEqual([4, 2.6, 1]);
    expect(at({ ...cam, look: undefined })).toBeUndefined();
    expect(at({ ...cam, room: 'hall' })).toBeUndefined();
    expect(at({ ...cam, look: [0, 4] })).toEqual([1, 2.6, 4]);
    expect(at({ ...cam, look: [0, 0] })).toEqual([1, 2.6, 1]);
    expect(at({ entity: 'light.a', type: 'light', pos: [1, 2, 1], look: [1, 0] }, { state: 'off' })).toBeUndefined();
  });

  test('cameraStillUrl adds a time to the picture, null without one', () => {
    const st = (pic: string | null) => ({ state: 'idle', attributes: pic ? { entity_picture: pic } : {} });
    expect(cameraStillUrl(st('/api/camera_proxy/camera.a?token=x'), 5)).toBe('/api/camera_proxy/camera.a?token=x&t=5');
    expect(cameraStillUrl(st('/still.jpg'), 5)).toBe('/still.jpg?t=5');
    expect(cameraStillUrl(st(null), 5)).toBeNull();
    expect(cameraStillUrl(undefined, 5)).toBeNull();
  });
});

describe('words and sheets', () => {
  test('both languages have the same strings', () => {
    const shape = (o: any): any => Object.keys(o).sort().map((k) => (o[k] && typeof o[k] === 'object' ? [k, shape(o[k])] : k));
    expect(shape(TEXT.en)).toEqual(shape(TEXT.et));
  });

  test('the camera panel has its words in both languages', () => {
    for (const lang of ['et', 'en'] as const) {
      const t = TEXT[lang];
      for (const k of ['prevCamera', 'nextCamera', 'fullScreen', 'noStill'] as const) expect(t[k], `${lang} ${k}`).toBeTruthy();
      expect(t.stillAt('14:32')).toMatch(/14:32/);
    }
  });

  test('featureText gives the facts, the date in Estonian, and the PV line by day and at night', () => {
    const pv = futureItem('pv'), tub = futureItem('tub');
    const t = featureText(pv, '2026-10-14', null);
    expect(t.title).toBe('Päikesejaam');
    expect(t.sub).toBe('Plaan · hinnang 14. oktoober 2026');
    expect(t.facts).toEqual(pv.facts);
    expect(t.empty).toBeNull();
    expect(t.pv).toBeNull();
    const none = featureText(tub, '2026-10-14', null);
    expect(none.facts).toEqual([]);
    expect(none.empty).toBe('Numbreid pole veel lisatud.');
    expect(featureText(tub, undefined, null).sub).toBe('Plaan');
    expect(featureText({ ...tub, as_of: '2026-12-06' }, '2026-10-14', null).sub).toBe('Plaan · hinnang 6. detsember 2026');
    expect(featureText({ ...tub, as_of: '2026-12-06' }, '2026-10-14', null, 'en').sub).toBe('Plan · estimate of 6 December 2026');
    const day = new Date(2026, 5, 21, 13, 0), night = new Date(2026, 5, 21, 23, 45);
    expect(featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: true }).pv).toBe('Praegu selge taevaga kuni 4,2 kW');
    expect(featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: false }).pv).toBe('21. juuni kell 13:00 selge taevaga kuni 4,2 kW');
    expect(featureText(pv, null, { kw: 0, alt: -3, time: night, live: true }).pv).toBe('Praegu on päike loojunud');
    expect(featureText(pv, null, { kw: 0, alt: -3, time: night, live: false }).pv).toBe('21. juuni kell 23:45 on päike loojunud');
  });

  test('featureText in English', () => {
    const pv = futureItem('pv'), tub = futureItem('tub');
    expect(featureText(pv, '2026-10-14', null, 'en').sub).toBe('Plan · estimate of 14 October 2026');
    expect(featureText(tub, '2026-10-14', null, 'en').empty).toBe('No figures added yet.');
    expect(featureText(tub, undefined, null, 'en').sub).toBe('Plan');
    const day = new Date(2026, 5, 21, 13, 0), night = new Date(2026, 5, 21, 23, 45);
    expect(featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: true }, 'en').pv).toBe('Now up to 4.2 kW under a clear sky');
    expect(featureText(pv, null, { kw: 4.236, alt: 54, time: day, live: false }, 'en').pv).toBe('21 June at 13:00 up to 4.2 kW under a clear sky');
    expect(featureText(pv, null, { kw: 0, alt: -3, time: night, live: false }, 'en').pv).toBe('21 June at 23:45 the sun has set');
  });

  test('an overlay puts its box in the corner with the credit under it; without one the credit is as it was', () => {
    const credit = '<details class="credit"><summary></summary><span>ETAK</span></details>';
    expect(cornerMarkup(credit, undefined)).toBe(credit);
    expect(cornerMarkup('', undefined)).toBe('');
    expect(cornerMarkup(credit, { type: 'custom:khe-chips-card' })).toBe(`<div class="corner"><div class="overlay"></div>${credit}</div>`);
    // the credit leaves its own corner only inside .corner
    expect(STYLE).toMatch(/\.corner \.credit \{ position: relative;/);
  });
});

describe('size and layout', () => {
  test('heroSize keeps the default without a height and sizes the rows for one', () => {
    expect(heroSize({})).toEqual({ height: null, rows: 8 });
    expect(heroSize(undefined)).toEqual({ height: null, rows: 8 });
    expect(heroSize({ height: 'tall' })).toEqual({ height: null, rows: 8 });
    expect(heroSize({ height: 300 })).toEqual({ height: 300, rows: 5 });
    expect(heroSize({ height: 248 })).toEqual({ height: 248, rows: 4 });
    expect(heroSize({ height: 249.6 })).toEqual({ height: 250, rows: 5 });
  });

  test('stretchBox keeps a stretching hero in the box its rows gave it', () => {
    expect(stretchBox({ height: 300, stretch: true })).toBe(312);
    expect(stretchBox({ height: 300 })).toBeNull();
    expect(stretchBox({ stretch: true })).toBeNull();
    expect(stretchBox(undefined)).toBeNull();
    expect(stretchBox({ height: 300, stretch: 'beside' })).toBe(312);
  });

  // a hero section two columns wide on a four-column view, sections in page coordinates
  const own = { left: 32, right: 856, top: 80, bottom: 500 };
  const rect = (left: number, top: number, bottom: number) => ({ left, right: left + 400, top, bottom });

  test('besideBottoms with `true` takes the sections starting on the hero\'s row', () => {
    expect(besideBottoms(own, [rect(888, 81, 686), rect(1320, 79, 599), rect(888, 694, 900), rect(1320, 80, 80)], true)).toEqual([686, 599]);
  });

  test('besideBottoms with \'beside\' takes the sections right of the hero from its top down', () => {
    expect(besideBottoms(own, [rect(888, 80, 300), rect(1320, 80, 420), rect(888, 428, 640)], 'beside')).toEqual([300, 420, 640]);
    // Kliima in the hero's third row starts below the hero's section until the hero has grown:
    // measured in the demo at 1720 x 900, the section ending at 618 and Kliima starting at 650
    const short = { left: 16, right: 844, top: 65, bottom: 618 };
    expect(besideBottoms(short, [rect(876, 65, 618), rect(1306, 65, 581), rect(876, 650, 915)], 'beside')).toEqual([618, 581, 915]);
    // left of the hero, overlapping it, above it, or hidden (0 high): ignored
    const left = { left: 0, right: 24, top: 80, bottom: 900 };
    const over = { left: 600, right: 1000, top: 80, bottom: 900 };
    expect(besideBottoms(own, [left, over, rect(888, 40, 900), rect(888, 200, 200)], 'beside')).toEqual([]);
  });

  test('stretchHeight floors, so a hero half a pixel short of the sections beside it cannot creep', () => {
    expect(stretchHeight({ min: 312, top: 80, rest: 109, beside: [686.6], bottom: 796 })).toBe(497);
    expect(stretchHeight({ min: 312, top: 80.4, rest: 109, beside: [686], bottom: 796 })).toBe(496);
  });

  test('stretchHeight follows the tallest section on its row, within the screen and over its minimum', () => {
    const at = { min: 312, top: 80, rest: 109 };
    expect(stretchHeight({ ...at, beside: [], bottom: 796 })).toBe(312);
    expect(stretchHeight({ ...at, beside: [686, 599], bottom: 796 })).toBe(497);
    expect(stretchHeight({ ...at, beside: [1100], bottom: 796 })).toBe(607);
    expect(stretchHeight({ ...at, beside: [400], bottom: 796 })).toBe(312);
    expect(stretchHeight({ ...at, beside: [686], bottom: 366 })).toBe(312);
  });

  test('a stretching hero leaves its grid rows at auto', () => {
    const el = bare({ _config: { height: 300, stretch: true } });
    expect(el.getGridOptions()).toEqual({ columns: 'full', rows: 'auto' });
    el._config = { height: 300, stretch: 'beside' };
    expect(el.getGridOptions()).toEqual({ columns: 'full', rows: 'auto' });
    el._config = { height: 300 };
    expect(el.getGridOptions()).toEqual({ columns: 'full', rows: 5 });
  });

  // _fit on a stand-in element: Node has no DOM, so only the sizing logic runs
  function fitted(attrs: string[], hero: number | null) {
    const el = bare();
    const props: Record<string, string> = {};
    el.style = { height: '', setProperty: (k: string, v: string) => { props[k] = v; }, removeProperty: (k: string) => { delete props[k]; } };
    Object.defineProperty(el, 'isConnected', { value: true });
    el.hasAttribute = (a: string) => attrs.includes(a);
    el.getBoundingClientRect = () => ({ top: 100 });
    if (hero) el.style.setProperty('--house3d-height', `${hero}px`);
    vi.stubGlobal('window', { innerHeight: 900 });
    el._fit();
    return { height: el.style.height, props };
  }

  test('a hero keeps its height outside a panel view, and a panel view still fills the screen', () => {
    expect(fitted(['hero'], 300)).toEqual({ height: '', props: { '--house3d-height': '300px' } });
    expect(fitted(['panel'], null).height).toBe('800px');
    expect(fitted(['panel', 'hero'], 300).height).toBe('800px');
  });

  test('a finger on the house is the house\'s, a hero\'s too: nothing hands its swipes to the page', () => {
    expect(STYLE).not.toMatch(/canvas \{ touch-action: pan-y/);
    expect(STYLE).toMatch(/:host \{ display: block; height: var\(--house3d-height, 480px\); \}/);
  });
});

describe('layers, style and season', () => {
  test('heroMount puts a hero at its light tier with its layers as given, any other card at the device\'s', () => {
    const stored = { surroundings: true, garden: false };
    expect(heroMount(true, 'photo', stored)).toEqual({ style: 'photo', quality: 'low', layers: { future: false, surroundings: true, garden: false }, snowfall: false });
    expect(heroMount(false, 'baked', stored)).toEqual({ style: 'baked', layers: { future: false, surroundings: true, garden: false }, snowfall: true });
    expect(heroMount(false, 'photo', undefined)).toEqual({ style: 'photo', layers: { future: false }, snowfall: true });
    expect(stored).toEqual({ surroundings: true, garden: false });
    // the season's defaults sit under the switches
    expect(heroMount(true, 'photo', {}, { winter: true })).toEqual({ style: 'photo', quality: 'low', layers: { future: false, winter: true }, snowfall: false });
    expect(heroMount(true, 'photo', { winter: false }, { winter: true }).layers['winter']).toBe(false);
  });

  test('winter\'s months and window are the engine\'s, and the other three share its gap', () => {
    for (let d = 0; d < 730; d++) {
      const at = new Date(2026, 0, 1 + d, 12), winter = seasonName(at) === 'winter';
      expect(winter).toBe(seasonOn(at));
      if (winter) expect(seasonWindow(at)).toBe(engineWindow(at));
    }
    const firsts = [[3, 31], [4, 1], [5, 31], [6, 1], [8, 31], [9, 1], [10, 31], [11, 1]].map(([m, d]) => seasonName(new Date(2027, m! - 1, d!, 12)));
    expect(firsts).toEqual(['winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter']);
    expect([seasonWindow(new Date(2027, 4, 31)), seasonWindow(new Date(2027, 5, 1)), seasonWindow(new Date(2028, 5, 1))]).toEqual(['spring-2027', 'summer-2027', 'summer-2028']);
  });

  test('a winter switch holds for its season window only, the other switches as they were', () => {
    const d = (y: number, m: number, day: number) => seasonWindow(new Date(y, m - 1, day, 12));
    const stored = storeLayer({ trees: false }, 'winter', false, d(2026, 11, 5));
    expect(stored).toEqual({ trees: false, winter: { on: false, window: '2026-11' } });
    expect(resolveLayers(stored, d(2027, 1, 20))).toEqual({ trees: false, winter: false });
    expect(resolveLayers(stored, d(2027, 11, 5))).toEqual({ trees: false });
    expect(resolveLayers(stored, d(2027, 5, 1))).toEqual({ trees: false });
    // a new switch drops the expired one; a plain boolean for the seasonal layer is never taken
    expect(storeLayer(stored, 'trees', true, d(2027, 11, 5))).toEqual({ trees: true });
    expect(resolveLayers({ winter: true }, d(2026, 11, 5))).toEqual({});
    // a layer the baked house has not got, switched on, holds for its season too; switched off it stays
    const summer = storeLayer({ future: true }, 'surroundings', true, d(2026, 6, 5));
    expect(resolveLayers(summer, d(2026, 7, 5))).toEqual({ surroundings: true });
    expect(resolveLayers(summer, d(2026, 9, 1))).toEqual({});
    expect(resolveLayers(summer, d(2026, 11, 5))).toEqual({});
    expect(resolveLayers(storeLayer({}, 'surroundings', false, d(2026, 6, 5)), d(2026, 11, 5))).toEqual({ surroundings: false });
  });

  test('the minute check turns winter on from 31 October to 1 November, unless a switch holds it', () => {
    storage();
    const calls: unknown[] = [];
    const el = bare({ _heroLayers: {}, _isHero: false, _shown: null, _lost: {}, _config: { model }, _view: { setLayer: (id: string, on: boolean) => calls.push([id, on]) } });
    el._season = seasonName(new Date(2026, 9, 31, 23, 59));
    el._window = seasonWindow(new Date(2026, 9, 31, 23, 59));
    el._checkSeason(new Date(2026, 9, 31, 23, 59));
    expect(calls).toEqual([]);
    el._checkSeason(new Date(2026, 10, 1, 0, 0));
    expect(calls).toEqual([['winter', true]]);
    el._checkSeason(new Date(2026, 10, 1, 0, 1));
    expect(calls).toHaveLength(1);
    // a switch flipped in the new window holds
    calls.length = 0;
    el._season = 'autumn';
    el._writeLayers(storeLayer({}, 'winter', false, seasonWindow(new Date(2026, 10, 1, 0, 1))));
    el._checkSeason(new Date(2026, 10, 1, 0, 2));
    expect(calls).toEqual([]);
  });

  test('snow on the ground makes it winter in any month, and November to March without it are bare', () => {
    const on = (m: number, snow: boolean | null) => { const at = new Date(2026, m - 1, 10, 12); return [seasonName(at, snow), seasonWindow(at, snow)]; };
    expect([on(12, true), on(12, false), on(12, null)]).toEqual([['winter', '2026-11'], ['bare', 'bare-2026'], ['winter', '2026-11']]);
    expect([on(3, false), on(4, true), on(4, false), on(10, true), on(7, false)]).toEqual([['bare', 'bare-2025'], ['winter', '2025-11'], ['spring', 'spring-2026'], ['winter', '2026-11'], ['summer', 'summer-2026']]);
  });

  describe('the snow sensor', () => {
    const dec = new Date(2026, 11, 24, 13);
    const card = (over: Record<string, unknown> = {}) => {
      const remounts: unknown[] = [];
      const el = bare({ _heroLayers: {}, _isHero: true, _bare: true, _lost: {}, _devices: [], _states: new Map(), _pushed: true, _sunSet: true, _time: null, _sceneTime: undefined, _shown: 'winter', _season: 'winter', _window: seasonWindow(dec),
        _config: { model, snow: 'binary_sensor.snow', baked: { ...SET, seasons: { bare: SUMMER } } }, _view: { setLayer() {}, setTime() {}, setSky() {}, layers: () => [] }, _layers: () => [], _syncTime() {}, _tellLook() {}, ...over });
      el._remount = () => { el._shown = el._look(); remounts.push(el._shown); };
      const say = (state?: string) => { el.hass = { states: state ? { 'binary_sensor.snow': { state } } : {} }; };
      return { el, remounts, say };
    };
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(dec); storage(); });
    afterEach(() => { vi.useRealTimers(); });

    test('it changes the house as the snow comes and goes, and one that is away changes nothing', () => {
      const { el, remounts, say } = card();
      say();
      say('unknown');
      expect(remounts).toEqual([]);
      say('off');
      say('unavailable');
      say('off');
      expect([remounts, el.scene.season, el.scene.today]).toEqual([['bare'], 'bare', 'bare']);
      say('on');
      expect([remounts, el.scene.today]).toEqual([['bare', 'winter'], 'winter']);
    });

    test('an hour of today keeps today\'s season, a picked season its own, on the very day too', () => {
      const { el, remounts, say } = card();
      say('off');
      el.showMoment(new Date(2026, 11, 24, 22));
      expect([remounts, el.scene.season]).toEqual([['bare'], 'bare']);
      el.showMoment(new Date(2026, 11, 24, 22), false, 'winter');
      expect([remounts, el.scene.season, el.scene.today]).toEqual([['bare', 'winter'], 'winter', 'bare']);
      say('on');
      say('off');
      expect([remounts.length, el.scene.season]).toEqual([2, 'winter']);
      el.showMoment(null);
      expect([remounts.length, el.scene.season]).toEqual([3, 'bare']);
    });

    test('a day on the slider goes by its month', () => {
      const { el, say } = card();
      say('off');
      el._setTime(new Date(2026, 0, 15, 12));
      expect(el.scene.season).toBe('winter');
    });

    test('an hour of today, 24:00 too, keeps its season over midnight', () => {
      for (const at of [new Date(2026, 11, 24, 22), new Date(2026, 11, 25, 0)]) {
        const { el, remounts, say } = card();
        vi.setSystemTime(dec);
        say('off');
        el._setTime(at);
        vi.setSystemTime(new Date(2026, 11, 25, 0, 1));
        el._checkSeason();
        expect([remounts, el.scene.season]).toEqual([['bare'], 'bare']);
      }
    });
  });

  test('the time sliders\' day sets the winter layer, Praegu brings today\'s back, a switch holds', () => {
    storage();
    const calls: unknown[] = [], today = seasonName(new Date()) === 'winter';
    const otherSeason = new Date(new Date().getFullYear(), today ? 6 : 0, 15, 12);
    const el = bare({ _heroLayers: {}, _isHero: false, _shown: null, _lost: {}, _config: { model }, _season: seasonName(new Date()), _window: seasonWindow(new Date()), _syncTime() {},
      _view: { setLayer: (id: string, on: boolean) => calls.push([id, on]), setTime() {} } });
    // the in-memory copy behind localStorage keeps an earlier test's switch
    el._writeLayers({});
    el._setTime(otherSeason);
    expect(calls).toEqual([['winter', !today]]);
    el._setTime(null);
    expect(calls).toEqual([['winter', !today], ['winter', today]]);
    // a switch flipped today holds whatever day the sliders show
    calls.length = 0;
    el._writeLayers(storeLayer({}, 'winter', today, seasonWindow(new Date())));
    el._setTime(otherSeason);
    expect(calls).toEqual([]);
    // a kept January slider over 31 March to 1 April: today's window ends and its switch with it
    Object.assign(el, { _time: new Date(2026, 0, 15, 12), _season: 'winter', _window: seasonWindow(new Date(2026, 2, 31, 12)) });
    el._writeLayers(storeLayer({}, 'winter', false, el._window));
    el._checkSeason(new Date(2026, 2, 31, 23, 59));
    expect(calls).toEqual([]);
    el._checkSeason(new Date(2026, 3, 1, 0, 0));
    expect(calls).toEqual([['winter', true]]);
  });

  test('the hero mounts with the season\'s default and no snowfall, keeping its switch to itself', () => {
    const now = new Date(2026, 11, 15, 12);
    const el = bare({ _heroLayers: {}, _isHero: true, _shown: null, _lost: {}, _season: 'winter', _window: seasonWindow(now), _config: { model }, _view: { setLayer() {} }, _renderLayers() {} });
    const start = heroMount(true, 'photo', resolveLayers(el._readLayers(), seasonWindow(now)), { winter: seasonName(now) === 'winter' });
    expect(start).toEqual({ style: 'photo', quality: 'low', layers: { future: false, winter: true }, snowfall: false });
    el._switchLayer('winter', false);
    expect(resolveLayers(el._heroLayers, seasonWindow(new Date()))).toEqual({ winter: false });
  });

  test('a hero keeps its layer switches to itself and a full view stores them', () => {
    const { store } = storage();
    const el = bare({ _heroLayers: {}, _isHero: true });
    el._writeLayers({ ...el._readLayers(), garden: true });
    expect(store.size).toBe(0);
    expect(el._readLayers()).toEqual({ garden: true });
    el._isHero = false;
    el._writeLayers({ ...el._readLayers(), garden: true });
    expect(store.size).toBe(1);
  });

  test('a scene keeps its time until it is over, and the visitor\'s own time after it', () => {
    storage();
    const el = bare({ _isHero: false, _time: null, _sceneTime: undefined, _setTime(t: Date | null) { el._time = t; } });
    el.setScene({ time: '2026-06-21T12:00:00' });
    expect(el._time).toEqual(new Date('2026-06-21T12:00:00'));
    el.clearScene();
    expect(el._time).toBeNull();
    el.setScene({ time: '2026-06-21T12:00:00' });
    el._time = new Date(2026, 0, 1);
    el.clearScene();
    expect(el._time).toEqual(new Date(2026, 0, 1));
  });

  test('yardLook passes lights and tufts to the engine, real lights and tufts by default', () => {
    expect(yardLook({})).toEqual({ lights: 'real', tufts: true });
    expect(yardLook({ lights: 'glow', tufts: false })).toEqual({ lights: 'glow', tufts: false });
    expect(yardLook({ lights: 'other', tufts: 0 })).toEqual({ lights: 'real', tufts: true });
  });
});

describe('weather and the overlay card', () => {
  test('the weather forecast picks the sky, clear or overcast, null for anything else', () => {
    for (const state of ['sunny', 'clear-night', 'partlycloudy', 'windy']) expect(skyOf({ state }), state).toBe('clear');
    for (const state of ['cloudy', 'fog', 'rainy', 'pouring', 'snowy', 'snowy-rainy', 'hail', 'lightning', 'lightning-rainy', 'windy-variant']) {
      expect(skyOf({ state }), state).toBe('overcast');
    }
    for (const st of [{ state: 'unavailable' }, { state: 'exceptional' }, undefined]) expect(skyOf(st)).toBeNull();
  });

  test('hass sets the sky once per change, the season\'s while the sliders pick a time', () => {
    const skies: unknown[] = [];
    const el = bare({ _config: { weather: 'weather.home' }, _time: null, _sky: null, _sunSet: true, _pushed: true, _devices: [], _states: new Map(),
      _view: { setSky: (k: unknown) => skies.push(k), setTime() {} } });
    const hass = (state: string) => ({ states: { 'weather.home': { state } } });
    el.hass = hass('sunny');
    el.hass = hass('sunny');
    el.hass = hass('partlycloudy');
    expect(skies).toEqual(['clear']);
    el.hass = hass('snowy');
    expect(skies).toEqual(['clear', 'overcast']);
    Object.assign(el, { _checkSeason() {}, _syncTime() {} });
    el._setTime(new Date(2026, 6, 15, 12));
    expect(skies).toEqual(['clear', 'overcast', null]);
    el.hass = hass('sunny');
    expect(skies).toHaveLength(3);
    el._setTime(null);
    expect(skies).toEqual(['clear', 'overcast', null, 'clear']);
    el._config = {};
    el.hass = hass('sunny');
    expect(skies.at(-1)).toBeNull();
  });

  test('an overlay is made once its element is defined, gets hass, and goes back into its box after a re-render', async () => {
    let define!: () => void;
    const defined = new Promise<void>((r) => { define = r; }), made: any[] = [];
    const fake = (tag: string) => ({ tag, parentNode: null as unknown, config: undefined as unknown, setConfig(c: unknown) { this.config = c; }, remove() { this.parentNode = null; } });
    const boxOf = () => ({ kids: [] as unknown[], appendChild(n: any) { n.parentNode = this; this.kids.push(n); } });
    vi.stubGlobal('customElements', { whenDefined: (tag: string) => (tag === 'khe-chips-card' ? defined : Promise.reject(new Error(tag))) });
    vi.stubGlobal('document', { createElement: (tag: string) => { const e = fake(tag); made.push(e); return e; } });
    let box = boxOf();
    const el = bare({ shadowRoot: { querySelector: (q: string) => (q === '.corner .overlay' ? box : null) } });
    const conf = { type: 'custom:khe-chips-card', part: 'compact' };
    el._makeOverlay(conf);
    const hass = { states: {} };
    el.hass = hass;
    await Promise.resolve();
    expect(made).toHaveLength(0);
    define();
    await defined;
    await Promise.resolve();
    expect(made).toHaveLength(1);
    const ov = made[0];
    expect([ov.tag, ov.config, ov.hass]).toEqual(['khe-chips-card', conf, hass]);
    expect(ov.parentNode).toBe(box);
    // later states reach it before the 3D view exists
    const next = { states: { a: 1 } };
    el.hass = next;
    expect(ov.hass).toBe(next);
    // a re-render's new box takes the same element
    box = boxOf();
    el._placeOverlay();
    expect(ov.parentNode).toBe(box);
    expect(made).toHaveLength(1);
    // a new config of the same type reconfigures that element
    const conf2 = { ...conf, language: 'en' };
    el._makeOverlay(conf2);
    expect([made.length, el._overlay === ov, ov.config]).toEqual([1, true, conf2]);
    // a config replaced before its element was defined makes nothing for the old one
    const el2 = bare({ shadowRoot: { querySelector: () => null } });
    let later!: () => void;
    vi.stubGlobal('customElements', { whenDefined: () => new Promise<void>((r) => { later = r; }) });
    el2._makeOverlay(conf);
    el2._makeOverlay(undefined);
    later();
    await Promise.resolve(); await Promise.resolve();
    expect(made).toHaveLength(1);
    expect(el2._overlay).toBeNull();
    // an overlay that cannot be made or configured leaves the hero without it
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('customElements', { whenDefined: () => Promise.reject(new SyntaxError('not a valid name')) });
    el2._makeOverlay({ type: 'chips' });
    await Promise.resolve(); await Promise.resolve();
    expect(el2._overlay).toBeNull();
    el._overlay.setConfig = () => { throw new Error('bad config'); };
    el._makeOverlay({ ...conf, language: 'xx' });
    expect(el._overlay).toBeNull();
  });
});

// as much of IndexedDB as the store uses; a range is its two ends
function database(keys: string[]): Map<string, unknown> {
  const kept = new Map<string, unknown>(keys.map((k) => [k, 1]));
  const answer = <T>(result: T) => { const q: any = { result }; queueMicrotask(() => { q.onupgradeneeded?.(); q.onsuccess(); }); return q; };
  const files = {
    getAllKeys: () => answer([...kept.keys()]), get: (k: string) => answer(kept.get(k)), put: (v: unknown, k: string) => answer(void kept.set(k, v)),
    delete: (k: string | [string, string]) => { for (const x of [...kept.keys()]) if (typeof k === 'string' ? x === k : x >= k[0] && x <= k[1]) kept.delete(x); return answer(undefined); },
  };
  vi.stubGlobal('indexedDB', { open: () => answer({ createObjectStore() {}, transaction: () => ({ objectStore: () => files }) }) });
  vi.stubGlobal('IDBKeyRange', { bound: (a: string, b: string) => [a, b] });
  return kept;
}

/** An Image and a canvas that re-encode like a browser's, saying what they were asked for. */
function fakeCanvas() {
  const asked: string[] = [];
  vi.stubGlobal('Image', class { naturalWidth = 1280; naturalHeight = 720; src = ''; decode() { return Promise.resolve(); } });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }),
    toDataURL(type: string, quality: number) { asked.push(`${type} ${quality} ${this.width}x${this.height}`); return `data:${type};base64,AAAA`; } }) });
  return asked;
}

describe('the loading picture', () => {
  test('in Foto the poster waits for the look\'s textures, then is taken at the next settle', async () => {
    const { store } = storage();
    const asked = fakeCanvas();
    const el = bare({ _isHero: true, _style: 'photo', _posterDue: true, _posterLook: true, _view: { snapshot: () => 'data:image/png;base64,AAAA' } });
    el._savePoster();
    await settle();
    expect(store.size).toBe(0);
    el._posterLook = false;
    el._savePoster();
    await settle();
    // the engine's snapshot is a PNG, several times the size: stored as a JPEG, as v1 took it
    expect(store.get(posterKey('hero'))).toBe('data:image/jpeg;base64,AAAA');
    expect(asked).toEqual(['image/jpeg 0.8 640x360']);
    expect(el._posterDue).toBe(false);
  });

  test('a poster is kept per hero or full view, and the old ones per style go', () => {
    expect(posterKey('hero')).not.toBe(posterKey('full'));
    const { store } = storage([[`${posterKey('hero')}:photo`, 'data:image/jpeg;base64,OLD']]);
    writePoster(posterKey('hero'), 'data:image/jpeg;base64,NEW');
    expect([...store]).toEqual([[posterKey('hero'), 'data:image/jpeg;base64,NEW']]);
  });

  test('a poster reads back only as an image, and a failed write keeps the newer one in memory', () => {
    const { store, fake } = storage();
    let full = false;
    vi.stubGlobal('localStorage', { ...fake, setItem: (k: string, v: string) => { if (full) throw new Error('quota'); store.set(k, v); } });
    const key = `${posterKey('full')}:test`;
    expect(readPoster(key)).toBeNull();
    store.set(key, 'not an image');
    expect(readPoster(key)).toBeNull();
    writePoster(key, 'data:image/jpeg;base64,AAA');
    expect(readPoster(key)).toBe('data:image/jpeg;base64,AAA');
    full = true;
    writePoster(key, 'data:image/jpeg;base64,BBB');
    expect(readPoster(key)).toBe('data:image/jpeg;base64,BBB');
  });

  test('the poster waits for the look in Foto, for the first frame in the baked look', () => {
    expect(unveilDue({ first: false, lookSettled: true })).toBe(false);
    expect(unveilDue({ first: true, lookSettled: false })).toBe(false);
    expect(unveilDue({ first: true, lookSettled: true })).toBe(true);
  });

  // a card part-way through a mount, with a poster over a fake shadow root
  function veiled(over = {}) {
    const gone: string[] = [];
    const poster = { classList: { add: (c: string) => gone.push(c) }, remove() {} };
    // the loading house: its classes and its --done, and whether it was taken out
    const house = { classes: new Set<string>(), vars: {} as Record<string, string>, removed: false,
      classList: { add(c: string) { house.classes.add(c); } }, style: { setProperty(k: string, v: string) { house.vars[k] = v; } }, remove() { house.removed = true; } };
    const el = bare({ shadowRoot: { querySelector: (q: string) => (q === '.poster' ? poster : q === '.loadhouse' ? house : { classList: { remove() {} } }) },
      _veil: { first: false, lookSettled: false, cap: 0 }, _style: 'photo', _posterLook: true, _posterDue: false, ...over });
    return { el, gone, house };
  }

  test('in Foto the poster goes once the look is in and the loop settles, at most 5 s after the first frame', () => {
    vi.useFakeTimers();
    const look = veiled();
    look.el._onIdle();
    look.el._onFirstFrame();
    look.el._onIdle();
    expect(look.gone).toEqual([]);
    look.el._onLook();
    expect(look.gone).toEqual([]);
    look.el._onIdle();
    expect(look.gone).toEqual(['gone']);
    vi.advanceTimersByTime(UNVEIL_CAP);
    expect(look.gone).toEqual(['gone']);

    const slow = veiled();
    slow.el._onFirstFrame();
    vi.advanceTimersByTime(UNVEIL_CAP - 1);
    expect(slow.gone).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(slow.gone).toEqual(['gone']);

    const plain = veiled({ _style: 'baked', _posterLook: false, _veil: { first: false, lookSettled: true, cap: 0 } });
    plain.el._onFirstFrame();
    expect(plain.gone).toEqual(['gone']);
  });

  test('the loading house fills with the engine\'s progress, holds full past the first frame and leaves at the unveil', () => {
    vi.useFakeTimers();
    const { el, house, gone } = veiled();
    el._onProgress(0.4);
    expect(house.classes.has('run')).toBe(true);
    expect(house.vars['--done']).toBe('0.4');
    el._onProgress(1);
    el._onFirstFrame();
    // Foto: the first frame is not the unveil, so the house stays full over the poster
    expect(house.vars['--done']).toBe('1');
    expect(house.classes.has('gone')).toBe(false);
    el._onLook();
    el._onIdle();
    expect(gone).toEqual(['gone']);
    expect(house.classes.has('gone')).toBe(true);
    expect(house.removed).toBe(false);
    vi.advanceTimersByTime(400);
    expect(house.removed).toBe(true);
  });

  test('with no poster the live scene is under the house at the first frame, so it leaves then', () => {
    vi.useFakeTimers();
    const { el, house } = veiled();
    const root = el.shadowRoot;
    el.shadowRoot = { querySelector: (q: string) => (q === '.poster' ? null : root.querySelector(q)) };
    el._onProgress(1);
    expect(house.classes.has('gone')).toBe(false);
    el._onFirstFrame();
    expect(house.classes.has('gone')).toBe(true);
    vi.advanceTimersByTime(400);
    expect(house.removed).toBe(true);
  });

  test('a card with no house on screen takes progress without a throw', () => {
    const el = bare({ shadowRoot: { querySelector: () => null } });
    expect(() => el._onProgress(0.5)).not.toThrow();
  });
});

const SET = { dir: 'house3d/a1b2', model: 'hash' }, SUMMER = { dir: 'house3d/c3d4', model: 'hash' }, BOTH = { ...SET, seasons: { summer: SUMMER } };
const OPEN = { url: './baked/{file}?v=1', model: 'hash' };

describe('the house in baked light', () => {
  test('each season shows its own set, Talv winter\'s, and Foto whatever no set holds', () => {
    const look = (season: SeasonName, switches: Record<string, boolean> = {}, sets: readonly Look[] = SEASONS) => bakedLook({ has: (l) => sets.includes(l), switches, season });
    for (const s of ['winter', 'spring', 'summer', 'autumn'] as const) {
      expect(look(s)).toBe(s);
      expect(look(s, { winter: true })).toBe('winter');
      expect(look(s, { future: true })).toBeNull();
      expect(look(s, { surroundings: true })).toBeNull();
      expect(look(s, { surroundings: false, future: false, trees: false })).toBe(s);
      expect(look(s, {}, [])).toBeNull();
    }
    expect(look('winter', { winter: false })).toBeNull();
    expect(look('summer', { winter: false })).toBe('summer');
    // a layer switched on takes the set that holds it and nothing else, Talv winter's with it
    for (const s of SEASONS) {
      expect(look(s, { future: true }, LOOKS)).toBe(`${s}+future`);
      expect(look(s, { surroundings: true, future: false }, LOOKS)).toBe(`${s}+surroundings`);
      expect(look(s, { surroundings: true, future: true }, LOOKS)).toBe(`${s}+future+surroundings`);
      expect(look(s, { winter: true, future: true }, LOOKS)).toBe('winter+future');
      expect(look(s, { surroundings: true, future: true }, [s, `${s}+future`, `${s}+surroundings`])).toBeNull();
    }
    expect(look('winter', { winter: false, future: true }, LOOKS)).toBeNull();
    // Foto's garden is in leaf, so the snowless winter takes autumn's before it
    expect([look('bare'), look('bare', {}, ['autumn', 'winter']), look('bare', { future: true }, ['bare', 'autumn+future']), look('bare', { winter: true }), look('bare', { winter: false }), look('bare', {}, ['winter'])])
      .toEqual(['bare', 'autumn', 'autumn+future', 'winter', 'bare', null]);
    // winter's set alone, as before the others
    expect([look('winter', {}, ['winter']), look('summer', {}, ['winter']), look('summer', { winter: true }, ['winter'])]).toEqual(['winter', null, 'winter']);
  });

  test('config.baked is winter\'s set, seasons the others\', each only with its folder or its address, and its model', () => {
    const other = { dir: 'house3d/c3d4', model: 'hash' };
    expect(bakedSets({ baked: SET })).toEqual({ winter: SET });
    expect(bakedSets({ baked: OPEN })).toEqual({ winter: OPEN });
    expect(bakedSets({ baked: { ...SET, seasons: { summer: other, spring: OPEN, autumn: { dir: 'x' }, monsoon: other } } })).toEqual({ winter: SET, summer: other, spring: OPEN });
    expect(bakedSets({ baked: { seasons: { summer: other } } })).toEqual({ summer: other });
    // those that hold a layer, with or without the plain ones
    const layered = { 'winter+future': other, 'summer+future+surroundings': OPEN, 'autumn+surroundings': { dir: 'x' }, 'summer+surroundings+future': other, summer: other };
    expect(bakedSets({ baked: { ...SET, with: layered } })).toEqual({ winter: SET, 'winter+future': other, 'summer+future+surroundings': OPEN });
    expect(bakedSets({ baked: { with: layered } })).toEqual({ 'winter+future': other, 'summer+future+surroundings': OPEN });
    expect(mediaDirs(bakedSets({ baked: { ...SET, with: layered } }))).toEqual([SET.dir, other.dir]);
    for (const baked of [undefined, {}, { dir: 'x' }, { dir: '', model: 'h' }, { dir: 1, model: 'h' }, { url: OPEN.url }, { url: './baked/', model: 'h' }, { url: 1, model: 'h' }]) expect(bakedSets({ baked })).toEqual({});
    expect(bakedSets(undefined)).toEqual({});
    expect(mediaDirs(bakedSets({ baked: { ...SET, seasons: { summer: other, spring: OPEN } } }))).toEqual([SET.dir, other.dir]);
    // the same address of another model is another set, and so are another address and another season's
    const one = { winter: OPEN };
    expect(sameSets(one, { winter: { ...OPEN } })).toBe(true);
    for (const b of [{ winter: { ...OPEN, model: 'x' } }, { winter: { ...OPEN, url: './b/{file}' } }, { winter: SET }, {}, { winter: OPEN, summer: SET }, { summer: OPEN }]) expect(sameSets(one, b)).toBe(false);
  });

  test('the store keeps every set the config names, drops the others\' files, and forgets one alone', async () => {
    const kept = database(['house3d/a1b2/geo.json', 'house3d/c3d4/geo.json', 'house3d/old/geo.json']);
    const store = (await setStore(['house3d/a1b2', 'house3d/c3d4']))!;
    expect([...kept.keys()]).toEqual(['house3d/a1b2/geo.json', 'house3d/c3d4/geo.json']);
    await store.put('house3d/c3d4/geo.bin', new Blob());
    await store.drop('house3d/c3d4');
    expect([...kept.keys()]).toEqual(['house3d/a1b2/geo.json']);
    expect(await store.get('house3d/c3d4/geo.bin')).toBeNull();
    expect(await setStore([])).toBeNull();
  });

  // HA's side: resolve_media signs an address, fetch answers it
  function served(over: { model?: string; status?: number } = {}) {
    const asked: string[] = [];
    const hass: any = { states: {}, callWS: async (m: { media_content_id: string }) => ({ url: `/media/${m.media_content_id.split('/').pop()}?authSig=${asked.length}` }) };
    vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return new Response(JSON.stringify({ model: over.model ?? 'hash' }), { status: over.status ?? 200 }); });
    const files = new Map<string, Blob>();
    const store: Store = { get: async (k) => files.get(k) ?? null, put: async (k, f) => void files.set(k, f), drop: async (dir) => { for (const k of files.keys()) if (k.startsWith(`${dir}/`)) files.delete(k); } };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    return { asked, hass, files, store };
  }

  test('a file comes from HA under a picture\'s name, then from the store', async () => {
    const { asked, hass, files, store } = served();
    expect(mediaId(SET.dir, 'house-day.ktx2')).toBe('media-source://media_source/local/house3d/a1b2/house-day.ktx2.png');
    const source = bakedSource(SET, () => hass, Promise.resolve(store));
    expect(await source('geo.json')).toMatch(/^blob:/);
    expect(await source('house-day.ktx2')).toMatch(/^blob:/);
    expect(asked).toEqual(['/media/geo.json.png?authSig=0', '/media/house-day.ktx2.png?authSig=1']);
    expect([...files.keys()]).toEqual(['house3d/a1b2/geo.json', 'house3d/a1b2/house-day.ktx2']);
    await bakedSource(SET, () => hass, Promise.resolve(store))('house-day.ktx2');
    expect(asked).toHaveLength(2);
    // a browser without storage fetches each time
    await bakedSource(SET, () => hass, Promise.resolve(null))('house-day.ktx2');
    expect(asked).toHaveLength(3);
    // asked for again, the stored one did not work
    const retry = bakedSource(SET, () => hass, Promise.resolve(store));
    await retry('house-day.ktx2');
    await retry('house-day.ktx2');
    expect(asked).toHaveLength(4);
  });

  test('a store that never answers does not hold the house up', async () => {
    const { asked, hass, store } = served();
    const url = bakedSource(SET, () => hass, Promise.resolve({ ...store, get: () => new Promise<never>(() => {}) }))('house-day.ktx2');
    await vi.advanceTimersByTimeAsync(2000);
    expect(await url).toMatch(/^blob:/);
    expect(asked).toHaveLength(1);
  });

  test('a request left without an answer is made once more, then given up', async () => {
    const { hass } = served();
    let calls = 0;
    const answering = (from: number) => vi.stubGlobal('fetch', () => (++calls >= from ? Promise.resolve(new Response('x')) : new Promise(() => {})));
    answering(2);
    const url = bakedSource(SET, () => hass, Promise.resolve(null))('house-day.ktx2');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await url).toMatch(/^blob:/);
    calls = 0;
    answering(3);
    const lost = expect(bakedSource(SET, () => hass, Promise.resolve(null))('house-day.ktx2')).rejects.toThrow(NotGiven);
    await vi.advanceTimersByTimeAsync(20_000);
    await lost;
    expect(calls).toBe(2);
    // a body that stops half way
    calls = 0;
    vi.stubGlobal('fetch', async () => (++calls > 1 ? new Response('whole') : new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(4)); } }))));
    const half = bakedSource(SET, () => hass, Promise.resolve(null))('house-day.ktx2');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await half).toMatch(/^blob:/);
    expect(calls).toBe(2);
    // one that waits its turn while another still comes is not late
    calls = 0;
    let end = (): void => {}, start = (): void => {};
    vi.stubGlobal('fetch', async (url: string) => {
      calls++;
      if (url.includes('house')) return new Response(new ReadableStream({ start(c) { const tick = () => { c.enqueue(new Uint8Array(4)); setTimeout(tick, 4000); }; end = () => c.close(); tick(); } }));
      return new Promise<Response>((r) => { start = () => r(new Response('x')); });
    });
    const source = bakedSource(SET, () => hass, Promise.resolve(null));
    const long = source('house-day.ktx2'), queued = source('car-day.ktx2');
    await vi.advanceTimersByTimeAsync(39_000);
    expect(calls).toBe(2);
    start();
    expect(await queued).toMatch(/^blob:/);
    end();
    vi.clearAllTimers();
    expect(await long).toMatch(/^blob:/);
  });

  test('a broken line is asked for once more, an HTTP status is not', async () => {
    const { hass } = served();
    let calls = 0;
    // the wait before the second request passes at once
    const source = () => { const p = bakedSource(SET, () => hass, Promise.resolve(null))('house-day.ktx2'); p.catch(() => {}); return vi.advanceTimersByTimeAsync(2000).then(() => p); };
    const broken = () => new TypeError('Failed to fetch');
    vi.stubGlobal('fetch', async () => { if (++calls === 1) throw broken(); return new Response('x'); });
    const soon = bakedSource(SET, () => hass, Promise.resolve(null))('house-day.ktx2');
    await vi.advanceTimersByTimeAsync(1999);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await soon).toMatch(/^blob:/);
    expect(calls).toBe(2);
    // the line breaks inside the body
    calls = 0;
    vi.stubGlobal('fetch', async () => (++calls > 1 ? new Response('whole') : new Response(new ReadableStream({ start(c) { c.error(broken()); } }))));
    expect(await source()).toMatch(/^blob:/);
    expect(calls).toBe(2);
    calls = 0;
    vi.stubGlobal('fetch', async () => { calls++; throw broken(); });
    await expect(source()).rejects.toThrow(NotGiven);
    expect(calls).toBe(2);
    calls = 0;
    vi.stubGlobal('fetch', async () => { calls++; return new Response('no', { status: 503 }); });
    await expect(source()).rejects.toThrow('answered 503');
    expect(calls).toBe(1);
  });

  test('an open set is read at its own address, without HA and without a store', async () => {
    const { asked } = served(), hass = { callWS: () => { throw new Error('HA was asked'); } };
    const source = bakedFiles(OPEN, () => hass as never, Promise.resolve(null));
    expect(await source('geo.json')).toBe('./baked/geo.json?v=1');
    expect(await source('house-day.ktx2')).toBe('./baked/house-day.ktx2?v=1');
    // the engine fetches each address itself; only another try asks first whether the set is there
    expect(asked).toEqual([]);
    await askBaked(OPEN, () => undefined);
    expect(asked).toEqual(['./baked/geo.json?v=1']);
    served({ status: 404 });
    await expect(askBaked(OPEN, () => undefined)).rejects.toThrow('not there');
  });

  test('a set of another model and a file HA does not give are refused', async () => {
    const stale = served({ model: 'other' });
    await expect(bakedSource(SET, () => stale.hass, Promise.resolve(stale.store))('geo.json')).rejects.toThrow('another model');
    expect(stale.files.size).toBe(0);
    const gone = served({ status: 404 });
    await expect(bakedSource(SET, () => gone.hass, Promise.resolve(null))('geo.bin')).rejects.toThrow(NotGiven);
  });

  test('Kihid keeps the rows of what the baked look has not got: switching one takes Foto, Talv winter\'s house', () => {
    let remounts = 0;
    const card = (season: SeasonName) => {
      storage();
      remounts = 0;
      const el = bare({ _heroLayers: {}, _isHero: true, _lost: {}, _config: { model: { ...model, surroundings: {} }, baked: BOTH }, _style: 'baked', _shown: season, _season: season, _window: seasonWindow(new Date()),
        _view: { layers: () => [{ id: 'trees', on: true }], setLayer() {} }, _renderLayers() {}, _remount() { remounts++; el._shown = el._look(); } });
      return el;
    };
    for (const season of ['winter', 'summer'] as const) {
      const el = card(season), talv = season === 'winter';
      expect(el._layers()).toEqual([{ id: 'trees', on: true }, { id: 'surroundings', on: false }, { id: 'future', on: false }, { id: 'winter', on: talv }]);
      el._switchLayer('trees', false);
      expect(remounts).toBe(0);
      for (const id of ['surroundings', 'future']) {
        el._switchLayer(id, true);
        expect(el._shown).toBeNull();
        el._switchLayer(id, false);
        expect(el._shown).toBe(season);
      }
      // winter's house in summer, its own Foto in winter
      el._switchLayer('winter', !talv);
      expect(el._shown).toBe(talv ? null : 'winter');
      expect(el._layers().at(-1)).toEqual({ id: 'winter', on: !talv });
      el._switchLayer('winter', talv);
      expect(el._shown).toBe(season);
      expect(remounts).toBe(6);
    }
  });

  test('Kihid with sets that hold a layer: a switch takes the set with it, each layer has one row, and Talv keeps its own', () => {
    storage();
    let remounts = 0;
    const set = (dir: string) => ({ dir, model: 'hash' }), baked = { ...BOTH, with: { 'winter+future': set('wf'), 'summer+future': set('sf'), 'summer+future+surroundings': set('sfs') } };
    const el = bare({ _heroLayers: {}, _isHero: true, _lost: {}, _config: { model: { ...model, surroundings: {} }, baked }, _style: 'baked', _shown: 'summer', _season: 'summer', _window: seasonWindow(new Date()), _renderLayers() {}, _remount() { remounts++; el._shown = el._look(); el._style = el._shown ? 'baked' : 'photo'; } });
    // the engine names what the set holds, on
    el._view = { layers: () => [{ id: 'trees', on: true }, ...['future', 'surroundings'].filter((id) => el._shown?.includes(id)).map((id) => ({ id, on: true }))], setLayer() {} };
    const rows = () => Object.fromEntries(el._layers().map((l: { id: string; on: boolean }) => [l.id, l.on]));
    const step = (id: string, on: boolean, shown: string | null) => { el._switchLayer(id, on); expect(el._shown).toBe(shown); };
    step('future', true, 'summer+future');
    expect(rows()).toEqual({ trees: true, future: true, surroundings: false, winter: false });
    step('surroundings', true, 'summer+future+surroundings');
    expect(rows()).toEqual({ trees: true, future: true, surroundings: true, winter: false });
    step('surroundings', false, 'summer+future');
    step('winter', true, 'winter+future');
    expect(rows()).toEqual({ trees: true, future: true, surroundings: false, winter: true });
    // no set of winter with the neighbours: Foto
    step('surroundings', true, null);
    step('surroundings', false, 'winter+future');
    step('winter', false, 'summer+future');
    step('future', false, 'summer');
    expect(el._layers()).toHaveLength(4);
    expect(remounts).toBe(8);
    // another day's season on the slider keeps the switches
    el._heroLayers = {};
    el._switchLayer('future', true);
    el._time = new Date(new Date().getFullYear(), 0, 15, 12);
    el._checkSeason();
    expect(el._shown).toBe('winter+future');
  });

  test('the front page never takes a set with a layer, whatever the 3D view has switched on', () => {
    storage();
    const baked = { ...SET, with: { 'winter+future': SUMMER } }, now = seasonWindow(new Date());
    writeLayers({ future: { on: true, window: now } });
    const el = (over: Record<string, unknown>) => bare({ _heroLayers: {}, _lost: {}, _config: { model, baked }, _season: 'winter', _window: now, ...over })._look();
    expect(el({ _isHero: false, _bare: true })).toBe('winter');
    expect(el({ _isHero: false, _bare: false })).toBe('winter+future');
    // the module keeps a copy for a browser without storage
    writeLayers({});
  });

  test('a day of another season on the slider takes its house once it is let go, not under the finger', () => {
    storage();
    let remounts = 0;
    const winter = new Date(2026, 11, 15, 12), summer = new Date(2026, 6, 15, 12);
    for (const [baked, shown] of [[SET, null], [BOTH, 'summer']] as const) {
      remounts = 0;
      const el = bare({ _heroLayers: {}, _isHero: true, _lost: {}, _config: { model, baked }, _shown: 'winter', _season: 'winter', _window: seasonWindow(winter), _time: summer,
        _view: { setLayer() {} }, _remount() { remounts++; } });
      el._sliding = true;
      el._checkSeason(winter);
      expect([remounts, el._season]).toEqual([0, 'winter']);
      el._sliding = false;
      el._checkSeason(winter);
      expect([remounts, el._season, el._look()]).toEqual([1, 'summer', shown]);
    }
  });

  test('an open tablet takes the next house on 1 June and 1 September, and drops the last season\'s switch', () => {
    storage();
    const shown: unknown[] = [], baked = { ...SET, seasons: { spring: { dir: 's', model: 'hash' }, summer: SUMMER, autumn: { dir: 'a', model: 'hash' } } }, may = new Date(2027, 4, 31, 23, 59);
    const el = bare({ _heroLayers: {}, _isHero: true, _lost: {}, _config: { model, baked }, _time: null, _shown: 'spring', _season: 'spring', _window: seasonWindow(may), _view: { setLayer() {} }, _remount() { shown.push(el._shown = el._look()); } });
    el._checkSeason(may);
    expect(shown).toEqual([]);
    el._checkSeason(new Date(2027, 5, 1, 0, 0));
    el._checkSeason(new Date(2027, 5, 1, 0, 1));
    expect(shown).toEqual(['summer']);
    // Tulevik left on in summer is Foto until autumn
    el._writeLayers(storeLayer({}, 'future', true, 'summer-2027'));
    el._shown = null;
    el._checkSeason(new Date(2027, 7, 31, 23, 59));
    expect(shown).toEqual(['summer']);
    el._checkSeason(new Date(2027, 8, 1, 0, 0));
    expect(shown).toEqual(['summer', 'autumn']);
  });

  test('a story\'s day moves the clock and not the season; the visitor\'s own moves both', () => {
    storage();
    let remounts = 0;
    const now = new Date(), other = new Date(now.getFullYear(), seasonName(now) === 'summer' ? 0 : 6, 15, 12), times: unknown[] = [];
    const el = bare({ _heroLayers: {}, _isHero: true, _lost: {}, _config: { model }, _time: null, _sceneTime: undefined, _shown: null, _season: seasonName(now), _window: seasonWindow(now),
      _view: { setLayer() { remounts++; }, setTime: (t: unknown) => times.push(t) }, _syncTime() {} });
    el.setScene({ time: other });
    expect([times, el._season, remounts]).toEqual([[other], seasonName(now), 0]);
    el.clearScene();
    expect([times.length, el._season, remounts]).toEqual([2, seasonName(now), 0]);
    el._setTime(other);
    expect([el._season, remounts]).toEqual([seasonName(other), 1]);
  });

  test('a changed seasons starts the card again, the same one does not', () => {
    let unmounts = 0;
    const el = bare({ _lost: { summer: 1 }, _retried: new Set(['summer']), _states: new Map(), style: { setProperty() {}, removeProperty() {} }, toggleAttribute() {}, _unmount() { unmounts++; }, _render() {}, _queueStretch() {}, _fit() {} });
    const conf = (baked: unknown) => el.setConfig({ type: 'custom:house3d-card', model, baked });
    conf(SET);
    conf({ ...SET });
    expect(unmounts).toBe(0);
    conf(BOTH);
    expect([unmounts, el._lost, el._retried.size]).toEqual([1, {}, 0]);
    conf({ ...SET, seasons: { summer: { ...SUMMER } } });
    expect(unmounts).toBe(1);
    // and so does a set with a layer, new or changed
    conf({ ...BOTH, with: { 'summer+future': { dir: 'a', model: 'hash' } } });
    conf({ ...BOTH, with: { 'summer+future': { dir: 'b', model: 'hash' } } });
    expect(unmounts).toBe(3);
  });

  test('a set that failed is tried again an hour later, and Foto stays until it answers', async () => {
    storage();
    const gone = served({ status: 404 });
    let remounts = 0;
    const el = bare({ _heroLayers: {}, _isHero: true, _retried: new Set(), _config: { model, baked: SET }, _shown: null, _season: 'winter', _window: '', _sheet: null, _hass: gone.hass, _view: { mode: () => 'roof' }, _checkSeason() {}, _remount() { remounts++; } });
    el._lost = { winter: Date.now() - 1800e3 };
    el._everyMinute();
    expect(gone.asked).toHaveLength(0);
    el._lost = { winter: Date.now() - 3601e3 };
    el._everyMinute();
    await settle();
    expect(gone.asked).toHaveLength(1);
    expect(remounts).toBe(0);
    expect(el._lost.winter).toBeGreaterThan(Date.now() - 60e3);
    el._hass = served().hass;
    el._lost = { winter: Date.now() - 3601e3 };
    el._everyMinute();
    await vi.waitFor(() => expect([remounts, el._lost]).toEqual([1, {}]));
    // another season's loss is not this one's
    el._shown = 'winter';
    el._lost = { summer: Date.now() - 3601e3 };
    el._everyMinute();
    expect(el._lost.summer).toBeLessThan(Date.now() - 3600e3);
  });

  test('an open door\'s glow and the pergola light keep the poster waiting; a lamp and a closed door do not', () => {
    const marker = (over: Record<string, unknown>) => ({ icon: 'light', state: 'idle', pos: [0, 0, 0], ...over }) as never;
    expect(showsLive(marker({ icon: 'door', state: 'alert' }))).toBe(true);
    expect(showsLive(marker({ role: 'pergola-light', state: 'on' }))).toBe(true);
    expect(showsLive(marker({ icon: 'door' }))).toBe(false);
    expect(showsLive(marker({ icon: 'door', state: 'alert', pos: undefined }))).toBe(false);
    expect(showsLive(marker({ role: 'pergola-light' }))).toBe(false);
    expect(showsLive(marker({ state: 'on', fixture: 'f1' }))).toBe(false);
  });
});

describe('what changed with the engine', () => {
  const input = { start: heroMount(false, 'photo', {}, { winter: true }), assets: 'https://ha.test/local/house3d/assets/', car: 'away' as const, reduceMotion: false, noWebGL: 'x' };

  test('a hero without home_margin keeps v1\'s 0.12, not the engine\'s 0.15', () => {
    expect(HOME_MARGIN).toBe(0.12);
    expect(viewerOptions({ model }, input).homeMargin).toBe(0.12);
    expect(viewerOptions({ model, home_margin: 0.04 }, input).homeMargin).toBe(0.04);
    expect(viewerOptions({ model, home_margin: 'wide' as never }, input).homeMargin).toBe(0.12);
  });

  test('the config keys become the engine\'s options: layers off, winter the season, the look and the tier', () => {
    const opts = viewerOptions({ model, lights: 'glow', tufts: false }, { ...input, start: heroMount(true, 'photo', { trees: false }, { winter: false }) });
    expect(opts).toMatchObject({ theme: 'photo', quality: 'low', off: ['future', 'trees'], season: 'summer', snowfall: false, lights: 'glow', tufts: false });
    expect(viewerOptions({ model }, input)).toMatchObject({ theme: 'photo', off: ['future'], season: 'winter', snowfall: true, reduceMotion: false });
    expect(viewerOptions({ model }, { ...input, reduceMotion: true }).reduceMotion).toBe(true);
    expect(viewerOptions({ model }, input)).not.toHaveProperty('quality');
    expect(viewerOptions({ model }, { ...input, keep: { mode: 'open' } }).mode).toBe('open');
  });

  test('a phone, a tablet or a weak device takes the light tier, as v1\'s engine picked', () => {
    const laptop = { hardwareConcurrency: 10, deviceMemory: 8, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' };
    expect(lightDevice(laptop, false)).toBe(false);
    expect(lightDevice(laptop, true)).toBe(true);
    expect(lightDevice({ ...laptop, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)' }, false)).toBe(true);
    expect(lightDevice({ ...laptop, hardwareConcurrency: 4 }, false)).toBe(true);
    expect(lightDevice({ ...laptop, deviceMemory: 4 }, false)).toBe(true);
    expect(lightDevice({}, false)).toBe(false);
    expect(viewerOptions({ model }, { ...input, light: true }).quality).toBe('low');
  });

  test('the camera fans start on, as v1 had them: the engine alone starts them off', () => {
    const set: unknown[] = [];
    cardLayers({ layers: () => [{ id: 'fans', on: false }, { id: 'future', on: false }, { id: 'trees', on: true }, { id: 'winter', on: true }], setLayer: (id, on) => set.push([id, on]) },
      { layers: { future: false } });
    expect(set).toEqual([['fans', true]]);
  });

  test('the car\'s config becomes the state the engine starts it in', () => {
    const car = { entity: 'input_boolean.car', profile: {}, path: [] };
    const hass = (state: string) => ({ states: { 'input_boolean.car': { state } }, callWS: async () => null });
    expect(startCar(car, hass('on'))).toBe('parked');
    expect(startCar(car, hass('off'))).toBe('away');
    expect(startCar(car, hass('unavailable'))).toBe('away');
    expect(startCar({ ...car, entity: undefined as never }, hass('on'))).toBe('away');
    expect(startCar(undefined, hass('on'))).toBe('away');
    expect(startCar(car, undefined)).toBe('away');
    expect(viewerOptions({ model }, { ...input, car: startCar(car, hass('on')) }).car).toBe('parked');
  });

  test('an arrival drives in once per browser, after an outage too', () => {
    storage();
    const st = { state: 'on', last_changed: '2026-12-10T10:00:00Z' };
    expect(carHome(st)).toBe(true);
    expect(carMove(true, st, 'input_boolean.once')).toBe('arrive');
    expect(carMove(true, st, 'input_boolean.once')).toBe('parked');
    expect(carMove(false, st, 'input_boolean.once')).toBe('away');
    expect(carMove(true, { ...st, attributes: { arrived_at: null } }, 'input_boolean.once')).toBe('parked');
  });

  test('Foto\'s assets are beside the card\'s own file, on HA and in the demo', () => {
    expect(assetsUrl('https://ha.test/local/house3d/house3d-card.js?v=abc')).toBe('https://ha.test/local/house3d/assets/');
    expect(assetsUrl('https://khe.ee/ha/demo/house3d-card.js?v=abc')).toBe('https://khe.ee/ha/demo/assets/');
  });

  test('a tap on empty space (onRoom(null)) closes the room sheet, and Kihid too', () => {
    const calls: unknown[] = [];
    const el = bare({ _sheet: 'room', _openRoom: (id: unknown) => calls.push(['room', id]), _closeSheet: () => calls.push(['close']) });
    el._tapRoom(null);
    el._tapRoom('r1');
    el._sheet = 'layers';
    el._tapRoom(null);
    expect(calls).toEqual([['room', null], ['room', 'r1'], ['close']]);
  });

  test('on the house page a tap on a room or on nothing closes an open camera and goes to the page', () => {
    const said: unknown[] = [];
    const el = bare({ _bare: true, _sheet: 'room', _tell: (...a: unknown[]) => said.push(a), _openRoom: () => said.push('sheet') });
    el._tapRoom('r1');
    el._tapRoom(null);
    expect(said).toEqual([['house3d-room', { room: 'r1' }], ['house3d-room', { room: null }]]);
  });

  test('closing a room sheet from an empty tap hides it and lets the camera stay', () => {
    const sheet = { hidden: false, innerHTML: 'x' }, focused: unknown[] = [];
    const el = bare({ _sheet: 'room', _config: { model }, _view: { focusRoom: (id: unknown) => focused.push(id) },
      shadowRoot: { querySelector: (q: string) => (q === '.sheet' ? sheet : { setAttribute() {} }) } });
    el._tapRoom(null);
    expect(sheet).toEqual({ hidden: true, innerHTML: '' });
    expect(focused).toEqual([null]);
  });

  // a card at the start of a mount, with an engine whose createViewer the test resolves
  function mounting(viewer: Record<string, unknown>, coarse = false, config: Record<string, unknown> = {}, day = new Date(new Date().getFullYear(), 0, 15, 12)) {
    let resolve!: () => void, reject!: () => void, options: any;
    const classes = new Set<string>(), disposed: boolean[] = [], unveiled: boolean[] = [];
    const element = () => ({ classList: { add: (c: string) => classes.add(c), toggle: (c: string, on: boolean) => on && classes.add(c), remove() {} }, addEventListener() {}, innerHTML: '', clientWidth: 900 });
    const view = { failed: false, layers: () => [], setLayer() {}, setTime() {}, setSun() {}, setSky() {}, dispose: () => disposed.push(true), ...viewer };
    let starts = 0;
    const mod = { sunAt, isLit, icon: () => '', createViewer: (_el: unknown, _model: unknown, o: unknown) => { options = o; starts++; return new Promise((r, no) => { resolve = () => r(view); reject = () => no(new Error('404')); }); } };
    const token = {};
    // a winter day, whenever the tests run, unless the test names another
    const el = bare({ _config: { model, ...config }, _lost: {}, _retried: new Set(), _isHero: false, _style: 'photo', _shown: null, _time: day, _sceneTime: undefined, _keep: null, _car: null, _t: TEXT.et, _heroLayers: {}, _states: new Map(),
      _token: token, _hass: undefined, shadowRoot: { querySelector: element, querySelectorAll: () => [] }, _unveil: () => unveiled.push(true) });
    Object.defineProperty(el, 'isConnected', { value: true, configurable: true });
    storage();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: coarse && q === '(pointer: coarse)' }));
    vi.stubGlobal('navigator', { hardwareConcurrency: 10, userAgent: 'Mozilla/5.0 (Macintosh)' });
    const done = el._mount(mod, token, element());
    const again = () => {
      const next = {};
      el._token = next;
      return el._mount(mod, next, element());
    };
    return { el, done, again, starts: () => starts, resolve: () => resolve(), reject: () => reject(), options: () => options, classes, disposed, unveiled };
  }

  test('the card waits for createViewer, then takes the viewer', async () => {
    const m = mounting({});
    expect(m.el._view).toBeUndefined();
    m.resolve();
    await m.done;
    expect(m.el._view).toBeTruthy();
    expect(m.classes).toContain('h3d');
    expect(m.classes).toContain('h3d-real');
    expect(m.options()).toMatchObject({ theme: 'photo', homeMargin: 0.12, car: 'away' });
    expect(m.options().assets).toMatch(/\/assets\/$/);
    clearInterval(m.el._seasonTimer);
  });

  test('a tap on the car is the page\'s when it takes it, else the car drives in', async () => {
    const moves: string[] = [];
    const m = mounting({ setCar: (move: string) => moves.push(move) });
    m.resolve();
    await m.done;
    const told: Event[] = [];
    let taken = true;
    Object.assign(m.el, { _carHome: true, dispatchEvent: (ev: Event) => { told.push(ev); if (taken) ev.preventDefault(); return !ev.defaultPrevented; } });
    m.options().onCar();
    expect([told[0].type, moves]).toEqual(['house3d-car', []]);
    taken = false;
    m.options().onCar();
    expect(moves).toEqual(['arrive']);
    m.el._carHome = false;
    m.options().onCar();
    expect(told.length).toBe(2);
    clearInterval(m.el._seasonTimer);
  });

  test('a baked set that does not load leaves the house in Foto', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = mounting({}, false, { baked: SET });
    expect(m.options()).toMatchObject({ theme: 'baked', season: 'winter' });
    expect(m.options()).not.toHaveProperty('sun');
    expect(typeof m.options().baked).toBe('function');
    m.reject();
    await settle();
    expect(m.options().theme).toBe('photo');
    expect(m.options()).not.toHaveProperty('baked');
    m.resolve();
    await m.done;
    expect(m.el._style).toBe('photo');
    expect([m.el._shown, Object.keys(m.el._lost)]).toEqual([null, ['winter']]);
    clearInterval(m.el._seasonTimer);
  });

  test('another season\'s set takes the camera over, and its failing leaves the others and their files', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // folders no other test names: the page keeps one store for each list of them
    const baked = { ...SET, dir: 'house3d/w1', seasons: { summer: { ...SUMMER, dir: 'house3d/s1' } } }, kept = database(['house3d/w1/geo.json', 'house3d/s1/geo.json']);
    const view = { position: [1, 2, 3], target: [0, 0, 0] };
    const m = mounting({ mode: () => 'open', view: () => view }, false, { baked });
    m.resolve();
    await m.done;
    clearInterval(m.el._seasonTimer);
    expect([m.el._shown, m.options().season]).toEqual(['winter', 'winter']);
    m.el._render = () => {};
    m.el._time = new Date(new Date().getFullYear(), 6, 15, 12);
    m.el._checkSeason();
    expect(m.disposed).toEqual([true]);
    const next = m.again();
    expect(m.options()).toMatchObject({ theme: 'baked', season: 'summer', mode: 'open', view });
    m.reject();
    await settle();
    // Foto has another lens, so its own home view
    expect(m.options()).toMatchObject({ theme: 'photo', season: 'summer', mode: 'open' });
    expect(m.options()).not.toHaveProperty('view');
    m.resolve();
    await next;
    clearInterval(m.el._seasonTimer);
    expect([m.el._shown, Object.keys(m.el._lost), m.el._has('winter')]).toEqual([null, ['summer'], true]);
    await vi.waitFor(() => expect([...kept.keys()]).toEqual(['house3d/w1/geo.json']));
  });

  test('Tulevik takes the set that holds it, with the camera, and its failing leaves the plain one and its files', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const baked = { ...SET, dir: 'house3d/w2', with: { 'winter+future': { dir: 'house3d/wf2', model: 'hash' } } }, kept = database(['house3d/w2/geo.json', 'house3d/wf2/geo.json']);
    const view = { position: [1, 2, 3], target: [0, 0, 0] };
    const m = mounting({ mode: () => 'open', view: () => view }, false, { baked });
    m.resolve();
    await m.done;
    clearInterval(m.el._seasonTimer);
    expect(m.options().off).toEqual(expect.arrayContaining(['future', 'surroundings']));
    m.el._render = () => {};
    m.el._switchLayer('future', true);
    const next = m.again();
    expect(m.options()).toMatchObject({ theme: 'baked', season: 'winter', mode: 'open', view });
    expect(m.options().off).not.toContain('future');
    m.reject();
    await settle();
    expect(m.options().theme).toBe('photo');
    m.resolve();
    await next;
    clearInterval(m.el._seasonTimer);
    expect([m.el._shown, Object.keys(m.el._lost), m.el._has('winter')]).toEqual([null, ['winter+future'], true]);
    await vi.waitFor(() => expect([...kept.keys()]).toEqual(['house3d/w2/geo.json']));
    m.el._writeLayers({});
  });

  test('a set that fails after its second try is left alone', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = mounting({}, false, { baked: SET });
    m.el._retried.add('winter');
    m.reject();
    await settle();
    m.resolve();
    await m.done;
    expect(m.el._lost).toEqual({ winter: Infinity });
    clearInterval(m.el._seasonTimer);
  });

  test('Tulevik switched on beside the baked house brings no neighbours along', async () => {
    const july = new Date(new Date().getFullYear(), 6, 15, 12);
    for (const [config, off, day] of [[{ baked: SET }, true], [{}, false], [{ baked: BOTH }, true, july], [{ baked: SET }, false, july]] as const) {
      const m = mounting({}, false, config, day);
      m.resolve();
      await m.done;
      clearInterval(m.el._seasonTimer);
      m.el._writeLayers({ future: { on: true, window: seasonWindow(new Date()) } });
      const next = m.again();
      expect(m.options().theme).toBe('photo');
      expect(m.options().off.includes('surroundings')).toBe(off);
      m.resolve();
      await next;
      clearInterval(m.el._seasonTimer);
    }
  });

  test('a day the page picked while a look loaded takes its own look once that is in', async () => {
    const july = new Date(new Date().getFullYear(), 6, 15, 12);
    for (const [picked, times] of [[july, 1], [null, 0]] as const) {
      const m = mounting({ setInset() {} }, false, { baked: BOTH });
      let remounts = 0;
      Object.assign(m.el, { _bare: true, _known: null, _syncTime() {}, _tellLook() {}, _remount() { remounts++; } });
      if (picked) m.el.showMoment(picked);
      expect(remounts).toBe(0);
      m.resolve();
      await m.done;
      clearInterval(m.el._seasonTimer);
      expect(remounts).toBe(times);
    }
  });

  test('a mount on a touch screen starts the light tier, on a laptop the engine\'s own', async () => {
    for (const coarse of [true, false]) {
      const m = mounting({}, coarse);
      expect(m.options().quality).toBe(coarse ? 'low' : undefined);
      m.resolve();
      await m.done;
      clearInterval(m.el._seasonTimer);
    }
  });

  test('a viewer that failed shows its own message: the card unveils and styles no overlay', async () => {
    const m = mounting({ failed: true });
    m.resolve();
    await m.done;
    expect(m.unveiled).toEqual([true]);
    expect(m.classes).not.toContain('h3d');
    clearInterval(m.el._seasonTimer);
  });

  test('a card that moved on while the engine started disposes the late viewer, and its callbacks do nothing', async () => {
    const m = mounting({});
    m.el._posterLook = true;
    m.el._token = {};
    m.options().onLook();
    expect(m.el._posterLook).toBe(true);
    m.resolve();
    await m.done;
    expect(m.disposed).toEqual([true]);
    expect(m.el._view).toBeUndefined();
  });

  test('a remount during a load starts its viewer only after the older one is dropped', async () => {
    const m = mounting({});
    const second = m.again();
    await settle();
    expect(m.starts()).toBe(1);
    m.resolve();
    await m.done;
    await settle();
    expect(m.disposed).toEqual([true]);
    expect(m.starts()).toBe(2);
    m.resolve();
    await second;
    expect(m.el._view).toBeTruthy();
    expect(m.disposed).toEqual([true]);
    clearInterval(m.el._seasonTimer);
  });

  test('an open door keeps the poster waiting', () => {
    let shots = 0;
    const el = bare({ _posterDue: true, _posterLook: false, _glowing: true, _view: { snapshot: () => { shots++; return null; } } });
    el._savePoster();
    expect(shots).toBe(0);
    el._glowing = false;
    el._savePoster();
    expect(shots).toBe(1);
  });
});
