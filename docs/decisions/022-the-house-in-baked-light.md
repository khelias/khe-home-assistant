# ADR-022: The house is drawn in baked light, Foto where that is missing

- **Status:** Accepted (2026-12-22; amended 2026-12-23: a set for each season, and more with Tulevik and the neighbours; 2026-12-24: today's season follows the snow, and winter without it has a set of its own; 2027-01-02: the neighbours are the real ones); on the house page the switches of decision 2 are in Õu ([ADR-023](023-the-house-is-the-page.md) decision 7)
- **Supersedes:** [ADR-019](019-the-hero-and-first-visit-show-foto.md)
- **Amends:** [ADR-006](006-a3-front-page-live-hero.md) decision 2 (the live sun), [ADR-009](009-hero-shows-the-surroundings.md) (the neighbours)
- **Related:** khe-house3d [ADR-003](https://github.com/khelias/khe-house3d/blob/main/docs/decisions/003-a-theme-drawn-from-baked-light.md) (the engine's `baked` theme), [ADR-021](021-the-card-is-a-committed-bundle.md)

## Context

ADR-019 made Foto the look and gave the living-room tablet Cycles pictures by day in winter; the
pictures never went live. On 2026-12-22 the operator approved a trial: the winter house as a lit
model on a dark base, its light worked out ahead in Blender. On the phone it opened in about 2 s
against Foto's 5, on the tablet in under 1 s against 4 to 6, and turned at 60 frames a second.

## Decision

1. **Every 3D card shows the baked house when it can.** That is when today's season has a set in Home Assistant
   made from the card's own model: winter (November to March), spring (to May), summer (to August) and autumn each
   have their own, and so has a snowless winter (`bare`: bare trees, a pale lawn, the festive lights). It shows Foto when the season has no set, the set is of another model or does not load, or Talv
   is switched off in winter; switched on in another season it shows winter's set. The season is that of the day shown:
   today's, the one the day slider stands on, or on the house page the one picked in Õu. Today is winter when snow lies, in
   whatever month, and November to March without it are `bare` (`snow` in the card's config, a sensor of the snow depth at
   the house); another day, or a card with no such sensor (the demo), goes by the month. A scene (the demo's stories) moves the sun, not the season.
2. **What the house does not have is a switch away.** Ümbrus (the neighbours) and Tulevik start off; switching either on takes
   the season's set that holds just those switched on, a set of its own, since snow, shadows and lamplight fall
   differently on the house then, and Foto where there is no such set, until it is off again or the season ends (on the house page also until it loads again, ADR-023). In the
   house's own sets the neighbours are the real ones: their houses, the street, the trees and the ground the lot runs into, baked with it from data the
   bake is given (khe-house3d ADR-003 point 12); a set baked without that data has plain blocks and no street. The cameras' view fans are in no set. So from April to October the
   neighbours are off to start with too, where Foto had shown them. The fans have no switch of their own there and show whenever Foto does.
3. **The look picker goes**, and a look stored by a browser is ignored. Lihtne and Päris stay in the engine.
4. **The set never leaves the house's login.** It holds the real house, so it lies in HA's media folder,
   which answers a signed-in user only, never in `www/` or a repo. HA serves media only under an
   image's name, so each file ends in `.png`. The card keeps the files in the browser (IndexedDB).
   A made-up house's set holds nobody's home (added 2026-12-23): the demo's lie in `demo/baked/<season>/` and are read by plain
   address (`baked: { url, model, seasons }`), which khe.ee's content security policy lets through where it stops the blobs above.
5. **The Cycles pictures go**, with their code.

By day and by night the light is one fixed sun and one fixed moon: the sun does not move with the
minute and the weather does not change the sky while the baked house shows. The change from day to
night still follows the sun.

## Alternatives considered

- **`/local`** for the files: simplest and cached by the browser, but it answers without a login.
- **A `media_dirs` folder under `/config`**: HA refuses to start its config while the folder is missing, and the
  backup would carry files a bake makes again. The default folder, `/media`, is a volume of its own in khe-homelab's
  compose file, so a new container keeps it.
- **Keep the picker**: three looks to maintain for one the household uses.

## Consequences

- A change to the house model needs a new bake of every set, four each for the four seasons and the snowless winter and about ten minutes each on the laptop; until then the cards show Foto
  (operational notes, "The house in baked light").
- More hours of the day are a later part. The demo has the five plain sets alone, so its Ümbrus and Tulevik take Foto: fifteen more
  would add about 175 MB to this repo.
- Undo: delete `~/.config/khe/house3d-baked.json` and run `ha-dashboard.py --allow-missing`; the cards show Foto.
