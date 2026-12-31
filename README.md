# khe-home-assistant

[![CI](https://github.com/khelias/khe-home-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/khelias/khe-home-assistant/actions/workflows/ci.yml)
[![Deploy](https://github.com/khelias/khe-home-assistant/actions/workflows/deploy.yml/badge.svg)](https://github.com/khelias/khe-home-assistant/actions/workflows/deploy.yml)

The Home Assistant configuration of one house, public as a reference for
anyone setting up their own: the YAML packages, a generator for the
dashboard, small tools for HA's API, and a 3D view of the house that shows
the devices in place. [Try the dashboard](https://khe.ee/ha/): the house's
own dashboard, made by the same generator, on a made-up demo house with
simulated devices and made-up history, in Estonian or English. The 3D house
fills the screen and its five places, house, rooms, climate, energy and yard,
are flights round it with that place's readings and controls over it. Watch
the car drive in through the gate, or play one of the scenarios: short
stories such as coming home, a break-in at night or rain on the pergola,
which mark what the house's real automations do.

[![The demo dashboard at khe.ee/ha: the made-up house in 3D on its snowy plot, with the indoor readings on its left, the electricity price on its right and a button that plays a story and its five places in a bar under it](docs/screenshot.png)](https://khe.ee/ha/)

## How it works

- **One package per device or concern.** The heat pump, ventilation, alarm,
  pergolas, energy prices and the TV each sit in their own file under
  `config/packages/`, with the reasoning in its header comment.
- **The dashboard is generated, not clicked together.** A Python script
  writes the whole Lovelace config through HA's WebSocket API, so the layout
  is reviewed and versioned like the rest.
- **Local first.** The ventilation unit is read over Modbus, the heat pump
  through its local API, the alarm panel through MQTT, and the pergolas
  through tuya-local, because their roof control is reachable over the LAN
  only (and they report no roof position at all).
- **The deploy checks before it copies.** A push runs `check_config` inside
  the running HA image, and only a passing configuration reaches HA.
- **Identifying data never enters the repo.** Device ids, local keys,
  addresses and names live in private storage, and every piece of code that
  needs them leaves its card or entity out when they are missing.
- **The 3D view** is generated from a private model of the house: walls,
  roofs, rooms, the yard, the neighbourhood from the national topographic
  database, and live device markers. It runs as a custom card inside HA,
  written in TypeScript on the 3D engine from
  [khe-house3d](https://github.com/khelias/khe-house3d), published to npm as
  `@khelias/house3d`.

The quirks behind each of these are in
[docs/operational-notes.md](docs/operational-notes.md).

## Run it

The configuration runs only inside Home Assistant, which the deploy checks
it against. The demo of khe.ee/ha, on its made-up house, builds and serves
locally at http://localhost:8000 (Python 3.10 or newer):

```bash
python3 -I scripts/house3d-build.py --demo demo-out && python3 -m http.server 8000 --directory demo-out
```

The check of the scripts, the 3D view, the dashboard and the demo needs
Node 26 and a `.venv` with ruff (the setup line in [AGENTS.md](AGENTS.md)),
then:

```bash
bash scripts/check.sh
```

The other commands are in [AGENTS.md](AGENTS.md).

## Where it runs

A push to `main` that changes the configuration, the 3D view or the
dashboard's own cards runs a workflow on the homelab's own runner. It validates the configuration with
`check_config` inside the running HA image, then copies it into HA's config
volume. It never restarts HA: a reload or a restart through the API makes
the new configuration live. HA's `.storage`, the recorder, the container and
its backup stay on the server and in
[khe-homelab](https://github.com/khelias/khe-homelab).

## More

- [AGENTS.md](AGENTS.md) - layout, commands, rules and how HA is operated
- [docs/dashboard.md](docs/dashboard.md) - the dashboard as it is
- [docs/operational-notes.md](docs/operational-notes.md) - integration quirks
  and the 3D view
- [docs/decisions/](docs/decisions/) - this repo's decisions: the dashboard's
  own cards, the demo, the house as the page
- [ROADMAP.md](ROADMAP.md) - where the house automation is going
- [khe-architecture](https://github.com/khelias/khe-architecture) - the
  estate this repo belongs to

## Licence

MIT, see [LICENSE](LICENSE).
