# khe-home-assistant

Workspace-wide rules (push, review, docs, estate ADRs) are in [khe-workspace
`AGENTS.md`](https://github.com/khelias/khe-workspace/blob/main/AGENTS.md).

The Home Assistant configuration of one house, public as a reference: the
YAML packages, the dashboard generator, the CLI tools around HA's API and the
3D house view. The container, its image pin, the Renovate hold on HA bumps
and the backup stay in [khe-homelab](https://github.com/khelias/khe-homelab).
This file holds rules and pointers; the reference lives in:

- [README.md](README.md) - what the repo is, for people
- [docs/dashboard.md](docs/dashboard.md) - the dashboard as it is, on one
  page: read it before the ADRs below
- [docs/operational-notes.md](docs/operational-notes.md) - per-integration
  quirks, measured behaviour and the 3D view
- [docs/decisions/](docs/decisions/) - this repo's decisions, estate-style
  ADRs (the estate's own are in khe-architecture): the 3D engine (ADR-001,
  moved to khe-house3d with the engine),
  the dashboard's own cards ([ADR-002](docs/decisions/002-own-dashboard-cards.md)),
  the demo's English ([ADR-003](docs/decisions/003-demo-in-english.md)),
  a community card trial, since dropped ([ADR-004](docs/decisions/004-bubble-card-trial.md)),
  the A3 dashboard ([ADR-005](docs/decisions/005-a3-glass-cards-history-sheet.md)),
  A3 as the front page with its hero, live-sun where it shows Foto ([ADR-006](docs/decisions/006-a3-front-page-live-hero.md)),
  A3 in the Overview with the other views to follow ([ADR-007](docs/decisions/007-a3-in-the-overview.md)),
  page cards reading daily statistics ([ADR-008](docs/decisions/008-a3-page-cards-read-statistics.md)),
  the hero with its surroundings ([ADR-009](docs/decisions/009-hero-shows-the-surroundings.md)),
  the hero beside the cards on wide screens ([ADR-010](docs/decisions/010-a3-landscape-hero-beside-the-cards.md)),
  a stepper that writes the heating shift ([ADR-011](docs/decisions/011-a3-hourly-lines-and-a-written-setpoint.md)),
  the demo as the house's own dashboard, the cards in both languages
  ([ADR-012](docs/decisions/012-the-demo-is-the-houses-overview.md)),
  a days card's sheet over 30 days, 90 days and 12 months, which no card
  opens now ([ADR-013](docs/decisions/013-days-cards-open-a-long-range-sheet.md)),
  the weather forecast read through `get_forecasts`
  ([ADR-014](docs/decisions/014-a3-reads-the-weather-forecast-through-get-forecasts.md)),
  page cards reading state history, with the house plan as a slice
  ([ADR-015](docs/decisions/015-a3-page-cards-read-state-history.md)),
  camera stills drawn from `camera_proxy`
  ([ADR-016](docs/decisions/016-a3-cards-draw-camera-stills-from-camera-proxy.md)),
  Teler's cards reading the session list, with a stacked days series
  ([ADR-017](docs/decisions/017-teler-cards-read-the-session-list-and-a-stacked-days-chart.md)),
  the hero covering the left half on four-column screens, two of three
  columns on three and the middle on the living-room tablet ([ADR-018](docs/decisions/018-a3-hero-covers-the-left-half-on-four-columns.md)),
  the house in the baked light of its season, Foto where that is missing
  ([ADR-022](docs/decisions/022-the-house-in-baked-light.md)),
  one period and one unit for Energia, Soojuspump and Ventilatsioon
  ([ADR-020](docs/decisions/020-energia-one-period-and-one-unit.md)),
  the 3D house as the dashboard's first page
  ([ADR-023](docs/decisions/023-the-house-is-the-page.md))
  and the 3D card built from the engine's package and committed
  ([ADR-021](docs/decisions/021-the-card-is-a-committed-bundle.md))
- [ROADMAP.md](ROADMAP.md) - house automation, near-term and the long form

House documentation (HA rollout, dashboard layout, HVAC protocols, energy)
is in the private `khe-meta` repo under `house/`: it names devices, LAN
addresses and metering data. Read `house/home-assistant-plan.md` before
analysing house data: its method rules are not loaded into context on their
own.

## Layout

```
cards/             the dashboard's own Lovelace cards (khe-cards.js entry point
                   loading zero-import modules under cards/parts/ with ?v= and
                   retry; ADR-002, ADR-005, ADR-008, ADR-011):
                   summary, price, tile, chips, heading, status, Energia's month
                   (ADR-008), the period, span, split, trend and payback cards on
                   one period (ADR-020), Teler's days, Soojuspump's and
                   Ventilatsioon's reading, Pergola's forecast
                   (ADR-014), Valve's motion with the house plan (ADR-015),
                   Kaamerad's stills (ADR-016) and Teler's now and watch time
                   (ADR-017), the house page, its five places and Õu's strip (ADR-023),
                   with the history sheet, their words in Estonian and
                   English by their `language` config (ADR-012); A3 draws with
                   them; deploy copies cards/ recursively to www/khe-cards/
config/            what deploy copies into HA's /config
  configuration.yaml
  packages/        one package per device or concern
  tuya_local_devices/  device definitions copied into tuya-local at HA start
demo/              the public demo: the house page, what it links to and the 3D
                   view on made-up data (ADR-012, ADR-023), on a simulated hass
                   (sim.js) with a simulated recorder (recorder.js); the
                   sections view and its cards in cards.js, charts.js,
                   icons.js, the page in demo.js and index.html, its UI
                   strings in both languages in strings.js, its scenarios'
                   player in scenario.js, the phone's "Back" over its dialogs
                   in back.js (@khelias/ui's own file, copied), its cameras' drawn pictures in
                   stills/ (picked in stills.js), its house in baked light in
                   baked/<season>/ (ADR-022); not deployed to HA
docs/              operational notes and the README screenshot
  decisions/       ADRs: NNN-slug.md, numbered from 001
card/              the 3D house card in TypeScript (src/) on the engine
                   package @khelias/house3d, and build.mjs, which writes
                   house3d/ and demo/model.json (ADR-021)
house3d/           the card's committed build, never edited by hand: the entry
                   house3d-card.js, the engine module house3d.js, Foto's
                   assets/ and build.json (version and hashes)
scripts/           dashboard/ package (entities.py as the single source of house
                   entity ids, primitives.py, view modules kodu/energia/climate/
                   security/media/settings, overview.py and trial.py, no I/O;
                   ADR-005 to ADR-020, ADR-023),
                   ha-dashboard.py (reads the private inputs, saves live(): the
                   house page, then what it leads to),
                   dashboard_demo.py (the demo's made-up entities, texts,
                   series and recorder profiles for the same config),
                   dashboard_demo_en.py (its
                   English, ADR-003), dashboard_scenarios.py (the demo's
                   scenarios),
                   house3d-media.py (puts a baked house into HA's media folder, ADR-022),
                   house3d_set.py (a baked house's files and hash, for it and the demo build),
                   ha-ws.py (HA WebSocket commands from the CLI),
                   house3d-build.py (the demo build, and the viewer build and
                   privacy scan through the engine's CLI), house3d_cli.py
                   (runs that CLI with Node 26 or later: the model, its hash,
                   validation),
                   demo-stills.mjs (draws demo/stills/ with the engine),
                   pv-sim.py (rooftop PV, battery and EV simulation against
                   the Estfeed hourly load), check.sh, install-hooks.sh
tests/house3d/     3D card and demo tests: the demo build (Python unittest);
                   the card, the demo dashboard, its recorder and scenario
                   player (Vitest) on the package's made-up houses
                   (fixture-model.md, fixture-demo.md)
tests/browser/     the built demo, and the house page on its data, in Chromium
                   and WebKit (Playwright)
tests/dashboard/   dashboard generator, demo catalogue and scenario tests
                   (Python unittest, split by view area over helpers.py)
tests/cards/       the dashboard cards' pure helpers and module invariants
                   (cards-*.test.mjs by area over cards-harness.mjs, node:test),
                   on recorder responses captured from the house in fixtures/
```

## Commands

- Setup once after cloning: `python3 -m venv .venv && .venv/bin/pip install
  "$(grep -m1 -o 'ruff==[0-9.]*' .github/workflows/ci.yml)"` (the version
  `ci.yml` pins, which Renovate bumps; `.venv/Scripts` on Windows), then
  `bash scripts/install-hooks.sh` for the gitleaks pre-commit hook. Node 26
  (`.nvmrc`); `check.sh` runs `npm ci` itself when the lock file moved.
- `bash scripts/check.sh` is the whole check: `bash -n` on every
  `scripts/*.sh`, the TypeScript check, Vitest, `house3d/` against its
  `build.json`, the dashboard cards' tests, the Python tests, the privacy
  scan of the demo when the real model is at hand (skipped in CI) and ruff
  lint and format over `scripts/`. It runs everything and exits 1 if anything
  failed. CI runs it with `RUFF=ruff`, the workspace commit gate before each
  commit.
- `npm run build` rebuilds `house3d/` and `demo/model.json` after a change to
  `card/` or an engine bump; the check fails until it has run.
- `npm run test:browser` builds the demo and drives it in Chromium and WebKit
  (`npx playwright install chromium webkit` once). Not part of the check: CI
  runs it on a pull request, one job, `Browser tests`, answering for its parts.
  The tests that load the real 3D house (tag `@house`) run in Chromium on a Mac
  runner there, since on Linux its software GPU takes minutes over the house.
- `node scripts/demo-stills.mjs` redraws the demo cameras' pictures, on a
  machine with a GPU: run it after a change to the demo house or to Foto's
  look.
- The demo house's baked light is remade, all four seasons and the snowless winter, after a change to it (the demo build stops until then), from khe-house3d
  ([notes](docs/operational-notes.md#the-house-in-baked-light-adr-022)).
- `ruff check --fix scripts && ruff format scripts` before committing Python.
- `python3 -I scripts/house3d-build.py --demo OUTDIR` builds the demo from the
  made-up demo house only (the committed `demo/model.json`): the built card
  and engine from `house3d/`, the dashboard cards, `demo/` and the generated
  dashboard, states,
  series and recorder profiles, in Estonian and as `*.en.json` in English,
  which the demo shows with `?lang=en` ([ADR-003](docs/decisions/003-demo-in-english.md),
  [ADR-012](docs/decisions/012-the-demo-is-the-houses-overview.md)). `demo.yml`
  publishes it on a push to `main` that changes it, at `khe.ee/ha/demo/`, which
  khe-sites' <https://khe.ee/ha/> shows in a window. That page has the header,
  the language buttons and the consent banner, so the demo opened alone under
  `/ha/demo/` goes there, and a link that leaves the demo has `target="_top"`.
- The engine is [khe-house3d](https://github.com/khelias/khe-house3d), taken
  as the npm package `@khelias/house3d`, pinned exactly with the `three` it is
  tested with ([estate
  ADR-053](https://github.com/khelias/khe-architecture/blob/main/decisions/053-the-3d-house-engine-is-published-as-an-npm-package.md)).
  An engine change is a release there and a bump here: change the pin,
  `npm install`, `npm run build`, `npm run test:browser`, and after the deploy
  the Lovelace resource's `?v=`.
- `ha-ws.py` and `ha-dashboard.py` import `websockets`, and `pv-sim.py`
  needs numpy and scipy (plus websockets for its `fetch`). The `.venv` above
  carries only ruff; run those scripts from a venv that has them.

## Rules

1. **Public repo: nothing secret or identifying.** No tokens, device ids,
   local keys, LAN addresses of house devices, coordinates, family names or
   room names. Those live in khe-meta `house/` and in the untracked
   `~/.config/khe/*.json` files; the header comment of
   `scripts/ha-dashboard.py` says which file carries what, and every
   consumer degrades to leaving the card out when a file is missing (the dashboard
   save then stops unless `--allow-missing`). The
   gitleaks hook covers secrets; personal-data patterns are caught by the
   khe-workspace commit gate and, on a pull request, by CI's required scan; names and street addresses by nobody.
2. **The 3D view and the demo carry no house data.** The model is khe-meta's
   `house/house-model.md`. Run `scripts/house3d-build.py --scan <model>
   house3d/ card/` with the real model before every commit that touches
   them, and before publishing anything built from the model.
   `check.sh` scans `house3d/`, `card/`, `cards/`, `demo/`,
   `scripts/dashboard_demo.py`, its English, `scripts/dashboard_scenarios.py`,
   every module under `scripts/dashboard/` except `entities.py`, the cards'
   test fixtures and the whole fresh demo build with `--count` whenever the
   model is at hand (the main checkout's khe-meta or `HOUSE3D_MODEL`), so the
   commit gate covers the demo; CI has no model. What the demo's models and
   the engine module may carry anyway (a `devices` key) is allowed per file in
   `check.sh` and `house3d-build.py`, with the reason, not by loosening a
   pattern. The ids and labels the scan flags are spelled once, in
   `scripts/dashboard/entities.py`, and the demo takes them from there.
3. **Modules under `cards/parts/` import nothing**
   ([ADR-002](docs/decisions/002-own-dashboard-cards.md)); the card module
   tests enforce it. The 3D card is bundled, so its modules import freely.
4. **Fork PRs can reach the homelab runner**, since the deploy runs there:
   approve a fork run as the workspace `AGENTS.md` says ([estate
   ADR-023](https://github.com/khelias/khe-architecture/blob/main/decisions/023-agent-pushes-where-its-session-allows.md)
   point 5).

## Deploy

A push to `main` that touches `config/`, `house3d/` or `cards/` runs `deploy.yml` on
the homelab runner, which copies `house3d/` as committed (CI's check against
`build.json` is its integrity check). A throwaway container of the running HA image (no
network, entrypoint `sh`, so no second HA starts) checks that the volume
holds `.storage`, runs `check_config` on a copy of `config/`, then replaces
`configuration.yaml`, `packages/`, `tuya_local_devices/`, `www/house3d/` and
`www/khe-cards/` in HA's config volume `homeassistant_ha_config`. **Deploy never restarts
HA**: that stays the API step below. If the volume does not exist, deploy
fails instead of creating an empty one.

What stays in khe-homelab: the compose file and the volume definition, the
image pin and the Renovate hold on HA bumps, `backup.sh` (which covers
`.storage`, `custom_components/` and the recorder) and the host's security
model in its `SECURITY.md`.

Automated writers
([estate ADR-007](https://github.com/khelias/khe-architecture/blob/main/decisions/007-automated-writers.md)): Renovate
automerges GitHub Actions minor and patch updates, digests and pins
(`renovate.json`) once a release is three days old, and every merge to `main` that touches `config/`,
`house3d/` or `cards/` deploys the config. It never automerges `@khelias/house3d` or `three`
([estate
ADR-053](https://github.com/khelias/khe-architecture/blob/main/decisions/053-the-3d-house-engine-is-published-as-an-npm-package.md));
the agent merges a bump of either and then moves the Lovelace resource's `?v=`. The
way back is to revert the commit on `main` and push: the revert is a new config deploy, and HA keeps running
what it loaded last until a restart or reload, so restart or reload it
after the revert lands.

## Working on Home Assistant

HA is operated through its API: not the UI, not SSH. Reads the agent makes
directly, and it puts its own change live unasked: the reload or restart the
change needs, a new helper's first value, the card's `?v=`, a dashboard whose
look the operator has approved. Any other write asks the operator first, above
all one that heats, moves, opens or switches something in the house; an
approval covers that task only.

- **Token:** a long-lived token in `~/.config/khe/ha-token` on the operator's
  machine and on agent-vm, mode 600. Read it inside scripts; never print or
  commit it. On agent-vm the Bash sandbox hides the token and the LAN from
  every command but `ssh`, `scp` and `ha-ws.py` / `ha-dashboard.py` run from the
  checkout's `.venv` by its full path, so REST calls with curl do not work
  there and the WebSocket script is the way in; each run asks the operator
  ([khe-homelab `infrastructure/agent-vm.md`](https://github.com/khelias/khe-homelab/blob/main/infrastructure/agent-vm.md),
  [estate ADR-027](https://github.com/khelias/khe-architecture/blob/main/decisions/027-attended-and-unattended-agent-tiers.md)).
- **REST** for states, service calls, `POST /api/template`, diagnostics and
  `POST /api/services/homeassistant/restart` (back in ~10 s; wait another
  ~40 s before trusting a state read). **WebSocket** (`/api/websocket`) for
  the entity and device registries, config entries, dashboards and the
  Marketplace (`marketplace/*`, HACS until HA 2026.11),
  sent with `scripts/ha-ws.py '{"type": "..."}'`, which handles auth and ids.
  Host and port are in `scripts/ha-dashboard.py` and `scripts/ha-ws.py`.
- **Config lives in git, not on the VM.** Edit `config/packages/*.yaml`,
  commit, push (the agent, where its session allows), deploy copies it into the volume, then
  restart or reload HA through the API. Deploy replaces
  `configuration.yaml`, `packages/`, `tuya_local_devices/`, `www/house3d/`
  and `www/khe-cards/` in the volume, so a hand edit there is lost at the
  next deploy.
- **YAML platforms need a restart, not a reload:** `input_*`, `rest:`,
  `shell_command:` and the group `cover:`/`light:` platforms. Automations and
  templates reload, but a template reload blanks the trigger-based price
  sensors until the hourly tick: follow every `template/reload` at once with
  `POST /api/events/khe_price_refresh`
  ([notes](docs/operational-notes.md#reloads-restarts-and-prices)).
- **Helpers come up at their minimum.** Set the first value through the API;
  `initial:` would overwrite the household's choice on every restart.
- **The dashboard is generated**: `dashboard.live()` makes it and
  `scripts/ha-dashboard.py` saves it ([as it is](docs/dashboard.md),
  [notes](docs/operational-notes.md#the-house-page)). HA adds sections to the stored
  config by itself when a new device appears. Before rerunning, diff the
  generator's output against the live config: load `ha-dashboard.py` with
  `importlib` (it needs no `websockets` until it saves), dump
  `local_config()`, compare with a WebSocket `lovelace/config` read. The
  public demo is the same `live()` with the 3D view, on made-up inputs
  ([ADR-012](docs/decisions/012-the-demo-is-the-houses-overview.md)), so a
  new entity id needs an entry in `dashboard_demo.CATALOGUE` (the dashboard
  tests name it), a statistic an A3 card reads a profile in
  `demo_recorder()`, and a new templated card a sample text in `TEXTS`. The
  demo is English too, so a new visible string needs its English line in
  `scripts/dashboard_demo_en.py` (`EN`, a state word in `WORDS`, a sample
  text in `TEXTS_EN`, a template's `tekst` or `hinnang` in `ATTRS`); the
  demo build's `KeyError` names it. A card's own words need both of the
  card's language tables; the card tests fail on a missing key.
- **A demo scenario labels a step as an automation only for what a real
  automation does.** `scripts/dashboard_scenarios.py` may tell any story with
  the demo's devices, but a step that carries an alias touches only entities
  that automation's `actions:` in `config/packages/` name, and a step with no
  action follows one that set its trigger; `tests/dashboard/test_dashboard_scenarios.py`
  enforces it, so a renamed alias or changed actions fail it too. A new
  caption needs its English in `dashboard_demo_en.EN`.
- **A redesigned view uses the repo's own cards**
  ([ADR-002](docs/decisions/002-own-dashboard-cards.md)), `cards/khe-cards.js`:
  the house page is one
  ([ADR-023](docs/decisions/023-the-house-is-the-page.md)); Süsteem and the
  settings subviews are stock cards. A change
  to the cards bumps `KHE_CARDS_VERSION` and the resource's `?v=`
  ([notes](docs/operational-notes.md#dashboard-cards-cards)).
- **The house is the House room of the KHE family**
  ([estate ADR-035](https://github.com/khelias/khe-architecture/blob/main/decisions/035-family-shell-and-design-check-with-its-exceptions.md)):
  its accent (`house`) and its ground (`house-ground`) are in khe-sites'
  `DESIGN.md`. The house drawing and Home Assistant's dashboard keep their
  own look (ADR-035 points 1 and 9):
  the dashboard may use glass, blur, gradients and its own controls, and
  honours reduced transparency and reduced motion. The family shell around
  the house, the `/ha/` demo's header, follows ADR-035; this repo is outside
  the family's design check (`khe-design-lint`), its npm project building only
  the 3D card. On
  `/ha/` the header takes the dark family values until the 3D view has a
  light theme.
- **Keep the house idiom in a new view**, and read two existing views first.
  A row is a `horizontal-stack` of 2-4 vertical tiles or `third()`, never a
  lone full-width tile; full width is for charts, forecast cards and alerts.
  Each number appears once (turn off a forecast card's `show_current` when a
  tile already carries the value). Badge labels are short and still say what
  they control. The front page holds what is done daily; per-side controls,
  rare settings and diagnostics go on a `subview` behind a "Seaded" badge. A
  `note()` truncates to one line, so longer text needs a markdown card.
  The house page is the exception: five places round the 3D house, with a
  history sheet per value
  ([ADR-023](docs/decisions/023-the-house-is-the-page.md)).
- Read the integration's section in `docs/operational-notes.md` before
  touching it.

All content in English, except user-facing Estonian strings in the
dashboard, packages and the 3D view.
