# The dashboard as it is

What the house's Home Assistant dashboard holds today, so it can be read
without replaying its decisions. Why each part is as it is, and what it
replaced, stays in the ADRs this page links; quirks are in the
[operational notes](operational-notes.md#the-house-page).

## What is saved

`dashboard.live()` (`scripts/dashboard/trial.py`) makes it and
`scripts/ha-dashboard.py` saves it:

- **Maja**, the first view, a panel of one card, `khe-house-page`
  ([ADR-023](decisions/023-the-house-is-the-page.md)).
- **Süsteem**, the settings subviews (Soojuspump, Ventilatsioon, Pergola,
  Teleri valgus, Kaamerad) and a page per camera, all from
  `dashboard.overview()` and made of stock cards; the house page's settings
  panel and Õu's cameras link to them.

The A3 pages the house page replaced (Kodu to Teler) and the 3D view are
not saved; `live(old=True, view3d=True)` brings them back. The public demo
at khe.ee/ha is the same `live()` with the 3D view, on made-up data
([ADR-012](decisions/012-the-demo-is-the-houses-overview.md)).

## The house page

The baked 3D house fills the screen
([ADR-022](decisions/022-the-house-in-baked-light.md)), and five places are
flights of the camera round it. What a place says lies over the house, in a
sheet on a phone that can be drawn down and in a panel beside it on a wide
screen that can be put aside. The place is in the address
(`/lovelace/maja#kliima`), so a notification opens one, and Back closes the
settings or a history sheet before it leaves a place.

- **Maja** says without asking: the weather, who is home, the price now and
  what was spent, the hot water, the room and the humidity. A fault, an armed
  alarm, a door left open, the car unlocked at home at night, or the bin's
  evening and the morning after, shows only while it is so. The
  house marks the devices seen from outside.
- **Toad**: the doors, the TV wall's light and its tone, the TV with its
  session and watch time ([ADR-017](decisions/017-teler-cards-read-the-session-list-and-a-stacked-days-chart.md)),
  the motion with its last trail drawn on the house's floor
  ([ADR-015](decisions/015-a3-page-cards-read-state-history.md)) and each
  part of the alarm.
- **Kliima**: the room and the heating with its written shift
  ([ADR-011](decisions/011-a3-hourly-lines-and-a-written-setpoint.md)), the
  hot water with its boost, the ventilation, each with its price rule, and
  their past behind one picker and one period.
- **Energia**: what a period cost in euros, kWh or cents, the price by the
  hour with the cheap windows, who used it and the months
  ([ADR-008](decisions/008-a3-page-cards-read-statistics.md),
  [ADR-020](decisions/020-energia-one-period-and-one-unit.md)).
- **Õu**: the weather by the hour
  ([ADR-014](decisions/014-a3-reads-the-weather-forecast-through-get-forecasts.md)),
  the pergola's roof and light with their two rules, and the cameras' stills
  ([ADR-016](decisions/016-a3-cards-draw-camera-stills-from-camera-proxy.md)).
  With its sheet down, a strip sets the time, the season and the house's
  layers.

A tap on the car opens its panel over any place: its lock, what stands open,
the tank, the service and a button that locks it (ADR-023 point 11).

A value opens its history sheet
([ADR-005](decisions/005-a3-glass-cards-history-sheet.md)). A switch, a
light's tone and the roof are called by the page itself and go back when
the device does not follow; what asks first goes through HA's dialog. The
page's colours follow the light on the house, not HA's theme.

## Where it lives

| Part | Code |
|---|---|
| What each place shows, entity by entity | `scripts/dashboard/trial.py`, ids in `entities.py` |
| The page and its flights | `cards/parts/house.js` |
| The places, and the car's panel in `auto.js` | `maja.js` (with the settings panel), `toad.js`, `kliima.js`, `energia.js`, `ou.js` |
| Õu's strip, the look, the period | `mudel.js`, `look.js`, `spans.js` with `period.js` |
| The history sheet | `sheet.js` |
| The 3D card under the page, in `bare` mode | `card/src/`, built into `house3d/` ([ADR-021](decisions/021-the-card-is-a-committed-bundle.md)) |

The cards load through `cards/khe-cards.js` and import nothing
([ADR-002](decisions/002-own-dashboard-cards.md)); their words are in
Estonian and English ([ADR-012](decisions/012-the-demo-is-the-houses-overview.md)).
