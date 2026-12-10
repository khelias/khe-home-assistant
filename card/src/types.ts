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

export interface Pictures {
  dir?: unknown;
  size?: unknown;
  camera?: unknown;
  files?: unknown;
}

export interface CardConfig {
  model: CardModel;
  language?: string;
  height?: number;
  stretch?: boolean | 'beside';
  style?: string;
  home_margin?: number;
  full_view?: string;
  lights?: string;
  tufts?: unknown;
  weather?: string;
  overlay?: { type?: unknown };
  views?: Record<string, string>;
  stills?: Record<string, string>;
  pictures?: Pictures;
}

export type Style = 'simple' | 'real' | 'photo';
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
