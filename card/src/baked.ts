// The house drawn from light baked ahead in Blender (ADR-022): a set of files made from the card's own
// model (khe-house3d scripts/house3d-bake-light.sh), in HA's media folder, which answers a signed-in
// user only, and only for an image's name: every file ends in .png whatever it holds
// (scripts/house3d-media.py). config.baked, written by ha-dashboard.py while the set matches the
// model, names winter's folder and the model's hash, its `seasons` the other seasons' sets, and its `with`
// the sets that hold Tulevik, the neighbours or both besides, by their looks. A made-up
// house's sets may lie in the open instead: the demo's config.baked gives their files' addresses
// (scripts/house3d-build.py).
import { LOOKS, type Look } from './season.js';
import type { BakedEntry, CardConfig, Hass } from './types.js';

export interface MediaSet {
  /** The set's folder under HA's media, one per set, so a new set never mixes with an old one. */
  dir: string;
  /** The card model's hash the set has to be made from. */
  model: string;
}
export interface OpenSet {
  /** Where a file of a set anyone may read is, its name in place of {file}. */
  url: string;
  model: string;
}
export type BakedSet = MediaSet | OpenSet;

export type BakedSets = Partial<Record<Look, BakedSet>>;

function setOf(entry: BakedEntry | undefined): BakedSet | null {
  const { dir, url, model } = entry ?? {};
  if (typeof model !== 'string' || !model) return null;
  if (typeof dir === 'string' && dir) return { dir, model };
  return typeof url === 'string' && url.includes('{file}') ? { url, model } : null;
}
/** config.baked by look, without what is no set. */
export function bakedSets(c: Pick<CardConfig, 'baked'> | undefined): BakedSets {
  const { seasons, with: layered, ...winter } = c?.baked ?? {}, out: BakedSets = {};
  const plain: Partial<Record<string, BakedEntry>> = { ...seasons, winter };
  for (const l of LOOKS) {
    const set = setOf(l.includes('+') ? layered?.[l] : plain[l]);
    if (set) out[l] = set;
  }
  return out;
}
export const sameSets = (a: BakedSets, b: BakedSets): boolean => JSON.stringify(a) === JSON.stringify(b);
/** The folders of the sets that lie in HA's media. */
export const mediaDirs = (sets: BakedSets): string[] => Object.values(sets).flatMap((s) => ('dir' in s ? [s.dir] : []));

export const mediaId = (dir: string, file: string): string => `media-source://media_source/local/${dir}/${file}.png`;

/** What keeps a set's files between visits: a signed address is new each time, so the browser's own cache never hits. */
export interface Store {
  get(key: string): Promise<Blob | null>;
  put(key: string, file: Blob): Promise<void>;
  /** Forgets one set. */
  drop(dir: string): Promise<void>;
}

const DB = 'house3d-baked', FILES = 'files';
// WebKit has left a database request without any answer; a store this slow counts as none
const STORE_MS = 2000;
// a request of a set has been left without an answer for good, which would hold the loading house up for good
const STALL_MS = 10_000, RESOLVE_MS = 30_000;
// a line that broke, as on a change of Wi-Fi network, is not back the same instant
const BROKEN_MS = 2000;
class Late extends Error {}
/** When anything of a set last came: a file waits its turn for one of the browser's few connections, so the set is late as a whole. */
interface Pulse { at: number }
/** p, or Late after ms in which neither it nor the pulse moved; time in the background, where a page is held still, does not count. */
const within = <T>(p: Promise<T>, ms: number, pulse?: Pulse): Promise<T> => new Promise((ok, no) => {
  let t: ReturnType<typeof setTimeout>;
  const wait = (left: number): void => {
    const due = Date.now() + left;
    t = setTimeout(() => {
      const now = Date.now(), quiet = pulse ? now - pulse.at : ms;
      if ((typeof document !== 'undefined' && document.hidden) || now - due > 1000) wait(ms);
      else if (quiet < ms) wait(ms - quiet);
      else no(new Late('no answer'));
    }, left);
  };
  wait(ms);
  p.then(ok, no).finally(() => clearTimeout(t));
});
/** A file's body, given up when nothing of the set has come for STALL_MS; a slow line takes the time it needs. */
async function download(url: string, pulse: Pulse): Promise<Blob> {
  const stop = new AbortController(), parts: BlobPart[] = [];
  try {
    const r = await within(fetch(url, { signal: stop.signal }), STALL_MS, pulse);
    if (!r.ok) throw new Error(`answered ${r.status}`);
    const body = r.body!.getReader();
    for (;;) {
      const { done: end, value } = await within(body.read(), STALL_MS, pulse);
      pulse.at = Date.now();
      if (end) return new Blob(parts);
      parts.push(value);
    }
  } catch (e) {
    stop.abort();
    throw e;
  }
}
const done = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('storage')); });

