// What the card reads of the model, its config and Home Assistant. The model arrives in the card
// config, written by scripts/ha-dashboard.py from `house3d model --card`.

export interface HassState {
  state: string;
  attributes?: Record<string, unknown>;
  last_changed?: string;
}

export interface Hass {
  states: Record<string, HassState | undefined>;
  config?: { latitude?: number; longitude?: number; time_zone?: string };
  callWS(msg: Record<string, unknown>): Promise<unknown>;
  formatEntityState?(st: HassState): string;
}

export interface Device {
  entity: string;
  type: string;
  name?: string;
  room?: string;
  pos?: [number, number, number];
  look?: [number, number];
  role?: string;
  fixture?: string;
}

export interface Room {
  id: string;
  no?: string | number;
  name?: string;
  floor?: string;
  rects: [number, number, number, number][];
}

export interface Car {
  entity?: string;
  profile?: unknown;
  path?: unknown;
}

export interface FutureItem {
  id: string;
  name: string;
  kind?: string;
  roof?: string;
  kwp?: number;
  pos?: [number, number];
  as_of?: string;
  facts?: string[];
}

export interface CardModel {
  walls: unknown[];
  rooms?: Room[];
  devices?: Device[];
  car?: Car;
  georef?: { x_axis_bearing_deg?: number };
  surroundings?: { source?: string };
  future?: { as_of?: string; items?: FutureItem[] };
  roofs?: Record<string, unknown>;
}

export interface BakedEntry { dir?: unknown; url?: unknown; model?: unknown }
export interface CardConfig {
  model: CardModel;
  language?: string;
  height?: number;
  stretch?: boolean | 'beside';
  home_margin?: number;
  full_view?: string;
  /** A page's card: no buttons, sheets or credit, moved by the page through `stage` (ADR-023). */
  bare?: boolean;
  lights?: string;
  tufts?: unknown;
  weather?: string;
  /** A binary sensor that is on while snow lies: today is winter then, and not without it (ADR-022). Without one the month says. */
  snow?: string;
  overlay?: { type?: unknown };
  views?: Record<string, string>;
  stills?: Record<string, string>;
  /** Winter's baked set, the others' in `seasons`, and in `with` those that hold a layer too, by look (baked.ts). */
  baked?: BakedEntry & { seasons?: Partial<Record<string, BakedEntry>>; with?: Partial<Record<string, BakedEntry>> };
}

/** What the card shows: the house in baked light, or Foto where there is no set for it (ADR-022). */
export type Style = 'photo' | 'baked';
export type MarkerState = 'idle' | 'on' | 'alert' | 'off';

export interface Marker {
  id: string;
  pos: [number, number, number] | undefined;
  at?: [number, number, number];
  icon: string;
  room: string | undefined;
  label: string | undefined;
  state: MarkerState;
  stateText?: string;
  value?: string;
  look?: [number, number];
  role?: string;
  fixture?: string;
  level?: number;
  glow?: number;
  pulse?: boolean;
  warm?: boolean;
}

export interface ChipPart {
  icon: string;
  text?: string | undefined;
  label: string;
  state?: MarkerState;
}

export interface Chip {
  room: string;
  parts: ChipPart[];
  state: MarkerState;
  ids: string[];
}
