// A camera's picture over the view: config.stills maps it to the entity its still comes from (the
// substream, ADR-016), fetched now and every CAM_STILL_MS while the tab shows; ring is the order
// the arrows walk, kept while they walk it. One panel or sheet is open at a time, and the camera's
// marker is the engine's selection, which replaces a room's focus.
import { cameraStillUrl } from './markers.js';
import { clockIn, type Lang, type Text } from './text.js';
import type { CardConfig, Device, Hass } from './types.js';

// a still is fetched every CAM_STILL_MS while its panel shows, as Kaamerad's large still (ADR-016);
// a load that has not finished in CAM_STALL_MS no longer holds the next one back
const CAM_STILL_MS = 10e3, CAM_STALL_MS = 15e3;
const STROKE = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const PREV = STROKE('M15 5l-7 7 7 7'), NEXT = STROKE('M9 5l7 7-7 7');

export interface Camera {
  id: string;
  ring: string[];
  loading: number;
  shown: boolean;
}

/** What the panel needs of the card. */
export interface CameraHost {
  readonly shadowRoot: ShadowRoot;
  _view: { setSelection(id: string | null): void } | null;
  _mod: { icon(name: string): string } | null;
  _cam: Camera | null;
  _camTimer: ReturnType<typeof setInterval> | null;
  _sheet: string | null;
  _config: CardConfig;
  _hass: Hass | undefined;
  _devices: Device[];
  _lang: Lang;
  _t: Text;
  _ring(id: string): string[];
  _closeAny(): void;
}

export function openCamera(card: CameraHost, id: string, ring: string[] = card._ring(id)): void {
  if (!card._view || !card._mod || !ring.length) return;
  const sec = card.shadowRoot.querySelector<HTMLElement>('.campanel')!;
  // an arrow's step keeps the panel and its buttons, so keyboard focus stays on the arrow
  if (card._sheet !== 'camera') {
    card._closeAny();
    const t = card._t, mod = card._mod;
    const btn = (act: string, label: string, svg: string) => `<button type="button" data-cam="${act}" aria-label="${label}" title="${label}">${svg}</button>`;
    sec.innerHTML = `<div class="pic" data-cam="full"><img alt=""><div class="ph">${t.noStill}</div></div>
        <div class="foot"><div class="txt"><div class="nm"></div><div class="sub"></div></div>
          <div class="acts">${btn('prev', t.prevCamera, PREV)}${btn('next', t.nextCamera, NEXT)}${btn('full', t.fullScreen, mod.icon('expand'))}${btn('close', t.close, mod.icon('close'))}</div></div>`;
    sec.hidden = false;
  }
  card._cam = { id, ring, loading: 0, shown: false };
  card._sheet = 'camera';
  card._view.setSelection(id);
  const d = card._devices.find((x) => x.entity === id), name = d?.name || id, pic = sec.querySelector<HTMLElement>('.pic')!;
  sec.setAttribute('aria-label', name);
  sec.querySelector('.nm')!.textContent = name;
  sec.querySelector('.sub')!.textContent = '';
  sec.querySelectorAll<HTMLElement>('[data-cam="prev"], [data-cam="next"]').forEach((b) => { b.hidden = ring.length < 2; });
  pic.className = 'pic';
  pic.querySelector('img')!.replaceWith(Object.assign(document.createElement('img'), { alt: '' }));
  runStill(card);
}

// a still now and every CAM_STILL_MS while the tab shows; a hidden tab stops the timer and
// showing again starts it afresh, so no load follows another a moment later
export function runStill(card: CameraHost): void {
  stopStill(card);
  if (document.visibilityState !== 'visible') return;
  loadStill(card);
  card._camTimer = setInterval(() => loadStill(card), CAM_STILL_MS);
}

// the still loads into its own Image and replaces the shown one only once decoded, so a failure
// keeps the last good one, dimmed as stale; with none yet, or no picture in the state, the panel
// says so. The URL is read from the state at each load, as its token rotates.
function loadStill(card: CameraHost): void {
  const cam = card._cam, now = Date.now();
  if (!cam || !card._hass || (cam.loading && now - cam.loading < CAM_STALL_MS)) return;
  const pic = () => (card._cam === cam ? card.shadowRoot.querySelector<HTMLElement>('.campanel .pic') : null);
  const url = cameraStillUrl(card._hass.states[(card._config.stills || {})[cam.id] || cam.id], now);
  const missed = () => { const el = pic(); if (el) el.className = cam.shown ? 'pic stale' : 'pic none'; };
  if (!url) { missed(); return; }
  cam.loading = now;
  const img = new Image();
  img.alt = '';
  img.src = url;
  // decoded before the swap, so a large still does not stall the frame that shows it
  img.decode().then(() => {
    const el = pic();
    if (!el) return;
    el.querySelector('img')!.replaceWith(img);
    el.className = 'pic';
    cam.shown = true;
    el.closest('.campanel')!.querySelector('.sub')!.textContent = card._t.stillAt(clockIn(new Date(), card._lang, card._hass?.config?.time_zone));
  }, missed).finally(() => { if (cam.loading === now) cam.loading = 0; });
}

export function stopStill(card: CameraHost): void {
  if (card._camTimer) { clearInterval(card._camTimer); card._camTimer = null; }
}

export function closeCamera(card: CameraHost): void {
  stopStill(card);
  card._cam = null;
  if (card._sheet === 'camera') card._sheet = null;
  const sec = card.shadowRoot.querySelector<HTMLElement>('.campanel');
  if (!sec) return;
  // focus on the panel goes back to the bar, not to the page
  const focused = sec.contains(card.shadowRoot.activeElement);
  sec.hidden = true;
  sec.innerHTML = '';
  if (card._view) card._view.setSelection(null);
  if (focused) card.shadowRoot.querySelector<HTMLElement>('[data-act="layers"]')!.focus();
}
