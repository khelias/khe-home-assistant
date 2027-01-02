# Operational notes

Per-integration quirks, measured behaviour, and upgrade or recovery checks for
this Home Assistant configuration. Feature and model specifications live in the
code, [docs/decisions/](decisions/) and
[khe-house3d](https://github.com/khelias/khe-house3d) (its `AGENTS.md`), not
here. The container layer (trusted
proxies, NPM, UFW, tunnel, backup and restore) is in khe-homelab's
[operational notes](https://github.com/khelias/khe-homelab/blob/main/docs/operational-notes.md#home-assistant).

## Reloads, restarts and prices

- **Every `template/reload` must be followed at once by
  `POST /api/events/khe_price_refresh`.** Trigger-based template sensors do not
  re-run on reload, so the price and heating-price stack
  (`elektri_hinna_prognoos`, `_tase`, `odavaim_aken_*`,
  `kutte_soovitatav_nihe`, `kutte_soovitatav_muutus`,
  `boileri_soovitatav_siht`) goes blank until the hourly tick. A restart is
  safe because the packages have a `start` trigger. `event_template_reloaded`
  does not fix it because the reload races listeners (core issues #65832,
  #101835).
- **A Nord Pool delivery date is a CET day** (01:00-01:00 Estonian time). The
  forecast sensor also fetches yesterday and keeps slots from local midnight;
  without that the 00:00 hour is missing and the price level is blank until
  01:04. The integration's "tomorrow available" flag flips on the same CET
  clock.
- **Config changes need a restart or reload.** Deploy runs `check_config` in a
  throwaway container of the running image before copying YAML, and never
  restarts HA. Reload what reloads (automations, templates plus
  `khe_price_refresh`) or call `POST /api/services/homeassistant/restart`.
- **Waste reminder recipients are a registry label, not config.** `waste.yaml`
  notifies every `device_tracker` labelled `prugi` as
  `notify.mobile_app_<tracker object id>`. Rebuilding HA or re-adding a phone
  needs the label set again, or reminders fall back to every phone.
- **Helpers start at their minimum.** A new `input_number` or `input_datetime`
  in a package comes up at the bottom of its range (e.g. 5 % or 00:00). Do not
  use `initial:` because it overwrites household choices on every restart; set
  the starting value once through the API after first deploy.

## Integrations and the dashboard

### Estfeed

HACS/Marketplace custom repository `khelias/ha-estfeed` (permanent fork of
`tehisain/ha-estfeed`, adding the day/night grid tariff, cost sensors, resume
fix and `estfeed:estfeed_price` statistic).

- The API key is entered in the UI flow and lives only in `.storage`. Tariff
  options live on the config entry (`Settings -> Devices -> Estfeed ->
  Configure`; values and reasoning in khe-meta `house/home-assistant-plan.md`).
- Default entity ids embed the metering point EIC. They were renamed in the
  entity registry to `sensor.maja_*`, `binary_sensor.maja_andmed_varsked` and
  `button.maja_*`; a fresh install recreates the EIC-based ids.
- If cost history looks spot-only after an options change, or cumulative sums
  jump against the self-service monthly totals, run `estfeed.backfill_history`
  (`months: 2`) to rewrite both series from zero.
- Options set over REST (`/api/config/config_entries/options/flow`) while the
  initial backfill is still running get overwritten; run `backfill_history`
  afterwards.
- The fork has no releases, so the Marketplace sees a new commit only after
  WebSocket `marketplace/repository/refresh`, followed by downloading the
  update in the Marketplace.
- Estfeed consumption arrives several hours late (~5 h on 2026-11-12).

### UniFi Network

Core integration talking to the Cloud Gateway Ultra on port 443 with a local
UniFi user and SSL verification off (self-signed certificate).

- Options: track clients and UniFi devices on, wired clients off, "ignore
  private MAC" off, and "Enable newly added entities" off so guests and IoT
  devices add nothing.
- Enable household phones by hand; each phone needs "Private Wi-Fi Address:
  Fixed" (not "Rotating") for this SSID or its tracker changes identity.
- Both `sensor.unifi_gateway_cloudflare_wan_latentsus` (used as the WAN probe)
  and `sensor.u6_lr_kliendid` (used instead of WLAN entities that embed the
  SSID) are disabled by default and were enabled by hand; re-adding the
  integration needs that repeated.

### Watchman

Marketplace integration `dummylabs/thewatchman` (`sensor.watchman_missing_entities`,
`/config/watchman_report.txt`).

- Pinned to pre-release v0.8.6 (Marketplace beta switch on) because only that
  version lets `enforce_file_size` be turned off; the stored dashboard exceeds
  the 500 KB default limit.
- Entities that are `unknown` or `unavailable` count as missing (e.g. an
  offline pergola).

### Pergola (Tuya Local)

Two motorised pergolas on Tuya WiFi protocol 3.5. Tuya's cloud exposes only a
door binary sensor; roof control and both LED circuits are LAN-only custom
datapoints via custom repository `make-all/tuya-local` (not in the default
store). Device ids, local keys (`.storage`) and LAN addresses (khe-meta
`house/home-assistant-plan.md`) stay out of this repo.

- **Device definition sync:** `tuya-local` has no user config directory
  (make-all/tuya-local#5141 was rejected), deletes extra files on update, and
  its folder is root-owned (tracking a file there breaks `git pull`). The
  definition is tracked at `config/tuya_local_devices/nordin_eco_pergola.yaml`
  and copied into place on HA start by `shell_command.sync_tuya_local_devices`
  (`config/packages/pergola.yaml`). Because the copy lands too late for config
  entry migrations (`migration_error`, hit 2026-09-25), the automation restarts
  HA once automatically whenever the copy changed a file.
- **No roof position (settled 2026-09-20):** LAN dp1 does not exist
  (`updatedps` returns nothing), dp2 resets itself to `stop` when the motor
  stops, and cloud dp1 stays frozen at `opened` while `control` tracks live.
  Cover entities therefore sit honestly at `unknown` (command-only). Re-check
  dp24 (`switch_sensor`) only if a rain sensor is ever fitted.
- **A close sent to an offline half is lost without an error.** The rain rule
  names the halves it could not close, marks that in
  `input_boolean.pergola_katus_sulgemata`, and while it is marked and still
  rains, runs again 10 s after a half comes back and when HA starts.
- **Editing the device config renames entities:** unique ids derive from type
  plus name/class, so removing a class creates area-prefixed duplicates and
  leaves unavailable orphans. Delete orphans from the entity registry and
  rename the new entities back.
- **Rain rule uses Open-Meteo, not met.no:** met.no missed a 6 h local shower
  on 2026-09-20 between grid points. `config/packages/open_meteo.yaml` reads
  Open-Meteo's 15-minute nowcast through `resource_template` using `zone.home`
  coordinates so coordinates stay out of git. The same request brings the snow
  depth, a weather model's and not a measurement of the yard.

### Price control (`config/packages/heating_price.yaml`)

Both DHW (`input_boolean.boileri_hinnajuhtimine`) and floor heating
(`input_boolean.kutte_hinnajuhtimine`) price controls are opt-in and start
`off`. Schedules, thresholds and day-balance rules live in the package file.

- **DHW safeguards:** skips when the tank is `off`, in `performance`
  (Kiirsoojendus), or during Daikin's weekly anti-legionella cycle
  (`temperature >= 60`). Turning the switch off, or losing
  `boileri_soovitatav_siht` for 15 min while on, runs `Boiler: taasta 55 °C`,
  which retries every 30 s for up to 3 h: performance and the anti-legionella
  cycle (over an hour) report 60 °C, and the old target returns after them. A tank that is `off` ends the retry.
- **Floor heating safeguards:** `input_number.kutte_baasnihe` at its minimum
  (-10) counts as unset (`Küte: baasnihe alguses` seeds a fresh helper from the
  unit while the switch is off). The unit is never copied back into a set base,
  so a shift changed on the unit or in Daikin's app lasts only until HA's next
  write. Turning the switch off, or losing `kutte_soovitatav_nihe` for 15 min
  while on, runs `Küte: taasta baasnihe` (retrying every 30 s for up to
  30 min).
- **Statistics breakpoint:** before 2026-12-05, `kutte_soovitatav_nihe` and
  `kutte_soovitatav_muutus` recorded Daikin's shift plus the unclamped step and
  wrote nothing; from 2026-12-05 they reflect the base shift plus the clamped,
  day-balanced step.

### Boiler energy counter

`boiler_energy_month` reports whole kWh roughly every 2 h (sometimes on odd
hours after DST), resets monthly, and occasionally reports a false value for a
few hours. `boiler_energy_today` resets at 02:01 so 22:00-24:00 lands on the
next day. `monthCounterHours` (`cards/parts/core.js`) removes spikes with a
5-point median (except across the month reset) and drops the newest two
unconfirmed rows; finished months read Daikin's own month attribute.

### TV-wall lights

`config/packages/telerisein_pult.yaml` maps the Matter remote's two buttons to
the TV-wall bulbs (`light.teleri_valgus`, `select.teleri_valguse_toon`).
Whether button presses arrive reliably in time is not yet proven; late-press
behaviour is documented in the package. The wall switch stays on: with it off
HA cannot reach the bulbs.

`config/packages/telerisein.yaml` drives the same group from the TV, motion and
the clock (four automations, each can be switched off on its own; their
entities take the alias, `automation.telerisein_teler_ohtul`, `_ootuli`,
`_pimedas` and `_tuhi_tuba`, and the ids below are the YAML `id:`). The numbers
below are the defaults; every one is a helper in the same package, set on the
dashboard's "Teleri valguse seaded" view (Teler, the "Seaded" row; no
deploy needed): brightness of the TV rule (20 %), the night light (5 %) and
the dark rule (30 %), one tone for all (Hubane), the night's start and end
(23.00 and 6.30), the empty room (30 minutes), the night light's turn-off after
the last motion (2), "TV watched lately" (30), the remote hold-off (30) and
"not watching" (3). A rule reads its helper with the default as a fallback
(`| int(20)`), so an unavailable helper acts as before; a new one holds its
minimum until its first value is set, so the automations stay off until then.
A changed number applies to the next run (the `for:` of an armed timer keeps the
value it was armed with). The thresholds follow the brightnesses: the
night-light level is the night brightness in 255-scale plus 7 (5 % gives 20),
"TV dim" is the TV brightness in 255-scale (20 % gives 51). Nothing keeps the
night light dimmer than the TV light: set above it (night 20 % gives 58, over
51), a TV-lit light counts as a night light, so keep the night % below the TV %.
The one tone is the night light's too (Külm makes it cold white). The helpers
are YAML platforms, so adding or renaming one needs an HA restart; they come up
at their minimum, the night window as 00:00 to 00:00, which HA's time condition
reads as the whole day (the night and dark rules would both pass), so set their
values through the API and switch the four automations off around the restart.

- **TV on after sunset** (`telerisein_tv_evening`): warm, 20 %. "On" is
  `binary_sensor.teleri_vaatamine` after at least 3 minutes off, since it also
  reads off between apps and for a voice search.
- **Night light** (`telerisein_night_light`, 23.00-6.30): motion, or the TV
  switched off from a dim light, lights it at 5 % until two minutes after the
  last motion; a light someone raised meanwhile is left alone. "TV switched
  off" is `media_player.google_tv_streamer` going `off`, not the watching
  sensor, because that also reads off on the home screen; it counts only when
  the TV was watched in the last 30 minutes, since the streamer also goes off
  by itself in the small hours (idle sleep) with nobody there.
- **Dark** (`telerisein_dark`): motion after sunset outside the night window
  (evenings, and winter mornings until sunrise) lights it at 30 %.
- **Empty room** (`telerisein_empty_room`): off after 30 minutes with no motion
  and the TV not watching. The PIR does not see someone sitting still, hence the
  TV condition; a start and a 10-minute tick catch what a restart or reload drops.

The motion rules need "TV not watching" (off for 3 minutes), and the group off
or at the night-light level (brightness 20 or less of 255; 5 % sets 13; an
"on" group with no brightness yet counts as bright). For 30 minutes after a
remote press (`automation.telerisein_pult`'s `last_triggered`) the motion and
empty-room rules do not act, so a remote "off" is not undone by the next PIR
pulse, and a night light's turn-off leaves a light the remote touched during
its run. Known limit: an "off" from the dashboard's light card is not a remote
press, so the next motion can light the wall again; switch an automation off
for a longer stay.

### Dashboard generator quirks

- **New devices drift the live Overview:** HA appends a section to the stored
  Overview whenever a new device is discovered. Diff `local_config()` against
  live `lovelace/config` before assuming drift is a deliberate manual edit.
- **Tile colour is not a state indicator by itself:** selects, sensors and a
  water heater in normal `on` mode always count as active. Where colour means
  "running", the generator uses visibility-switched coloured/`disabled` tiles
  and reserves red for faults.
- **Untranslated integrations show raw keys** (`working_week`, `heating`,
  `twice`): Estonian labels live in template sensors, with the tile's
  `more-info` tap action pointed at the underlying select.

## Dashboard cards (`cards`)

The repo's custom Lovelace cards live under `cards/` (`cards/khe-cards.js`
loading zero-import modules from `cards/parts/`); the card list and design
decisions live in [AGENTS.md](../AGENTS.md) and [docs/decisions/](decisions/)
(ADR-002 to ADR-020). Deploy replaces `www/khe-cards/` in HA's config volume so
changes arrive without a restart.

- **Resource and cache:** registered once as a module at
  `/local/khe-cards/khe-cards.js?v=N` via `scripts/ha-ws.py`
  (`lovelace/resources/create`). Every change bumps `KHE_CARDS_VERSION` and
  updates `?v=` with `lovelace/resources/update`. Modules under `cards/parts/`
  must not use static `import`, so `?v=` propagates to every part.
- **Colours:** follow `hass.themes.darkMode` (there is no custom HA theme; a
  wall tablet switches via its OS dark schedule). The house page (ADR-023)
  follows the light on its house instead, dark over Foto.
- **Actions:** cards fire `hass-action` for HA's `handleAction` (confirmations
  included). The house page calls the service itself for a switch, a light's
  tone and the roof ([ADR-023](decisions/023-the-house-is-the-page.md)
  decision 10).
- **Language:** every card takes `language` (`et` default; `en` in the public
  demo only, [ADR-012](decisions/012-the-demo-is-the-houses-overview.md)) from
  its own word tables, never from the HA profile.

## A3, the pages before the house page

The A3 views (`dashboard.overview()`, ADR-004 to ADR-020) are off the house since
2026-12-29, replaced by [the house page](#the-house-page); their code is still here.
What follows holds for that code. They replaced the retired stock Kodu views and the
uninstalled Bubble Card trial.

### Operational quirks

- **Undo:** revert the commit and run `ha-dashboard.py`. If restoring the
  earlier separate `kodu-katse` panel ([ADR-006](decisions/006-a3-front-page-live-hero.md)),
  set `core.default_panel` through `frontend/set_system_data` (admin only) and
  `frontend/set_user_data` (token user). Both replace the whole `core` object,
  so read `core` first, change only `default_panel` and write it back.
- **View background:** uses `color-mix()` into `var(--primary-background-color)`
  rather than `light-dark()`. HA leaves `color-scheme` at `normal`, so
  `light-dark()` follows the browser instead of HA's theme (measured
  2026-11-12).
- **Recorder and statistics:** cards read `recorder/statistics_during_period`
  and fall back to minimal `history/history_during_period`. The recorder keeps
  30 days; long-term statistics are never purged and begin in 2026
  (price January, Estfeed August, boiler and heat recovery September).
- **Per-view data quirks:**
  - *Valve:* PIR `last_changed` resets on every HA restart and several rooms
    fire together when the alarm panel reconnects, so the motion card reads
    24 h state history and deduplicates rooms. Alarm tiles open HA's
    `more-info` keypad (`code_arm_required`) so custom cards never handle the
    code.
  - *Kaamerad:* `camera_proxy`'s `width` parameter has no effect on these
    cameras (every still is 1920x1080). The status line checks entity states
    only, so a camera stuck at `idle` with failing stills reads "korras" in
    status and "Kaamera ei vasta" on its still. Camera motion fires every
    ~30 s and is omitted.
  - *Teler:* `_tana` counters reset after midnight (a counter last updated
    before midnight counts as 0). History before 2026-11-11 is mostly Muu
    (Telia TV).
  - *Ventilatsioon:* `status_flow_down` is shown as a neutral chip (ECO lowers
    airflow on sauna evenings); the filter has no known replacement threshold.
  - *Pergola:* the roof cover group stays `unknown` (opens `more-info`, no
    sheet); rule tiles show automation `last_triggered` (last actual action),
    not `input_datetime.pergola_vihmateade` (last notification only).

### HA bump check

Run after every Home Assistant upgrade (covers ADR-002, 005, 008, 010, 011,
013-018, 020 and 023):

- **Actions:** tap an A3 tile, a mode button and the light slider; confirm HA
  acts (`hass-action` / `handleAction`). On the house page turn a switch and
  confirm that it stays and says nothing of a failure.
- **Background and history sheet:** confirm the gradient follows HA light/dark
  (`hui-view-background.ts`), open a value's sheet and switch it to 7 and
  30 days.
- **Hero layout:** on a wide screen confirm the hero stretches beside Elekter
  (relies on `hui-sections-view`'s `.section`/`.content` and `row_span`); from
  1716 px confirm it reaches Kliima's bottom with only one canvas mounted
  (`hui-card`/`hui-section` hidden-card DOM drop); on the tablet layout
  (1440-1715 px, sidebar hidden) confirm the centre hero reaches the bottom
  with the compact strip top-left.
- **Energia, Soojuspump, Ventilatsioon (`statistics_during_period`):** step
  Päev, Nädal, Kuu and Aasta in each unit; compare a finished month's kWh
  against the month card's table and Daikin's month attribute.
- **Soojuspump stepper:** tap the shift once up and once back; confirm
  `input_number.kutte_baasnihe` receives one `input_number.set_value` per
  settled change and the unit follows (with the price step added while heating
  price control is on).
- **Pergola (`weather.get_forecasts`):** compare the forecast bars against a
  direct WebSocket `call_service` (`return_response: true`) via `ha-ws.py` and
  hover or tap an hour; a blank chart with cells intact means the call or
  response changed.
- **Valve (`history/history_during_period`):** compare a room strip, last
  motion time and door "avati" against a direct `ha-ws.py` read; blank strips
  with named rooms mean the compressed row format (`s`, `lu`) changed. Tap a
  mode on Maja and close HA's keypad without a code.
- **Kaamerad (`camera_proxy`):** stay open past a token rotation (~5 min) and
  confirm stills refresh without a flash (large still every 10 s in the
  network panel); blank stills with names mean `entity_picture` or
  `camera_proxy` changed.
- **Maja, the first view (`khe-house-page`):** the page covers HA's bar but not the
  sidebar or a dialog; its menu button (settings, last row) opens the sidebar
  (`hass-toggle-menu`); a value's dialog opens over it.
- **Teler:** compare the now card against `sensor.teleri_app` and
  `sensor.teleri_seansid`, today's total against the `_tana` counters, and
  sessions against the attribute; tap Lülita välja and cancel HA's
  confirmation.

## The house page

What it holds and where its code is are in [the dashboard as it is](dashboard.md)
([ADR-023](decisions/023-the-house-is-the-page.md)); its quirks follow. Without the
house model `ha-dashboard.py` saves nothing, as the first page would go. Without one of its files in
`~/.config/khe/` it saves nothing either, unless `--allow-missing` says it is meant.

- **A notification opens a place** by its address, `/lovelace/maja#kliima`; a test checks every one in `config/packages/`.
- **`?frames` in the address** times every flight and a scroll of each sheet on
  the device itself and shows the numbers on the page: neither HA's app nor the
  tablet's browser lends its own tools.
- **The camera's places** are `VIEWS` in `house.js`; `views` in the card's
  config changes any of them, and a view's `large` only the front on a large
  screen, where it stands closer.
- **The sheet's two rests** on a phone are scroll snap stops (`.stop`), `--drop` apart; `_low` is the
  state both screens share. The strip in Õu asks the 3D card through `scene`, `showLayer`, `showMoment` and `item`.
- **HA's own menu** opens from the settings panel, since the page covers HA's
  bar.

## The 3D house view (`house3d`)

The card (TypeScript in `card/src/`) draws with the engine package
`@khelias/house3d` and is built into `house3d/`, which is committed
([ADR-021](decisions/021-the-card-is-a-committed-bundle.md)). The model format
and the viewer API are in
[khe-house3d](https://github.com/khelias/khe-house3d) (its `AGENTS.md` and
`docs/viewer-api.md`). Deploy replaces `www/house3d/` without a restart.

### Build, cache, loading and browser state

- **Build:** after a change to `card/` or an engine bump, `npm run build`
  writes `house3d/` and `demo/model.json`; `check.sh` fails until it has.
- **Cache:** `/local` and the phone app cache aggressively. After a deploy that
  changed `house3d/`, set `?v=` on the Lovelace resource to `version` in
  `house3d/build.json` (`scripts/ha-ws.py` with `lovelace/resources/update`);
  the card passes the same version to the engine module it imports.
- **Engine updates:** a Renovate PR for `@khelias/house3d` or `three` is not
  automerged and fails the check until `npm run build` is committed to it.
- **Loading house:** while the engine starts, a house icon fills from the bottom up as the engine reports its progress (`onProgress`, engine 0.2.1): centred on the dark ground, or small in the bottom left corner over a stored poster, where it holds full until the poster goes. Without a poster it leaves at the first frame.
- **Load failure:** the card retries the engine once after 2 s with `&r=<n>`,
  then shows "Proovi uuesti" and logs `house3d: loading <engine URL> failed:`.
- **Browser state and CSP:** per-browser choices live in `localStorage`:
  `house3d-layers` (Talv defaults on 1 Nov to 31 Mar and a manual flip holds
  only for that season window), `house3d-poster:*` (cached JPEG shown while
  loading) and `house3d-car-seen:<entity>`; the baked set's files are in
  IndexedDB (`house3d-baked`), another set's dropped as it opens. Foto's KTX2 decoder requires a
  `blob:` worker, WebAssembly and `eval` (its Basis transcoder builds its
  bindings with `new Function`) in khe.ee/ha's CSP. Card options
  `lights: glow` and `tufts: false` disable Foto's real lights and lawn tufts
  on a dashboard; the full 3D view sets `tufts: false`.

### Model, placement and privacy

- **Private model:** `house3d:*` blocks live in khe-meta's
  `house/house-model.md` (`HOUSE3D_MODEL`, else the sibling checkout).
  `scripts/ha-dashboard.py` embeds everything except `showcase` into the card
  config in HA's `.storage`. It reads, validates and hashes the model with the
  package's CLI, so it needs `npm ci` here and Node 26 or later
  (`HOUSE3D_NODE` names one when `node` on PATH is older).
- **Placement:** run `scripts/house3d-place.py serve <model>` and `apply` in
  `khe-house3d`, commit the model in khe-meta and rerun `ha-dashboard.py`.
- **Surroundings (ETAK):** written offline from the whole-Estonia GeoPackage
  with `khe-house3d`'s `scripts/house3d-surroundings.py` so no external service
  learns the location. The Maa- ja Ruumiamet open-data credit shows
  automatically whenever the layer's source starts with `ETAK,`.
- **Privacy scan:** `scripts/check.sh` runs `house3d-build.py --scan --count`
  over `house3d/`, `card/`, `cards/`, `demo/`, generator modules and a fresh
  demo build whenever the real model is at hand (skipped in CI). Explicit
  `--allow-devices-key` flags allow single files rather than loosening
  patterns.

### Runtime quirks

- **Location:** the sun reads `hass.config.latitude`/`longitude` at runtime
  (never stored in card config); the standalone viewer puts the sun over the
  middle of Estonia.
- **Post-restart room glow:** every motion sensor's `last_changed` resets on
  HA restart, so at night the whole house glows for up to 15 min after a
  restart (accepted).
- **Car arrival entity:** must be the trigger-based arrival helper
  (`arrived_at`), not the Volvo `device_tracker`, whose `last_changed` moves on
  cloud outages and HA restarts and would replay the drive-in animation.

### The house in baked light (ADR-022)

The 3D cards draw the house from a set of files baked in Blender, one set a season: winter (November to
March), the winter without snow (`bare`), spring (to May), summer (to August) and autumn, and three more a season that hold Tulevik, the
neighbours or both, which the switches in Õu and on the 3D view ask for. The sets hold the real
house: they lie in HA's media folder (`house3d/<hash>/` in `/media`, a volume in khe-homelab's compose file;
signed-in users only), never in git or `www/`.
`ha-dashboard.py` names them in the cards' config from `~/.config/khe/house3d-baked.json` and leaves out
each one whose model has changed since; for a look without a set the cards show Foto. A card that could not load its set
shows Foto too and says why in the browser's console. A file with no progress in the whole set for 10 s,
or one the line broke on (after 2 s), is asked for once more before that; an HTTP error is not. In Foto the card asks for the set's `geo.json` once an hour and goes
back when it answers; a set that then fails for another reason than silence is left until a reload.

Today's season follows the snow: `binary_sensor.lumi_maas` (`config/packages/open_meteo.yaml`) turns on at 2 cm and off
under 1 cm. On, the house stands in winter in any month; off, November to March show the snowless winter (`bare`). When the sky and the sensor
disagree, `sensor.lume_paksus` has the depth it went by.

After a change to the house model (khe-meta `house/bake.sh` does step 1 for all 20, puts the family's car in and, given `AROUND`, the real neighbours), for each season and what it holds:

1. In `khe-house3d` on `main` (its bake may be newer than the release this repo pins; Node 26, `npm ci`, Blender, `basisu`), outside the
   sandbox: `bash scripts/house3d-bake-light.sh <khe-meta house-model.md> <set> --samples 256 --season <season> --with future,surroundings`
   (about ten minutes; `--with` names either layer or both, and a plain set goes without it; `--around <file>` beside
   `surroundings` bakes the real neighbours, the street and the trees in place of plain blocks, the file made as khe-meta's `house/house-model.md` says). One after another: each run rebuilds the same `dist/`.
2. `python3 scripts/house3d-media.py <set>` uploads it and writes it into the config file under its season and layers,
   which the set itself names; the others stay.

Then run `ha-dashboard.py` once. The old sets can then be deleted in HA's media browser.

The demo's sets (`demo/baked/<season>/`, about 13 MB each) are the made-up house's, so they are public and committed. They are made
the same way from khe-house3d's `tests/house3d/fixture-demo.md` into a folder of their own after a change to
that house, and then its car goes in, a minute a set: `bash scripts/house3d-car.sh tests/house3d/fixture-demo.md
<set> <khe-home-assistant>/demo/baked/<season> scripts/house3d_demo_car.py` there, the old folder moved away first; until then `house3d-build.py --demo` stops with a message, since the page would show Foto.
The build puts each under `baked/<the set's hash>/`, since khe-homelab's nginx has browsers keep those files for a
year, with `geo.bin.gz` for that nginx to send in place of `geo.bin`. A page fetches only its own season's set.
A scenario, whose day is in November, moves the sun and keeps today's season.

## HVAC integrations

The Komfovent and Daikin integration quirks (Modbus client rules, register
gotchas, the broken space-heating energy channel) name the units and their LAN
addresses, so they live in the private `khe-meta` repo under
`house/house-hvac.md`.
