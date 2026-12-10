// The card's strings: Estonian, or English with `language: en` in the card config, which only the
// public demo sets (ADR-003), so the house's own card stays Estonian whatever HA's profile says.
export const TEXT = {
  et: {
    locale: 'et-EE',
    layers: { markers: 'Seadmed', fans: 'Kaamerate vaated', trees: 'Puud', car: 'Auto', surroundings: 'Ümbrus', future: 'Tulevik', winter: 'Talv' },
    view: 'Vaade',
    roof: 'Katusega',
    open: 'Katuseta',
    resetView: 'Lähtesta vaade',
    fullView: 'Ava 3D-vaade',
    layersTitle: 'Kihid',
    loadFailed: '3D-vaate laadimine ebaõnnestus.',
    retry: 'Proovi uuesti',
    noWebGL: 'See seade ei toeta WebGL-i, mistõttu 3D-vaadet ei saa näidata.',
    time: 'Kellaaeg',
    date: 'Kuupäev',
    now: 'Praegu',
    credit: 'Ümbrus: Maa- ja Ruumiamet, ETAK',
    source: 'Andmete allikas',
    missing: 'puudub',
    onPlan: (no: string | number, area: string) => `Plaanil ${no} · ${area} m²`,
    close: 'Sulge',
    noDevices: 'Selles ruumis seadmeid pole.',
    style: 'Stiil',
    simple: 'Lihtne',
    real: 'Päris',
    photo: 'Foto',
    noLayers: 'Lülitatavaid kihte pole.',
    plan: 'Plaan',
    planAsOf: (date: string) => `Plaan · hinnang ${date}`,
    at: (day: string, hhmm: string) => `${day} kell ${hhmm}`,
    pvUpTo: (when: string, kw: string) => `${when} selge taevaga kuni ${kw} kW`,
    pvSunset: (when: string) => `${when} on päike loojunud`,
    noFacts: 'Numbreid pole veel lisatud.',
    temperature: (v: string) => `temperatuur ${v}`,
    motion: 'liikumine',
    motions: (n: number) => `liikumine, ${n} andurit`,
    light: 'valgus põleb',
    lights: (n: number) => `${n} valgustit põleb`,
    door: 'uks on lahti',
    doors: (n: number) => `${n} ust on lahti`,
    smoke: 'suitsuandur annab häiret',
    smokes: (n: number) => `${n} suitsuandurit annab häiret`,
    alarm: 'häire',
    armed: 'valve on peal',
    prevCamera: 'Eelmine kaamera',
    nextCamera: 'Järgmine kaamera',
    fullScreen: 'Täisekraan',
    noStill: 'Pilti pole',
    stillAt: (hhmm: string) => `Pilt kell ${hhmm}`,
  },
  en: {
    locale: 'en-GB',
    layers: { markers: 'Devices', fans: 'Camera views', trees: 'Trees', car: 'Car', surroundings: 'Surroundings', future: 'Future', winter: 'Winter' },
    view: 'View',
    roof: 'Roof on',
    open: 'Roof off',
    resetView: 'Reset view',
    fullView: 'Open the 3D view',
    layersTitle: 'Layers',
    loadFailed: 'Loading the 3D view failed.',
    retry: 'Try again',
    noWebGL: 'This device does not support WebGL, so the 3D view cannot be shown.',
    time: 'Time',
    date: 'Date',
    now: 'Now',
    credit: 'Surroundings: Estonian Land and Spatial Development Board, ETAK',
    source: 'Data source',
    missing: 'missing',
    onPlan: (no: string | number, area: string) => `Room ${no} on the plan · ${area} m²`,
    close: 'Close',
    noDevices: 'No devices in this room.',
    style: 'Style',
    simple: 'Simple',
    real: 'Real',
    photo: 'Photo',
    noLayers: 'No layers to switch.',
    plan: 'Plan',
    planAsOf: (date: string) => `Plan · estimate of ${date}`,
    at: (day: string, hhmm: string) => `${day} at ${hhmm}`,
    pvUpTo: (when: string, kw: string) => `${when} up to ${kw} kW under a clear sky`,
    pvSunset: (when: string) => `${when} the sun has set`,
    noFacts: 'No figures added yet.',
    temperature: (v: string) => `temperature ${v}`,
    motion: 'motion',
    motions: (n: number) => `motion, ${n} sensors`,
    light: 'light on',
    lights: (n: number) => `${n} lights on`,
    door: 'door open',
    doors: (n: number) => `${n} doors open`,
    smoke: 'smoke alarm going off',
    smokes: (n: number) => `${n} smoke alarms going off`,
    alarm: 'alarm',
    armed: 'armed',
    prevCamera: 'Previous camera',
    nextCamera: 'Next camera',
    fullScreen: 'Full screen',
    noStill: 'No picture',
    stillAt: (hhmm: string) => `Picture at ${hhmm}`,
  },
};

export type Lang = keyof typeof TEXT;
export type Text = (typeof TEXT)['et'];

export const langOf = (lang: unknown): Lang => (lang === 'en' ? 'en' : 'et');
export const textFor = (lang: unknown): Text => TEXT[langOf(lang)];

const formats = (locale: string) => ({
  nf1: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  dayFmt: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }),
  dateFmt: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
});
const FORMATS: Record<Lang, ReturnType<typeof formats>> = { et: formats(TEXT.et.locale), en: formats(TEXT.en.locale) };
export const formatsFor = (lang: unknown) => FORMATS[langOf(lang)];

export const pad = (n: number): string => String(n).padStart(2, '0');

// hh:mm of date in HA's time zone, else the browser's; one formatter per language and zone
const CLOCKS = new Map<string, Intl.DateTimeFormat>();
export function clockIn(date: Date, lang: unknown, tz?: string): string {
  const key = `${langOf(lang)} ${tz || ''}`;
  let fmt = CLOCKS.get(key);
  if (!fmt) {
    const opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, locale = textFor(lang).locale;
    try { fmt = new Intl.DateTimeFormat(locale, { ...opts, ...(tz && { timeZone: tz }) }); } catch { fmt = new Intl.DateTimeFormat(locale, opts); }
    CLOCKS.set(key, fmt);
  }
  return fmt.format(date);
}

export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
export const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));
