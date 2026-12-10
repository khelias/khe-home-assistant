// The sheets over the view: a room's devices, a future item's facts and the Kihid (layers) sheet
// with its time sliders. These are the markup; the card places it and handles the taps.
import { STYLES } from './storage.js';
import { esc, formatsFor, pad, textFor, type Text } from './text.js';
import type { FutureItem, Room, Style } from './types.js';

// The Kihid sheet's switches, in this order.
export const LAYER_ORDER = ['markers', 'fans', 'trees', 'car', 'surroundings', 'future', 'winter'];
export const sortLayers = <L extends { id: string }>(layers: readonly L[]): L[] => {
  const rank = (id: string) => (LAYER_ORDER.includes(id) ? LAYER_ORDER.indexOf(id) : LAYER_ORDER.length);
  return [...layers].sort((a, b) => rank(a.id) - rank(b.id));
};

// The lit styles' sliders: the time of day in quarter hours (96 is 24:00) and the day of this year.
export const yearStart = (): Date => new Date(new Date().getFullYear(), 0, 1);
export const dayOfYear = (d: Date): number => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - yearStart().getTime()) / 86400000);
export const hourText = (q: number): string => `${pad(Math.floor(q / 4))}:${pad((q % 4) * 15)}`;
export const dayDate = (n: number): Date => new Date(yearStart().getFullYear(), 0, 1 + n);
export const sliderDate = (quarter: number, day: number): Date => new Date(yearStart().getFullYear(), 0, 1 + day, 0, quarter * 15);

export interface PvAt {
  kw: number;
  alt: number;
  time: Date;
  live: boolean;
}

/**
 * The future item's sheet: { title, sub, facts, empty, pv }. asOf is the future block's
 * 'YYYY-MM-DD', which an item's own as_of overrides; pv is null (the line is left out) or the
 * clear-sky estimate at the sun's time, live when that is now rather than a slider's.
 */
export function featureText(item: Pick<FutureItem, 'name' | 'as_of' | 'facts'>, asOf: string | null | undefined, pv: PvAt | null, lang: string = 'et') {
  const t = textFor(lang), { nf1, dayFmt, dateFmt } = formatsFor(lang);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(item.as_of || asOf || '');
  const sub = m ? t.planAsOf(dateFmt.format(new Date(+m[1]!, +m[2]! - 1, +m[3]!))) : t.plan;
  const facts = Array.isArray(item.facts) ? item.facts : [];
  let line: string | null = null;
  if (pv) {
    const when = pv.live ? t.now : t.at(dayFmt.format(pv.time), `${pad(pv.time.getHours())}:${pad(pv.time.getMinutes())}`);
    line = pv.alt > 0 ? t.pvUpTo(when, nf1.format(pv.kw)) : t.pvSunset(when);
  }
  return { title: item.name, sub, facts, empty: facts.length ? null : t.noFacts, pv: line };
}

export const modeSeg = (t: Text, mode: string): string => {
  const b = (m: string, label: string) => `<button type="button" data-mode="${m}" aria-pressed="${mode === m}">${label}</button>`;
  return `<div class="seg" role="group" aria-label="${t.view}">${b('roof', t.roof)}${b('open', t.open)}</div>`;
};

function timeRows(t: Text): string {
  const days = Math.round((new Date(yearStart().getFullYear() + 1, 0, 1).getTime() - yearStart().getTime()) / 86400000);
  return `<div class="slider"><div class="row"><label for="h3d-hour">${t.time}</label><output data-out="hour"></output></div>
        <input id="h3d-hour" type="range" min="0" max="96" step="1" data-time="hour"></div>
      <div class="slider"><div class="row"><label for="h3d-day">${t.date}</label><output data-out="day"></output></div>
        <input id="h3d-day" type="range" min="0" max="${days - 1}" step="1" data-time="day"></div>
      <button type="button" class="now" data-act="now" aria-pressed="true">${t.now}</button>`;
}

const closeButton = (t: Text, icon: (name: string) => string) => `<button type="button" class="close" data-act="close" aria-label="${t.close}">${icon('close')}</button>`;

export interface RoomRow {
  entity: string;
  type: string;
  name: string | undefined;
  state: string;
  stateText: string;
}

export function roomSheet(t: Text, room: Room, area: string, rows: readonly RoomRow[], icon: (name: string) => string): string {
  const list = rows.map((r) => `<button type="button" data-entity="${esc(r.entity)}" class="${r.state}">${icon(r.type)}<span>${esc(r.name)}</span><span class="st">${esc(r.stateText)}</span></button>`).join('');
  return `<div class="head"><div><h2>${esc(room.name)}</h2><p>${esc(t.onPlan(room.no as string, area))}</p></div>
      ${closeButton(t, icon)}</div>
      ${list ? `<div class="list">${list}</div>` : `<div class="empty">${t.noDevices}</div>`}`;
}

export function featureSheet(t: Text, f: ReturnType<typeof featureText>, icon: (name: string) => string): string {
  return `<div class="head"><div><h2>${esc(f.title)}</h2><p>${esc(f.sub)}</p></div>
      ${closeButton(t, icon)}</div>
      <p class="pv" hidden></p>
      ${f.facts.length ? `<ul class="facts">${f.facts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<div class="empty">${esc(f.empty)}</div>`}`;
}

export interface LayersSheet {
  t: Text;
  hero: boolean;
  mode: string;
  style: Style;
  lit: boolean;
  picked: boolean;
}

/** The Kihid sheet, its switches filled in by switchRows(). */
export function layersSheet({ t, hero, mode, style, lit, picked }: LayersSheet, icon: (name: string) => string): string {
  const top = hero
    ? `<div class="row">${modeSeg(t, mode)}<button type="button" class="now" data-act="reset">${t.resetView}</button></div>`
    : `<div class="row"><span>${t.style}</span><div class="seg" role="group" aria-label="${t.style}">
        ${STYLES.map((s) => `<button type="button" data-style="${s}" aria-pressed="${style === s}">${t[s]}</button>`).join('')}</div></div>`;
  return `<div class="head"><div><h2>${hero ? t.view : t.layersTitle}</h2></div>
      ${closeButton(t, icon)}</div>
      ${top}
      ${lit ? timeRows(t) : picked ? `<button type="button" class="now" data-act="now" aria-pressed="false">${t.now}</button>` : ''}
      <div class="list switches"></div>`;
}

export function switchRows(t: Text, layers: readonly { id: string; on: boolean }[]): string {
  if (!layers.length) return `<div class="empty">${t.noLayers}</div>`;
  const names = t.layers as Record<string, string>;
  return layers.map((l) => `<button type="button" role="switch" data-layer="${esc(l.id)}" aria-checked="${l.on}">
        <span>${esc(names[l.id] || l.id)}</span><span class="sw" aria-hidden="true"></span></button>`).join('');
}
