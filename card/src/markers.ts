// Devices and their entity states as the engine's markers and room chips, and the cameras' order.
import { formatsFor, num, textFor } from './text.js';
import type { Chip, ChipPart, Device, HassState, Marker, Room } from './types.js';

// A camera's still: the state's entity_picture (camera_proxy with its rotating token, so read from
// the current state at each load) with a time parameter so no cache answers; null without a
// picture. The twin of cards/parts/media.js cameraUrl, which this card, deployed apart from the
// cards, cannot import.
export function cameraStillUrl(st: HassState | undefined, t: number): string | null {
  const pic = st?.attributes?.['entity_picture'];
  return typeof pic === 'string' && pic ? `${pic}${pic.includes('?') ? '&' : '?'}t=${t}` : null;
}

// an outdoor camera's marker is drawn this far ahead along its look, on its view fan, so two
// cameras on one corner looking apart are two markers; the fan itself starts at the camera
const CAM_AHEAD = 3;
function camAt(d: Device): [number, number, number] | undefined {
  if (!d.pos) return undefined;
  const n = d.look ? Math.hypot(d.look[0], d.look[1]) : 0;
  return n && d.look ? [d.pos[0] + (d.look[0] / n) * CAM_AHEAD, d.pos[1], d.pos[2] + (d.look[1] / n) * CAM_AHEAD] : d.pos;
}

