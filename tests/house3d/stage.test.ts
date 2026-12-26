// The bare card (config.bare): the house page of ADR-023 says where the camera stands and what covers the view, and the card
// passes the changes on, with no buttons, sheets or taps of its own.
import { describe, expect, test } from 'vitest';
import { House3dCard } from '../../card/src/card.js';
import { viewerOptions } from '../../card/src/config.js';
import { seasonName, seasonWindow } from '../../card/src/season.js';
import { applyStage, type Stage, type Staged } from '../../card/src/stage.js';
import { loadModel } from './helpers.js';

const model = loadModel('fixture-model.md');
const bare = (fields: Record<string, unknown> = {}): any => Object.assign(Object.create(House3dCard.prototype), fields);
const PLACE = { azimuth: 0, elevation: 80 };
const stage = (over: Partial<Stage> = {}): Stage => ({ place: 'home', home: true, turn: 0, inset: { bottom: 200 }, mode: 'roof', room: null, markers: false, trail: null, covered: false, ...over });

/** An engine that says what it was told. */
function engine(picture: string | null = 'data:x') {
  const said: unknown[][] = [];
  const say = (name: string) => (...a: unknown[]) => { said.push([name, ...a]); };
  const view = { setLayer: say('layer'), setMode: say('mode'), setInset: say('inset'), flyTo: say('fly'), focusRoom: say('room'), setTrail: say('trail'),
    setPicture: (u: string | null) => { said.push(['picture', u]); return Promise.resolve(true); }, snapshot: () => picture } as unknown as Staged;
  return { view, said, take: () => said.splice(0) };
}

describe('a stage on the engine', () => {
  test('a view just mounted takes all of it at once, without a flight', () => {
    const e = engine();
    applyStage(e.view, stage({ place: PLACE, mode: 'open', markers: true }), null);
    expect(e.take()).toEqual([['layer', 'markers', true], ['mode', 'open'], ['trail', null], ['fly', PLACE, { inset: { bottom: 200 }, instant: true }]]);
  });

  test('only what changed is told', () => {
    const e = engine(), was = stage();
    applyStage(e.view, stage(), was);
    expect(e.take()).toEqual([]);
    applyStage(e.view, stage({ inset: { bottom: 200, top: 0 } }), was);
    expect(e.take()).toEqual([]);
    applyStage(e.view, stage({ inset: { bottom: 300 } }), was);
    expect(e.take()).toEqual([['inset', { bottom: 300 }]]);
    const trail = [[0, 0, 0], [1, 0, 1]] as const;
    applyStage(e.view, stage({ trail }), was);
    expect(e.take()).toEqual([['trail', trail]]);
  });

  test('a new turn flies, back to the same place too, from where a finger took the camera', () => {
    const e = engine();
    applyStage(e.view, stage({ turn: 1 }), stage());
    expect(e.take()).toEqual([['fly', 'home', { inset: { bottom: 200 }, instant: false }]]);
  });

  test('a room is looked into over the place, and leaving it flies back out', () => {
    const e = engine(), at = stage({ place: PLACE }), inside = stage({ place: PLACE, room: 'r1' });
    applyStage(e.view, inside, at);
    expect(e.take()).toEqual([['room', 'r1']]);
    applyStage(e.view, at, inside);
    expect(e.take()).toEqual([['fly', PLACE, { inset: { bottom: 200 }, instant: false }]]);
    applyStage(e.view, inside, null);
    expect(e.take().slice(-2).map((x) => x[0])).toEqual(['fly', 'room']);
  });

  test('a covered view shows a picture, and draws on when none could be taken', () => {
    const e = engine();
    applyStage(e.view, stage({ covered: true }), stage());
    expect(e.take()).toEqual([['picture', 'data:x']]);
    applyStage(e.view, stage(), stage({ covered: true }));
    expect(e.take()).toEqual([['picture', null]]);
    const none = engine(null);
    applyStage(none.view, stage({ covered: true }), stage());
    expect(none.take()).toEqual([]);
  });
});

