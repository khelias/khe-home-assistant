// The house drawn from light baked ahead in Blender (ADR-022): a set of files made from the card's own
// model (khe-house3d scripts/house3d-bake-light.sh), in HA's media folder, which answers a signed-in
// user only, and only for an image's name: every file ends in .png whatever it holds
// (scripts/house3d-media.py). config.baked, written by ha-dashboard.py while the set matches the
// model, names its folder and the model's hash.
import type { CardConfig, Hass } from './types.js';

export interface BakedSet {
  /** The set's folder under HA's media, one per set, so a new set never mixes with an old one. */
  dir: string;
  /** The card model's hash the set has to be made from. */
  model: string;
}

/** config.baked, or null when it is not a set. */
export function bakedSet(c: Pick<CardConfig, 'baked'> | undefined): BakedSet | null {
  const b = c?.baked;
  return b && typeof b.dir === 'string' && b.dir && typeof b.model === 'string' && b.model ? { dir: b.dir, model: b.model } : null;
}

export const mediaId = (dir: string, file: string): string => `media-source://media_source/local/${dir}/${file}.png`;

/** What keeps a set's files between visits: a signed address is new each time, so the browser's own cache never hits. */
export interface Store {
  get(key: string): Promise<Blob | null>;
  put(key: string, file: Blob): Promise<void>;
  clear(): Promise<void>;
}

const DB = 'house3d-baked', FILES = 'files';
// WebKit has left a database request without any answer; a store this slow counts as none
const STORE_MS = 2000;
const soon = <T>(p: Promise<T>): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('the browser storage does not answer')), STORE_MS))]);
const done = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('storage')); });

/** The files in IndexedDB, which plain http has too (Cache Storage does not); other sets' files are dropped as it opens. */
async function open(dir: string): Promise<Store> {
  const asked = indexedDB.open(DB, 1);
  asked.onupgradeneeded = () => asked.result.createObjectStore(FILES);
  const db = await done(asked);
  const files = (mode: IDBTransactionMode): IDBObjectStore => db.transaction(FILES, mode).objectStore(FILES);
  for (const k of await done(files('readonly').getAllKeys())) if (!String(k).startsWith(`${dir}/`)) await done(files('readwrite').delete(k));
  return {
    get: async (key) => ((await done(files('readonly').get(key))) as Blob | undefined) ?? null,
    put: async (key, file) => { await done(files('readwrite').put(file, key)); },
    clear: async () => { await done(files('readwrite').clear()); },
  };
}

const stores = new Map<string, Promise<Store | null>>();
/** The page's one store for a set, or null in a browser that gives none. */
export function setStore(dir: string): Promise<Store | null> {
  let s = stores.get(dir);
  if (!s) stores.set(dir, (s = soon(open(dir)).catch(() => null)));
  return s;
}

/** Home Assistant did not give a file, which says nothing about the stored ones. */
export class NotGiven extends Error {}

const KEPT_MS = 60_000;

/**
 * The engine's `baked` option: an address for each of the set's files, from the store or from HA. Throws on a set made from
 * another model than config.baked says, and on a file HA does not give; the card then shows Foto. A file asked for again
 * did not work the first time, so it comes from HA and replaces the stored one.
 */
export function bakedSource(set: BakedSet, hass: () => Hass | undefined, store: Promise<Store | null>): (file: string) => Promise<string> {
  const fetched = async (file: string): Promise<Blob> => {
    try {
      const { url } = (await hass()!.callWS({ type: 'media_source/resolve_media', media_content_id: mediaId(set.dir, file) })) as { url: string };
      const r = await fetch(url);
      if (!r.ok) throw new Error(`answered ${r.status}`);
      return await r.blob();
    } catch (e) {
      throw new NotGiven(`${file}: ${(e as Error)?.message || String(e)}`, { cause: e });
    }
  };
  const asked = new Set<string>();
  return async (file) => {
    const key = `${set.dir}/${file}`, kept = await store, again = asked.has(file);
    asked.add(file);
    const had = again || !kept ? null : await soon(kept.get(key)).catch(() => null);
    const blob = had ?? (await fetched(file));
    if (file === 'geo.json' && (JSON.parse(await blob.text()) as { model?: unknown }).model !== set.model) throw new Error('the baked set is of another model');
    // a full or refused storage only costs the next visit its speed
    if (!had) void kept?.put(key, blob).catch(() => undefined);
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), KEPT_MS);
    return url;
  };
}
