// What this browser keeps: the layer switches, the style, the last arrival seen and the poster.
// Storage can throw (private mode, blocked site data), so a module-level copy keeps a remount from
// forgetting even then.
import type { Style } from './types.js';

export const memory = new Map<string, unknown>();

export const LAYERS_KEY = 'house3d-layers';
export type Switches = Record<string, unknown>;

export function readLayers(): Switches {
  try {
    const v = JSON.parse(localStorage.getItem(LAYERS_KEY) as string);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* the in-memory copy answers */ }
  return { ...((memory.get(LAYERS_KEY) as Switches | undefined) || {}) };
}
export function writeLayers(layers: Switches): void {
  memory.set(LAYERS_KEY, layers);
  try { localStorage.setItem(LAYERS_KEY, JSON.stringify(layers)); } catch { /* the in-memory copy stands */ }
}

// The style is kept per browser too; the time of day is not. A browser that has picked none gets
// Foto (ADR-019).
const STYLE_KEY = 'house3d-style';
export const STYLES: readonly Style[] = ['simple', 'real', 'photo'];
const isStyle = (v: unknown): v is Style => STYLES.includes(v as Style);
export function readStyle(): Style {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    if (isStyle(v)) return v;
  } catch { /* the in-memory copy answers */ }
  const v = memory.get(STYLE_KEY);
  return isStyle(v) ? v : 'photo';
}
export function writeStyle(v: Style): void {
  memory.set(STYLE_KEY, v);
  try { localStorage.setItem(STYLE_KEY, v); } catch { /* the in-memory copy stands */ }
}

// The seasonal layer's switch holds only for the season window, or the gap between windows, it
// was flipped in: it is stored as { on, window } (the engine's seasonWindow), and a value from
// another window is dropped, so the next season starts from its default again.
export const SEASONAL = 'winter';
const fresh = (stored: Switches | undefined, win: string): Switches => Object.fromEntries(Object.entries(stored || {})
  .filter(([id, v]) => id !== SEASONAL || (!!v && typeof v === 'object' && (v as { window?: unknown }).window === win)));

/** The stored switches as the engine takes them, win being today's seasonWindow. */
export function resolveLayers(stored: Switches | undefined, win: string): Record<string, boolean> {
  return Object.fromEntries(Object.entries(fresh(stored, win)).map(([id, v]) => [id, id === SEASONAL ? !!(v as { on: unknown }).on : (v as boolean)]));
}
/** The stored switches with id set, the seasonal one stamped with today's window and an expired one dropped. */
export function storeLayer(stored: Switches | undefined, id: string, on: boolean, win: string): Switches {
  return { ...fresh(stored, win), [id]: id === SEASONAL ? { on: !!on, window: win } : on };
}
