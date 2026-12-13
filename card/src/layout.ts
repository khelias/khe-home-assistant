// The card's size on a dashboard: a hero's height and rows, how a stretching hero fills its row,
// and the corner where an overlay card sits.
import type { CardConfig } from './types.js';

/**
 * A card with `height` (px) is a dashboard's hero at that height; HA's sections grid gives a row
 * 56 px plus an 8 px gap, so it asks for enough rows. Without one it keeps the 480 px default and
 * its 8 rows. A panel view fills the screen either way.
 */
export function heroSize(config: { height?: unknown } | undefined): { height: number | null; rows: number } {
  const h = Number(config?.height);
  if (!Number.isFinite(h) || h <= 0) return { height: null, rows: 8 };
  return { height: Math.round(h), rows: Math.ceil((Math.round(h) + 8) / 64) };
}

export const viewHeight = (): number => (window.visualViewport ? window.visualViewport.height : window.innerHeight);

/**
 * The height of a hero with `stretch` (true or 'beside') before it measures its row: the box its
 * rows gave it, so a phone's sections stay where they were with the grid's rows at auto; else null.
 */
export function stretchBox(config: Partial<Pick<CardConfig, 'height' | 'stretch'>> | undefined): number | null {
  const hero = heroSize(config);
  return config?.stretch && hero.height ? hero.rows * 64 - 8 : null;
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The bottoms of the sections a hero's section stretches to (rects in page coordinates, `own` its
 * section's). `true`: those starting on its row (ADR-010). 'beside': those right of it from its top
 * down, as Elekter, Juhtimine and Kliima beside a hero two columns wide and three rows high
 * (ADR-018). Not only those within its rows: a section measures to its content, not to the rows it
 * spans, so the hero's rows cannot be read from its rect, and Kliima starts below it until it has
 * grown. A hidden section measures 0 high and is left out.
 */
export function besideBottoms(own: Box, rects: readonly Box[], mode: boolean | 'beside'): number[] {
  return rects.filter((r) => r.bottom > r.top && (mode === 'beside'
    ? r.left >= own.right - 2 && r.top >= own.top - 2
    : Math.abs(r.top - own.top) <= 2)).map((r) => r.bottom);
}

/**
 * In HA's sections view a hero with `stretch` grows until its section ends where the lowest section
 * `beside` it ends (page coordinates), never past `bottom` and never under `min`; `rest` is what its
 * section holds besides it. With nothing beside it, one column, it stays `min`. Floored: a section
 * half a pixel taller than the rows it spans grows them, and the sections beside it with them, so it
 * would creep.
 */
export function stretchHeight({ min, top, rest, beside, bottom }: { min: number; top: number; rest: number; beside: readonly number[]; bottom: number }): number {
  if (!beside.length) return min;
  return Math.max(min, Math.floor(Math.min(bottom, Math.max(...beside)) - top - rest));
}

const HOUSE = '<polygon points="21,68 21,43 50,19 79,43 79,68"></polygon><rect x="12" y="71" width="76" height="9" rx="1"></rect>';
const HOUSE_SVG = (cls: string): string => `<svg class="${cls}" viewBox="10 20 80 62">${HOUSE}</svg>`;
/** The house that fills from the bottom up as the engine starts (`onProgress` sets `--done`): small in the bottom left corner over a poster, else centred on the dark ground. */
export function loadHouse(small: boolean): string {
  return `<div class="loadhouse${small ? ' small' : ''}" aria-hidden="true">${HOUSE_SVG('empty')}${HOUSE_SVG('full')}</div>`;
}

/**
 * The top left corner: the credit as it is, or with an `overlay` card the overlay's box over it,
 * the credit flowing under the box however tall it grows.
 */
export function cornerMarkup(credit: string, overlay: unknown): string {
  return overlay ? `<div class="corner"><div class="overlay"></div>${credit}</div>` : credit;
}