/** [x, z], the middle of the house rooms (every room but a paved one). */
export function houseCentre(rooms: readonly Partial<Room>[] | undefined): [number, number] | null {
  const rects = (rooms || []).filter((r) => r.floor !== 'paving').flatMap((r) => r.rects || []);
  if (!rects.length) return null;
  const xs = rects.flatMap(([x0, , x1]) => [x0, x1]), zs = rects.flatMap(([, z0, , z1]) => [z0, z1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}

/**
 * The camera entities the panel's arrows walk, id first: round the house as seen from above, the
 * next one to the right of a viewer looking out through the camera (clockwise), the last one to its
 * left, by each marker's place round centre ([x, z], else the cameras' own middle); cameras without
 * a place last in config order. [] when id is not a camera device.
 */
export function cameraRing(all: readonly Pick<Device, 'entity' | 'pos' | 'look'>[], id: string, centre: [number, number] | null = null): string[] {
  const cams = all.filter((d) => d.entity.startsWith('camera.')) as Device[];
  if (!cams.some((d) => d.entity === id)) return [];
  const placed = cams.filter((d) => d.pos), rest = cams.filter((d) => !d.pos);
  const mean = (k: 0 | 2): number => placed.reduce((a, d) => a + camAt(d)![k], 0) / placed.length;
  const mid: [number, number] = centre || (placed.length ? [mean(0), mean(2)] : [0, 0]);
  const angle = (d: Device): number => Math.atan2(camAt(d)![2] - mid[1], camAt(d)![0] - mid[0]);
  const order = [...placed.sort((a, b) => angle(a) - angle(b)), ...rest].map((d) => d.entity);
  const i = order.indexOf(id);
  return [...order.slice(i), ...order.slice(0, i)];
}

// A room glows after dark while its motion sensor is on and for GLOW_MINUTES after it went off.
const GLOW_MINUTES = 15, MOTION_GLOW = 0.8;

/**
 * The glow a motion sensor's state gives its room: MOTION_GLOW while on or off since less than
 * GLOW_MINUTES before now (the wall clock, never the time slider), else 0.
 */
export function motionGlow(st: HassState | undefined, now: Date): number {
  if (st?.state === 'on') return MOTION_GLOW;
  if (st?.state !== 'off') return 0;
  const age = now.getTime() - new Date(st.last_changed as string).getTime();
  return age < GLOW_MINUTES * 60000 ? MOTION_GLOW : 0;
}

/**
 * One device and its entity state as a generic engine marker; a motion marker carries glow while
 * motionGlow() at now gives one. lang picks the decimal mark of a temperature. A camera in none of
 * the model's rooms (rooms, their ids) is outdoors, as the engine's overlay reads it.
 */
export function toMarker(d: Device, st: HassState | undefined, now: Date = new Date(), lang: string = 'et', rooms: ReadonlySet<string> = new Set()): Marker {
  const { nf1 } = formatsFor(lang);
  const m: Marker = { id: d.entity, pos: d.pos, icon: d.type, room: d.room, label: d.name, state: 'idle' };
  if (d.look) m.look = d.look;
  if (d.type === 'camera' && d.look && d.pos && !rooms.has(d.room as string)) m.at = camAt(d)!;
  if (d.role) m.role = d.role;
  if (d.fixture) m.fixture = d.fixture;
  if (!st || st.state === 'unavailable') { m.state = 'off'; return m; }
  const s = st.state, domain = d.entity.split('.')[0];
  if (domain === 'alarm_control_panel') {
    m.state = s === 'triggered' ? 'alert' : s === 'disarmed' || s === 'unknown' ? 'idle' : 'on';
    m.warm = false;
    m.pulse = s === 'triggered';
  } else if (d.type === 'door' || d.type === 'smoke') {
    if (s === 'on') { m.state = 'alert'; m.pulse = true; }
  } else if (d.type === 'motion') {
    if (s === 'on') { m.state = 'on'; m.pulse = true; }
    const glow = motionGlow(st, now);
    if (glow > 0) m.glow = glow;
  } else if (domain === 'light') {
    if (s === 'on') {
      m.state = 'on';
      const b = num(st.attributes?.['brightness']);
      m.level = b === null ? 1 : b / 255;
    }
  } else if (domain === 'sensor') {
    const v = num(s);
    if (v !== null) m.value = `${nf1.format(v)}°`;
  } else if (domain === 'water_heater' || domain === 'climate') {
    const v = num(st.attributes?.['current_temperature']);
    if (v !== null) m.value = `${nf1.format(v)}°`;
    // a heating unit at work is on, but it is no lamp: the room's floor stays as it is
    if (domain === 'climate' && s !== 'off' && s !== 'unknown') { m.state = 'on'; m.warm = false; }
  } else if (domain === 'switch' || domain === 'fan' || domain === 'input_boolean') {
    if (s === 'on') { m.state = 'on'; m.warm = false; }
  }
  // cover (the pergola reports no position), select and camera stay idle
  return m;
}

/** Whether the live scene shows this marker in a way a still picture would hide: an open door's glow, the pergola light on. */
export function showsLive(m: Pick<Marker, 'icon' | 'state' | 'pos' | 'role'>): boolean {
  return (m.icon === 'door' && m.state === 'alert' && !!m.pos) || (m.role === 'pergola-light' && m.state === 'on');
}

type Counted = Pick<Marker, 'id' | 'icon' | 'room' | 'state'> & { value?: string };

/**
 * The engine's setRoomChips list from toMarker's results: for every house room (not a paved one,
 * the carport) what is going on there now, each with its icon and a count past one: motion, lights
 * on, open doors, smoke alarms going off, the alarm armed or triggered; and its temperature (a
 * sensor's, else a climate unit's). Alert parts come first, then 'on' ones, then the rest, so the
 * compact chip (its first part) is the most urgent. A room with none of these shows its name alone.
 * The chip is 'alert' with a door open, smoke or the alarm triggered, 'on' with motion or a light.
 * ids are the markers counted in a part, which the engine then draws in the chip.
 */
export function roomChips(markers: readonly Counted[], rooms: readonly Pick<Room, 'id' | 'floor'>[], lang: string = 'et'): Chip[] {
  const t = textFor(lang);
  const domain = (m: Counted) => m.id.split('.')[0];
  const RANK: Record<string, number> = { alert: 0, on: 1 };
  return rooms.filter((r) => r.floor !== 'paving').map((r) => {
    const ms = markers.filter((m) => m.room === r.id), parts: ChipPart[] = [], ids: string[] = [];
    const count = (list: Counted[], one: ChipPart, many: (n: number) => string) => {
      if (!list.length) return;
      ids.push(...list.map((m) => m.id));
      parts.push({ ...one, text: list.length > 1 ? String(list.length) : undefined, label: list.length > 1 ? many(list.length) : one.label });
    };
    const temp = ms.find((m) => domain(m) === 'sensor' && m.value) || ms.find((m) => domain(m) === 'climate' && m.value);
    if (temp) parts.push({ icon: 'climate', text: temp.value, label: t.temperature(temp.value as string) });
    count(ms.filter((m) => m.icon === 'motion' && m.state === 'on'), { icon: 'motion', state: 'on', label: t.motion }, t.motions);
    count(ms.filter((m) => domain(m) === 'light' && m.state === 'on'), { icon: 'light', state: 'on', label: t.light }, t.lights);
    count(ms.filter((m) => m.icon === 'door' && m.state === 'alert'), { icon: 'door', state: 'alert', label: t.door }, t.doors);
    count(ms.filter((m) => m.icon === 'smoke' && m.state === 'alert'), { icon: 'smoke', state: 'alert', label: t.smoke }, t.smokes);
    const alarm = ms.filter((m) => domain(m) === 'alarm_control_panel' && (m.state === 'on' || m.state === 'alert'));
    if (alarm.length) {
      ids.push(...alarm.map((m) => m.id));
      parts.push(alarm.some((m) => m.state === 'alert') ? { icon: 'alarm', state: 'alert', label: t.alarm } : { icon: 'alarm', label: t.armed });
    }
    parts.sort((p, q) => (RANK[p.state ?? ''] ?? 2) - (RANK[q.state ?? ''] ?? 2));
    const state = parts.some((q) => q.state === 'alert') ? 'alert' : parts.some((q) => q.state === 'on') ? 'on' : 'idle';
    return { room: r.id, parts, state, ids };
  });
}
