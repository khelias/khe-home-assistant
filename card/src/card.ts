// The Home Assistant card for the house 3D view. The model (every layer but showcase) arrives in
// the card config, written by scripts/ha-dashboard.py; this file carries no house data.
import type { SunNow, SunPlace, Viewer, ViewState } from '@khelias/house3d/runtime';
import { NotGiven, askBaked, bakedFiles, bakedSets, mediaDirs, sameSets, setStore, type BakedSet } from './baked.js';
import { closeCamera, openCamera, runStill, stopStill, type Camera, type CameraHost } from './camera-panel.js';
import { carHome, carMove, startCar } from './car.js';
import { assetsUrl, bakedLook, cardLayers, heroMount, layerDefault, lightDevice, skyOf, viewerOptions } from './config.js';
import { besideBottoms, cornerMarkup, heroSize, loadHouse, stretchBox, stretchHeight, viewHeight } from './layout.js';
import { loadEngine, type Engine } from './load.js';
import { cameraRing, houseCentre, roomChips, showsLive, toMarker } from './markers.js';
import { POSTER_W, posterKey, readPoster, toJpeg, writePoster } from './poster.js';
import { dayDate, dayOfYear, featureSheet, featureText, hourText, layersSheet, modeSeg, roomSheet, sliderDate, sortLayers, switchRows, type PvAt } from './sheets.js';
import { seasonName, seasonWindow, type Look, type SeasonName } from './season.js';
import { SEASONAL, readLayers, resolveLayers, storeLayer, writeLayers, type Switches } from './storage.js';
import { applyStage, type Stage } from './stage.js';
import { STYLE } from './style.js';
import { TEXT, esc, formatsFor, langOf, num, pad, type Lang, type Text } from './text.js';
import { UNVEIL_CAP, unveilDue } from './unveil.js';
import type { CardConfig, Car, Device, FutureItem, Hass, HassState, Style } from './types.js';

const INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v6M12 7.5v.01"/></svg>';
// below this width of the view the engine's overlay drops its labels and chip names
const NARROW_OVERLAY = 720;

const BAKED_AGAIN = 3600e3;

interface Veil {
  first: boolean;
  lookSettled: boolean;
  cap: ReturnType<typeof setTimeout> | 0;
}
/** What a remount or a disconnect carries over. */
interface Keep {
  /** The look the view was in: each has its own lens, so another look starts from its own home view. */
  look?: Style;
  mode?: 'roof' | 'open';
  view?: ViewState;
  layers?: boolean;
  camera?: Camera | null;
}
type Overlay = HTMLElement & { setConfig(c: unknown): void; hass?: Hass };

// the helpers are imported by the Node tests, where there is no DOM to define the card in
const Base = (typeof HTMLElement === 'function' ? HTMLElement : class {}) as typeof HTMLElement;