/** The files in IndexedDB, which plain http has too (Cache Storage does not); files of sets other than `dirs` are dropped as it opens. */
async function open(dirs: readonly string[]): Promise<Store> {
  const asked = indexedDB.open(DB, 1);
  asked.onupgradeneeded = () => asked.result.createObjectStore(FILES);
  const db = await done(asked);
  const files = (mode: IDBTransactionMode): IDBObjectStore => db.transaction(FILES, mode).objectStore(FILES);
  for (const k of await done(files('readonly').getAllKeys())) if (!dirs.some((d) => String(k).startsWith(`${d}/`))) await done(files('readwrite').delete(k));
  return {
    get: async (key) => ((await done(files('readonly').get(key))) as Blob | undefined) ?? null,
    put: async (key, file) => { await done(files('readwrite').put(file, key)); },
    drop: async (dir) => { await done(files('readwrite').delete(IDBKeyRange.bound(`${dir}/`, `${dir}/\uffff`))); },
  };
}

const stores = new Map<string, Promise<Store | null>>();
/** The page's one store for the folders a config names, or null without any and in a browser that gives none. */
export function setStore(dirs: readonly string[]): Promise<Store | null> {
  if (!dirs.length) return Promise.resolve(null);
  const key = dirs.join(' ');
  let s = stores.get(key);
  if (!s) stores.set(key, (s = within(open(dirs), STORE_MS).catch(() => null)));
  return s;
}

/** Home Assistant did not give a file, which says nothing about the stored ones. */
export class NotGiven extends Error {
  /** No answer at all, rather than a no: worth asking again another time. */
  get late(): boolean { return this.cause instanceof Late; }
}

const KEPT_MS = 60_000;

/** The engine's `baked` option for either kind of set. */
export function bakedFiles(set: BakedSet, hass: () => Hass | undefined, store: Promise<Store | null>): (file: string) => Promise<string> {
  return 'url' in set ? openSource(set) : bakedSource(set, hass, store);
}

/** Whether the set is there and of its model, asked anew: throws when not. */
export async function askBaked(set: BakedSet, hass: () => Hass | undefined): Promise<void> {
  if (!('url' in set)) return void (await bakedSource(set, hass, Promise.resolve(null))('geo.json'));
  if (!(await within(fetch(await openSource(set)('geo.json')), RESOLVE_MS)).ok) throw new Error('geo.json: not there');
}

/**
 * An open set's files at their own addresses, which a page's content security policy lets through. Its build checked the
 * set against the model (scripts/house3d-build.py), so the engine alone reads them.
 */
const openSource = (set: OpenSet) => async (file: string): Promise<string> => set.url.replace('{file}', file);

/**
 * The engine's `baked` option for a set in HA: an address for each of the set's files, from the store or from HA. Throws on a set made from
 * another model than config.baked says, and on a file HA does not give; the card then shows Foto. A file asked for again
 * did not work the first time, so it comes from HA and replaces the stored one.
 */
export function bakedSource(set: MediaSet, hass: () => Hass | undefined, store: Promise<Store | null>): (file: string) => Promise<string> {
  const pulse: Pulse = { at: 0 };
  const once = async (file: string): Promise<Blob> => {
    const { url } = (await within(hass()!.callWS({ type: 'media_source/resolve_media', media_content_id: mediaId(set.dir, file) }), RESOLVE_MS)) as { url: string };
    return download(url, pulse);
  };
  const fetched = async (file: string): Promise<Blob> => {
    try {
      // no answer or a broken line (fetch and its body throw TypeError then) is asked again, an HTTP status is not
      return await once(file).catch(async (e: unknown) => {
        if (e instanceof TypeError) await new Promise((r) => setTimeout(r, BROKEN_MS));
        else if (!(e instanceof Late)) throw e;
        return once(file);
      });
    } catch (e) {
      throw new NotGiven(`${file}: ${(e as Error)?.message || String(e)}`, { cause: e });
    }
  };
  const asked = new Set<string>();
  return async (file) => {
    const key = `${set.dir}/${file}`, kept = await store, again = asked.has(file);
    asked.add(file);
    const had = again || !kept ? null : await within(kept.get(key), STORE_MS).catch(() => null);
    const blob = had ?? (await fetched(file));
    if (file === 'geo.json' && (JSON.parse(await blob.text()) as { model?: unknown }).model !== set.model) throw new Error('the baked set is of another model');
    // a full or refused storage only costs the next visit its speed
    if (!had) void kept?.put(key, blob).catch(() => undefined);
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), KEPT_MS);
    return url;
  };
}
