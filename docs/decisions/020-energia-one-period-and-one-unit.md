# ADR-020: Energia has one period and one unit for the whole page

- **Status:** Accepted (2026-12-01)
- **Related:** extends [ADR-008](008-a3-page-cards-read-statistics.md) decisions 1 and 2 and replaces its decision 3 on Energia; narrows [ADR-013](013-days-cards-open-a-long-range-sheet.md) decision 1 and [ADR-005](005-a3-glass-cards-history-sheet.md) decision 5; extends [ADR-012](012-the-demo-is-the-houses-overview.md) decision 3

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

## Decision

1. **The period and the unit are page state.** `cards/parts/core.js` holds
   one store, `explore`: day, week, month or year, the day it contains (null
   for the one that follows the clock) and euros, kWh or senti. The period
   card (`khe-period-card`) sets it with its buttons and arrows, the month
   card with its rows, Täna and Eile; the period card and the split card
   (`khe-split-card`) draw it. It lives as long as the open page and is not
   saved. Untouched, it is this month, and on a month's first two days the
   month before.
2. **A period reads its own slots**: a day its hours, a week and a month
   their days, a year its months, in HA's time zone, from the start of the
   period before to one slot past the end, in one request. The comparison
   with the period before is in the same response.
3. **Only slots complete in both periods are compared.** A slot past a
   delayed counter's cutoff (ADR-008 decision 2; consumption and cost each
   have their own), an open slot and one that starts before its statistic
   are drawn lighter and kept out of the comparison and the numbers under
   the bars. Senti is cost / kWh where there is consumption, else the
   price's mean, and a comparison is like with like.
4. **The first day of each statistic is a constant** in
   `scripts/dashboard/entities.py` (`SINCE`): consumption and cost, the
   price, and the counters of the split. The back arrow ends there.
5. **The split multiplies a sub-meter's hours by the hours' prices**, and
   both units cover the same stretch, to the earlier cutoff. The boiler's
   counter reports whole kWh late, so its euros and senti are marked "~". A
   year's split reads consumption and cost by the month and only the parts
   and the price by the hour.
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

## Consequences

- The rolling 31 days, 90 days and 12 months of Energia's days sheets are
  gone; calendar periods with arrows cover the same days. ADR-013's sheet
  stays on the other days cards.
- A statistic that starts again under a new id needs its date in `SINCE`.
- An open month's total can differ from the month card's, which reads live
  sensors while the period loads by the hour.
- A frontend or recorder change to `statistics_during_period` blanks
  Energia; the HA bump check in `docs/operational-notes.md` covers it.
