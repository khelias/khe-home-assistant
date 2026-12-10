// The car follows an entity: home or away, and it drives in once per arrival per browser, the
// last arrival key seen stored per entity.
import { memory } from './storage.js';
import type { Car, Hass, HassState } from './types.js';

export type CarMove = 'away' | 'parked' | 'arrive';

const seenKey = (entity: string) => `house3d-car-seen:${entity}`;
function readSeen(entity: string): string | null {
  try {
    const v = localStorage.getItem(seenKey(entity));
    if (v !== null) return v;
  } catch { /* the in-memory copy answers */ }
  return (memory.get(seenKey(entity)) as string | undefined) ?? null;
}
function writeSeen(entity: string, key: string): void {
  memory.set(seenKey(entity), key);
  try { localStorage.setItem(seenKey(entity), key); } catch { /* the in-memory copy stands */ }
}

/**
 * true when the car is home ('home' from a tracker, 'on' from the arrival helper), null when the
 * state says nothing (unavailable, unknown), false otherwise and for a missing entity.
 */
export function carHome(st: HassState | undefined): boolean | null {
  if (!st) return false;
  if (st.state === 'unavailable' || st.state === 'unknown') return null;
  return st.state === 'home' || st.state === 'on';
}

/**
 * The arrival helper's arrived_at when the entity has that attribute (null: parked without a
 * drive-in), else last_changed.
 */
export function arrivalKey(st: HassState): string | null {
  const a = st.attributes || {};
  if ('arrived_at' in a) return a['arrived_at'] === null || a['arrived_at'] === undefined ? null : String(a['arrived_at']);
  return st.last_changed ? String(st.last_changed) : null;
}

/** What to do with the car: drive in for an arrival this browser has not seen, which it then has. */
export function carMove(home: boolean, st: HassState | undefined, entity: string): CarMove {
  if (!home || !st) return 'away';
  const key = arrivalKey(st);
  if (key === null) return 'parked';
  // also on a later push: an outage seen as away must not replay an arrival this browser saw
  if (readSeen(entity) === key) return 'parked';
  writeSeen(entity, key);
  return 'arrive';
}

/** The state the engine starts the car in, before the first push drives an arrival in: parked when home, else away. */
export function startCar(car: Car | undefined, hass: Hass | undefined): 'away' | 'parked' {
  return car?.entity && carHome(hass?.states[car.entity]) ? 'parked' : 'away';
}
