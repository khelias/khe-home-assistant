// The four seasons of the house in baked light (ADR-022): each may have a set of its own, and one more for each
// pick of Tulevik and the neighbours. The engine knows two, and
// winter's months are its own seasonOn's.

/** Winter runs from November to March, spring to May, summer to August. */
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type SeasonName = (typeof SEASONS)[number];

/** The layers a set may hold besides the house, in the order a look names them. */
export const HELD = ['future', 'surroundings'] as const;
type With = '' | '+future' | '+surroundings' | '+future+surroundings';
/** What a baked set shows: a season, and the layers it holds. */
export type Look = `${SeasonName}${With}`;
export const LOOKS: readonly Look[] = (['', '+future', '+surroundings', '+future+surroundings'] as const).flatMap((w) => SEASONS.map((s): Look => `${s}${w}`));
export const lookOf = (season: SeasonName, layers: Record<string, boolean>): Look => [season, ...HELD.filter((id) => layers[id])].join('+') as Look;

export function seasonName(at: Date): SeasonName {
  const m = at.getMonth();
  return m >= 10 || m <= 2 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}

/** The season a day is in, told from the same one of another year; winter's as the engine's seasonWindow says it, which stored switches hold. */
export function seasonWindow(at: Date): string {
  const name = seasonName(at), y = at.getFullYear();
  return name === 'winter' ? `${at.getMonth() >= 10 ? y : y - 1}-11` : `${name}-${y}`;
}
