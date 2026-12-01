# ADR-008: A3 page cards read the recorder's daily statistics themselves

- **Status:** Accepted (2026-11-12, amended 2026-12-01: decisions 1 and 2 by the month card's months, decision 3 narrowed to the sub-meters, and 2026-12-02: decision 3 has no card left); decisions 1 and 2 extended to any period and decision 3 replaced by [ADR-020](020-energia-one-period-and-one-unit.md); decision 1 extended to hourly lines by [ADR-011](011-a3-hourly-lines-and-a-written-setpoint.md) and to the month period of the days sheet by [ADR-013](013-days-cards-open-a-long-range-sheet.md); decision 2 extended to a stacked series' live today by [ADR-017](017-teler-cards-read-the-session-list-and-a-stacked-days-chart.md)
- **Related:** [ADR-002](002-own-dashboard-cards.md), [ADR-005](005-a3-glass-cards-history-sheet.md), [ADR-007](007-a3-in-the-overview.md)

## Context

ADR-005 decision 5 let only the history sheet read the recorder: opened by
a tap, over fixed 24 h, 7 and 30 day ranges. Energia in A3's look
(ADR-007 decision 3) shows daily bars on the page itself: 31 days of the
house's consumption and cost and 30 days of the price, with the day's
dearest hour. Kodu drew these with HA's statistics graph and an apexcharts
card, which do not take A3's look.

## Decision

1. **A3 page cards read `recorder/statistics_during_period` with
   `period: "day"` themselves.** The window starts at midnight in HA's time
   zone (`hass.config.time_zone`), counted in calendar days, not
   milliseconds, so a range across a clock change and a phone in another
   zone see HA's own days. A card loads when it first draws and again when
   the hour in HA's zone changes; cards asking the same thing in the same
   hour share one request. The generator names each statistic. The month
   card also reads `period: "month"`, for the two statistics its config
   names (`consumption` and `cost`): this month and the 13
   before it, from the 1st one month earlier, so it can tell a month that
   began before the window from one whose statistic starts in it. The
   period card, the split, the trend and the payback card ask for the rows
   of the period on the page by the hour, day or month; what reads a year
   by the hour reduces them before they are kept
   ([ADR-020](020-energia-one-period-and-one-unit.md)).
2. **A delayed counter has a cutoff.** Estfeed delivers hours late, so the
   cards read the counter by the hour for the last two days and treat the
   end of its last hour with data as the cutoff: days past it are drawn
   lighter and kept out of the averages and extremes, and the month's pace
   is measured to it. On the month card a month that ends past the cutoff
   is drawn lighter, like a statistic's partial first month, and neither is
   compared. The cost has its own cutoff there, since its prices can fail to
   load. Without a cutoff there is no pace and no comparison, and the newest
   month with a row counts as past it. The period card and the split
   read the same cutoffs; without one they go by the newest row.
3. **Last month per sub-meter comes from each sensor's own attribute** (no
   card reads it since ADR-020): the
   utility meters' `last_period`, and on Daikin's monthly boiler energy the
   attribute named by the previous month in English. On the first two days
   of a month last month's numbers are left out, since a sensor may still
   hold the month before. The house's own last month is the month card's
   statistics row, named by its own start, so it shows from the 1st.

## Alternatives considered

- **HA's statistics graph and apexcharts in glass:** card-mod on another
  card's shadow DOM, and still not A3's bars, colours or numbers (ADR-005).
- **Recorder reads only in the sheet:** Energia's page would show numbers
  without their days, and every look at a month would cost a tap.

## Consequences

- A frontend or recorder change to `statistics_during_period` can blank the
  Energia cards as well as the sheet; the HA bump check in
  `docs/operational-notes.md` covers both.
- A sub-meter that changes its attributes (a Daikin integration update)
  loses its last-month number, not its row.
