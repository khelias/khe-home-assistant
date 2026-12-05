# ADR-011: A3 page lines read hourly statistics, and a page card writes a setpoint

- **Status:** Accepted (2026-11-12, amended 2026-12-02: decision 1's lines replaced on Soojuspump and Ventilatsioon by [ADR-020](020-energia-one-period-and-one-unit.md)'s trends, and no card draws them; amended 2026-12-05: decision 2's stepper writes the household's base shift in a helper, not the unit)
- **Related:** [ADR-005](005-a3-glass-cards-history-sheet.md), [ADR-007](007-a3-in-the-overview.md), [ADR-008](008-a3-page-cards-read-statistics.md)

## Context

Soojuspump in A3's look (ADR-007 decision 3) shows two 48-hour lines on the
page: the indoor temperature and the boiler water. ADR-008 decision 1 let
page cards read the recorder by the day only. The view also keeps the one
heating knob the unit exposes, the weather curve's shift
(`number.space_heating_temperature_control`, -10 to 10 in steps of 1), on
the page; Kodu showed it as a value and changed it on the settings subview
with HA's numeric-input feature. The Daikin integration is local, but a
write per tap is still a burst of writes to the unit.

## Decision

1. **A page line reads hourly `mean` statistics** (`period: "hour"`) for the
   last whole hours, 48 on Soojuspump, with ADR-008's shared request cache
   and hour key: the window starts at a whole hour, so cards asking the same
   in one hour share one request, and the line loads again when the hour in
   HA's zone changes. The line ends at the entity's live state, so its last
   point agrees with the big number while the hour's statistics are not
   compiled yet.
2. **The shift is a stepper on the page that writes its value itself.**
   A tap moves the shown value at once, within the entity's `min`, `max` and
   `step`; the card calls `set_value` in the entity's domain once 1.5 s pass
   without a tap, not through a `hass-action` event, which is lost when the
   card has left the page. A pending write is flushed in
   `disconnectedCallback`; taps that net to the current value send nothing.
   The pending value outlives redraws and is dropped on an error (with the
   line "Ei õnnestunud") or after 60 s without the entity reporting it.
   The stepper's entity is the household's base shift,
   `input_number.kutte_baasnihe` (-10 to 10), not the unit's setpoint: the
   opt-in price control of `config/packages/heating_price.yaml` writes the
   unit as that base plus a price step, so a tap on the unit would be
   overwritten and could not be told from HA's own write. With price control
   off an automation copies a changed base to the unit. The unit is never
   copied back into a base that is set.

## Alternatives considered

- **HA's numeric-input feature on a stock tile:** not A3's look (ADR-005).
- **A write per tap:** five taps would be five writes to the unit and five
  round trips that can arrive out of order.

## Consequences

- The stepper writes without HA's confirmation dialog: a shift is small and
  undone by the opposite tap, as Kodu's numeric input was.
- The stepper shows the base, which differs from the unit's shift by the price
  step while price control is on. With it off, a tap reaches the unit only
  through the automation.
- A frontend change to `callService` or to `statistics_during_period` can
  break the stepper or blank the lines; the HA bump check in
  `docs/operational-notes.md` covers both.
