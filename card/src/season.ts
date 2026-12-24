// The four seasons of the house in baked light (ADR-022): each may have a set of its own, and one more for each
// pick of Tulevik and the neighbours. The engine knows two, and
// winter's months are its own seasonOn's.

/** Winter runs from November to March, spring to May, summer to August; today, winter is when snow lies. */
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type SeasonName = (typeof SEASONS)[number];

/** The layers a set may hold besides the house, in the order a look names them. */
export const HELD = ['future', 'surroundings'] as const;
type With = '' | '+future' | '+surroundings' | '+future+surroundings';
/** What a baked set shows: a season, and the layers it holds. */
export type Look = `${SeasonName}${With}`;
export const LOOKS: readonly Look[] = (['', '+future', '+surroundings', '+future+surroundings'] as const).flatMap((w) => SEASONS.map((s): Look => `${s}${w}`));
export const lookOf = (season: SeasonName, layers: Record<string, boolean>): Look => [season, ...HELD.filter((id) => layers[id])].join('+') as Look;

/** The season of a day, by its month where nobody knows whether snow lies (snow is null: another day, or no word of it). */
export function seasonName(at: Date, snow: boolean | null = null): SeasonName {
  const m = at.getMonth(), cold = m >= 10 || m <= 2;
  if (snow) return 'winter';
  // the months of winter without its snow look like the end of autumn
  if (snow === false && cold) return 'autumn';
  return cold ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}

/** The season a day is in, told from the same one of another year; winter's as the engine's seasonWindow says it, which stored switches hold. */
export function seasonWindow(at: Date, snow: boolean | null = null): string {
  const name = seasonName(at, snow), y = at.getFullYear(), m = at.getMonth();
  // the year the winter began: October's first snow belongs to the one ahead
  const from = m >= 6 ? y : y - 1;
  // winter without its snow is not September's autumn, and runs over the new year
  if (snow === false && (m >= 10 || m <= 2)) return `bare-${from}`;
  return name === 'winter' ? `${from}-11` : `${name}-${y}`;
}