export class House3dCard extends Base implements CameraHost {
  declare shadowRoot: ShadowRoot;
  declare _config: CardConfig;
  declare _hass: Hass | undefined;
  declare _lang: Lang;
  declare _t: Text;
  declare _devices: Device[];
  declare _rooms: Set<string>;
  declare _car: Car | null;
  declare _states: Map<string, HassState | undefined>;
  declare _room: string | null;
  declare _style: Style;
  /** The baked look that is drawn, null in Foto. */
  declare _shown: Look | null;
  /** When a look's baked set last failed to load (ms): it shows in Foto, and is tried again after BAKED_AGAIN, a set that is no good once (then Infinity). */
  declare _lost: Partial<Record<Look, number>>;
  declare _retried: Set<Look>;
  /** A time slider is held: a season with another look waits, as its mount would take the slider from under the finger. */
  declare _sliding: boolean;
  declare _heroLayers: Switches;
  declare _time: Date | null;
  declare _sceneTime: Date | null | undefined;
  declare _isHero: boolean;
  /** A page's card (config.bare): no buttons, sheets or credit; the page moves it through `stage`. */
  declare _bare: boolean;
  declare _stage: Stage | null;
  /** The look last told in a house3d-look event. */
  declare _told: string;
  /** The layers of the last view, for a bare card's scene while the next one loads. */
  declare _known: { id: string; on: boolean }[] | null;
  declare _hero: { height: number | null; rows: number } | undefined;
  declare _box: number | null;
  declare _stretched: number | null;
  declare _stretchFrame: number;
  declare _stretchRo: ResizeObserver | null;
  declare _stretchSec: Element | null;
  declare _view: Viewer | null;
  declare _mod: Engine | null;
  /** The mount in flight or on screen; a stale viewer's callbacks are ignored. */
  declare _token: object | null;
  // settles when the engine start in flight has handed its viewer over or dropped it
  declare _creating: Promise<void> | null;
  declare _keep: Keep | null;
  declare _veil: Veil | null;
  declare _posterDue: boolean;
  declare _posterLook: boolean;
  declare _glowing: boolean;
  declare _seasonTimer: ReturnType<typeof setInterval> | null;
  /** The season of the day shown. */
  declare _season: SeasonName;
  /** The season a page picked with its moment. */
  declare _picked: SeasonName | null;
  /** Whether the time set is an hour of the day it was set on. */
  declare _ofToday: boolean;
  /** Whether snow lies, as config.snow last said; null until it has. */
  declare _snow: boolean | null;
  declare _window: string;
  declare _glowTimer: ReturnType<typeof setInterval> | null;
  declare _ro: ResizeObserver | null;
  declare _pushed: boolean;
  declare _carSt: HassState | undefined;
  declare _carHome: boolean | undefined;
  declare _sunSet: boolean;
  declare _sky: 'clear' | 'overcast' | null;
  declare _sheet: string | null;
  declare _cam: Camera | null;
  declare _camTimer: ReturnType<typeof setInterval> | null;
  declare _feature: FutureItem | null;
  declare _overlay: Overlay | null;
  declare _overlayTag: string | undefined;
  declare _overlayConf: CardConfig['overlay'];
  declare _onResize: (() => void) | undefined;
  declare _onKey: ((ev: KeyboardEvent) => void) | undefined;
  declare _onVisible: (() => void) | undefined;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._states = new Map();
    this._room = null;
    this._style = 'photo';
    this._heroLayers = {};
    this._shown = null;
    this._lost = {};
    this._retried = new Set();
    this._sliding = false;
    this._bare = false;
    this._stage = null;
    this._told = '';
    this._known = null;
    this._time = null; // null: live
    this._picked = null;
    this._ofToday = false;
    this._snow = null;
  }

  setConfig(config: CardConfig): void {
    if (!config || !config.model || !Array.isArray(config.model.walls)) throw new Error('house3d-card: config.model with walls is required');
    const hero = !!heroSize(config).height;
    const old = this._config;
    const heroChanged = !!old && hero !== this._isHero;
    const overlayChanged = !!old && !!old.overlay !== !!config.overlay;
    const changed = !!old && (heroChanged || overlayChanged || !!old.bare !== !!config.bare || old.home_margin !== config.home_margin || old.model !== config.model || old.language !== config.language || old.full_view !== config.full_view || old.lights !== config.lights || !sameSets(bakedSets(old), bakedSets(config)) || old.tufts !== config.tufts);
    this._config = config;
    this._lang = langOf(config.language);
    this._t = TEXT[this._lang];
    // a custom property, not the inline height _fit() clears outside a panel view
    this._hero = heroSize(config);
    // a stretched hero keeps its height through a config update with the same box
    const box = stretchBox(config);
    if (box !== this._box) { this._box = box; this._stretched = null; }
    if (this._hero.height) this.style.setProperty('--house3d-height', `${this._stretched || this._box || this._hero.height}px`);
    else this.style.removeProperty('--house3d-height');
    this.toggleAttribute('hero', !!this._hero.height);
    this._isHero = hero;
    this._bare = !!config.bare;
    this.toggleAttribute('bare', this._bare);
    this._devices = config.model.devices || [];
    this._rooms = new Set((config.model.rooms || []).map((r) => r.id));
    this._car = config.model.car && config.model.car.profile && config.model.car.path ? config.model.car : null;
    // another model or home margin starts from its own home view; another language, a hero, an overlay or full_view redraws the card
    if (changed) { this._lost = {}; this._retried = new Set(); this._unmount(); this._states.clear(); this._keep = null; }
    if (config.overlay !== this._overlayConf) this._makeOverlay(config.overlay);
    this._render();
    this._queueStretch();
  }

  set hass(hass: Hass) {
    this._hass = hass;
    if (this._overlay) this._overlay.hass = hass;
    const snow = this._readSnow(hass);
    if (snow !== this._snow) { this._snow = snow; this._checkSeason(); }
    if (!this._view) return;
    if (!this._sunSet) this._applySun(hass);
    this._applySky();
    // the first push after mount always runs, so entities missing from HA still show dimmed
    let changed = !this._pushed;
    for (const d of this._devices) {
      const st = hass.states[d.entity];
      if (this._states.get(d.entity) !== st) { this._states.set(d.entity, st); changed = true; }
    }
    const carEntity = this._car?.entity;
    if (carEntity && this._carSt !== hass.states[carEntity]) { this._carSt = hass.states[carEntity]; changed = true; }
    if (changed) this._push();
  }
  get hass(): Hass | undefined { return this._hass; }

  /** What a page's own switches show of a bare card's scene, null until the house first stands; while another look loads, what was asked for. */
  get scene(): { layers: { id: string; on: boolean }[]; season: SeasonName; today: SeasonName; at: Date | null } | null {
    const asked = resolveLayers(this._readLayers(), this._window) as Record<string, boolean | undefined>;
    const layers = this._view && !this._view.failed ? this._layers() : this._known?.map(({ id, on }) => ({ id, on: asked[id] ?? on }));
    return layers ? { layers, season: this._seasonShown(new Date()), today: seasonName(new Date(), this._snow), at: this._time } : null;
  }
  /** A layer switched by the page, also while another look loads. */
  showLayer(id: string, on: boolean): void {
    this._switchLayer(id, on);
  }
  /**
   * The moment the house stands in, null for now, or a story's own while one is told; `held` while a finger is on the
   * page's slider, `season` the one picked with it, else the moment's own.
   */
  showMoment(at: Date | null, held = false, season: SeasonName | null = null): void {
    this._sliding = held;
    this._setTime(at ?? this._sceneTime ?? null, at && season);
  }
  /** What a tapped item of Tulevik is, at the sun's time. */
  item(id: string): ReturnType<typeof featureText> | null {
    const fut = this._config.model.future || {}, item = (fut.items || []).find((it) => it.id === id);
    return item ? featureText(item, fut.as_of, this._pvAt(item, this._view ? this._view.sun() : null), this._lang) : null;
  }

  /** Where a bare card's camera stands and what covers it; kept over a remount. */
  set stage(next: Stage) {
    const was = this._stage;
    this._stage = next;
    // the camera's picture stays in the part left free
    const { left = 0, right = 0, bottom = 0 } = next.inset;
    this.style.setProperty('--house3d-left', `${left}px`);
    this.style.setProperty('--house3d-right', `${right}px`);
    this.style.setProperty('--house3d-bottom', `${bottom}px`);
    if (this._view && !this._view.failed) {
      if (this._pushed && (was?.unmarked ?? []).join() !== (next.unmarked ?? []).join()) this._push();
      applyStage(this._view, next, was);
    }
    if (this._sheet === 'camera' && was?.turn !== next.turn) closeCamera(this);
  }
  get stage(): Stage | null { return this._stage; }
  /** Nobody has touched the page for a while: a camera left open closes. */
  rest(): void {
    if (this._sheet === 'camera') closeCamera(this);
  }

  // panel views set isPanel; the card then fills the screen below its own top edge. HA's header
  // height varies (view tabs, the phone's safe area), so it is measured rather than assumed,
  // which kept the bottom button bar off screen in the phone app.
  set isPanel(v: boolean) { this.toggleAttribute('panel', !!v); this._fit(); }
  _fit(): void {
    if (!this.hasAttribute('panel') || !this.isConnected) { this.style.height = ''; return; }
    const top = Math.max(0, this.getBoundingClientRect().top);
    this.style.height = `${Math.max(320, Math.floor(viewHeight() - top))}px`;
  }
  getCardSize(): number { return (this._hero || heroSize(this._config)).rows; }
  // a stretching hero sets its own height, so the grid must not fix it
  getGridOptions(): { columns: string; rows: number | 'auto' } {
    return { columns: 'full', rows: stretchBox(this._config) ? 'auto' : (this._hero || heroSize(this._config)).rows };
  }

  // the hero's `.section` in hui-sections-view's `.content` (HA 2026.11), or null
  _section(): HTMLElement | null {
    let n: Node | null = this.parentNode || (this as unknown as ShadowRoot).host;
    while (n) {
      const el = n as HTMLElement;
      if (el.classList?.contains('section') && el.parentElement?.classList.contains('content')) return el;
      n = n.parentNode || (n as ShadowRoot).host;
    }
    return null;
  }
  _queueStretch(): void {
    if (this._box && !this._stretchFrame) this._stretchFrame = requestAnimationFrame(() => this._stretch());
  }
  _stretch(): void {
    this._stretchFrame = 0;
    if (!this._box || !this.isConnected) return;
    const sec = this._section();
    let h = this._box;
    if (sec) {
      const others = [...sec.parentElement!.children].filter((s) => s !== sec && s.classList.contains('section'));
      if (sec !== this._stretchSec && typeof ResizeObserver === 'function') {
        this._stretchRo?.disconnect();
        const ro = (this._stretchRo = new ResizeObserver(() => this._queueStretch()));
        [sec, ...others].forEach((s) => ro.observe(s));
        this._stretchSec = sec;
      }
      const y = window.scrollY;
      const page = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top + y, bottom: r.bottom + y }; };
      const own = page(sec);
      const beside = besideBottoms(own, others.map(page), this._config.stretch as boolean | 'beside');
      // 24 px: the view's own bottom padding
      h = stretchHeight({ min: this._box, top: own.top, rest: own.bottom - own.top - this.getBoundingClientRect().height, beside, bottom: viewHeight() - 24 });
    }
    if (h !== this._stretched) { this._stretched = h; this.style.setProperty('--house3d-height', `${h}px`); }
  }

  connectedCallback(): void {
    this._lost = Object.fromEntries(Object.entries(this._lost).filter(([, at]) => Date.now() - at <= BAKED_AGAIN));
    this._onResize ||= () => { this._fit(); this._queueStretch(); };
    // only an Escape from the card or the bare page: one in HA's more-info dialog closes the dialog alone
    this._onKey ||= (ev: KeyboardEvent) => {
      const from = ev.composedPath()[0];
      if (ev.key === 'Escape' && this._sheet && (ev.composedPath().includes(this) || from === document.body || from === document.documentElement)) this._closeAny();
    };
    // back on a hidden tab, an open camera's still is fetched at once
    this._onVisible ||= () => { if (this._cam) runStill(this); };
    document.addEventListener('visibilitychange', this._onVisible);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKey);
    window.visualViewport?.addEventListener('resize', this._onResize);
    requestAnimationFrame(this._onResize);
    this._render();
  }
  // leaving the view and coming back (HA disconnects the card) starts from the same camera and roof
  disconnectedCallback(): void {
    document.removeEventListener('visibilitychange', this._onVisible!);
    window.removeEventListener('resize', this._onResize!);
    window.removeEventListener('keydown', this._onKey!);
    window.visualViewport?.removeEventListener('resize', this._onResize!);
    if (this._stretchRo) { this._stretchRo.disconnect(); this._stretchRo = null; this._stretchSec = null; }
    if (this._stretchFrame) { cancelAnimationFrame(this._stretchFrame); this._stretchFrame = 0; }
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._view && !this._view.failed) this._keep = { look: this._style, mode: this._view.mode(), view: this._view.view() };
    this._unmount();
  }

  // removed after its fade by a timer, since under reduced motion no transitionend comes
  _unveil(): void {
    if (this._veil) { clearTimeout(this._veil.cap); this._veil = null; }
    const sr = this.shadowRoot;
    // the poster and the loading house fade together
    for (const el of [sr.querySelector('.poster'), sr.querySelector('.loadhouse')]) this._fadeOut(el);
  }
  _fadeOut(el: Element | null): void {
    if (!el) return;
    el.classList.add('gone');
    setTimeout(() => el.remove(), 400);
  }
  // the loading house fills as the engine reports
  _onProgress(done: number): void {
    const house = this.shadowRoot.querySelector<HTMLElement>('.loadhouse');
    if (!house) return;
    house.classList.add('run');
    house.style.setProperty('--done', String(done));
  }
  _onFirstFrame(): void {
    const veil = this._veil;
    if (!veil) return;
    // over a poster the house holds full until the unveil; with none the live scene is under it already
    if (!this.shadowRoot.querySelector('.poster')) this._fadeOut(this.shadowRoot.querySelector('.loadhouse'));
    veil.first = true;
    veil.cap = setTimeout(() => this._unveil(), UNVEIL_CAP);
    this._veilCheck();
  }
  _onIdle(): void {
    if (this._veil) this._veil.lookSettled = !this._posterLook;
    this._savePoster();
    this._veilCheck();
  }
  _onLook(): void {
    this._posterLook = false;
  }
  // unveilDue() over what the mount has seen so far
  _veilCheck(): void {
    const v = this._veil;
    if (v && unveilDue({ first: v.first, lookSettled: v.lookSettled })) this._unveil();
  }
  // the stored poster, once per mount: the canvas at the first settle. The engine's snapshot keeps an open
  // door's glow, so while one shows the poster waits for a later settle
  _savePoster(): void {
    if (!this._posterDue || this._posterLook || this._glowing || !this._view) return;
    if (!this._atHome()) { this._posterDue = false; return; }
    const url = this._view.snapshot(POSTER_W);
    if (url) this._posterFrom(url);
    else this._posterDue = false;
  }
  // a bare card has a picture of its own, taken and shown only where its page opens on its front
  _atHome(): boolean { return !this._bare || !this._stage || (this._stage.home && !this._stage.room && !this._stage.covered); }
  _posterKey(): string { return posterKey(this._bare ? 'bare' : this._isHero ? 'hero' : 'full'); }
  _posterFrom(url: string): void {
    if (!this._posterDue) return;
    this._posterDue = false;
    const key = this._posterKey();
    void toJpeg(url, POSTER_W).then((data) => { if (data) writePoster(key, data); });
  }

  _unmount(): void {
    stopStill(this);
    this._glowTick(false);
    if (this._veil) { clearTimeout(this._veil.cap); this._veil = null; }
    if (this._seasonTimer) { clearInterval(this._seasonTimer); this._seasonTimer = null; }
    if (this._bare && this._view && !this._view.failed) this._known = this._layers();
    if (this._view) { this._view.dispose(); this._view = null; }
    this._token = null;
    this._pushed = false;
    this._told = '';
    this._carSt = undefined;
    this._carHome = undefined;
  }

  _render(): void {
    if (!this._config || !this.isConnected || this._view || this._token) return;
    const sr = this.shadowRoot, t = this._t;
    // a hero is the page's picture: its corner buttons, the view's controls in its sheet
    // a remount (another look, a scene) swaps the canvas in place, as it carries the view over
    const fresh = !this._keep, poster = fresh && this._atHome() && readPoster(this._posterKey());
    // a hero's expand button opens the dashboard's own 3D view (`full_view`): the browser's
    // fullscreen is no use, as an iPhone grants it to a video only
    const full = this._isHero && typeof this._config.full_view === 'string' && this._config.full_view ? this._config.full_view : null;
    const bar = `
      <div class="bar">${this._isHero ? '' : `${modeSeg(t, 'roof')}
        <button type="button" class="icon-btn" data-act="reset" aria-label="${t.resetView}" title="${t.resetView}"></button>`}${full ? `
        <button type="button" class="icon-btn" data-act="full" aria-label="${t.fullView}" title="${t.fullView}"></button>` : ''}
        <button type="button" class="icon-btn" data-act="layers" aria-label="${this._isHero ? t.view : t.layersTitle}" title="${this._isHero ? t.view : t.layersTitle}" aria-expanded="false"></button></div>
      <aside class="sheet" hidden aria-live="polite"></aside>`;
    sr.innerHTML = `<style>${STYLE}</style><ha-card class="wrap${full ? ' to-full' : ''}"><div class="view"></div>${poster ? `<img class="poster" alt="" src="${esc(poster)}">` : ''}${loadHouse(!!poster)}${this._bare ? '' : bar}
      <section class="campanel" hidden></section>${this._bare ? '' : cornerMarkup(this._credit(), this._overlayConf)}</ha-card>`;
    this._placeOverlay();
    this._sheet = null;
    this._cam = null;
    const wrap = sr.querySelector<HTMLElement>('.wrap')!, stage = sr.querySelector<HTMLElement>('.view')!;
    // a hero lets the wheel scroll the page, where the orbit controls on the canvas would zoom the house
    wrap.addEventListener('wheel', (ev) => { if (this.hasAttribute('hero') && !this.hasAttribute('panel')) ev.stopPropagation(); }, { capture: true });
    this._ro?.disconnect();
    if (typeof ResizeObserver === 'function') {
      this._ro = new ResizeObserver(() => {
        wrap.classList.toggle('narrow', wrap.clientWidth < 600);
        stage.classList.toggle('h3d-narrow', this._bare || stage.clientWidth < NARROW_OVERLAY);
      });
      this._ro.observe(wrap);
    }
    const token = (this._token = {});
    const failed = (err: unknown) => {
      // a newer render or a disconnect owns the card now
      if (this._token !== token || !this.isConnected) return;
      this._unveil();
      this._unmount();
      stage.innerHTML = `<div class="msg"><span>${t.loadFailed}</span>
        <button type="button" class="now" data-act="retry">${t.retry}</button><small>${esc((err as Error)?.message || err)}</small></div>`;
      sr.querySelector('[data-act="retry"]')!.addEventListener('click', () => this._render());
    };
    loadEngine().then((mod) => (this._token === token && this.isConnected ? this._mount(mod, token, stage) : undefined)).catch(failed);
  }

  async _mount(mod: Engine, token: object, stage: HTMLElement): Promise<void> {
    const keep = this._keep || {};
    this._mod = mod;
    this._posterDue = !this._keep && !this._time && this._sceneTime === undefined && this._atHome();
    this._veil = { first: false, lookSettled: false, cap: 0 };
    this._glowing = false;
    const now = new Date();
    this._season = this._seasonShown(now);
    this._window = seasonWindow(now, this._snow);
    const sets = bakedSets(this._config), look = this._look();
    // the baked house has no neighbours unless they are switched on, so Tulevik brings none along
    const alone = this._has(this._season);
    const start = heroMount(this._isHero || this._bare, look ? 'baked' : 'photo', resolveLayers(this._readLayers(), this._window), { [SEASONAL]: this._season === 'winter', ...(alone && { surroundings: false }) });
    const sr = this.shadowRoot;
    const setIcon = (selector: string, name: string) => { const el = sr.querySelector(selector); if (el) el.innerHTML = mod.icon(name); };
    setIcon('.bar [data-act="reset"]', 'reset');
    setIcon('.bar [data-act="full"]', 'expand');
    setIcon('[data-act="layers"]', 'layers');
    // the viewer's callbacks, some before createViewer() resolves; a stale viewer's are dropped
    const mine = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { if (this._token === token) f(...a); };
    const current = () => this._token === token && this.isConnected;
    const set = look && sets[look], store = setStore(mediaDirs(sets)), place = this._place(this._hass);
    const options = (): Parameters<Engine['createViewer']>[2] => ({
      ...viewerOptions(this._config, {
        start,
        ...(set && start.style === 'baked' && { baked: bakedFiles(set, () => this._hass, store) }),
        sun: place ? mod.sunAt(place, this._time || now).alt : undefined,
        assets: assetsUrl(import.meta.url),
        car: startCar(this._car || undefined, this._hass),
        reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        ...(this._stage && { inset: this._stage.inset }),
        light: lightDevice(navigator, matchMedia('(pointer: coarse)').matches),
        noWebGL: this._t.noWebGL,
        keep: { ...((this._stage?.mode ?? keep.mode) && { mode: this._stage?.mode ?? keep.mode }), ...(keep.view && !this._stage && keep.look === start.style && { view: keep.view }) },
      }),
      onMarker: mine((id: string) => this._open(id)),
      onRoom: mine((id: string | null) => this._tapRoom(id)),
      onMode: mine((m: 'roof' | 'open') => this._onMode(m)),
      onFeature: mine((id: string) => this._openFeature(id)),
      // the sun moves on once a minute and with the sliders; an open PV sheet follows it
      onSun: mine((sun: SunNow | null) => {
        if (!this._view) return;
        this._tellLook();
        if (this._sheet === 'feature') this._renderPv(sun);
      }),
      onProgress: mine((done: number) => this._onProgress(done)),
      onFirstFrame: mine(() => this._onFirstFrame()),
      onIdle: mine(() => this._onIdle()),
      onLook: mine(() => this._onLook()),
      // a tap on the car is the page's when it takes it; else it replays the drive-in, and the stored arrival stays as it is
      onCar: mine(() => {
        if (!this._carHome || this._carTaken()) return;
        this._view?.setCar('arrive');
      }),
    });
    const start3d = () => {
      this._style = start.style;
      this._shown = start.style === 'baked' ? look : null;
      this._posterLook = start.style === 'photo';
      if (this._veil) this._veil.lookSettled = !this._posterLook;
      return mod.createViewer(stage, this._config.model as never, options());
    };
    // a set that is missing, stale or does not load leaves the house in Foto for a while
    const create = () => start3d().catch((e: unknown) => {
      if (start.style !== 'baked' || !look || !current()) throw e;
      console.warn('house3d-card: the baked set, showing Foto', e);
      this._lost[look] = this._retried.has(look) && !(e instanceof NotGiven && e.late) ? Infinity : Date.now();
      // a stored file that cannot be drawn would fail every visit
      if (set && 'dir' in set && !(e instanceof NotGiven)) void store.then((s) => s?.drop(set.dir)).catch(() => undefined);
      start.style = 'photo';
      return start3d();
    });
    // one engine starts at a time: a remount during a load waits for the older viewer to be dropped
    // rather than holding two GPU contexts and two sets of textures
    const creating = this._creating ? this._creating.then(() => (current() ? create() : null)) : create();
    const settled: Promise<void> = creating
      // the card moved on while the engine was starting: this viewer is nobody's
      .then((v) => { if (v && !current()) v.dispose(); }, () => {})
      .then(() => { if (this._creating === settled) this._creating = null; });
    this._creating = settled;
    const view = await creating;
    if (!view || !current()) return;
    this._keep = null;
    this._view = view;
    if (!view.failed) {
      stage.classList.add('h3d');
      stage.classList.toggle('h3d-real', mod.isLit(this._style));
      stage.classList.toggle('h3d-narrow', this._bare || stage.clientWidth < NARROW_OVERLAY);
      cardLayers(view, start);
      if (this._stage) applyStage(view, this._stage, null);
    }
    if (view.failed) this._unveil();
    this._seasonTimer = setInterval(() => this._everyMinute(), 60000);
    this._listen();
    this._states.clear();
    this._pushed = false;
    this._carSt = undefined;
    this._carHome = undefined;
    this._sunSet = false;
    this._sky = null;
    if (this._time) view.setTime(this._time);
    if (this._hass) this.hass = this._hass;
    this._tellLook();
    // the page may have picked another day while this look loaded
    if (this._bare) this._checkSeason();
    if (keep.layers) this._openLayers();
    if (keep.camera) openCamera(this, keep.camera.id, keep.camera.ring);
  }

  // the bar's, the sheet's and the camera panel's taps, on the elements this render made
  _listen(): void {
    const sr = this.shadowRoot, full = this._config.full_view;
    sr.querySelector('.campanel')!.addEventListener('click', (ev) => {
      const b = (ev.target as Element).closest<HTMLElement>('[data-cam]'), cam = this._cam;
      if (!b || !cam) return;
      const act = b.dataset['cam']!, step = act === 'prev' ? -1 : act === 'next' ? 1 : 0, i = cam.ring.indexOf(cam.id), n = cam.ring.length;
      if (step) openCamera(this, cam.ring[(i + step + n) % n]!, cam.ring);
      else if (act === 'full') this._go(cam.id);
      else closeCamera(this);
    });
    if (this._bare) return;
    sr.querySelector('.bar')!.addEventListener('click', (ev) => {
      const target = ev.target as Element;
      const mode = target.closest<HTMLElement>('[data-mode]');
      if (mode) this._view?.setMode(mode.dataset['mode'] as 'roof' | 'open');
      else if (target.closest('[data-act="reset"]')) this._view?.reset();
      else if (target.closest('[data-act="full"]')) this._navigate(full as string);
    });
    sr.querySelector('[data-act="layers"]')!.addEventListener('click', () => (this._sheet === 'layers' ? this._closeSheet() : this._openLayers()));
    const sheet = sr.querySelector('.sheet')!;
    sheet.addEventListener('click', (ev) => {
      const target = ev.target as Element;
      const mode = target.closest<HTMLElement>('[data-mode]');
      if (mode) return void this._view?.setMode(mode.dataset['mode'] as 'roof' | 'open');
      if (target.closest('[data-act="reset"]')) return void this._view?.reset();
      const row = target.closest<HTMLElement>('[data-entity]');
      if (row) return void this._open(row.dataset['entity']!);
      const sw = target.closest<HTMLElement>('[data-layer]');
      if (sw) return void this._switchLayer(sw.dataset['layer']!, sw.getAttribute('aria-checked') !== 'true');
      if (target.closest('[data-act="now"]')) return void this._setTime(null);
      if (target.closest('[data-act="close"]')) return void (this._sheet === 'layers' ? this._closeSheet() : this._openRoom(null));
    });
    sheet.addEventListener('input', (ev) => { if ((ev.target as Element).closest('[data-time]')) { this._sliding = true; this._setTime(this._sliderTime()); } });
    // the slider let go: a day in another season may take the other look, whose mount redraws the sheet
    sheet.addEventListener('change', (ev) => { if ((ev.target as Element).closest('[data-time]')) { this._sliding = false; this._checkSeason(); } });
  }

  // a tap on a room, or on empty space (null), which closes either sheet
  _tapRoom(id: string | null): void {
    if (this._bare) {
      if (this._sheet === 'camera') closeCamera(this);
      return this._tell('house3d-room', { room: id });
    }
    if (id || this._sheet !== 'layers') this._openRoom(id);
    else this._closeSheet();
  }
  _onMode(m: 'roof' | 'open'): void {
    if (this._bare) return;
    this.shadowRoot.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['mode'] === m)));
    // the roof going on closes a room sheet; a future item's and a camera's stay
    if (m === 'roof' && this._sheet !== 'feature' && this._sheet !== 'camera') this._openRoom(null);
  }

  /** Whether a look has a set that loads. */
  _has(l: Look): boolean {
    return !!bakedSets(this._config)[l] && !this._lost[l];
  }
  /** The baked look for the switches, the day shown and the sets at hand, null for Foto. */
  _look(has = (l: Look): boolean => this._has(l)): Look | null {
    return bakedLook({ has, switches: resolveLayers(this._readLayers(), this._window), season: this._season });
  }
  /** The day whose season shows: the sliders', else today, since a story moves the clock alone. */
  _day(now: Date): Date {
    return this._time && this._time !== this._sceneTime ? this._time : now;
  }
  /** That season: the one picked, else today's by the snow on the ground, and another day's by its month. */
  _seasonShown(now: Date): SeasonName {
    const day = this._day(now);
    return this._picked || seasonName(day, day === now || this._ofToday ? this._snow : null);
  }
  // a sensor that is away for a while leaves the season as it was
  _readSnow(hass: Hass): boolean | null {
    const said = this._config?.snow && hass.states[this._config.snow]?.state;
    return said === 'on' || said === 'off' ? said === 'on' : this._snow;
  }

  /**
   * A page's scene (the demo's scenarios) shows a fixed instant for a while, before the engine mounts too.
   */
  setScene({ time }: { time?: string | number | Date } = {}): void {
    const at = time ? new Date(time) : null;
    this._sceneTime = at;
    this._setTime(at);
  }

  // the live time again; a time the visitor picked during the scene stays, as their own choice
  clearScene(): void {
    if (this._sceneTime === undefined) return;
    const live = this._time === this._sceneTime;
    this._sceneTime = undefined;
    if (live) this._setTime(null);
  }

  _readLayers(): Switches {
    return this._isHero || this._bare ? this._heroLayers : readLayers();
  }

  _writeLayers(layers: Switches): void {
    if (this._isHero || this._bare) this._heroLayers = layers;
    else writeLayers(layers);
  }

  // another look remounts the engine; the mode, the time and an open Kihid sheet or camera carry over
  _remount(): void {
    if (this._view && !this._view.failed) this._keep = { look: this._style, mode: this._view.mode(), view: this._view.view(), layers: this._sheet === 'layers', camera: this._cam };
    this._unmount();
    this._render();
  }

  // the sun needs the house's place: HA's location and the model's grid bearing; without any of
  // them a lit style keeps its fixed sun
  _place(hass: Hass | undefined): SunPlace | null {
    const c = hass?.config || {}, geo = this._config.model.georef || {};
    const lat = num(c.latitude), lon = num(c.longitude), bearing = num(geo.x_axis_bearing_deg);
    return lat === null || lon === null || bearing === null ? null : { lat, lon, bearing };
  }
  _applySun(hass: Hass): void {
    const place = this._place(hass);
    if (!place) return;
    this._view!.setSun(place);
    this._sunSet = true;
  }

  // the sky of config.weather while the time is live; a picked time has the season's, since
  // today's weather does not belong to another day
  _applySky(): void {
    if (!this._view || !this._hass) return;
    const sky = this._time ? null : skyOf(this._config.weather ? this._hass.states[this._config.weather] : undefined);
    if (sky === this._sky) return;
    this._sky = sky;
    this._view.setSky(sky);
  }

  _sliderTime(): Date {
    const sr = this.shadowRoot;
    const q = Number(sr.querySelector<HTMLInputElement>('[data-time="hour"]')!.value), d = Number(sr.querySelector<HTMLInputElement>('[data-time="day"]')!.value);
    return sliderDate(q, d);
  }

  _setTime(t: Date | null, season: SeasonName | null = null): void {
    this._time = t;
    this._picked = season;
    // said when it is set, or an hour left standing would change its season at midnight; the slider's 24:00 is today's too
    this._ofToday = !!t && [0, 1].some((ms) => new Date(+t - ms).toDateString() === new Date().toDateString());
    if (!t) this._sliding = false;
    this._view?.setTime(t);
    this._applySky();
    this._checkSeason();
    this._syncTime();
  }

  // the sliders show the time in use; live, they jump to now and the hour shows to the minute
  _syncTime(): void {
    const sr = this.shadowRoot, hour = sr?.querySelector<HTMLInputElement>('[data-time="hour"]'), day = sr?.querySelector<HTMLInputElement>('[data-time="day"]');
    if (!hour || !day) return;
    const now = new Date(), at = this._time || now;
    hour.value = String(at.getHours() * 4 + Math.floor(at.getMinutes() / 15));
    day.value = String(dayOfYear(at));
    sr.querySelector('[data-out="hour"]')!.textContent = this._time ? hourText(Number(hour.value)) : `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    sr.querySelector('[data-out="day"]')!.textContent = formatsFor(this._lang).dayFmt.format(dayDate(Number(day.value)));
    sr.querySelector('[data-act="now"]')!.setAttribute('aria-pressed', String(!this._time));
  }

  // `overlay`, a card config drawn in the corner (A3's compact chips). Its element is made once its
  // type is defined, which may come after this card, since khe-cards.js loads its parts first;
  // an element HA's hass reaches before its upgrade would keep hass as a plain property. A new
  // config of the same type reconfigures the element.
  _makeOverlay(conf: CardConfig['overlay']): void {
    this._overlayConf = conf;
    const tag = conf && typeof conf.type === 'string' ? conf.type.replace(/^custom:/, '') : null;
    // an overlay that cannot be drawn leaves the house without it, never the house broken
    const failed = (e: unknown) => { console.warn('house3d-card: overlay', e); this._overlay?.remove(); this._overlay = null; };
    if (this._overlay && tag === this._overlayTag) {
      try { this._overlay.setConfig(conf); } catch (e) { failed(e); }
      return;
    }
    this._overlay?.remove();
    this._overlay = null;
    if (!tag || typeof customElements === 'undefined') return;
    customElements.whenDefined(tag).then(() => {
      if (this._overlayConf !== conf) return;
      const el = document.createElement(tag) as Overlay;
      el.setConfig(conf);
      this._overlay = el;
      this._overlayTag = tag;
      if (this._hass) el.hass = this._hass;
      this._placeOverlay();
    }).catch(failed);
  }
  // _render rewrites the shadow root, so the overlay's element goes back into the new box
  _placeOverlay(): void {
    const box = this._overlay && this.shadowRoot?.querySelector('.corner .overlay');
    if (box && this._overlay!.parentNode !== box) box.appendChild(this._overlay!);
  }

  // the licence asks for the licensor, the dataset and its date: the line opens from an info
  // button top left, since the bottom corners hold the phone's button bar. Only ETAK data is
  // credited: a made-up surroundings layer (the demo's test house) names no licensor.
  get credit(): string {
    const sur = this._config.model.surroundings;
    if (!sur || !String(sur.source || '').startsWith('ETAK,')) return '';
    const d = /(\d{4})-(\d{2})-(\d{2})/.exec(sur.source || '');
    return `${this._t.credit}${d ? `, ${d[3]}.${d[2]}.${d[1]}` : ''}`;
  }
  _credit(): string {
    const text = this.credit;
    return text && `<details class="credit"><summary aria-label="${this._t.source}">${INFO}</summary><span>${text}</span></details>`;
  }

  _push(): void {
    const view = this._view!;
    this._pushed = true;
    const now = new Date();
    // the state goes into the marker's accessible name; toMarker has no hass to format it
    const markers = this._devices.map((d) => {
      const st = this._states.get(d.entity);
      const m = { ...toMarker(d, st, now, this._lang, this._rooms), stateText: this._stateText(st) };
      // without a place the engine draws no mark, and a lamp still lights what it lights
      return this._stage?.unmarked?.includes(d.entity) ? { ...m, pos: undefined, at: undefined } : m;
    });
    view.setMarkers(markers);
    this._glowing = markers.some(showsLive);
    // a motion glow goes out with no state change, so the markers are pushed again once a minute
    this._glowTick(markers.some((m) => m.glow));
    view.setRoomChips(roomChips(markers, this._config.model.rooms || [], this._lang));
    this._pushCar();
    if (this._sheet === 'room') this._refreshRoom();
    else if (this._sheet === 'layers') { this._renderLayers(); this._syncTime(); }
  }

  _glowTick(on: boolean): void {
    if (on && !this._glowTimer) this._glowTimer = setInterval(() => { if (this._view) this._push(); }, 60000);
    else if (!on && this._glowTimer) { clearInterval(this._glowTimer); this._glowTimer = null; }
  }

  // acts only when home/away changes, so attribute updates (a new location) never replay the drive-in
  _pushCar(): void {
    const car = this._car;
    if (!car) return;
    const st = car.entity ? this._carSt : undefined;
    const first = this._carHome === undefined, was = this._carHome;
    const now = carHome(st);
    // unavailable and unknown keep the last known value; on the first push they count as away
    const home = now === null ? !!was : now;
    this._carHome = home;
    if (!first && home === was) return;
    this._view!.setCar(carMove(home, st, car.entity as string));
  }

  // update the open sheet's rows in place: replacing them would drop focus and a tap in progress
  _refreshRoom(): void {
    this.shadowRoot.querySelectorAll<HTMLElement>('.sheet [data-entity]').forEach((row) => {
      const d = this._devices.find((x) => x.entity === row.dataset['entity'])!;
      const st = this._states.get(d.entity);
      row.className = toMarker(d, st).state;
      row.querySelector('.st')!.textContent = this._stateText(st);
    });
  }

  // a camera opens its picture over the view, its arrows walking cameraRing(); anything else goes
  // where _go() sends it
  _open(entityId: string): void {
    if (entityId.startsWith('camera.') && this._ring(entityId).length) openCamera(this, entityId);
    else this._go(entityId);
  }

  // config.views maps an entity to the view it opens instead of more-info: a camera's full screen
  _go(entityId: string): void {
    const path = (this._config.views || {})[entityId];
    if (path) this._navigate(path);
    else this._moreInfo(entityId);
  }

  // the cameras the panel's arrows walk from id, round this house's middle
  _ring(id: string): string[] {
    return cameraRing(this._devices, id, houseCentre(this._config.model.rooms));
  }

  _tell(type: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }
  /** Whether what lies around the card took the tap on the car for itself. */
  _carTaken(): boolean {
    return !this.dispatchEvent(new CustomEvent('house3d-car', { bubbles: true, composed: true, cancelable: true }));
  }
  /** Tells a page the look and whether the house stands in the dark, as its words lie on the picture. */
  _tellLook(): void {
    if (!this._bare || !this._view || this._view.failed) return;
    const sun = this._view.sun(), detail = { look: this._style, night: !!sun && !!this._mod && this._mod.realLight(sun.alt).night > 0.5 };
    const said = `${detail.look} ${detail.night} ${this._shown}`;
    if (said === this._told) return;
    this._told = said;
    this._tell('house3d-look', detail);
  }

  _navigate(path: string): void {
    this.dispatchEvent(new CustomEvent('hass-action', { detail: { action: 'tap', config: { tap_action: { action: 'navigate', navigation_path: path } } }, bubbles: true, composed: true }));
  }

  _moreInfo(entityId: string): void {
    this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  _stateText(st: HassState | undefined): string {
    if (!st) return this._t.missing;
    if (this._hass && typeof this._hass.formatEntityState === 'function') return this._hass.formatEntityState(st);
    return st.state;
  }

  _closeAny(): void {
    if (this._sheet === 'layers') this._closeSheet();
    else if (this._sheet === 'camera') closeCamera(this);
    else this._openRoom(null);
  }

  _closeSheet(): void {
    const sheet = this.shadowRoot.querySelector<HTMLElement>('.sheet')!;
    this._sheet = null;
    this._sliding = false;
    sheet.hidden = true;
    sheet.innerHTML = '';
    this.shadowRoot.querySelector('[data-act="layers"]')!.setAttribute('aria-expanded', 'false');
  }

  // a room sheet and Kihid replace each other; a tap on empty space and the roof going on close
  // only a room sheet
  _openRoom(id: string | null): void {
    if (this._sheet === 'camera') closeCamera(this);
    if (this._bare) return;
    const sheet = this.shadowRoot.querySelector<HTMLElement>('.sheet')!;
    const room = id ? this._config.model.rooms?.find((r) => r.id === id) : undefined;
    if (!room && this._sheet === 'layers') return;
    this._room = room ? id : null;
    // the camera moves in on an opened room and stays where it is when the sheet closes
    this._view?.focusRoom(this._room);
    if (!room) return this._closeSheet();
    this.shadowRoot.querySelector('[data-act="layers"]')!.setAttribute('aria-expanded', 'false');
    const mod = this._mod!;
    const rows = this._devices.filter((d) => d.room === id).map((d) => {
      const st = this._states.get(d.entity);
      return { entity: d.entity, type: d.type, name: d.name, state: toMarker(d, st).state, stateText: this._stateText(st) };
    });
    sheet.innerHTML = roomSheet(this._t, room, formatsFor(this._lang).nf1.format(mod.roomArea(room as never)), rows, mod.icon);
    sheet.hidden = false;
    this._sheet = 'room';
  }

  // a future item's sheet: its facts, and for PV the clear-sky estimate at the sun's time
  _openFeature(id: string): void {
    const fut = this._config.model.future || {}, item = (fut.items || []).find((it) => it.id === id);
    if (!item || !this._mod) return;
    if (this._bare) return this._tell('house3d-item', { id });
    if (this._sheet === 'camera') closeCamera(this);
    const sheet = this.shadowRoot.querySelector<HTMLElement>('.sheet')!;
    this._room = null;
    this._view?.focusRoom(null);
    this._feature = item;
    sheet.innerHTML = featureSheet(this._t, featureText(item, fut.as_of, null, this._lang), this._mod.icon);
    this._sheet = 'feature';
    this.shadowRoot.querySelector('[data-act="layers"]')!.setAttribute('aria-expanded', 'false');
    sheet.hidden = false;
    this._renderPv(this._view ? this._view.sun() : null);
  }

  // the PV line, left out without a sun (no place) or for another kind
  _renderPv(sun: SunNow | null): void {
    const el = this.shadowRoot.querySelector<HTMLElement>('.sheet .pv'), item = this._feature;
    if (!el || !item) return;
    const pv = this._pvAt(item, sun);
    el.hidden = !pv;
    if (pv) el.textContent = featureText(item, null, pv, this._lang).pv;
  }
  _pvAt(item: FutureItem, sun: SunNow | null): PvAt | null {
    const roofs = this._config.model.roofs || {}, mod = this._mod;
    if (!mod || item.kind !== 'pv' || !sun || !roofs[item.roof!] || !(item.kwp! > 0)) return null;
    return { kw: mod.pvNow(item.kwp!, mod.roofNormal(this._config.model as never, item.roof!, item.pos), sun), alt: sun.alt, time: sun.time, live: !this._time };
  }

  _openLayers(): void {
    if (this._sheet === 'camera') closeCamera(this);
    const sheet = this.shadowRoot.querySelector<HTMLElement>('.sheet')!;
    this._room = null;
    this._sliding = false;
    this._view?.focusRoom(null);
    sheet.innerHTML = layersSheet({ t: this._t, hero: this._isHero, mode: this._view?.mode() ?? 'roof' }, this._mod!.icon);
    this._sheet = 'layers';
    this._syncTime();
    this._renderLayers();
    sheet.hidden = false;
    this.shadowRoot.querySelector('[data-act="layers"]')!.setAttribute('aria-expanded', 'true');
  }

  // the view's layers, and with the baked look what its set has not got: switched on, another set or Foto draws it
  _layers(): { id: string; on: boolean }[] {
    const own: { id: string; on: boolean }[] = this._view!.layers(), m = this._config.model;
    if (this._style !== 'baked') return own;
    const more = [...(m.surroundings ? ['surroundings'] : []), ...(m.future?.items?.length ? ['future'] : [])].filter((id) => !own.some((l) => l.id === id));
    return [...own, ...more.map((id) => ({ id, on: false })), { id: SEASONAL, on: !!this._shown?.startsWith('winter') }];
  }

  // rows are replaced only when the set of layers changes, so a switch keeps its focus
  _renderLayers(): void {
    const list = this.shadowRoot.querySelector<HTMLElement>('.sheet .switches');
    if (!list || !this._view) return;
    const layers = sortLayers(this._layers());
    const ids = layers.map((l) => l.id).join(' ');
    if (list.dataset['ids'] !== ids || !layers.length) {
      list.dataset['ids'] = ids;
      list.innerHTML = switchRows(this._t, layers);
      return;
    }
    list.querySelectorAll('[data-layer]').forEach((row, i) => row.setAttribute('aria-checked', String(layers[i]!.on)));
  }

  _switchLayer(id: string, on: boolean): void {
    this._writeLayers(storeLayer(this._readLayers(), id, on, seasonWindow(new Date(), this._snow)));
    if (!this._view || this._look() !== this._shown) return this._remount();
    this._view.setLayer(id as never, on);
    this._renderLayers();
  }

  // a wall tablet that loaded while HA was starting gets its look without anyone reloading it
  _everyMinute(): void {
    const sets = bakedSets(this._config), want = this._look((l) => !!sets[l]), lost = want && this._lost[want];
    if (want && lost && Date.now() - lost > BAKED_AGAIN && this._atRest()) void this._tryBaked(want, sets[want]!);
    this._checkSeason();
  }
  _atRest(): boolean {
    return !this._sheet && !!this._view && this._view.mode() === 'roof';
  }
  // Foto stays on screen until the set answers
  async _tryBaked(look: Look, set: BakedSet): Promise<void> {
    const view = this._view;
    this._lost[look] = Date.now();
    try { await askBaked(set, () => this._hass); } catch { return; }
    if (this._view !== view || !this._atRest()) return;
    delete this._lost[look];
    this._retried.add(look);
    if (this._look() !== this._shown) this._remount();
  }

  // once a minute while mounted (a tablet mounted on 31 October), when snow comes or goes and on every time set: the
  // season of the day shown, the sliders' or today's, takes its own set or switches its layer to that season's
  // default, unless a switch flipped in today's window holds it; today's window ending drops
  // that switch even while a kept slider day stays in its season
  _checkSeason(now: Date = new Date()): void {
    if (!this._view) return;
    const on = this._seasonShown(now), win = seasonWindow(now, this._snow);
    if (on === this._season && win === this._window) return;
    const before = [this._season, this._window] as const;
    this._season = on;
    this._window = win;
    if (this._look() !== this._shown) {
      if (!this._sliding) return this._remount();
      [this._season, this._window] = before;
      return;
    }
    if (SEASONAL in resolveLayers(this._readLayers(), win)) return;
    this._view.setLayer(SEASONAL, on === 'winter');
    if (this._sheet === 'layers') this._renderLayers();
  }
}
