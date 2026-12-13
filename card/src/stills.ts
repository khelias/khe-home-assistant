// The tablet hero's pictures (ADR-019): a winter set made ahead from the card's model in Blender
// Cycles (khe-house3d scripts/house3d-stills.sh), in a media folder HA serves on signed URLs, images
// only. config.pictures, which ha-dashboard.py writes from the set's index.json once its model
// matches, holds the folder, the size and home camera the set was made at, and its files: clear
// frames on a grid of the sun's azimuth (atan2(z, x) in the model's axes) by altitude, overcast ones
// by altitude, each in the car's parked and away states, named <car>-<sky>[-<az>]-<alt>.jpg.
import type { Pictures } from './types.js';

export const AZ_STEP = 5, ALT_STEP = 2;
const D2R = Math.PI / 180;
const mod360 = (a: number) => ((a % 360) + 360) % 360;
const azGap = (a: number, b: number) => Math.abs(mod360(a - b + 180) - 180);
const within = (a: unknown, b: unknown, tol: number): boolean =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && Math.hypot(...a.map((v, i) => v - b[i])) <= tol;
const FRAME_NAME = /^([a-z]+)-(?:clear-(-?\d+(?:\.\d+)?)|overcast)-(-?\d+(?:\.\d+)?)\.jpg$/;

export interface Frame {
  car: string;
  sky: 'clear' | 'overcast';
  az?: number;
  alt: number;
  file: string;
}
export interface CameraShape {
  position: number[];
  target: number[];
  fov: number;
  aspect?: number;
}
export interface PictureSet {
  size: unknown;
  camera: unknown;
  frames: Frame[];
}

/** config.pictures as { size, camera, frames }, or null when it is not a set. */
export function pictureIndex(p: Pictures | null | undefined | unknown): PictureSet | null {
  const o = p as Pictures | null | undefined;
  if (!o || typeof o.dir !== 'string' || !o.dir || !Array.isArray(o.files)) return null;
  const frames = o.files.flatMap((file: unknown): Frame[] => {
    const m = typeof file === 'string' && FRAME_NAME.exec(file);
    if (!m) return [];
    const car = m[1]!, alt = Number(m[3]);
    return [m[2] === undefined ? { car, sky: 'overcast', alt, file: file as string } : { car, sky: 'clear', az: Number(m[2]), alt, file: file as string }];
  });
  return { size: o.size, camera: o.camera, frames };
}

export interface FrameQuery {
  sun: { dir: readonly number[] } | null | undefined;
  sky: string | null | undefined;
  car: string;
  size: [number, number];
  camera: CameraShape | null | undefined;
  winter: boolean;
  picked: boolean;
}

/**
 * The index's frame for now, or null for the live scene: outside winter, with the sun below the
 * horizon, with a picked time, at a size more than 1 % off the set's, with a home camera more than
 * 5 cm or 0.1 degree of fov off, or when the nearest frame is more than one cell from the sun's.
 * sun is the engine's ({ dir }), sky 'clear' or anything else for overcast (the season's winter
 * sky), car 'parked' or 'away' (driving has no frame), size [width, height] in CSS px, camera the
 * view's homeCamera().
 */
export function pickFrame(index: PictureSet | null, { sun, sky, car, size, camera, winter, picked }: FrameQuery): Frame | null {
  if (!index || !Array.isArray(index.frames) || !winter || picked || !sun || !Array.isArray(sun.dir)) return null;
  const [x, y, z] = sun.dir as [number, number, number];
  const alt = Math.atan2(y, Math.hypot(x, z)) / D2R, az = mod360(Math.atan2(z, x) / D2R);
  if (alt < 0) return null;
  const [w, h] = (Array.isArray(index.size) ? index.size : []) as number[];
  if (!Array.isArray(size) || !(Math.abs(size[0] - w!) <= w! * 0.01 && Math.abs(size[1] - h!) <= h! * 0.01)) return null;
  const cam = index.camera as CameraShape | undefined;
  if (!camera || !cam || !within(camera.position, cam.position, 0.05) || !within(camera.target, cam.target, 0.05) || !(Math.abs(camera.fov - cam.fov) <= 0.1)) return null;
  const clear = sky === 'clear';
  const cell = { az: mod360(Math.round(az / AZ_STEP) * AZ_STEP), alt: Math.round(alt / ALT_STEP) * ALT_STEP };
  let best: Frame | null = null, gap = Infinity;
  for (const f of index.frames) {
    if (f.car !== car || f.sky !== (clear ? 'clear' : 'overcast')) continue;
    const da = clear ? azGap(f.az!, cell.az) / AZ_STEP : 0, dl = Math.abs(f.alt - cell.alt) / ALT_STEP;
    if (da > 1 || dl > 1 || da * da + dl * dl >= gap) continue;
    gap = da * da + dl * dl;
    best = f;
  }
  return best;
}

export const mediaId = (dir: string, file: string): string => `media-source://media_source/${dir}/${file}`;

// The stored poster, with the loading house over it, stays until the view is ready, at most
// UNVEIL_CAP ms after the first frame: on the tablet hero with pictures until the picture shows,
// or at once when it fails; with no picture to show, or on any other card, in Foto until the look
// is in and the loop has settled after it, in the other styles at the first frame. A look that
// fails says nothing, so the cap ends its wait.
export const UNVEIL_CAP = 5000;
export type PictureState = 'none' | 'wait' | 'shown' | 'failed';
export function unveilDue({ first, photo, lookSettled, picture }: { first: boolean; photo: boolean; lookSettled: boolean; picture: PictureState }): boolean {
  if (!first) return false;
  if (picture === 'wait') return false;
  if (picture === 'shown' || picture === 'failed') return true;
  return !photo || lookSettled;
}

// the tablet hero goes back to its home view this long after the last touch, so its picture
// comes back on an always-on screen
export const HOME_AFTER = 120e3;
