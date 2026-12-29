// The house page (ADR-023): the 3D house fills the screen, five places are flights round it, and what a place says and
// does lies over it, on a phone in a sheet that scrolls up, on a wide screen in a panel beside the house.
// Loaded by cards/khe-cards.js with ?v=; zero imports. The places' contents are maja.js, toad.js, kliima.js, energia.js
// and ou.js, each a function of the page's `x` (see _x) that returns markup, drawn again when a state or its data changes.

export default function init({ esc, icon, hasValue, explore, cameraUrl, KheCard, Sheet, cssVars, a3Palette, fetchShared, hourKeyOf, minuteKeyOf, tzOf, pointFrac, valueText, actionDetail, stateHistoryRequest, onTimes, mergeTimes, liveOn, FRESH, stepWrite, DAY, lookDark, lookVars, LOOK_CSS, tight, look, momentOf, contents = {} } = {}) {
  const PLACES = ['maja', 'toad', 'kliima', 'energia', 'ou'];

  // Where the camera stands in each place: degrees round from the street and up, what it frames and how close, whether the
  // roof is off, and how much of a phone's height the sheet leaves to the house. `views` in the config changes any of them.
  const VIEWS = {
    // the whole plot, or where the part of the screen left to it is upright and would leave the house small, the buildings;
    // on a large screen the house, its box moved out by `pad` metres, the most on the price's side to keep the plot from under it
    maja: { home: true, azimuth: 27, elevation: 37, frame: 'buildings', margin: 0, markers: true, large: { home: false, azimuth: 25, elevation: 27, frame: 'rooms', pad: [-11, -7, 5, 7] } },
    toad: { azimuth: 0, elevation: 86, frame: 'rooms', margin: 0.02, open: true, markers: true, sheet: 0.6 },
    kliima: { azimuth: 25, elevation: 46, frame: 'rooms', margin: 0, open: true, sheet: 0.557 },
    energia: { azimuth: 33, elevation: 21, frame: 'street', margin: 0, sheet: 0.535 },
    // with its sheet down the whole plot, on an upright screen without `trim` of each side, whose time, season and layers are set there
    ou: { azimuth: 150, elevation: 34, frame: 'pergola', margin: 0.22, sheet: 0.535, low: { elevation: 38, frame: 'plot', margin: 0, trim: 0.14 } }
  };

  // whether the devices are marked on the front's house, each browser's own choice; Toad always marks them
  const MARKS = 'khe-house-devices';
  let marked = true;
  try { marked = localStorage.getItem(MARKS) !== 'off'; } catch { /* on, for as long as the page is open */ }
  const mark = on => {
    marked = on;
    try { localStorage.setItem(MARKS, on ? 'on' : 'off'); } catch { /* as above */ }
  };

  // [x0, z0, x1, z1] round these rects
  const bounds = rects => [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...rects.map(r => r[i])));

  // the part of the house a view frames, [x0, z0, x1, z1, top, bottom] in the model's metres; undefined frames the plot
  function frameOf(frame, model = {}) {
    const rects = (model.rooms || []).filter(r => r.floor !== 'paving').flatMap(r => r.rects || []);
    // the house is its first room and all that touch it; the outbuildings are not
    const near = (a, b) => a[0] <= b[2] + 0.6 && b[0] <= a[2] + 0.6 && a[1] <= b[3] + 0.6 && b[1] <= a[3] + 0.6;
    const house = rects.slice(0, 1);
    for (let grew = true; grew;) {
      grew = false;
      for (const r of rects) if (!house.includes(r) && house.some(h => near(h, r))) { house.push(r); grew = true; }
    }
    if (!house.length) return undefined;
    // more of the street side than of the yard behind, which lifts the house clear of the words at the screen's foot
    if (frame === 'buildings') return [Math.min(...rects.map(r => r[0])) + 1, Math.min(...rects.map(r => r[1])) - 9, Math.max(...rects.map(r => r[2])) - 1, Math.max(...rects.map(r => r[3])) - 6, 3, 0];
    const [x0, z0, x1, z1] = bounds(house);
    const top = (model.ceiling || 2.6) + 0.2;
    // [x0, z0, x1, z1] round the lot's corners
    if (frame === 'plot') return [...bounds((model.site?.lot || []).map(p => [...p, ...p]).concat(rects)), 0, 0];
    if (frame === 'rooms') return [x0, z0, x1, z1, top, 0];
    if (frame === 'street') return [x0, z0, x1, z0 + (z1 - z0) * 0.3, top + 0.6, 0];
    if (frame === 'pergola') {
      const at = (model.devices || []).filter(d => d.pos && (d.role === 'pergola-light' || d.type === 'cover')).map(d => d.pos);
      if (!at.length) return undefined;
      const xs = at.map(p => p[0]), zs = at.map(p => p[2]);
      return [Math.min(...xs) - 1.5, Math.min(...zs) - 2, Math.max(...xs) + 2.5, Math.max(...zs) + 5, 3, 0];
    }
    return undefined;
  }

  // what a view hands the 3D card as the place its camera flies to
  function placeOf(view, model, upright = true) {
    if (view.home && !upright) return 'home';
    let box = frameOf(view.frame, model);
    if (box && view.pad) box = box.map((v, i) => v + (view.pad[i] || 0));
    if (box && upright && view.trim) {
      const [x0, z0, x1, z1, ...up] = box, dx = (x1 - x0) * view.trim, dz = (z1 - z0) * view.trim;
      box = [x0 + dx, z0 + dz, x1 - dx, z1 - dz, ...up];
    }
    return { azimuth: view.azimuth, elevation: view.elevation, margin: view.margin, ...(box && { box }) };
  }

  // a phone puts the contents under the house, a screen as wide as it is high beside it
  const isWide = (w, h) => w >= 760 && w > h * 0.9;

  // the panel's width, less on a phone on its side
  const EDGE = 20, panelOf = width => Math.min(432, Math.round(width * 0.42));

  // what covers the house's edges, CSS pixels; `front` the height of what lies over its foot in Maja
  function insetOf({ place, wide, width, height, sheet, front, safe = 0, side = false, low = 0 }) {
    // the sheet drawn down: `low` is the height left of it
    if (low && !side) return wide ? { top: EDGE, bottom: 84 } : { top: 76 + safe, bottom: low };
    if (wide) return place === 'maja' && !side ? { top: EDGE, left: 150, right: 300, bottom: 84 } : { right: panelOf(width) + EDGE, bottom: place === 'toad' ? 84 : 0 };
    return place === 'maja' ? { top: 76 + safe, bottom: front } : { top: place === 'toad' ? 64 + safe : 0, bottom: Math.max(0, height - Math.round(height * sheet) - 24) };
  }

  // until the house says its look the page is dark, as the loading house and what it says of a failure are drawn for that
  const UNSEEN = { look: 'baked', night: true };

  // the place an address names after its #
  const placeIn = hash => { const p = String(hash || '').replace(/^#/, ''); return PLACES.includes(p) ? p : null; };

  // how many of the page's own layers, its settings and a history sheet, lie over the place at this entry of the history
  const OVER = 'kheOver', over = () => (history.state && history.state[OVER]) || 0;

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const PAGE_CSS = `
  :host{display:block;height:0}
  .page{position:fixed;inset:0 0 0 var(--left,0px);z-index:5;overflow:hidden;background:var(--ground);color:var(--ink);--st:var(--safe-area-inset-top,env(safe-area-inset-top,0px));--sb:var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px));
    font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;overscroll-behavior:none;transition:background-color 600ms ease}
  .house,.house > *{position:absolute;inset:0;display:block;height:100%;--house3d-height:100%}
  .house > *{--h3d-trail:var(--trail)}
  .dim{position:absolute;left:0;right:0;top:0;height:calc(var(--st) + 150px);background:linear-gradient(var(--scrim),var(--scrim0));opacity:0;pointer-events:none;transition:opacity 400ms ease}
  .page:not([data-place="maja"]) .dim{opacity:1}
  .scroll{position:absolute;inset:0;overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none;pointer-events:none}
  .scroll::-webkit-scrollbar,.sheet::-webkit-scrollbar,.set::-webkit-scrollbar{display:none}
  .page[data-place="maja"] .scroll{overflow:hidden}
  .scroll button,.scroll [role="slider"],.sheet{pointer-events:auto}
  .air{position:relative;height:calc(var(--top) + var(--drop,0px));display:flex;justify-content:space-between;align-items:flex-start;box-sizing:border-box;padding:calc(var(--st) + 22px) 16px 0 20px;text-shadow:var(--halo)}
  .wx{display:flex;flex-direction:column;align-items:flex-start;gap:2px}
  /* the house in another moment: today's weather is not its own, an alarm is */
  .then .wx > :not(.pills){visibility:hidden}
  .wx .t{display:block;font-size:34px;line-height:38px;font-weight:600;letter-spacing:-.02em}
  .wx .r{font-size:14px;line-height:18px;font-weight:500}
  .who{display:flex;gap:6px}
  /* they stay at the top until the sheet takes them along */
  .page:not(.wide) .air > *{position:sticky;top:calc(var(--st) + 22px)}
  .who button{position:relative;width:36px;height:36px;border-radius:18px;background:var(--chip);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600}
  .who button::before{content:"";position:absolute;inset:-4px -3px}
  .who button.away{opacity:.45}
  .sheet{position:relative;box-sizing:border-box;flex:1 0 auto;padding:0 20px calc(88px + max(16px,var(--sb)));border-radius:28px 28px 0 0;background:var(--sheet);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px)}
  /* the sheet rests at two heights, drawn down and half way, and from there on it scrolls as it likes */
  .page:not(.wide) .scroll{scroll-snap-type:y mandatory}
  .stop{position:absolute;left:0;width:1px;top:0;height:1px;scroll-snap-align:start;pointer-events:none;visibility:hidden}
  .stop + .stop{top:var(--drop,0px);height:auto;bottom:0}
  /* the end is a rest of its own: from the last part of a pixel Chromium throws the sheet back to the one before */
  .stop + .stop + .stop{top:auto;height:1px;scroll-snap-align:end}
  .wide .stop,.page[data-place="maja"] .stop{display:none}
  .run{position:relative;display:flex;flex-direction:column;min-height:calc(100% + var(--drop,0px))}
  .wide .run{position:static;display:block}
  .grab{display:block;width:100%;height:30px;position:relative}
  .grab::before{content:"";position:absolute;left:50%;top:12px;width:38px;height:4px;margin-left:-19px;border-radius:2px;background:var(--bar)}
  .grab::after{content:"";position:absolute;inset:0 -20px -6px}
  .body{display:flex;flex-direction:column;gap:40px}
  .mdl{position:absolute;left:20px;right:20px;top:30px;visibility:hidden}
  .down .mdl{visibility:visible}
  .down:not(.wide) .body{pointer-events:none}
  .grip{display:none}
  /* WebKit on a phone scrolls no box that lets touches through (pointer-events:none, so the house behind can be tapped) unless
     what the finger is on scrolls too: the sheet does, by one pixel sideways (bugs.webkit.org/show_bug.cgi?id=183870) */
  .page:not(.wide) .sheet{overflow:scroll hidden;overscroll-behavior-x:none;scrollbar-width:none}
  .page:not(.wide) .sheet::after{content:"";position:absolute;left:0;top:0;width:calc(100% + 1px);height:1px;pointer-events:none}
  .page[data-place="maja"] .sheet{display:none}
  .slot{display:contents}
  .slot:empty{display:none}
  .in{animation:in 420ms cubic-bezier(.2,.8,.2,1)}
  @keyframes in{from{transform:translateY(56px);opacity:0}to{transform:none;opacity:1}}
  .front{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;padding:0 20px calc(74px + max(16px,var(--sb)));display:flex;flex-direction:column;gap:12px;text-shadow:var(--halo);pointer-events:none;transition:opacity 260ms ease}
  .front button{pointer-events:auto}
  .page:not([data-place="maja"]) .front{opacity:0;visibility:hidden}
  .set{position:absolute;left:0;right:0;bottom:0;top:calc(var(--st) + 104px);box-sizing:border-box;overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none;padding:22px 20px calc(88px + max(16px,var(--sb)));border-radius:28px 28px 0 0;background:var(--sheet);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);display:flex;flex-direction:column;gap:36px}
  .set[hidden]{display:none}
  /* a phone's settings start where the pills lie: no half of one above them */
  .page.side:not(.car):not(.wide) .pills{visibility:hidden}
  /* the car's panel leaves the house in sight, so it stands where a place's sheet does, and in its place */
  .page.car:not(.wide) .scroll{overflow:hidden}
  .page.car:not(.wide) .set{top:var(--car)}
  .page.car .front,.page.car:not(.wide) .sheet{visibility:hidden}
  .set .x{position:absolute;right:16px;top:14px;z-index:1;width:44px;height:44px;border-radius:22px;background:var(--fill);display:flex;align-items:center;justify-content:center}
  nav{position:absolute;left:0;right:0;bottom:0;box-sizing:border-box;padding:10px 10px max(16px,var(--sb));display:flex;transition:background-color 300ms ease}
  .page:not([data-place="maja"]) nav,.page.side nav{background:var(--nav)}
  nav button{flex:1;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font-size:14px;font-weight:600;color:var(--ink2)}
  nav button::after{content:"";width:18px;height:3px;border-radius:2px;background:transparent}
  nav button[aria-current]{color:var(--ink)}
  nav button[aria-current]::after{background:currentColor}
  .wide .scroll{overflow:visible}
  .wide .air{position:static;height:auto;padding:0}
  .wide .wx{position:absolute;left:36px;top:calc(var(--st) + 30px);gap:4px}
  .wide .wx .t{font-size:60px;line-height:62px;letter-spacing:-.025em}
  .wide .wx .r{font-size:17px;line-height:22px}
  .wide .who{position:absolute;left:36px;bottom:calc(var(--sb) + 28px)}
  .wide .who button{width:44px;height:44px;border-radius:22px;background:var(--sheet)}
  .wide .dim{right:auto;width:520px;height:260px;background:radial-gradient(ellipse at 0 0,var(--scrim) 0,var(--scrim0) 70%)}
  .wide .sheet,.wide .set{position:absolute;left:auto;right:${EDGE}px;top:calc(var(--st) + ${EDGE}px);bottom:calc(var(--sb) + ${EDGE}px);width:var(--panel);min-height:0;padding:28px 26px 40px;border-radius:30px;gap:42px;overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none}
  .wide .grab{display:none}
  .wide .body{gap:42px}
  .wide .mdl{position:static;visibility:visible;display:none}
  .wide.down .sheet{top:auto;padding:20px}
  .wide.down .body{display:none}
  .wide.down .mdl{display:block}
  .wide.down .sheet:not(.has){visibility:hidden}
  .wide .grip{position:absolute;z-index:1;top:50%;right:calc(var(--panel) + ${EDGE + 12}px);width:44px;height:44px;margin-top:-22px;border-radius:22px;background:var(--sheet);display:flex;align-items:center;justify-content:center}
  .page[data-place="maja"] .grip,.side .grip{display:none}
  .wide.down:not(:has(.sheet.has)) .grip{right:${EDGE}px}
  .wide.down .grip svg{transform:scaleX(-1)}
  .page.wide.side .sheet{visibility:hidden}
  .wide .front{left:36px;right:36px;top:calc(var(--st) + 30px);bottom:auto;padding:0;display:block}
  .wide nav{left:50%;right:auto;bottom:calc(var(--sb) + 24px);transform:translateX(-50%);gap:4px;padding:5px;border-radius:30px;background:var(--sheet) !important}
  .wide:not([data-place="maja"]):not(.down) nav,.wide.down:has(.sheet.has) nav,.wide.side nav{left:calc((100% - var(--panel) - ${EDGE}px) / 2)}
  .wide nav button{flex:none;height:50px;padding:0 24px;border-radius:25px;font-size:17px;color:var(--ink);transition:background-color 200ms ease}
  .wide nav button::after{display:none}
  .wide nav button[aria-current]{background:var(--fill2)}
  /* where the places' buttons would lie on the people's, those go up beside the panel */
  .wide.snug:not([data-place="maja"]) .who,.wide.snug.side .who{left:auto;right:calc(var(--panel) + ${2 * EDGE}px);top:calc(var(--st) + ${EDGE}px);bottom:auto}
  .wide.snug.down:not(.side) .who{right:${EDGE}px}
  .wide.low nav{bottom:calc(var(--sb) + 12px)}
  .wide.low nav button{height:44px;padding:0 12px;font-size:15px}
  .frames{position:absolute;left:12px;top:calc(var(--st) + 100px);z-index:3;padding:12px 14px;border-radius:14px;background:var(--solid);font:13px/18px ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none}
  @media (prefers-reduced-transparency:reduce){.sheet,.set,.wide nav{background:var(--solid) !important;-webkit-backdrop-filter:none;backdrop-filter:none}}
  @media (prefers-reduced-motion:reduce){.in{animation:none}}
  `;

  const STEP_SETTLE = 1500, STEP_WAIT = 60e3, SENT = 10 * 60e3;
  // a device that is polled, not pushed, says so within half a minute; what it did not do is said for a minute
  const TAKES = 35e3, REFUSED = 60e3, SLIDE_WAIT = 5e3, LOADS = 40, IDLE = 5 * 60e3;

  const percentile = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] ?? 0;

  class HousePage extends KheCard {
    static a3only = true;
    constructor() {
      super();
      this._place = 'maja';
      this._turn = 0;
      this._room = null;
      this._side = false;
      this._sheetAt = 0;
      this._covered = false;
      this._low = false;
      this._look = UNSEEN;
      this._ui = {};
      this._loads = new Map();
      this._memos = new Map();
      this._acts = new Map();
      this._sliders = new Map();
      this._points = new Map();
      this._steps = new Map();
      this._wants = new Map();
      this._stills = new Map();
      this._live = {};
      this._liveIds = [];
    }
    _check(c) {
      if (!c.house || !c.house.model) throw new Error('khe-house-page: house.model is required');
    }
    // every entity the config names for the place open now, with what lies over every place
    _watched() {
      const ids = new Set();
      const walk = v => {
        if (typeof v === 'string') { if (/^[a-z_]+\.[a-z0-9_]+$/.test(v)) ids.add(v); }
        else if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) { if (/^[a-z_]+\.[a-z0-9_]+$/.test(k)) ids.add(k); walk(y); }
      };
      const { front, settings, car, [this._place]: own } = this._config;
      // of the car only what the front's notice asks, until its panel is open
      walk([front, settings, this._side === 'car' ? car : car && [car.lock, car.at], own]);
      return [...ids];
    }
    _watch() { this._ids = this._watched(); this._seen = null; }
    setConfig(config) {
      super.setConfig(config);
      this._memos.clear();
      // what was read was another config's, or a demo's before it began again
      this._loads.clear();
      this._live = {};
      this._views = Object.fromEntries(PLACES.map(p => {
        const own = (config.views || {})[p] || {};
        return [p, { ...VIEWS[p], ...own, large: { ...VIEWS[p].large, ...own, ...own.large } }];
      }));
      // the car stands on the street's side, where Energia looks from
      this._views.car = { ...this._views.energia, ...(config.views || {}).car };
      if (this._house) this._house.setConfig(this._houseConfig());
    }
    // a wide screen has room round the house, so it stands closer there; a new margin would mount the house again, so it
    // is the one of the size the page opened at
    _houseConfig() {
      this._margin ??= isWide(innerWidth, innerHeight) ? 0.05 : 0.15;
      return { home_margin: this._margin, ...this._config.house, type: 'custom:house3d-card', bare: true, language: this._config.language };
    }
    getCardSize() { return 12; }
    connectedCallback() {
      this._onSize ||= () => this._measure();
      this._onAt ||= ev => this._follow(ev.type === 'popstate');
      // Escape is the page's own only where nothing lies over it: HA's dialogs and the history sheet close themselves
      this._onKey ||= ev => {
        if (ev.key !== 'Escape' || !(this._side || this._room) || (this._sheet && this._sheet.el.open)) return;
        const path = ev.composedPath();
        if (path.includes(this) || path[0] === document.body || path[0] === document.documentElement) this._back();
      };
      // a phone back in the hand has missed what went on, so what was read is read again; its last answer stays meanwhile
      this._onSeen ||= () => {
        if (document.hidden) return;
        this._reread();
        this._later();
      };
      this._reread();
      // the clock moves what is said of time while no state changes
      this._tick = setInterval(() => { this._idle(); this._later(); }, 30e3);
      window.addEventListener('resize', this._onSize);
      window.addEventListener('hashchange', this._onAt);
      window.addEventListener('popstate', this._onAt);
      // HA's own way to an address, as from a notification tapped with the page open: neither of the two above
      window.addEventListener('location-changed', this._onAt);
      window.addEventListener('keydown', this._onKey);
      document.addEventListener('visibilitychange', this._onSeen);
      this._unsub ||= explore.subscribe(() => { this._sel = null; this._later(); });
      // put back without a place in the address, as by HA's own tab, it opens on its front
      this._place = placeIn(location.hash) || 'maja';
      this._rise();
      this._path = location.pathname;
      // a panel stands only on an entry of its own, or a step back would leave the page from them
      this._side = over() > 0 && this._side;
      this._unmark();
      if (this._config) this._watch();
      this._build();
      super.connectedCallback();
      this._measure();
      // taken out of the page it lost its scroll, whose start is the sheet drawn down
      if (this._el) this._el.scroll.scrollTop = this._drop || 0;
      if (/[?&]frames\b/.test(location.search) && !this._timed) { this._timed = true; void this._measureFrames(); }
    }
    // what was read more than five minutes ago is asked for again (ADR-015)
    _reread() { for (const d of this._loads.values()) if (Date.now() - d.read > FRESH) d.stamp = null; }
    disconnectedCallback() {
      // put back, the sheet starts at its top, and a finger's drag has ended
      clearTimeout(this._rest);
      this._covered = false;
      this._look = UNSEEN;
      this._holding = this._down = false;
      this._hot = null;
      clearInterval(this._tick);
      clearInterval(this._stillTick);
      this._stillTick = null;
      if (this._unsub) { this._unsub(); this._unsub = null; }
      // a step taken just before the page was left is still written
      for (const k of this._steps.keys()) this._flush(k);
      window.removeEventListener('resize', this._onSize);
      window.removeEventListener('hashchange', this._onAt);
      window.removeEventListener('popstate', this._onAt);
      window.removeEventListener('location-changed', this._onAt);
      this._arrived();
      window.removeEventListener('keydown', this._onKey);
      document.removeEventListener('visibilitychange', this._onSeen);
      if (this._ro) { this._ro.disconnect(); this._ro = null; }
    }
    // the page's own frame, once: what is drawn again goes into its parts, so a scroll and the house stay
    _build() {
      if (this._page || !this._config) { if (this._page) this._observe(); return; }
      const w = this._w;
      this._root.innerHTML = `<div class="page" data-place="${this._place}"><div class="house"></div><div class="dim"></div>
        <div class="front"></div>
        <div class="scroll"><div class="run"><div class="air"><div class="wx"></div><div class="who"></div></div><div class="sheet in"><button type="button" class="grab" data-k="grab"></button><div class="mdl"></div><div class="body"></div></div><i class="stop"></i><i class="stop"></i><i class="stop"></i></div></div>
        <button type="button" class="grip press" data-k="grab">${icon('chevron', 20, 'currentColor')}</button>
        <aside class="set" hidden aria-label="${esc(w.settings)}"></aside>
        <nav aria-label="${esc(w.places)}">${PLACES.map(p => `<button type="button" data-k="go-${p}">${esc(w.house.place[p])}</button>`).join('')}</nav></div>`;
      const q = s => this._root.querySelector(s);
      this._page = q('.page');
      this._el = { house: q('.house'), front: q('.front'), scroll: q('.scroll'), air: q('.air'), wx: q('.wx'), who: q('.who'), sheet: q('.sheet'), body: q('.body'), low: q('.mdl'), grab: q('.grab'), grip: q('.grip'), set: q('.set'), nav: q('nav') };
      for (const p of PLACES) this._acts.set(`go-${p}`, () => this._go(p));
      this._acts.set('grab', () => this._lower(!this._low));
      this._el.scroll.addEventListener('scroll', () => this._scrolled(), { passive: true });
      for (const t of ['pointerdown', 'keydown']) this._page.addEventListener(t, () => { this._touched = Date.now(); }, true);
      this._page.addEventListener('pointerdown', ev => this._slide(ev));
      this._page.addEventListener('keydown', ev => { this._slideKey(ev); this._pointKey(ev); });
      this._page.addEventListener('pointerdown', ev => this._press(ev));
      this._page.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse' && !this._down) this._over(ev); });
      this._page.addEventListener('pointerleave', () => this._hover(null));
      this._observe();
      this._addHouse();
    }
    _observe() {
      if (this._ro || typeof ResizeObserver !== 'function') return;
      this._ro = new ResizeObserver(() => this._measure());
      this._ro.observe(this._el.front);
      this._ro.observe(this._el.wx);
      this._ro.observe(this._el.low);
      this._ro.observe(this);
    }
    // the 3D card is a resource of its own: the page is there without it, on its ground
    _addHouse() {
      customElements.whenDefined('house3d-card').then(() => {
        if (this._house) return;
        const h = document.createElement('house3d-card');
        h.addEventListener('house3d-look', ev => { ev.stopPropagation(); this._look = ev.detail; this._later(); });
        h.addEventListener('house3d-item', ev => { ev.stopPropagation(); if (this._place === 'ou' && this._side !== 'car') { this._ui.item = ev.detail.id; this._drawNow(); this._measure(); this._lower(true); } });
        h.addEventListener('house3d-room', ev => { ev.stopPropagation(); this._tapRoom(ev.detail.room); });
        h.addEventListener('house3d-car', ev => { ev.stopPropagation(); if (this._config.car) { ev.preventDefault(); this._openSide('car'); } });
        h.setConfig(this._houseConfig());
        this._house = h;
        this._stage();
        this._el.house.appendChild(h);
        if (this._hass) h.hass = this._hass;
      });
    }
    // where the page's part of the screen begins and how it is laid out; the house's stage follows
    _measure() {
      if (!this._page || !this.isConnected) return;
      const left = Math.max(0, Math.round(this.getBoundingClientRect().left));
      this._page.style.setProperty('--left', `${left}px`);
      const width = this._page.clientWidth, height = this._page.clientHeight;
      if (!width || !height) return;
      const wide = isWide(width, height);
      // of the page's own size: HA's sidebar takes its part of the window
      this._page.classList.toggle('wide', wide);
      this._page.classList.toggle('low', height <= 520);
      const snug = height <= 520 || width <= 1370;
      this._page.classList.toggle('snug', snug);
      const top = Math.round(height * (this._views[this._place].sheet || 0)), safeFoot = wide ? 0 : parseFloat(getComputedStyle(this._el.nav).paddingBottom) || 0;
      // what stays of the sheet when it is drawn down: its handle, with Õu's controls under it, over the places' buttons
      const own = this._el.low.offsetHeight, foot = 58 + safeFoot + 30 + (own ? own + 14 : 0), drop = wide || !top ? 0 : Math.max(0, height - foot - top);
      this._foot = foot;
      const at = this._el.scroll.scrollTop;
      this._page.style.setProperty('--top', `${top}px`);
      this._page.style.setProperty('--drop', `${drop}px`);
      if (drop !== this._drop) { const was = this._drop || 0; this._drop = drop; if (!this._low) this._el.scroll.scrollTop = drop + Math.max(0, at - was); }
      this._page.style.setProperty('--car', `${Math.round(height * this._views.car.sheet)}px`);
      this._page.style.setProperty('--panel', `${panelOf(width)}px`);
      this._size = { width, height, wide, snug, safe: Math.max(0, parseFloat(getComputedStyle(this._el.air).paddingTop) - 22) || 0 };
      this._fade();
      this._stage();
      // the front page's values stand under the weather block on a wide screen
      const wx = wide ? this._el.wx.offsetHeight : 0;
      if (wx !== this._wx) { this._wx = wx; this._page.style.setProperty('--wx', `${wx}px`); }
    }
    _stage() {
      const h = this._house, size = this._size;
      if (!h || !size) return;
      // what the house shows: the car while its panel is open, else the place
      const at = this._side === 'car' ? 'car' : this._place;
      if (at !== this._at) { this._at = at; this._turn += 1; }
      const place = this._views[at], view = this._low ? { ...place, margin: place.margin + 0.06, ...place.low } : place, model = this._config.house.model;
      const inset = insetOf({ place: at, sheet: view.sheet || 1, front: this._el.front.offsetHeight, side: !!this._side, low: this._low ? this._foot : 0, ...size });
      const upright = size.width - (inset.left || 0) - (inset.right || 0) < 0.9 * (size.height - (inset.top || 0) - (inset.bottom || 0));
      // the house flies only on a new turn: HA's sidebar folded, or a tablet turned, is one where it changes the front's framing
      const large = !!view.home && size.wide && !size.snug && !upright;
      if (large !== this._large) { this._large = large; this._turn += 1; }
      h.stage = {
        place: placeOf(large ? { ...view, ...view.large } : view, model, upright), home: !!view.home, turn: this._turn, mode: view.open || this._ui.bare ? 'open' : 'roof', room: at === 'toad' ? this._room : null, markers: !!view.markers && (marked || at !== 'maja'), unmarked: this._unmarked(), covered: this._covered,
        inset,
        trail: at === 'toad' && !this._room ? this._trail || null : null
      };
    }
    // the front says the temperature outdoors itself, and in Toad what stands in the yard is no room's: there its marks
    // would lie under the page's own buttons
    _unmarked() {
      if (this._place === 'maja') return [this._config.front?.outdoor?.entity].filter(Boolean);
      if (this._place !== 'toad') return [];
      const { rooms = [], devices = [] } = this._config.house.model, indoors = new Set(rooms.map(r => r.id));
      return devices.filter(d => !indoors.has(d.room) && d.type !== 'motion').map(d => d.entity);
    }
    // `write` is how the address takes it: an entry of its own, in place of the one there, or none when history moved the
    // page; `to` names a control whose section the contents open at
    _go(place, { write = 'pushState', to } = {}) {
      if (write && this._held(() => this._go(place, { write, to }))) return;
      this._turn += 1;
      this._room = null;
      const side = this._side, moved = place !== this._place, same = !moved && !side;
      if (!same) this._rise();
      this._side = false;
      this._place = place;
      this._watch();
      this._covered = false;
      const { sheet, scroll } = this._el;
      if (same) { if (this._low) this._lower(false); else this._top(); }
      else {
        sheet.scrollTop = 0;
        // the contents come up with the flight
        sheet.classList.remove('in');
        void sheet.offsetWidth;
        sheet.classList.add('in');
      }
      const at = place === 'maja' ? '' : `#${place}`, url = `${location.pathname}${location.search}${at}`;
      // from the settings the place takes their entry
      if (write && moved) history[side ? 'replaceState' : write](null, '', url);
      else if (write && side) this._stepBack(1);
      // the place it stood in already, under an address that said another
      else if (write && location.hash !== at) history.replaceState(history.state, '', url);
      this._drawNow();
      this._measure();
      if (!same) scroll.scrollTop = this._drop || 0;
      if (to) this._showAt(to);
    }
    // for what lies around the page: a place, with nothing of the page's own over it
    goTo(place) {
      if (this._sheet && this._sheet.el.open) { this._sheet.el.close(); this._sheetGone(); }
      this._go(place, { write: 'replaceState' });
    }
    _glide(el, top) { el.scrollTo({ top, behavior: calm() ? 'auto' : 'smooth' }); }
    _top() { if (this._size?.wide) this._glide(this._el.sheet, 0); else this._glide(this._el.scroll, this._drop || 0); }
    // the sheet drawn down from the house, by a finger or its handle, and back up
    _lower(on) {
      if (this._size?.wide) this._lowered(on);
      else this._glide(this._el.scroll, on ? 0 : this._drop || 0);
    }
    _lowered(on) {
      if (on === this._low) return;
      if (on) this._low = true;
      else this._rise();
      this._touched = Date.now();
      this._turn += 1;
      this._stage();
      this._later();
    }
    // a tablet on the wall left with its sheet down comes back to the present by itself
    _idle() {
      if (this._holding || Date.now() - (this._touched || 0) <= IDLE) return;
      if (this._low) this._lower(false);
      this._house?.rest?.();
    }
    // up again the house stands in the present, under what the page says of it
    _rise() {
      const { when } = this._ui;
      this._low = false;
      Object.assign(this._ui, { item: null, bare: false, when: null });
      if (when) this._house?.showMoment(null);
    }
    _moment(when, held = false) {
      this._ui.when = when && (when.q != null || when.season) ? when : null;
      this._house?.showMoment(momentOf(this._ui.when, Date.now()), held, this._ui.when?.season);
      this._later();
    }
    // a control's section at the top of the contents, unless all of it can be seen already
    _showAt(k) {
      const { sheet, scroll, nav } = this._el, el = sheet.querySelector(`[data-k="${CSS.escape(k)}"]`), sec = el && el.closest('.sec');
      if (!sec || !this._size) return;
      const { wide, safe } = this._size;
      // measured from the sheet, which is still on its way up
      const top = sec.getBoundingClientRect().top - sheet.getBoundingClientRect().top + (wide ? 0 : sheet.offsetTop);
      if (top + sec.offsetHeight <= (wide ? sheet.clientHeight : scroll.clientHeight - nav.offsetHeight + (this._drop || 0))) return;
      this._glide(wide ? sheet : scroll, top - (wide ? 0 : safe) - 28);
    }
    // The page's places are entries in the browser's history, and so are the settings and a history sheet over them, which
    // count themselves in their entry's state: a step back (a phone's gesture, the tablet's button) closes what lies on top,
    // then goes to the place before.
    _follow(stepped) {
      // back from another of HA's pages, or on the way to one
      if (location.pathname !== this._path) return;
      const n = over(), p = placeIn(location.hash) || (location.hash ? null : 'maja');
      // a dialog of HA's own that closed over another one, which still lies over the page
      if (!(history.state && history.state.dialog)) {
        if (this._sheetAt > n) { this._sheetAt = 0; this._sheet.el.close(); }
        if (this._side && n < 1) this._openSide(false);
        if (p && p !== this._place) this._go(p, { write: null });
        this._unmark();
      }
      if (stepped) this._arrived();
    }
    // an entry of a layer that is no longer open, come back to by a step forward or from another page, is the place's own
    _unmark() { if (over() && !this._side && !this._sheetAt) history.replaceState({ ...history.state, [OVER]: 0 }, ''); }
    // What is closed on the page takes its own entry with it. The step back is made a moment later, so what is asked
    // meanwhile waits for it, or it would be undone.
    _stepBack(n) {
      if (over() !== n) return;
      this._waiting ||= [];
      clearTimeout(this._late);
      this._late = setTimeout(() => this._arrived(), 500);
      history.back();
    }
    _arrived() {
      clearTimeout(this._late);
      const asked = this._waiting || [];
      this._waiting = null;
      for (const f of asked) f();
    }
    _held(f) { return !!this._waiting && !!this._waiting.push(f); }
    _fire(detail) {
      // a sheet's own button closes it first, and its close event comes only later
      if (this._sheetAt && !this._sheet.el.open) this._sheetGone();
      if (!this._held(() => this._fire(detail))) super._fire(detail);
    }
    _sheetGone() {
      const n = this._sheetAt;
      this._sheetAt = 0;
      if (n) this._stepBack(n);
    }
    // `on` is the panel, 'settings' or 'car', or false; one opened from the other takes its entry
    _openSide(on) {
      if (on && this._held(() => this._openSide(on))) return;
      if (on === this._side) return;
      if (on && !this._side) history.pushState({ [OVER]: 1 }, '');
      else if (!on && this._side) this._stepBack(1);
      // a sheet drawn down is up again under the car, and the house in the present
      if (on === 'car' && this._low) { this._rise(); this._el.scroll.scrollTop = this._drop || 0; }
      this._side = on;
      this._watch();
      this._drawNow();
      this._stage();
      if (on) this._el.set.scrollTop = 0;
    }
    _back() {
      if (this._side) this._openSide(false); else this._tapRoom(null);
    }
    // in Toad a room's tap goes into it, and one on nothing back out; under the car's panel the place stays as it was left
    _tapRoom(room) {
      if (this._place !== 'toad' || this._side === 'car' || (room || null) === this._room) return;
      this._room = room || null;
      if (!room) this._turn += 1;
      this._stage();
    }
    // a sheet over the whole house: the house stops drawing once the finger rests, and goes on as soon as it shows again
    _scrolled() {
      clearTimeout(this._rest);
      this._drawn();
      const full = () => !this._size?.wide && this._el.scroll.scrollTop >= (this._drop || 0) + Math.round((this._size?.height || 0) * (this._views[this._place].sheet || 1)) - 4;
      const set = on => { if (on !== this._covered) { this._covered = on; this._stage(); } };
      if (this._covered && !full()) set(false);
      else this._rest = setTimeout(() => set(full()), 250);
    }
    // how far down the sheet is, 0 half way and 1 at the foot: its contents go as the strip comes
    _fade() {
      const { scroll, body, low } = this._el, drop = this._drop || 0;
      const d = drop ? Math.max(0, Math.min(1, 1 - scroll.scrollTop / drop)) : 0;
      if (d !== this._d) {
        this._d = d;
        body.style.opacity = d ? Math.max(0, 1 - 1.8 * d) : '';
        low.style.opacity = d ? Math.max(0, 2.2 * d - 1.2) : '';
      }
      return d;
    }
    // the house takes the room as the sheet passes the middle
    _drawn() {
      const d = this._fade();
      if (this._drop && (this._low ? d < 0.35 : d > 0.65)) this._lowered(!this._low);
    }
    set hass(hass) {
      // what goes on between two states is not in the history that was read
      const day = Date.now() - DAY;
      for (const [id, t] of Object.entries(liveOn(this._prev, hass.states, this._liveIds))) this._live[id] = [...(this._live[id] || []).filter(x => x > day), t];
      this._prev = Object.fromEntries(this._liveIds.map(id => [id, hass.states[id]]));
      super.hass = hass;
      this._followed();
      if (this._house) this._house.hass = hass;
    }
    get hass() { return this._hass; }
    // many states change in one moment: one drawing for them
    _draw() { this._later(); }
    _later() {
      if (this._queued) return;
      this._queued = true;
      requestAnimationFrame(() => { this._queued = false; this._drawNow(); });
    }
    _dark() { return lookDark(this._look); }
    _drawNow() {
      if (!this._page || !this._hass || !this.isConnected) return;
      if (this._holding) { this._stale = true; return; }
      const dark = this._dark();
      if (this._cssDark !== dark) {
        this._styleEl.textContent = `:host{${lookVars(dark)}}${LOOK_CSS}${PAGE_CSS}${Object.values(contents).map(c => c.css || '').join('')}`;
        this._cssDark = dark;
        if (this._sheet) this._sheet.el.style.cssText = this._sheetVars();
      }
      const x = this._x(), el = this._el, side = contents.maja;
      this._page.dataset.place = this._place;
      this._page.classList.toggle('side', !!this._side);
      this._page.classList.toggle('car', this._side === 'car');
      this._page.classList.toggle('down', this._low);
      this._page.classList.toggle('then', !!this._ui.when);
      const own = this._views[this._place].low && contents.mudel ? contents.mudel.low(x) : [];
      el.sheet.classList.toggle('has', own.length > 0);
      this._slots(el.low, own);
      el.body.inert = this._low;
      for (const b of [el.grab, el.grip]) { b.setAttribute('aria-label', this._low ? this._w.house.raise : this._w.house.lower); b.setAttribute('aria-expanded', String(!this._low)); }
      for (const b of el.nav.children) b.toggleAttribute('aria-current', !this._side && b.dataset.k === `go-${this._place}`);
      this._patch(el.wx, side.weather(x));
      this._patch(el.who, side.people(x));
      if (this._place === 'maja') this._patch(el.front, side.front(x));
      // drawn down they are not seen, and keep what they last said
      else if (contents[this._place] && !(this._low && el.body.firstChild)) this._slots(el.body, contents[this._place].sections(x));
      el.set.hidden = !this._side;
      // where the page stands, for what lies around it: replaceState tells no one
      const at = `${this._place} ${this._side}`;
      if (at !== this._told) { this._told = at; this.dispatchEvent(new CustomEvent('khe-house-place', { bubbles: true, composed: true, detail: { place: this._place, settings: !!this._side } })); }
      if (this._side) {
        const close = `<button type="button" class="x press" ${x.on('x', () => x.side(false))} aria-label="${esc(this._w.close)}">${icon('close', 20, 'currentColor')}</button>`;
        el.set.setAttribute('aria-label', this._side === 'car' ? this._w.house.car.name : this._w.settings);
        this._slots(el.set, [close, ...(this._side === 'car' ? contents.auto.sections(x) : side.settings(x))]);
      }
      const trail = this._place === 'toad' && contents.toad?.trail ? contents.toad.trail(x) : null, key = JSON.stringify(trail);
      if (key !== this._trailKey) { this._trailKey = key; this._trail = trail; this._stage(); }
      // a chart that is gone takes its picked slot with it, so that one drawn later starts from its whole
      for (const p of ['_hot', '_sel']) if (this[p] && !this._page.querySelector(`[data-plot="${CSS.escape(this[p].k)}"]`)) this[p] = null;
      if (this._sheet) this._sheet.live();
      this._stillsOn();
    }
    // one part of the page, written only when it says something else, with the focus kept in it
    _patch(el, html) {
      if (el._html === html) return;
      const k = this.shadowRoot.activeElement && el.contains(this.shadowRoot.activeElement) && this.shadowRoot.activeElement.dataset.k;
      el.innerHTML = html;
      el._html = html;
      for (const at of el.querySelectorAll('[data-still]')) { const s = this._stills.get(at.dataset.still); if (s && s.img) at.prepend(s.img); }
      if (k) { const at = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (at) at.focus({ preventScroll: true }); }
    }
    _slots(host, list) {
      while (host.children.length > list.length) host.lastElementChild.remove();
      list.forEach((html, i) => {
        let el = host.children[i];
        if (!el) { el = document.createElement('div'); el.className = 'slot'; host.appendChild(el); }
        this._patch(el, html || '');
      });
    }
    // what a place's contents are made with: the states, the clock, the words and the look; `on(k, a)` gives a control its
    // action (a function, or a hass-action detail), `act` one of HA's actions, `history` a value's history sheet, `slide` a
    // slider's, `load` data that comes later (see _load), `memo` what is worked out again only when one of its deps changes,
    // `ui` and `set` what the place itself remembers
    _x() {
      const hass = this._hass, now = Date.now(), tz = tzOf(hass), times = new Map();
      return {
        now, tz, minute: minuteKeyOf(now), s: hass.states, conf: this._config, w: this._w, lang: this._lang, wide: !!this._size?.wide, look, ui: this._ui,
        set: patch => { Object.assign(this._ui, patch); this._drawNow(); },
        on: (k, a) => { this._acts.set(k, a); return `data-k="${esc(k)}"`; },
        act: (k, entity, a) => { const d = actionDetail(entity, a); this._acts.set(k, d); return d ? `data-k="${esc(k)}"` : ''; },
        history: (k, spec) => { this._acts.set(k, () => this._openSheet(spec)); return `data-k="${esc(k)}"`; },
        slide: (k, f) => { this._sliders.set(k, f); return k; },
        // a state as the page writes it, and a switch for one
        read: (entity, decimals = 0, opts) => tight(valueText(hass.states[entity], decimals, this._lang, opts)),
        // a switch with its name and what is said of it, or that it did not take; `also` is a choice of the same device
        control: (k, entity, name, sub, { aria = name, at = '', also } = {}) => {
          const st = hass.states[entity], known = hasValue(st), on = this._wanted(k, st && st.state) === 'on', failed = [k, also].some(i => this._wants.get(i)?.failed);
          this._acts.set(k, () => { if (on) this._forget(also); this._want(k, entity, on ? 'off' : 'on', ['homeassistant', on ? 'turn_off' : 'turn_on', { entity_id: entity }]); });
          return look.ctl(name, !known ? this._w.words.unavailable : failed ? this._w.failed : sub, look.sw(on, aria, `data-k="${esc(k)}"`, !known), at);
        },
        // a select's options as a row of buttons; `over` is the switch of the same device, whose press this one takes over. A
        // choice on its way can be neither the one nor the other for a moment, several lamps changing one by one
        choose: (k, entity, options, over) => {
          const st = hass.states[entity], now = this._wanted(k, st && st.state), live = hasValue(st) || !!this._wants.get(k);
          return options.map(option => {
            const key = `${k}-${option}`;
            this._acts.set(key, () => { if (option === now) return; this._yield(over, 'on'); this._want(k, entity, option, [entity.split('.')[0], 'select_option', { entity_id: entity, option }]); });
            return { t: option, on: option === now, at: live ? `data-k="${esc(key)}"` : '' };
          });
        },
        // something else was asked of the same device, and comes to v for its switch
        yields: (k, v) => { this._yield(k, v); this._later(); },
        // a command to a device that never says what it did: `sent` is the last one, { name, at, failed }, for ten minutes
        command: (k, name, { perform_action, target, data }) => { this._acts.set(k, () => this._command(name, perform_action, { ...target, ...data })); return `data-k="${esc(k)}"`; },
        sent: () => (this._sent && now - this._sent.at < SENT ? this._sent : null),
        go: (p, to) => this._go(p, { to }), side: on => this._openSide(on), menu: () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })),
        // whether the front's house has its devices marked, and the switch for it
        marks: name => { this._acts.set('marks', () => { mark(!marked); this._stage(); this._later(); }); return look.sw(marked, name, 'data-k="marks"'); },
        // the house's own switches: its scene, a layer, the moment it stands in and an item of Tulevik
        scene: () => this._house?.scene || null, layer: (id, on) => { this._house.showLayer(id, on); this._later(); }, roof: on => { this._ui.bare = !on; this._stage(); this._later(); }, moment: (when, held) => this._moment(when, held), item: id => this._house?.item(id) || null,
        fire: detail => this._fire(detail),
        more: entity => this._fire(actionDetail(entity, { action: 'more-info' })),
        credit: (this._house && this._house.credit) || '',
        at: k => (this._hot && this._hot.k === k ? this._hot.j : this._sel && this._sel.k === k ? this._sel.j : null),
        // `has` says which of a chart's n slots have something to say: the arrow keys pass over the rest
        point: (k, n, j, label, text, has = () => true) => {
          this._points.set(k, { n, has });
          return `data-plot="${esc(k)}" data-k="plot-${esc(k)}" tabindex="0" role="slider" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${j === null ? 0 : j + 1}" aria-valuetext="${esc(text)}"`;
        },
        pending: (k, v) => this._pending(k, v), settle: (k, v, make) => this._settle(k, v, make), failed: k => !!this._steps.get(k)?.failed,
        still: entity => this._still(entity),
        top: () => this._top(),
        load: (k, make, opts) => this._load(k, make, { hour: hourKeyOf(now, tz), ...opts }),
        memo: (k, deps, f) => {
          const m = this._memos.get(k);
          if (m && m.deps.length === deps.length && m.deps.every((d, i) => d === deps[i])) return m.v;
          const v = f();
          this._memos.set(k, { deps, v });
          return v;
        },
        times: ids => { const k = ids.join(); if (!times.has(k)) times.set(k, this._times(ids, now)); return times.get(k); }
      };
    }
    // each entity's moments of going on in the last 24 hours, { id: [ms] }: null until its history is in, false when it failed
    _times(ids, now) {
      this._liveIds = ids;
      const d = this._load('times', () => stateHistoryRequest(ids, now), { hour: hourKeyOf(now, tzOf(this._hass)), reduce: res => onTimes(res, ids), direct: true });
      if (!d || d.error) return d ? false : null;
      return Object.fromEntries(ids.map(id => [id, mergeTimes(d.res[id] || [], this._live[id] || []).filter(t => t > now - DAY)]));
    }
    // data by its key: null until it is in, then { res }, or { error } when it never came. `make` gives one message, or
    // several as { name: message }, and `reduce` what is kept of the answer; `direct` answers are too many rows to stay in
    // the page's shared fetches. It is asked for again when its stamp changes (the hour, by default) and a minute after a
    // failure, the last answer standing meanwhile. One not looked at for long is let go.
    _load(k, make, { hour, stamp = hour, reduce = res => res, direct = false }) {
      const d = this._loads.get(k) || {};
      this._loads.delete(k);
      this._loads.set(k, d);
      if (this._loads.size > LOADS) this._loads.delete(this._loads.keys().next().value);
      if (d.stamp !== stamp && !(Date.now() < d.again)) {
        const token = (d.token = {}), asked = make(), get = m => (direct ? this._hass.callWS(m) : fetchShared(this._hass, m, hour));
        d.stamp = stamp;
        const done = p => { if (d.token !== token) return; Object.assign(d, p); this._later(); };
        const all = typeof asked.type === 'string' ? get(asked) : Promise.all(Object.entries(asked).map(async ([n, m]) => [n, await get(m)])).then(Object.fromEntries);
        all.then(res => done({ res: reduce(res), in: true, error: false, again: 0, read: Date.now() })).catch(() => done({ error: !d.in, stamp: null, again: Date.now() + 60e3 }));
      }
      return d.in || d.error ? d : null;
    }
    _click(ev) {
      const b = ev.target.closest('button[data-k]');
      if (!b || b.disabled || b.closest('dialog')) return;
      const a = this._acts.get(b.dataset.k);
      if (typeof a === 'function') a(); else this._fire(a);
    }
    _sheetVars() { return cssVars(a3Palette(this._dark())).replace(/^:host\{|\}$/g, ''); }
    _openSheet(spec) {
      if (this._held(() => this._openSheet(spec))) return;
      if (!this._sheet) {
        this._sheet = new Sheet(this);
        this._sheet.el.style.cssText = this._sheetVars();
        this._sheet.el.addEventListener('close', () => this._sheetGone());
      }
      if (!this._sheetAt) { this._sheetAt = over() + 1; history.pushState({ [OVER]: this._sheetAt }, ''); }
      this._sheet.open(spec);
    }
    // a slider follows the finger from where it is and writes when it lets go; a finger that scrolls the page passes over it
    _slide(ev) {
      const el = ev.target.closest('.sl');
      if (!el || ev.button) return;
      const x0 = ev.clientX, y0 = ev.clientY, was = Number(el.getAttribute('aria-valuenow')), box = el.getBoundingClientRect();
      const { text, live, done, undo } = this._sliderOf(el.dataset.sl), [min, max] = this._ends(el);
      let pct = was, on = ev.pointerType === 'mouse', said = false;
      const put = v => { el.style.setProperty('--p', v / max); for (const t of el.querySelectorAll('span')) t.textContent = text(v); };
      const show = v => { const to = Math.max(min, Math.min(max, Math.round(v))); if (to !== pct && live) { said = true; live(to); } pct = to; put(pct); };
      const at = e => ((e.clientX - box.left) / box.width) * max;
      if (on) el.setPointerCapture?.(ev.pointerId);
      const move = e => {
        if (!on) {
          const dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0);
          if (Math.hypot(dx, dy) < 6) return;
          if (dy > dx) return end(e, false);
          on = true;
        }
        if (!this._holding) { this._hold(true); el.setPointerCapture?.(ev.pointerId); }
        show(at(e));
      };
      const end = (e, save) => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', cancel);
        if (save) {
          show(at(e));
          el.setAttribute('aria-valuenow', pct);
          const slot = el.closest('.slot');
          this._hold(false);
          done(pct);
          // a light that did not take it says its own again
          if (!live) setTimeout(() => { if (slot) slot._html = null; this._later(); }, SLIDE_WAIT);
        } else {
          put(was);
          this._hold(false);
          if (said) undo();
        }
      };
      const up = e => end(e, true), cancel = e => end(e, false);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', cancel);
    }
    _slideKey(ev) {
      const el = ev.target.closest('.sl'), d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ev.key];
      if (!el || !d) return;
      ev.preventDefault();
      const { step, done } = this._sliderOf(el.dataset.sl), [min, max] = this._ends(el);
      done(Math.max(min, Math.min(max, Number(el.getAttribute('aria-valuenow')) + d * step)));
    }
    _ends(el) { return ['aria-valuemin', 'aria-valuemax'].map(a => Number(el.getAttribute(a))); }
    // a slider is per cent of a service, written when it is let go, or an object of its own with what it does under the finger
    _sliderOf(k) {
      const f = this._sliders.get(k);
      return typeof f === 'object' ? f : { step: 5, text: v => `${v}%`, done: v => { if (f) this._fire(f(v)); } };
    }
    // a chart is pointed at by a mouse over it or a finger along it, and a tap keeps a slot until the next on the same one
    _slotOf(k, el, ev) {
      const p = this._points.get(k);
      return p && p.n ? Math.min(p.n - 1, Math.floor(pointFrac(el, ev) * p.n)) : null;
    }
    _hover(hot) {
      const was = this._hot || null;
      if (was === hot || (was && hot && was.k === hot.k && was.j === hot.j)) return;
      this._hot = hot;
      this._later();
    }
    _over(ev) {
      const el = ev.target.closest('.plot'), k = el && el.dataset.plot;
      this._hover(k ? { k, j: this._slotOf(k, el, ev) } : null);
    }
    _pick(k, j) { this._sel = j === null || (this._sel && this._sel.k === k && this._sel.j === j) ? null : { k, j }; this._later(); }
    _press(ev) {
      const el = ev.target.closest('.plot');
      if (!el || ev.button) return;
      const k = el.dataset.plot, x0 = ev.clientX, y0 = ev.clientY, page = this._page;
      // the chart is drawn anew under the finger, so what is measured is where it was when the finger came
      const box = el.getBoundingClientRect(), slot = e => this._slotOf(k, { getBoundingClientRect: () => box }, e);
      let along = false;
      this._down = true;
      const mine = e => e.pointerId === ev.pointerId;
      const move = e => {
        if (!mine(e)) return;
        along ||= Math.abs(e.clientX - x0) > 6 && Math.abs(e.clientX - x0) > Math.abs(e.clientY - y0);
        if (along) this._hover({ k, j: slot(e) });
      };
      const end = e => {
        if (!mine(e)) return;
        for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) page.removeEventListener(t, f);
        this._down = false;
        const j = slot(e);
        this._hover(null);
        if (e.type === 'pointercancel') return;
        if (along) { this._sel = { k, j }; this._later(); } else if (Math.hypot(e.clientX - x0, e.clientY - y0) < 10) this._pick(k, j);
      };
      // and the page follows it
      page.setPointerCapture?.(ev.pointerId);
      for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) page.addEventListener(t, f);
    }
    _pointKey(ev) {
      const el = ev.target.closest('.plot'), dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ev.key];
      if (!el || (!dir && ev.key !== 'Escape')) return;
      ev.preventDefault();
      ev.stopPropagation();
      const k = el.dataset.plot, { n, has } = this._points.get(k), from = this._sel && this._sel.k === k ? this._sel.j : null;
      if (!dir) this._sel = null;
      else {
        let j = from === null ? (dir > 0 ? 0 : n - 1) : from + dir;
        while (j >= 0 && j < n && !has(j)) j += dir;
        if (j >= 0 && j < n) this._sel = { k, j };
      }
      this._later();
    }
    // A stepper's value moves at once and is written when the taps have settled; it stands until HA reports it, or for a
    // minute (ADR-011)
    _pending(k, v) {
      const p = this._steps.get(k);
      if (!p) return v;
      p.now = v;
      if (p.sent && v === p.v) { clearTimeout(p.drop); this._steps.delete(k); return v; }
      return p.failed ? v : p.v;
    }
    // A switch or a choice says what was pressed until its entity follows; every press is written, so the last one wins
    // whatever HA has said of the one before. It is done when a state newer than the press says it, wherever the page
    // stands by then, and one still elsewhere after TAKES has failed, until it follows or for a minute.
    _want(k, entity, v, call) {
      this._forget(k);
      const p = { entity, v, from: this._hass.states[entity], failed: false };
      const fail = () => {
        if (this._wants.get(k) !== p) return;
        clearTimeout(p.timer);
        if (this._hass.states[entity]?.state === v) this._wants.delete(k);
        else { p.failed = true; p.timer = setTimeout(() => { this._wants.delete(k); this._later(); }, REFUSED); }
        this._later();
      };
      p.timer = setTimeout(fail, TAKES);
      this._wants.set(k, p);
      Promise.resolve(this._hass.callService(...call)).catch(fail);
      this._drawNow();
    }
    _wanted(k, v) { const p = this._wants.get(k); return p && !p.failed ? p.v : v; }
    _forget(k) { clearTimeout(this._wants.get(k)?.timer); this._wants.delete(k); }
    // a press that says otherwise no longer holds; one that says the same goes on waiting for its answer
    _yield(k, v) { const p = this._wants.get(k); if (p && (p.failed || p.v !== v)) this._forget(k); }
    _followed() {
      for (const [k, p] of this._wants) {
        const st = this._hass.states[p.entity];
        // one that no longer answers says that itself
        if (!st || (st !== p.from && (st.state === 'unavailable' || st.state === p.v))) this._forget(k);
      }
    }
    _command(name, service, data) {
      const s = (this._sent = { name, at: Date.now(), failed: false });
      Promise.resolve(this._hass.callService(...service.split('.'), data)).catch(() => { s.failed = true; this._later(); });
      this._later();
    }
    _settle(k, v, make) {
      const p = this._steps.get(k) || {};
      clearTimeout(p.timer);
      clearTimeout(p.drop);
      this._steps.set(k, { v, make, now: p.now, timer: setTimeout(() => this._flush(k), STEP_SETTLE) });
      this._drawNow();
    }
    _flush(k) {
      const p = this._steps.get(k);
      if (!p || p.sent || p.failed) return;
      clearTimeout(p.timer);
      if (stepWrite(p.v, p.now) === null) { this._steps.delete(k); this._later(); return; }
      p.sent = true;
      const drop = failed => { if (this._steps.get(k) !== p) return; if (failed) { p.failed = true; p.sent = false; } else this._steps.delete(k); this._later(); };
      // a direct call, since it can run after the page is left
      Promise.resolve(this._hass.callService(...p.make(p.v))).catch(() => drop(true));
      p.drop = setTimeout(() => drop(false), STEP_WAIT);
    }
    // The cameras' stills: each loads into a picture of its own and takes the shown one's place once it is in, so a failure
    // keeps the last good one. Only those on the page load, the large one oftener.
    _still(entity) {
      let s = this._stills.get(entity);
      if (!s) this._stills.set(entity, (s = { img: null, next: null, at: 0, last: 0, failed: false }));
      return s;
    }
    _stillsOn() {
      const on = this._place === 'ou' && !this._low && !!this._page.querySelector('[data-still]');
      if (on && !this._stillTick) { this._stillTick = setInterval(() => this._loadStills(), 1000); this._loadStills(); }
      else if (!on && this._stillTick) { clearInterval(this._stillTick); this._stillTick = null; }
    }
    _loadStills() {
      if (document.hidden) return;
      const now = Date.now();
      for (const el of this._page.querySelectorAll('[data-still]')) {
        const id = el.dataset.still, s = this._still(id), url = cameraUrl(this._hass.states[id], now);
        // a slow picture is waited for, not asked for again, unless it hangs
        if (!url || now - s.at < Math.max(Number(el.dataset.every), s.next ? 60e3 : 0)) continue;
        s.at = now;
        const img = (s.next = new Image());
        img.alt = '';
        img.onload = () => {
          if (s.next !== img) return;
          s.next = null;
          const changed = s.failed || !s.last;
          if (s.img) s.img.replaceWith(img);
          else { const at = this._page.querySelector(`[data-still="${CSS.escape(id)}"]`); if (at) at.prepend(img); }
          Object.assign(s, { img, last: Date.now(), failed: false });
          if (changed) this._later();
        };
        img.onerror = () => { if (s.next === img) { s.next = null; s.failed = true; this._later(); } };
        img.src = url;
      }
    }
    _hold(on) {
      this._holding = on;
      if (!on && this._stale) { this._stale = false; this._later(); }
    }
    // ?frames in the address: every flight and a scroll of each sheet, timed on the device itself, shown on the page and
    // left in window.kheFrames, since neither HA's app nor the tablet's browser lends its own tools
    async _measureFrames() {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const t0 = performance.now(), out = [];
      const view = () => this._house && this._house._view;
      while (!(view() && !this._house._veil)) { if (performance.now() - t0 > 60e3) break; await wait(50); }
      const opened = Math.round(performance.now());
      const time = async (name, ms, go) => {
        const gaps = [];
        let last = 0, on = true;
        const step = t => { if (last) gaps.push(t - last); last = t; if (on) requestAnimationFrame(step); };
        requestAnimationFrame(step);
        go();
        await wait(ms);
        on = false;
        out.push({ name, p50: +percentile(gaps, 0.5).toFixed(1), p95: +percentile(gaps, 0.95).toFixed(1), max: +percentile(gaps, 1).toFixed(1), frames: gaps.length });
      };
      await wait(800);
      for (const p of ['toad', 'kliima', 'energia', 'ou', 'maja']) {
        await time(p, 1500, () => this._go(p));
        if (p === 'maja') continue;
        const el = this._size?.wide ? this._el.sheet : this._el.scroll, from = performance.now(), near = this._size?.wide ? 0 : this._drop || 0, far = el.scrollHeight - el.clientHeight - near;
        await time(`${p}, scroll`, 1500, () => { const go = t => { const f = Math.min(1, (t - from) / 1500); el.scrollTop = near + far * Math.sin(f * Math.PI); if (f < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); });
        await wait(300);
      }
      const v = view(), box = document.createElement('div');
      window.kheFrames = { opened, runs: out, size: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, backend: v && v.backend, level: v && v.quality().level?.index };
      box.className = 'frames';
      box.textContent = [`open ${opened} ms, ${window.kheFrames.backend}, level ${window.kheFrames.level}`, ...out.map(r => `${r.name.padEnd(16)} p95 ${r.p95}  max ${r.max}`)].join('\n');
      this._page.appendChild(box);
      window.dispatchEvent(new CustomEvent('khe-frames', { detail: window.kheFrames }));
    }
  }

  return { exports: { PLACES, VIEWS, frameOf, placeOf, isWide, insetOf, placeIn, HousePage }, elements: [['khe-house-page', HousePage, 'KHE House page', 'The 3D house as the page: five places round it, with their values and controls.']] };
}
