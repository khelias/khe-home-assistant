# ADR-023: A trial dashboard where the 3D house is the page

- **Status:** Accepted (2026-12-23), as a trial beside the Overview
- **Narrows, for this dashboard:** [ADR-002](002-own-dashboard-cards.md) (one card for a whole view, and the theme a card follows), [ADR-012](012-the-demo-is-the-houses-overview.md) (the demo), [ADR-015](015-a3-page-cards-read-state-history.md) (where the trail is drawn), [ADR-022](022-the-house-in-baked-light.md) decision 2 (the layer switches)
- **Related:** [ADR-005](005-a3-glass-cards-history-sheet.md) (the history sheet), [ADR-020](020-energia-one-period-and-one-unit.md) (one period and one unit), [ADR-021](021-the-card-is-a-committed-bundle.md)

## Context

The baked house (ADR-022) opens in under two seconds and turns at 60 frames a second on the phone, so it can be more than
a picture over the cards. On 2026-12-23 the operator asked for a new level of the whole dashboard and approved a design in
which the house fills the screen and moving between pages is a flight round the same house. Every page was drawn in full
first: contents added to a finished page later had turned out ugly before.

## Decision

1. **A second dashboard, `maja-proov`**, holds one card, `khe-house-page`. The Overview stays as it is.
2. **Five places, one house:** Maja, Toad, Kliima, Energia, Õu. Each is a direction the camera flies to and contents over
   the house, in a sheet on a phone and in a panel beside the house on a wide screen. The place is in the address.
3. **Nothing of the Overview's pages is lost.** `tests/dashboard/test_trial.py` compares every entity, statistic, attribute,
   action and confirmation of the pages it replaces with the trial, and names what is left out with its reason. The settings
   subviews, the camera pages, Süsteem and the 3D view stay in the Overview, linked.
4. **The front page shows values, not buttons.** It speaks when something needs doing: a fault, an armed alarm, a door left
   open, the bin's evening.
5. **The page card owns the whole view.** ADR-002 turned that down, since a view of one card loses HA's sections and
   `visibility`. Here one canvas has to live on across the places, and what shows only at times is the page's own rule.
   The card is still zero-import modules under `cards/parts/`, one per place, and reuses the A3 cards' data code: only the
   drawing is new.
6. **The colours follow the light on the house**, not HA's theme: the words lie on the picture. Over Foto they are always
   light on dark layers.
7. **The 3D card gets a bare mode** (`bare: true`): no buttons, sheets or credit of its own, moved by the page through its
   `stage`, and no room names: they lay over the house, and the family knows its rooms. The layer switches, Tulevik, the time and the day stay on the Overview's 3D view.
8. **The last movement is drawn on the house's floor** in Toad instead of on a plan of its own.
9. **The demo leaves the trial out.** The browser tests open it on the demo's made-up house.

## Alternatives considered

- **Today's cards over the 3D house**: their glass boxes cover what the page is for.
- **A view per place with the house in each**: every move would mount the house again.
- **Three buttons on the front page** (Kiirsoojendus, Boost, the TV): in 30 days of history they were pressed a few times,
  at no hour or reading that could tell when to offer them.
- **Homeslice, Floor3DX, NeonPlan 3D, Sweet Home**: by their descriptions none draws a baked house.

## Consequences

- A value added to a page of the Overview fails the trial's test until it is in the trial too, or named as left out.
- Two dashboards are kept until the operator says, after a week's use, whether it goes on, changes or goes.
- Undo: delete the dashboard `maja-proov` in HA, revert the commit, and move the resources' `?v=`.
