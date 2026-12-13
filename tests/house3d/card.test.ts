// The 3D card on the engine's made-up test house: markers and room chips, its two languages, the
// hero's sizing and layer switches, the winter season, the future items' text, the loading picture,
// the camera panel, the overlay, the tablet's pictures, and what changed with the engine (v1 to
// @khelias/house3d, ADR-021).
//
// The v1 card tests (tests/house3d/engine-card.test.mjs, 46) are all here, by the same names, with
// the viewer's getters now methods. One is narrower: "a finger on the house is the house's" also
// read the v1 engine's canvas CSS; the engine's touch-action is khe-house3d's to test.
import { readFileSync } from 'node:fs';
import { sunDirection } from '@khelias/house3d/core';
import { isLit, seasonOn, seasonWindow } from '@khelias/house3d/runtime';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { House3dCard } from '../../card/src/card.js';
import { carHome, carMove, startCar } from '../../card/src/car.js';
import { HOME_MARGIN, assetsUrl, cardLayers, heroMount, lightDevice, skyOf, viewerOptions, yardLook } from '../../card/src/config.js';
import { besideBottoms, cornerMarkup, heroSize, stretchBox, stretchHeight } from '../../card/src/layout.js';
import { importRetry } from '../../card/src/load.js';
import { cameraRing, cameraStillUrl, houseCentre, motionGlow, roomChips, showsLive, toMarker } from '../../card/src/markers.js';
import { posterKey, readPoster, writePoster } from '../../card/src/poster.js';
import { featureText } from '../../card/src/sheets.js';
import { HOME_AFTER, UNVEIL_CAP, pickFrame, pictureIndex, unveilDue } from '../../card/src/stills.js';
import { resolveLayers, storeLayer } from '../../card/src/storage.js';
import { STYLE } from '../../card/src/style.js';
import { TEXT } from '../../card/src/text.js';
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
  test('heroMount puts a hero in Foto at its light tier with its layers as given, and leaves any other card as stored', () => {
    const stored = { surroundings: true, garden: false };
    expect(heroMount(true, 'simple', stored)).toEqual({ style: 'photo', quality: 'low', layers: { future: false, surroundings: true, garden: false }, snowfall: false });
    expect(heroMount(false, 'simple', stored)).toEqual({ style: 'simple', layers: { future: false, surroundings: true, garden: false }, snowfall: true });
    expect(heroMount(false, 'real', undefined)).toEqual({ style: 'real', layers: { future: false }, snowfall: true });
    expect(stored).toEqual({ surroundings: true, garden: false });
    // the season's defaults sit under the switches
    expect(heroMount(true, 'simple', {}, { winter: true })).toEqual({ style: 'photo', quality: 'low', layers: { future: false, winter: true }, snowfall: false });
    expect(heroMount(true, 'simple', { winter: false }, { winter: true }).layers['winter']).toBe(false);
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
  });

  test('the minute check turns winter on from 31 October to 1 November, unless a switch holds it', () => {
    storage();
    const calls: unknown[] = [];
    const el = bare({ _heroLayers: {}, _isHero: false, _mod: { seasonOn, seasonWindow }, _view: { setLayer: (id: string, on: boolean) => calls.push([id, on]) } });
    el._season = seasonOn(new Date(2026, 9, 31, 23, 59));
    el._window = seasonWindow(new Date(2026, 9, 31, 23, 59));
    el._checkSeason(new Date(2026, 9, 31, 23, 59));
    expect(calls).toEqual([]);
    el._checkSeason(new Date(2026, 10, 1, 0, 0));
    expect(calls).toEqual([['winter', true]]);
    el._checkSeason(new Date(2026, 10, 1, 0, 1));
    expect(calls).toHaveLength(1);
    // a switch flipped in the new window holds
    calls.length = 0;
    el._season = false;
    el._writeLayers(storeLayer({}, 'winter', false, seasonWindow(new Date(2026, 10, 1, 0, 1))));
    el._checkSeason(new Date(2026, 10, 1, 0, 2));
    expect(calls).toEqual([]);
  });

  test('the time sliders\' day sets the winter layer, Praegu brings today\'s back, a switch holds', () => {
    storage();
    const calls: unknown[] = [], today = seasonOn(new Date());
    const otherSeason = new Date(new Date().getFullYear(), today ? 6 : 0, 15, 12);
    const el = bare({ _heroLayers: {}, _isHero: false, _mod: { seasonOn, seasonWindow }, _season: today, _window: seasonWindow(new Date()), _syncTime() {},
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
    Object.assign(el, { _time: new Date(2026, 0, 15, 12), _season: true, _window: seasonWindow(new Date(2026, 2, 31, 12)) });
    el._writeLayers(storeLayer({}, 'winter', false, el._window));
    el._checkSeason(new Date(2026, 2, 31, 23, 59));
    expect(calls).toEqual([]);
    el._checkSeason(new Date(2026, 3, 1, 0, 0));
    expect(calls).toEqual([['winter', true]]);
  });

  test('the hero mounts with the season\'s default and no snowfall, keeping its switch to itself', () => {
    const now = new Date(2026, 11, 15, 12);
    const el = bare({ _heroLayers: {}, _isHero: true, _mod: { seasonOn, seasonWindow }, _view: { setLayer() {} }, _renderLayers() {} });
    const start = heroMount(true, 'simple', resolveLayers(el._readLayers(), seasonWindow(now)), { winter: seasonOn(now) });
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

  test('a browser that picked no style gets Foto, and a stored pick stands', async () => {
    // a fresh module copy, so no earlier test's in-memory style answers
    vi.resetModules();
    const fresh = await import('../../card/src/storage.js');
    const { store } = storage();
    expect(fresh.readStyle()).toBe('photo');
    store.set('house3d-style', 'simple');
    expect(fresh.readStyle()).toBe('simple');
  });

  test('Foto is a stored, lit style the hero always shows, with its word in both languages', () => {
    const { store } = storage([['house3d-style', 'photo']]);
    let remounts = 0;
    const el = bare({ _isHero: false, _style: 'simple', _time: null, _mod: { isLit }, _view: {}, _remount() { remounts++; } });
    expect(el._lit()).toBe(false);
    // a scene's Päris gives way to the stored Foto when it ends
    el.setScene({ style: 'real', time: '2026-06-21T12:00:00' });
    expect(el._style).toBe('real');
    el.clearScene();
    expect(el._style).toBe('photo');
    expect(el._lit()).toBe(true);
    expect(remounts).toBe(2);
    el._restyle('simple');
    el._restyle('photo');
    expect(store.get('house3d-style')).toBe('photo');
    expect(heroMount(true, 'real').style).toBe('photo');
    expect(heroMount(false, 'photo').style).toBe('photo');
    for (const lang of ['et', 'en'] as const) expect(TEXT[lang].photo).toBeTruthy();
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
    expect(store.get(posterKey(true, 'photo'))).toBe('data:image/jpeg;base64,AAAA');
    expect(asked).toEqual(['image/jpeg 0.8 640x360']);
    expect(el._posterDue).toBe(false);
  });

  test('a poster is kept per hero or full view and per style', () => {
    const keys = [true, false].flatMap((h) => ['simple', 'real', 'photo'].map((s) => posterKey(h, s)));
    expect(new Set(keys).size).toBe(6);
    keys.forEach((k) => expect(k).toMatch(/^house3d-poster:/));
  });

  test('a poster reads back only as an image, and a failed write keeps the newer one in memory', () => {
    const { store, fake } = storage();
    let full = false;
    vi.stubGlobal('localStorage', { ...fake, setItem: (k: string, v: string) => { if (full) throw new Error('quota'); store.set(k, v); } });
    const key = `${posterKey(false, 'real')}:test`;
    expect(readPoster(key)).toBeNull();
    store.set(key, 'not an image');
    expect(readPoster(key)).toBeNull();
    writePoster(key, 'data:image/jpeg;base64,AAA');
    expect(readPoster(key)).toBe('data:image/jpeg;base64,AAA');
    full = true;
    writePoster(key, 'data:image/jpeg;base64,BBB');
    expect(readPoster(key)).toBe('data:image/jpeg;base64,BBB');
  });

  test('the poster waits for the picture on the tablet hero, for the look in Foto, for the first frame elsewhere', () => {
    const due = (s: Partial<Parameters<typeof unveilDue>[0]>) => unveilDue({ first: true, photo: false, lookSettled: false, picture: 'none', ...s });
    expect(due({ first: false })).toBe(false);
    expect(due({})).toBe(true);
    expect(due({ photo: true })).toBe(false);
    expect(due({ photo: true, lookSettled: true })).toBe(true);
    expect(due({ photo: true, lookSettled: true, picture: 'wait' })).toBe(false);
    expect(due({ photo: true, picture: 'shown' })).toBe(true);
    expect(due({ photo: true, picture: 'failed' })).toBe(true);
    expect(due({ photo: true, picture: 'none' })).toBe(false);
  });

  // a card part-way through a mount, with a poster over a fake shadow root
  function veiled(over = {}) {
    const gone: string[] = [];
    const poster = { classList: { add: (c: string) => gone.push(c) }, remove() {} };
    // the loading house: its classes and its --done, and whether it was taken out
    const house = { classes: new Set<string>(), vars: {} as Record<string, string>, removed: false,
      classList: { add(c: string) { house.classes.add(c); } }, style: { setProperty(k: string, v: string) { house.vars[k] = v; } }, remove() { house.removed = true; } };
    const el = bare({ shadowRoot: { querySelector: (q: string) => (q === '.poster' ? poster : q === '.loadhouse' ? house : { classList: { remove() {} } }) },
      _veil: { first: false, lookSettled: false, cap: 0 }, _style: 'photo', _posterLook: true, _pic: null, _posterDue: false, ...over });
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

    const plain = veiled({ _style: 'real', _posterLook: false });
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

// the tablet hero's pictures (ADR-019): a made-up set at 1000x600, as ha-dashboard.py writes it
const CAM = { position: [0, 11, -13], target: [7, 2, 3], fov: 38, aspect: 1000 / 600 };
const PICTURES = {
  dir: 'house3d', size: [1000, 600], camera: CAM,
  files: ['parked', 'away'].flatMap((car) => [`${car}-clear-180-10.jpg`, `${car}-clear-185-10.jpg`, `${car}-overcast-10.jpg`, `${car}-overcast-12.jpg`]),
};
const INDEX = pictureIndex(PICTURES)!;
const sunAt = (az: number, alt: number) => ({ dir: sunDirection(alt, az, 0), alt, time: new Date() });

describe('the tablet hero\'s pictures', () => {
  const now = (over = {}) => ({ sun: sunAt(181, 10.4), sky: 'clear', car: 'parked', size: [1000, 600] as [number, number], camera: CAM, winter: true, picked: false, ...over });
  const fileOf = (over = {}) => pickFrame(INDEX, now(over))?.file ?? null;
  const moved = (v: number[], i: number, d: number) => v.map((x, k) => (k === i ? x + d : x));

  test('pictureIndex reads the frames off the file names and skips anything else', () => {
    expect(INDEX.frames.slice(0, 3)).toEqual([
      { car: 'parked', sky: 'clear', az: 180, alt: 10, file: 'parked-clear-180-10.jpg' },
      { car: 'parked', sky: 'clear', az: 185, alt: 10, file: 'parked-clear-185-10.jpg' },
      { car: 'parked', sky: 'overcast', alt: 10, file: 'parked-overcast-10.jpg' },
    ]);
    expect(INDEX.frames).toHaveLength(8);
    expect(pictureIndex({ ...PICTURES, files: ['index.json', 'x.jpg', 'parked-clear-180--2.jpg', 7] })!.frames)
      .toEqual([{ car: 'parked', sky: 'clear', az: 180, alt: -2, file: 'parked-clear-180--2.jpg' }]);
    for (const p of [null, 'house3d', { ...PICTURES, dir: '' }, { ...PICTURES, files: 'x' }]) expect(pictureIndex(p)).toBeNull();
  });

  // the index of a sample set of the engine's test house, rendered by khe-house3d's
  // scripts/house3d-stills.sh, without its place
  test('a set rendered by the stills tools is picked for each of its suns and car states', () => {
    const made = JSON.parse(readFileSync(new URL('./fixtures/stills-index.json', import.meta.url), 'utf-8'));
    const set = pictureIndex({ dir: 'house3d', size: made.size, camera: made.camera, files: made.frames.map((f: { file: string }) => f.file) })!;
    expect(set.frames).toHaveLength(made.frames.length);
    for (const f of made.frames) {
      // an overcast frame holds for a sun at its altitude in any direction
      const sun = sunAt(f.az ?? 123, f.alt);
      expect(pickFrame(set, now({ sun, sky: f.sky, car: f.car, size: made.size, camera: made.camera }))?.file).toBe(f.file);
    }
  });

  test('pickFrame takes the clear grid cell and the overcast altitude, in each car state', () => {
    for (const car of ['parked', 'away']) {
      expect(fileOf({ car })).toBe(`${car}-clear-180-10.jpg`);
      expect(fileOf({ car, sun: sunAt(183.5, 9.2) })).toBe(`${car}-clear-185-10.jpg`);
      expect(fileOf({ car, sun: sunAt(190, 10) })).toBe(`${car}-clear-185-10.jpg`);
      expect(fileOf({ car, sky: 'overcast' })).toBe(`${car}-overcast-10.jpg`);
      expect(fileOf({ car, sky: null, sun: sunAt(40, 11.2) })).toBe(`${car}-overcast-12.jpg`);
    }
  });

  test('pickFrame gives the live scene for each case the set does not hold', () => {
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
      'two cells of altitude from an overcast frame': { sky: 'overcast', sun: sunAt(181, 6.5) },
    };
    for (const [what, over] of Object.entries(cases)) expect(pickFrame(INDEX, now(over)), what).toBeNull();
    expect(pickFrame(null, now())).toBeNull();
    expect(fileOf({ size: [1009, 595] })).toBeTruthy();
    expect(fileOf({ camera: { ...CAM, position: moved(CAM.position, 1, 0.04), fov: 38.05 } })).toBeTruthy();
  });

  // the tablet hero with a set of pictures on a fake view; resolve_media signs each file's URL
  function tablet(over: Record<string, unknown> = {}) {
    const shown: unknown[] = [];
    const view = { mode: () => view.roof, roof: 'roof', carState: () => 'parked', sun: () => sunAt(181, 10.4), homeCamera: () => CAM, resets: 0,
      list: [{ id: 'winter', on: true }, { id: 'trees', on: true }, { id: 'future', on: false }],
      layers: () => view.list,
      setPicture: (url: unknown) => { shown.push(url); return Promise.resolve(true); }, reset() { view.resets++; }, setMode(m: string) { view.roof = m; } };
    const el = bare({
      shadowRoot: { querySelector: () => ({ clientWidth: 1000, clientHeight: 600 }) },
      dataset: {}, _isHero: true, _config: { pictures: PICTURES }, _view: view, _sky: 'clear', _time: null,
      _atHome: false, _hiddenByPicture: false, _sheet: null, _posterFrom() {},
      _pic: { index: INDEX, file: null, state: 'wait', bad: new Set() },
      _hass: { callWS: async (m: { media_content_id: string }) => ({ url: `/media/${m.media_content_id.split('/').pop()}?authSig=s` }) },
      ...over,
    });
    return { el, view, shown };
  }

  test('the tablet hero shows the picture at home and drops it on a move, a live thing, a picked time and a layer switched', async () => {
    const { el, view, shown } = tablet();
    const picture = '/media/parked-clear-180-10.jpg?authSig=s';
    el._onHome(true);
    await settle();
    expect(shown).toEqual([picture]);
    expect(el._pic.state).toBe('shown');
    el._heroData();
    expect(el.dataset.heroSize).toBe('1000x600');
    expect(JSON.parse(el.dataset.homeCamera)).toEqual(CAM);
    el._pickPicture();
    await settle();
    expect(shown).toHaveLength(1);
    el._onHome(false);
    expect(shown.at(-1)).toBeNull();
    el._onHome(true);
    await settle();
    expect(shown.at(-1)).toBe(picture);
    el._hiddenByPicture = true;
    el._pickPicture();
    expect(shown.at(-1)).toBeNull();
    el._hiddenByPicture = false;
    el._pickPicture();
    await settle();
    expect(shown.at(-1)).toBe(picture);
    el._time = new Date(2027, 0, 10, 12);
    el._pickPicture();
    expect(shown.at(-1)).toBeNull();
    el._time = null;
    el._pickPicture();
    await settle();
    expect(shown.at(-1)).toBe(picture);
    view.list = [{ id: 'winter', on: true }, { id: 'trees', on: false }, { id: 'future', on: false }];
    el._pickPicture();
    expect(shown.at(-1)).toBeNull();
    view.list = [{ id: 'winter', on: false }, { id: 'trees', on: true }, { id: 'future', on: false }];
    el._pickPicture();
    expect(shown.at(-1)).toBeNull();
    el._onHome(true);
    clearTimeout(el._homeTimer);
  });

  test('an open door and the pergola light drop the picture; a lamp, a closed door and the engine\'s busy() do not', () => {
    const marker = (over: Record<string, unknown>) => ({ icon: 'light', state: 'idle', pos: [0, 0, 0], ...over }) as never;
    expect(showsLive(marker({ icon: 'door', state: 'alert' }))).toBe(true);
    expect(showsLive(marker({ role: 'pergola-light', state: 'on' }))).toBe(true);
    expect(showsLive(marker({ icon: 'door' }))).toBe(false);
    expect(showsLive(marker({ icon: 'door', state: 'alert', pos: undefined }))).toBe(false);
    expect(showsLive(marker({ role: 'pergola-light' }))).toBe(false);
    expect(showsLive(marker({ state: 'on', fixture: 'f1' }))).toBe(false);
    expect(showsLive(marker({ icon: 'smoke', state: 'alert' }))).toBe(false);
  });

  test('a drive-in drops the picture and the picture returns once the car is parked', async () => {
    vi.useFakeTimers();
    try {
      let car = 'away';
      const { el, view, shown } = tablet({ _atHome: true, _car: { entity: 'device_tracker.car' }, _carHome: false, _carSt: { state: 'home', attributes: {}, last_changed: new Date().toISOString() } });
      Object.assign(view, { carState: () => car, setCar: () => { car = 'driving'; }, busy: () => true });
      el._pushCar();
      expect(shown.at(-1)).toBeNull();
      await vi.advanceTimersByTimeAsync(3000);
      expect(shown.at(-1)).toBeNull();
      car = 'parked';
      await vi.advanceTimersByTimeAsync(1000);
      expect(shown.at(-1)).toBe('/media/parked-clear-180-10.jpg?authSig=s');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  test('the tablet hero waits on its picture, and a failed one unveils at once', async () => {
    const gone: string[] = [];
    const { el } = tablet({ _view: { ...tablet().view, setPicture: () => Promise.resolve(false) } });
    el.shadowRoot = { querySelector: (q: string) => (q === '.poster' ? { classList: { add: (c: string) => gone.push(c) }, remove() {} } : q === '.loadhouse' ? null : { clientWidth: 1000, clientHeight: 600, classList: { remove() {} } }) };
    el._veil = { first: true, lookSettled: false, cap: 0 };
    el._style = 'photo';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    el._atHome = true;
    el._veilCheck();
    expect(gone).toEqual([]);
    el._pickPicture();
    await settle();
    expect(el._pic.state).toBe('failed');
    expect(gone).toEqual(['gone']);
    let asked = 0;
    el._hass = { callWS: async () => { asked++; return { url: '/media/x.jpg' }; } };
    el._pickPicture();
    await settle();
    expect(asked).toBe(0);
  });

  test('the tablet hero goes home two minutes after the last touch, not before', () => {
    vi.useFakeTimers();
    const { el, view } = tablet({ _pickPicture() {} });
    el._onHome(false);
    vi.advanceTimersByTime(HOME_AFTER - 1);
    expect(view.resets).toBe(0);
    vi.advanceTimersByTime(1);
    expect(view.resets).toBe(1);
    el._onHome(false);
    vi.advanceTimersByTime(HOME_AFTER / 2);
    el._idleHome();
    vi.advanceTimersByTime(HOME_AFTER / 2);
    expect(view.resets).toBe(1);
    view.roof = 'open';
    vi.advanceTimersByTime(HOME_AFTER / 2);
    expect(view.resets).toBe(2);
    expect(view.roof).toBe('roof');
    el._onHome(false);
    el._onHome(true);
    vi.advanceTimersByTime(HOME_AFTER);
    expect(view.resets).toBe(2);
    const other = tablet({ _pic: null, _pickPicture() {} });
    other.el._onHome(false);
    vi.advanceTimersByTime(HOME_AFTER);
    expect(other.view.resets).toBe(0);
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
    const opts = viewerOptions({ model, lights: 'glow', tufts: false }, { ...input, start: heroMount(true, 'simple', { trees: false }, { winter: false }) });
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

  test('closing a room sheet from an empty tap hides it and lets the camera stay', () => {
    const sheet = { hidden: false, innerHTML: 'x' }, focused: unknown[] = [];
    const el = bare({ _sheet: 'room', _config: { model }, _view: { focusRoom: (id: unknown) => focused.push(id) },
      shadowRoot: { querySelector: (q: string) => (q === '.sheet' ? sheet : { setAttribute() {} }) } });
    el._tapRoom(null);
    expect(sheet).toEqual({ hidden: true, innerHTML: '' });
    expect(focused).toEqual([null]);
  });

  // a card at the start of a mount, with an engine whose createViewer the test resolves
  function mounting(viewer: Record<string, unknown>, coarse = false) {
    let resolve!: () => void, options: any;
    const classes = new Set<string>(), disposed: boolean[] = [], unveiled: boolean[] = [];
    const element = () => ({ classList: { add: (c: string) => classes.add(c), toggle: (c: string, on: boolean) => on && classes.add(c), remove() {} }, addEventListener() {}, innerHTML: '', clientWidth: 900 });
    const view = { failed: false, layers: () => [], setLayer() {}, setTime() {}, setSun() {}, setSky() {}, dispose: () => disposed.push(true), ...viewer };
    let starts = 0;
    const mod = { seasonOn, seasonWindow, isLit, icon: () => '', createViewer: (_el: unknown, _model: unknown, o: unknown) => { options = o; starts++; return new Promise((r) => { resolve = () => r(view); }); } };
    const token = {};
    const el = bare({ _config: { model }, _isHero: false, _style: 'photo', _time: null, _sceneTime: undefined, _keep: null, _car: null, _t: TEXT.et, _heroLayers: {}, _states: new Map(),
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
    return { el, done, again, starts: () => starts, resolve: () => resolve(), options: () => options, classes, disposed, unveiled };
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
    const el = bare({ _posterDue: true, _posterLook: false, _hiddenByPicture: true, _pic: null, _view: { snapshot: () => { shots++; return null; } } });
    el._savePoster();
    expect(shots).toBe(0);
    el._hiddenByPicture = false;
    el._savePoster();
    expect(shots).toBe(1);
  });
});
