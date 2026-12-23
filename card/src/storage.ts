// What this browser keeps: the layer switches, the last arrival seen and the poster.
// Storage can throw (private mode, blocked site data), so a module-level copy keeps a remount from
// forgetting even then.

import { HELD } from './season.js';

export const memory = new Map<string, unknown>();

const LAYERS_KEY = 'house3d-layers';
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

// The seasonal layer's switch, and the switching on of a layer that takes another baked house (or Foto,
// where there is none with it, ADR-022), hold only for the season they were flipped in: such a
// value is stored as { on, window } (season.ts seasonWindow), and one from another window is dropped, so
// the next season starts from its default again and one season's switching does not reach into the next.
export const SEASONAL = 'winter';
const stamped = (id: string, on: boolean): boolean => id === SEASONAL || (on && HELD.some((l) => l === id));
const fresh = (stored: Switches | undefined, win: string): Switches => Object.fromEntries(Object.entries(stored || {})
  .filter(([id, v]) => (v && typeof v === 'object' ? (v as { window?: unknown }).window === win : !stamped(id, !!v))));

/** The stored switches as the engine takes them, win being today's seasonWindow. */
export function resolveLayers(stored: Switches | undefined, win: string): Record<string, boolean> {
  return Object.fromEntries(Object.entries(fresh(stored, win)).map(([id, v]) => [id, v && typeof v === 'object' ? !!(v as { on: unknown }).on : (v as boolean)]));
}
/** The stored switches with id set, stamped with today's window where it only holds in it, and the expired ones dropped. */
export function storeLayer(stored: Switches | undefined, id: string, on: boolean, win: string): Switches {
  return { ...fresh(stored, win), [id]: stamped(id, on) ? { on, window: win } : on };
}
