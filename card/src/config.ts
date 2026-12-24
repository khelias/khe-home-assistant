// The card's config keys, kept as they were with v1 so the dashboard is unchanged, mapped to the
// engine's createViewer options.
import type { ViewerOptions, ViewState } from '@khelias/house3d/runtime';
import { lookOf, type Look, type SeasonName } from './season.js';
import { SEASONAL } from './storage.js';
import type { CardConfig, HassState, Style } from './types.js';

// switched off until the user turns it on: what the house does not have yet. Every other layer
// starts on, the camera fans too, which the engine alone starts off.
const LAYERS_OFF: Record<string, boolean> = { future: false };
export const layerDefault = (id: string): boolean => LAYERS_OFF[id] ?? true;

// the home view's clear margin when the card config names none: v1's, so no framing moved with
// the engine (the engine's own default is 0.15)
export const HOME_MARGIN = 0.12;

const CLEAR = ['sunny', 'clear-night', 'partlycloudy', 'windy'];
const OVERCAST = ['cloudy', 'fog', 'rainy', 'pouring', 'snowy', 'snowy-rainy', 'hail', 'lightning', 'lightning-rainy', 'windy-variant'];
/** The weather entity's state as the engine's sky: clear, overcast, or null (the season's) for a state that says neither, the entity missing or unavailable. */
export function skyOf(st: Pick<HassState, 'state'> | undefined): 'clear' | 'overcast' | null {
  const s = st?.state ?? '';
  return CLEAR.includes(s) ? 'clear' : OVERCAST.includes(s) ? 'overcast' : null;
}

/**
 * The card config's `lights` ('real', the default, or 'glow' to keep the yard's lights as glows)
 * and `tufts` (false leaves the lawn's grass tufts out); both act in Foto's full view on the high
 * tier only (the hero and a light device draw neither).
 */
export const yardLook = (c: { lights?: unknown; tufts?: unknown }): { lights: 'real' | 'glow'; tufts: boolean } =>
  ({ lights: c.lights === 'glow' ? 'glow' : 'real', tufts: c.tufts !== false });

export interface Start {
  style: Style;
  quality?: 'low';
  layers: Record<string, boolean>;
  snowfall: boolean;
}

/**
 * The baked house the card shows, or null for Foto (ADR-022): the day's season, winter while Talv is switched on, with
 * Tulevik and the neighbours when those are. A look without a set takes Foto, as does winter switched off in it; the snowless winter
 * takes autumn's first, since Foto's garden is in leaf then.
 * switches are the visitor's own (resolveLayers), season the day's.
 */
export function bakedLook({ has, switches, season }: { has: (l: Look) => boolean; switches: Record<string, boolean>; season: SeasonName }): Look | null {
  const winter = switches[SEASONAL], of = winter ? 'winter' : season;
  if (of === 'winter' && winter === false) return null;
  const takes: SeasonName[] = of === 'bare' ? ['bare', 'autumn'] : [of];
  return takes.map((s) => lookOf(s, switches)).find(has) ?? null;
}

/**
 * What the engine starts with, in the look given. A hero (a card with `height`, a dashboard's top) is at the light tier with
 * the live sun; it keeps its layer switches to itself, not in the stored ones of the full 3D view (ADR-006, ADR-009). Any
 * other card is at the device's tier (lightDevice). season holds the seasonal layers' defaults for the day shown
 * ({ winter: true or false }), under the switches; snow falls in the full view only, since the hero
 * sits on an always-on dashboard.
 */
export function heroMount(hero: boolean, style: Style, layers?: Record<string, boolean>, season?: Record<string, boolean>): Start {
  const all = { ...LAYERS_OFF, ...(season || {}), ...(layers || {}) };
  return { style, ...(hero && { quality: 'low' as const }), layers: all, snowfall: !hero };
}

const LIGHT_UA = /Android|iPhone|iPad|iPod|Mobile/i;
/**
 * Whether the device takes Foto's light tier: a phone or a tablet (coarse pointer or mobile UA), or
 * few cores or little memory. v1's engine picked this itself; v2's leaves it to the card.
 */
export const lightDevice = (nav: { hardwareConcurrency?: number; deviceMemory?: number; userAgent?: string }, coarse: boolean): boolean =>
  coarse || (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4 || LIGHT_UA.test(nav.userAgent || '');

/** Foto's textures and models sit beside the card's own file: /local/house3d/assets/ on HA, the demo's folder on khe.ee. */
export const assetsUrl = (cardUrl: string): string => new URL('assets/', cardUrl).href;

export interface ViewerInput {
  start: Start;
  /** The baked set's files (bakedSource), for the baked look. */
  baked?: (file: string) => Promise<string>;
  /** Foto's assets base URL, beside the card's own file. */
  assets: string;
  /** The sun's altitude in degrees, so the first picture is of the right time of day; none without a place. */
  sun?: number | undefined;
  car: 'away' | 'parked';
  reduceMotion: boolean;
  /** The device takes the light tier (lightDevice). */
  light?: boolean;
  noWebGL: string;
  keep?: { mode?: 'roof' | 'open'; view?: ViewState };
}

export function viewerOptions(config: CardConfig, { start, baked, assets, sun, car, reduceMotion, light, noWebGL, keep }: ViewerInput): ViewerOptions {
  const winter = start.layers[SEASONAL];
  return {
    theme: start.style,
    ...(start.style === 'baked' && baked && { baked }),
    ...((start.quality || light) && { quality: 'low' as const }),
    // winter is the engine's season, not a layer to start off; the others it starts on are switched after (cardLayers)
    off: Object.keys(start.layers).filter((id) => id !== SEASONAL && !start.layers[id]) as NonNullable<ViewerOptions['off']>,
    season: winter === undefined ? 'auto' : winter ? 'winter' : 'summer',
    snowfall: start.snowfall,
    ...yardLook(config),
    homeMargin: Number.isFinite(config.home_margin) ? (config.home_margin as number) : HOME_MARGIN,
    assets,
    // a page's card goes without the rooms' names at any width: the house is one's own, and they lay over it
    ...(config.bare && { narrowBelow: Infinity }),
    ...(sun !== undefined && { sun }),
    car,
    reduceMotion,
    noWebGL,
    ...(keep?.mode && { mode: keep.mode }),
    ...(keep?.view && { view: keep.view }),
  };
}

interface Layered<Id extends string> {
  layers(): { id: Id; on: boolean }[];
  setLayer(id: Id, on: boolean): void;
}
/** Switches the layers the engine starts otherwise than the card's start: the camera fans on, as v1 had them. */
export function cardLayers<Id extends string>(view: Layered<Id>, start: Pick<Start, 'layers'>): void {
  for (const { id, on } of view.layers()) {
    if (id === SEASONAL) continue;
    const want = start.layers[id] ?? layerDefault(id);
    if (want !== on) view.setLayer(id, want);
  }
}
