// A bare card (config.bare, the house page of ADR-023) has no buttons, sheets or credit of its own: the page round it
// says where the camera stands and what covers the view, and this file tells the engine what changed.
import type { FlightGoal, Inset } from '@khelias/house3d/runtime';

export interface Stage {
  /** Where the camera stands; a new `turn` flies there, also back from where a finger took it. */
  place: 'home' | FlightGoal;
  turn: number;
  /** The page's front, whose picture is kept and shown while the house loads. */
  home: boolean;
  /** What covers the view's edges, CSS pixels. */
  inset: Inset;
  mode: 'roof' | 'open';
  /** The room looked into, over the place. */
  room: string | null;
  /** The devices' markers. */
  markers: boolean;
  /** The devices without a marker here: the page says their value already, or they belong to another place. */
  unmarked?: readonly string[] | undefined;
  /** The last movement on the floor, model metres. */
  trail: readonly (readonly [number, number, number])[] | null;
  /** Something covers the whole view: a picture stands in and the house stops drawing. */
  covered: boolean;
}

/** What of the engine a stage needs. */
export interface Staged {
  setLayer(id: 'markers', on: boolean): void;
  setMode(mode: 'roof' | 'open'): void;
  setInset(inset: Inset): void;
  flyTo(to: 'home' | FlightGoal, options?: { inset?: Inset; instant?: boolean }): void;
  focusRoom(id: string | null): void;
  setTrail(points: Stage['trail']): void;
  setPicture(url: string | null): Promise<boolean>;
  snapshot(width: number): string | null;
}

// a sheet blurs what is under it, so the picture that stands in can be small
const COVERED_W = 480;
const sameInset = (a: Inset, b: Inset): boolean => (['top', 'right', 'bottom', 'left'] as const).every((k) => (a[k] ?? 0) === (b[k] ?? 0));

/** Takes the view from one stage to the next; from none (a view just mounted) at once, without a flight. */
export function applyStage(view: Staged, next: Stage, was: Stage | null): void {
  if (!was || was.markers !== next.markers) view.setLayer('markers', next.markers);
  if (!was || was.mode !== next.mode) view.setMode(next.mode);
  if (!was || was.trail !== next.trail) view.setTrail(next.trail);
  const moved = !was || was.turn !== next.turn, shifted = !was || !sameInset(was.inset, next.inset);
  if (moved || (was.room && !next.room)) view.flyTo(next.place, { inset: next.inset, instant: !was });
  else if (shifted) view.setInset(next.inset);
  if (next.room && (moved || shifted || was.room !== next.room)) view.focusRoom(next.room);
  if (next.covered !== (was?.covered ?? false)) {
    const url = next.covered ? view.snapshot(COVERED_W) : null;
    if (url || !next.covered) void view.setPicture(url);
  }
}
