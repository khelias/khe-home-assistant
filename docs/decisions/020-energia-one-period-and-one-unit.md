# ADR-020: Energia, Soojuspump and Ventilatsioon share one period and one unit

- **Status:** Accepted (2026-12-01, amended 2026-12-02: the period and the unit carry Soojuspump and Ventilatsioon too)
- **Related:** extends [ADR-008](008-a3-page-cards-read-statistics.md) decisions 1 and 2 and replaces its decision 3; narrows [ADR-011](011-a3-hourly-lines-and-a-written-setpoint.md) decision 1 and [ADR-013](013-days-cards-open-a-long-range-sheet.md) decision 1 and [ADR-005](005-a3-glass-cards-history-sheet.md) decision 5; extends [ADR-012](012-the-demo-is-the-houses-overview.md) decision 3

## Context

Energia had a days card with 31 days in kWh or euros, a price card with 30
days, a split of this month in kWh, and on the month card a table. A tap on
any of them opened a sheet with ranges of its own, and the unit did not
follow. No particular past day, week or month could be opened, nothing
showed euros or the price by the hour, and only months were compared. The
operator, looking at it on the phone (2026-12-01), asked to see every
period in every unit, on the page.

ADR-013 rejected a period switch on the card itself, so that a second
control does not compete with Energia's unit switch. Here the two are one
control for the page.

Soojuspump and Ventilatsioon had 48-hour lines and 16-day cards with sheets
of their own. The operator (2026-12-02) chose one period on the page there
too, over a period inside each number's sheet, and everything measured on
the page follows it, not the electricity alone.

## Decision

1. **The period and the unit are page state.** `cards/parts/core.js` holds
   one store, `explore`, for the three views: day, week, month or year, the
   day it contains (null for the one that follows the clock) and euros, kWh
   or senti. The period card (`khe-period-card`) on Energia and the span card
   (`khe-span-card`) on the other two set it with their buttons and arrows,
   the month card with its rows, Täna and Eile. The period card, the split
   card (`khe-split-card`), the trend card (`khe-trend-card`) and the payback
   card (`khe-payback-card`) draw it. A pointed slot's "Ava" opens it. The
   unit applies to the electricity (the period card and the split); the
   payback card's Tagasi, Elekter or € is its own. The store lives as long as
   the open page and is not saved. Untouched, it is this month, and on a month's first two days the
   month before.
2. **A period reads its own slots**: a day its hours, a week and a month
   their days, a year its months, in HA's time zone, from the start of the
   period before to one slot past the end; the comparison with the period before
   is in the same response. The period and trend cards read it in one
   request beside the cutoffs; the split, the payback card and the `part`
   mode below add their hours and the counter's rows. A trend reads mean, min
   and max, the payback card the recovered heat and the reheating by the
   slot and the unit's electricity and the price by the hour, and the recovered
   heat too by the hour in the month its data begins inside, so that both
   cover the same stretch. The period
   card's `part` mode (Boileri elekter) reads hours, reduces them before
   they are kept and fetches a year unshared; a day there is 2 h bars, the
   counter's own step.
3. **Only slots complete in both periods are compared.** A slot past a
   delayed counter's cutoff (ADR-008 decision 2; consumption and cost each
   have their own), an open slot and one that starts before its statistic
   are drawn lighter and kept out of the comparison and the numbers under
   the bars. Two exceptions: a trend draws the open slot at full strength
   and has it in its highest and lowest, and the payback card's three numbers
   are of every slot with data. Senti is cost / kWh where there is consumption, else the
   price's mean, and a comparison is like with like. A counter without a
   cutoff ends at its newest row. A mean over a period weights each slot by
   the time it has data for; a trend's slot counts when every series has it,
   and a missing one is a gap, not a zero.
4. **The first day of each statistic is a constant** in
   `scripts/dashboard/entities.py` (`SINCE`): consumption and cost, the
   price, the counters of the split, and Soojuspump's and Ventilatsioon's
   readings and heating temperatures. A view's back arrow ends at its own
   first day, in any unit on those two; a card whose data begins later says
   from when.
5. **The split multiplies a sub-meter's hours by the hours' prices**, and
   both units cover the same stretch, to the earlier cutoff. The boiler
   is read from its month counter (`kind: "month_counter"`), whose hourly
   `state` rows `monthCounterHours` in `cards/parts/core.js` turns into use:
   the median of five takes out Daikin's false readings, except over the
   month's reset, and each step is spread over the two hours before its row.
   The newest two rows cannot be confirmed yet and are left out; the split
   ends where they begin, unless that is not known (too few rows) or a year
   cannot be cut there (a counter silent for over two days). The split
   and Boileri elekter share that one helper. A
   year's split reads consumption and cost by the month and only the parts
   and the price by the hour. The metering plugs (`PLUGS`) are rows of it
   too: each has its own first day there instead of in `SINCE`, says it when it
   is inside the period, and is hidden where it has measured nothing.
6. **Kodu's use row opens Energia** on the period that is tapped, and has no
   sheet of its own.

## Alternatives considered

- **More ranges in the sheets:** every look costs a tap, and each sheet
  keeps its own period and unit.
- **One large card:** the bars and the split load at different speeds and
  fail apart.
- **Asking the recorder where a statistic begins:** a read of years of rows
  on every load for a date that does not change.
- **The split from each meter's own attribute** (ADR-008 decision 3): it has
  this month and the last, in kWh alone.

- **A template sensor for the boiler:** it corrects nothing that is already
  recorded.
- **The period inside each number's sheet** on Soojuspump and Ventilatsioon:
  a tap per number, and no two on the same period.
- **The recorder's `change` of the boiler's day counter:** it resets at two
  in the night, so late evening's use lands on the next day, and it counts
  Daikin's false readings as use.

## Consequences

- The rolling 31 days, 90 days and 12 months of Energia's days sheets are
  gone, as are Soojuspump's and Ventilatsioon's 48-hour lines and 16-day
  cards with theirs; calendar periods with arrows cover the same days.
- A statistic that starts again under a new id needs its date in `SINCE`.
- An open month's total can differ from the month card's, which reads live
  sensors while the period loads by the hour.
- A frontend or recorder change to `statistics_during_period` blanks
  the three views; the HA bump check in `docs/operational-notes.md` covers it.
