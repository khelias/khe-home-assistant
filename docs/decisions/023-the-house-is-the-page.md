# ADR-023: The 3D house is the page

- **Status:** Accepted (2026-12-23), as a trial beside the Overview; amended the same day: it is the dashboard's first view, the Overview's pages kept behind it; amended 2026-12-24: the sheet goes down, and Õu holds the time, the season and the layers; amended 2026-12-26: a press is answered, and what the weather at the top says is not said again; amended 2026-12-29: the old pages and the 3D view are off the house; amended 2026-12-30: the car opens a panel of its own
- **Narrows, for this dashboard:** [ADR-002](002-own-dashboard-cards.md) (one card for a whole view, the theme a card follows, and actions through HA), [ADR-012](012-the-demo-is-the-houses-overview.md) (the demo), [ADR-015](015-a3-page-cards-read-state-history.md) (where the trail is drawn), [ADR-022](022-the-house-in-baked-light.md) decision 2 (where the layer switches are)
- **Related:** [ADR-005](005-a3-glass-cards-history-sheet.md) (the history sheet), [ADR-020](020-energia-one-period-and-one-unit.md) (one period and one unit), [ADR-021](021-the-card-is-a-committed-bundle.md)

## Context

The baked house (ADR-022) opens in under two seconds and turns at 60 frames a second on the phone, so it can be more than
a picture over the cards. On 2026-12-23 the operator asked for a new level of the whole dashboard and approved a design in
which the house fills the screen and moving between pages is a flight round the same house. Every page was drawn in full
first: contents added to a finished page later had turned out ugly before.

## Decision

1. **The house's dashboard opens with it:** `dashboard.live()` is one view with one card, `khe-house-page`, then what
   it leads to: Süsteem, the settings subviews and the camera pages. The eight pages it replaced (Kodu to Teler) followed it
   until the operator took them off on 2026-12-29, the 3D view with them (amended). A first view reaches everyone who opens the dashboard,
   where HA's default dashboard is each user's own setting, and the notifications' links and the settings subviews stay valid.
   It was first a dashboard of its own, `maja-proov`, no longer saved and out of the sidebar.
2. **Five places, one house:** Maja, Toad, Kliima, Energia, Õu. Each is a direction the camera flies to and contents over
   the house, in a sheet on a phone and in a panel beside the house on a wide screen. The place is in the address, and
   each place opened is a step in the browser's history, as the Overview's tabs are (amended 2026-12-23; the address was
   first only rewritten, so a step back left the page). The settings and a history sheet are steps of their own, which
   Back closes first. The sheet can be drawn down, and the panel put aside by its button, in every place that has one, so
   the house has the screen (amended 2026-12-24).
3. **Nothing of the Overview's pages is lost.** `tests/dashboard/test_trial.py` compares every entity, statistic, attribute,
   action and confirmation of the pages it replaces with the trial, and names what is left out with its reason. The settings
   subviews, the camera pages and Süsteem stay in the Overview, linked; the 3D view is off the house, since
   Õu has its switches (amended 2026-12-29); its room names, a room's list of devices, the cameras' fields of view and
   the day slider went with it. Left out since 2026-12-26, as the weather at the top of every place says it: the
   outdoor temperature in Kliima and the rain now as a value of its own in Õu, whose headline says it and opens its history.
   An alarm's modes were buttons that only opened HA's dialog: each part is a row that says how it stands and leads there.
4. **The front page shows values, not buttons.** It speaks when something needs doing: a fault, an armed alarm, a door left
   open, the bin's evening. The house on it marks the devices seen from outside, the cameras and the pergola, as the old
   front page did; a switch in the settings takes them off, for that browser (amended 2026-12-24, the operator's call). In Toad only the
   rooms' devices and the motion sensors are marked: the yard's lay under the page's own buttons or off its edge (amended
   2026-12-26).
5. **The page card owns the whole view.** ADR-002 turned that down, since a view of one card loses HA's sections and
   `visibility`. Here one canvas has to live on across the places, and what shows only at times is the page's own rule.
   The card is still zero-import modules under `cards/parts/`, one per place, and reuses the A3 cards' data code: only the
   drawing is new.
6. **The colours follow the light on the house**, not HA's theme: the words lie on the picture. Over Foto they are always
   light on dark layers.
7. **The 3D card gets a bare mode** (`bare: true`): no buttons, sheets or credit of its own, moved by the page through its
   `stage`, and no room names: they lay over the house, and the family knows its rooms. The time of day, the season,
   Tulevik, Ümbrus, the trees, the car and the roof are in Õu, in the strip left of its sheet when it is drawn down, where
   what they change is seen; so is what a tapped item of Tulevik is (amended 2026-12-24; they first stayed on the
   Overview's 3D view, and the way there led out of the page). The season is one of five, winter without snow among them, and has no day slider, as only
   the season changes the look. The moment picked ends when the sheet comes up, the place changes or nobody has touched
   the page for five minutes, since over the page's live values the house shows now. A layer stays as it was switched
   until its season ends or the page loads again.
8. **The last movement is drawn on the house's floor** in Toad instead of on a plan of its own.
9. **The demo opens with it too** (amended 2026-12-23, the operator's call; it first left the trial out). khe.ee/ha shows the
   house page, what it links to and the 3D view by its address: `dashboard.live(view3d=True)`. A scenario names the place it is told in and moves on between them.
10. **A press is answered** (2026-12-26). A switch and a light's tone move at once and every press is written; one whose entity
   has not followed in 35 seconds, or whose call HA refused, goes back and says "Ei õnnestunud" until it follows, or for a minute. The limit is
   over the half minute between two polls of the pergola's lamps. The roof reports nothing, so under its buttons stands which
   command was sent and when; that HA took the call does not say that the motor did. What asks first goes through HA's dialog.
11. **The car opens a panel, not a sixth place** (2026-12-30, the operator's pick of three pictures). A tap on it opens the panel over
   any place, as the settings do, and the house turns its street side to it. It says whether the car is locked and shut, how far it
   goes and when its service is due, and locks it after a question. It does not unlock it or start its engine: the page is open on
   the wall's tablet to whoever stands there. From 21 to 7 a car at home and unlocked is said at the top of every place. The car's
   entities are in the house file, never here, and where it is comes from its own tracker, since the 3D car may follow a stand-in.
   Without them a tap drives the car in, as before.

## Alternatives considered

- **Today's cards over the 3D house**: their glass boxes cover what the page is for.
- **A view per place with the house in each**: every move would mount the house again.
- **A sixth place for the time and the layers**: six buttons crowd a phone, and most of what they change is in the yard.
- **Three buttons on the front page** (Kiirsoojendus, Boost, the TV): in 30 days of history they were pressed a few times,
  at no hour or reading that could tell when to offer them.
- **Homeslice, Floor3DX, NeonPlan 3D, Sweet Home**: by their descriptions none draws a baked house.

## Consequences

- A value added to a page of the Overview fails the trial's test until it is in the trial too, or named as left out.
- The old pages' generators and cards are still in the repo, unused by the house but for the parts the page reads: the tests
  compare the page with them until they are deleted.
- Undo: `dashboard.live(old=True, view3d=True)` as the default of `local_config()` in `ha-dashboard.py` brings the old pages back.
