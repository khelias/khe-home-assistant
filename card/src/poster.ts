// A picture of the view, per hero, full view or page, shown at once on the next load until the
// first live frame covers it; a first visit shows the loading house instead. It is taken when a fresh
// mount (home view, live time, no scene) first settles, in Foto once its textures are in,
// since a next load starts from just that; a picture taken on leaving would show the last orbit and
// time, and jump. Only a failed write keeps it in memory, since it is an image; that newer copy then
// wins over the stored one.
import { memory } from './storage.js';

export const POSTER_W = 640;

export const posterKey = (view: 'hero' | 'full' | 'bare'): string => `house3d-poster:${view}`;
// one per style was kept while the card had a style picker
const OLD_KEYS = ['simple', 'real', 'photo'];

export function readPoster(key: string): string | null {
  if (memory.has(key)) return memory.get(key) as string;
  try {
    const v = localStorage.getItem(key);
    if (v && v.startsWith('data:image/')) return v;
  } catch { /* none */ }
  return null;
}
export function writePoster(key: string, url: string): void {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(`${key}:${k}`);
    localStorage.setItem(key, url);
  } catch { memory.set(key, url); }
}

/**
 * A JPEG data URL of the picture at url (a snapshot's PNG or a still) at most maxWidth wide, or
 * null: a PNG of a lit scene is several times the size, and storage has a quota.
 */
export function toJpeg(url: string, maxWidth: number): Promise<string | null> {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => {
    const k = Math.min(1, maxWidth / img.naturalWidth), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  }).catch(() => null);
}