describe('a bare card', () => {
  test('left alone, a camera left open closes, and nothing else does', () => {
    for (const [sheet, after] of [['camera', null], ['feature', 'feature']] as const) {
      const el = bare({ _sheet: sheet, _cam: 'camera.gate', shadowRoot: { querySelector: () => null } });
      el.rest();
      expect(el._sheet).toBe(after);
    }
  });

  test('a device whose value the page says has no marker, until another place asks for them all', () => {
    const sets: string[][] = [], e = engine(), devices = [{ entity: 'sensor.out', type: 'sensor', pos: [0, 0, 0] }, { entity: 'camera.gate', type: 'camera', pos: [1, 0, 0] }];
    const el = bare({ _bare: true, _stage: null, _pushed: true, _devices: devices, _states: new Map(), _rooms: new Set(), _lang: 'et', _config: { model: { rooms: [] }, bare: true }, _pushCar() {}, _glowTick() {}, _stateText: () => '', style: { setProperty() {} },
      _view: { ...e.view, failed: false, setMarkers: (m: { id: string; pos?: unknown }[]) => sets.push(m.filter((x) => x.pos).map((x) => x.id)), setRoomChips() {} } });
    el.stage = stage({ markers: true, unmarked: ['sensor.out'] });
    el.stage = stage({ markers: true, unmarked: ['sensor.out'], turn: 1 });
    el.stage = stage({ markers: true, turn: 2 });
    expect(sets).toEqual([['camera.gate'], ['sensor.out', 'camera.gate']]);
  });

  const card = (fields: Record<string, unknown> = {}) => {
    const told: [string, unknown][] = [], e = engine();
    const el = bare({ _bare: true, _stage: null, _view: { ...e.view, failed: false, layers: () => [], sun: () => ({ alt: -10 }) }, _config: { model, bare: true }, _style: 'baked', _told: '', _mod: { realLight: (alt: number) => ({ night: alt < 0 ? 1 : 0 }) },
      style: { setProperty() {} }, _tell: (t: string, d: unknown) => told.push([t, d]), ...fields });
    return { el, told, e };
  };

  test('a room tap is the page\'s to answer, one on nothing too', () => {
    const { el, told } = card();
    el._tapRoom('r1');
    el._tapRoom(null);
    expect(told).toEqual([['house3d-room', { room: 'r1' }], ['house3d-room', { room: null }]]);
  });

  test('the look is told once for each change of it', () => {
    const { el, told } = card();
    el._tellLook();
    el._tellLook();
    el._style = 'photo';
    el._tellLook();
    expect(told).toEqual([['house3d-look', { look: 'baked', night: true }], ['house3d-look', { look: 'photo', night: true }]]);
    // mounted again it says it again, as the page went back to its dark ground
    const view = { ...el._view, dispose() {} };
    el._glowTick = () => undefined;
    el._view = view;
    el._unmount();
    el._view = view;
    el._tellLook();
    expect(told.length).toBe(3);
    const plain = card({ _bare: false });
    plain.el._tellLook();
    expect(plain.told).toEqual([]);
  });

  test('a stage set before the view is in waits for it, and one after goes to it', () => {
    const { el, e } = card();
    const view = el._view;
    el._view = undefined;
    el.stage = stage();
    expect(e.take()).toEqual([]);
    el._view = view;
    el.stage = stage({ turn: 1 });
    expect(e.take().map((x) => x[0])).toEqual(['fly']);
    expect(el.stage.turn).toBe(1);
  });

  test('its picture for the next load is of the home view alone', () => {
    const { el } = card();
    expect(el._atHome()).toBe(true);
    el._stage = stage();
    expect([el._atHome(), el._posterKey()]).toEqual([true, 'house3d-poster:bare']);
    for (const s of [stage({ place: PLACE, home: false }), stage({ room: 'r1' }), stage({ covered: true })]) { el._stage = s; expect(el._atHome()).toBe(false); }
    // a phone's front frames the buildings, not the plot, and is the front all the same
    el._stage = stage({ place: PLACE });
    expect(el._atHome()).toBe(true);
    expect(bare({ _bare: false, _isHero: true })._posterKey()).toBe('house3d-poster:hero');
  });

  test('its scene is what the page\'s switches show, and stays while another look loads', () => {
    const now = seasonName(new Date()), other = now === 'summer' ? 'autumn' : 'summer';
    const { el } = card({ _known: null, _heroLayers: {}, _lost: {}, _time: null, _sceneTime: undefined, _season: now, _window: seasonWindow(new Date()), _shown: null, _style: 'photo' });
    let remounts = 0;
    const view = { ...el._view, layers: () => [{ id: 'trees', on: true }, { id: 'future', on: false }], setLayer() {} };
    Object.assign(el, { _view: null, _remount() { remounts++; } });
    expect(el.scene).toBeNull();
    // a wish made before the house first stood is kept
    el.showLayer('future', true);
    expect(el._heroLayers['future']).toMatchObject({ on: true });
    Object.assign(el, { _heroLayers: {}, _view: view });
    remounts = 0;
    expect(el.scene).toEqual({ layers: [{ id: 'trees', on: true }, { id: 'future', on: false }], season: now, today: now, at: null });
    el._glowTick = () => undefined;
    el._view = { ...view, dispose() {} };
    el._unmount();
    el.showLayer('future', true);
    expect(remounts).toBe(1);
    expect(el.scene.layers.find((l: { id: string }) => l.id === 'future').on).toBe(true);
    el._setTime = (t: Date | null) => { el._time = t; };
    el.showMoment(new Date(new Date().getFullYear(), other === 'summer' ? 6 : 9, 1, 22));
    expect([el.scene.season, el.scene.today, el._sliding]).toEqual([other, now, false]);
    el.showMoment(null, true);
    expect([el.scene.season, el._sliding]).toEqual([now, true]);
    // a story's hour comes before the clock's
    const story = new Date();
    el._sceneTime = story;
    el.showMoment(null);
    expect(el.scene.at).toBe(story);
  });

  test('an item of Tulevik is told to the page, with what it would make at the sun\'s time', () => {
    const items = [{ id: 'pv', kind: 'pv', name: 'Panels', roof: 'r', pos: [0, 0], kwp: 5, facts: ['a'] }, { id: 'tub', kind: 'tub', name: 'Tub', pos: [0, 0], facts: [] }];
    const { el, told } = card({ _config: { model: { ...model, roofs: { r: {} }, future: { items } }, bare: true }, _mod: { pvNow: () => 3.2, roofNormal: () => [0, 1, 0] }, _lang: 'en', _time: null });
    el._view.sun = () => ({ alt: 30, time: new Date() });
    el._openFeature('tub');
    el._openFeature('none');
    expect(told).toEqual([['house3d-item', { id: 'tub' }]]);
    expect(el.item('pv')).toMatchObject({ title: 'Panels', facts: ['a'], pv: expect.stringContaining('3.2') });
    expect(el.item('tub')).toMatchObject({ title: 'Tub', pv: null, empty: expect.any(String) });
    expect(el.item('none')).toBeNull();
  });

  test('its rooms go without their names at any width', () => {
    const options = (config: Record<string, unknown>) => viewerOptions({ model, ...config }, { start: { style: 'photo', layers: {}, quality: false, snowfall: false }, assets: '', car: 'away' } as unknown as Parameters<typeof viewerOptions>[1]);
    expect(options({ bare: true }).narrowBelow).toBe(Infinity);
    expect('narrowBelow' in options({})).toBe(false);
  });
});
