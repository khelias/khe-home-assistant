// The engine loads once per page as its own file beside the card, with the card's ?v=, so a cached
// old card still finds a file; after a failure the next card render (Proovi uuesti) loads it again.
import { HOUSE3D_VERSION } from './version.js';

export type Engine = typeof import('./engine.js');

export interface Retry {
  tries?: number;
  delay?: number;
  wait?: (ms: number) => Promise<unknown>;
}

/**
 * The module load(url) gives, tried `tries` times `delay` ms apart. A failed module URL stays
 * failed in the browser's module map, so each try asks urlFor() for a new one; every failure is
 * logged with its URL.
 */
export async function importRetry<T>(load: (url: string) => Promise<T>, urlFor: (n: number) => string, { tries = 2, delay = 2000, wait = (ms: number) => new Promise((r) => setTimeout(r, ms)) }: Retry = {}): Promise<T> {
  let err: unknown;
  for (let n = 0; n < tries; n++) {
    if (n) await wait(delay);
    const url = urlFor(n);
    try {
      return await load(url);
    } catch (e) {
      err = e;
      console.error(`house3d: loading ${url} failed: ${(e as Error)?.message || e}`, e);
    }
  }
  throw err;
}

let engine: Promise<Engine> | null = null, loads = 0;
export const engineUrl = (n: number): string => `./house3d.js?v=${HOUSE3D_VERSION}${n ? `&r=${n}` : ''}`;
export function loadEngine(): Promise<Engine> {
  engine ??= importRetry<Engine>((url) => import(/* @vite-ignore */ url), () => engineUrl(loads++)).catch((e) => {
    engine = null;
    throw e;
  });
  return engine;
}
