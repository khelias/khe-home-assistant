// The four seasons of the house in baked light (ADR-022): each may have a set of its own. The engine knows two, and
// winter's months are its own seasonOn's.

/** Winter runs from November to March, spring to May, summer to August. */
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'] as const;
export type SeasonName = (typeof SEASONS)[number];

export function seasonName(at: Date): SeasonName {
  const m = at.getMonth();
  return m >= 10 || m <= 2 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}

/** The season a day is in, told from the same one of another year; winter's as the engine's seasonWindow says it, which stored switches hold. */
export function seasonWindow(at: Date): string {
  const name = seasonName(at), y = at.getFullYear();
  return name === 'winter' ? `${at.getMonth() >= 10 ? y : y - 1}-11` : `${name}-${y}`;
}
