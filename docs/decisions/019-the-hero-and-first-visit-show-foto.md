# ADR-019: The hero and a first visit show Foto

- **Status:** Superseded by [ADR-022](022-the-house-in-baked-light.md) (2026-12-22); accepted 2026-12-02
- **Supersedes:** [ADR-006](006-a3-front-page-live-hero.md) decision 2's style (the real style)
- **Related:** [ADR-009](009-hero-shows-the-surroundings.md), [ADR-001](001-own-3d-engine.md), [ADR-021](021-the-card-is-a-committed-bundle.md) (how the card is built now)

## Context

ADR-006 put A3's 3D hero in the real style (Päris) with the live sun,
before the Foto style existed: Päris with a photographed lawn, street and
sky and leaf cards on the trees, with a light tier for weak devices. A
browser that had not picked a style opened the full 3D view in Lihtne, the
neon wireframe. On 2026-11-27 the operator asked for Foto as the default in
Home Assistant. Measured the same day on the laptop (khe-meta
`house3d-foto-perf.md`), Foto's light tier costs about as much per frame as
Päris at phone size and up to about a third more at desktop size; the
Android tablets were not measured.

## Decision

1. **A hero is Foto at its light tier**, whatever the device, with the
   live sun and the sky of the weather forecast, its own layer switches
   and no style row (ADR-006, ADR-009). The full 3D view takes the same
   sky; the demo keeps the season's, since its forecast is made up.
   The hero is about 300 px high on an always-on dashboard, where the
   light tier's fewer leaf cards do not show; its contact shadows and
   snowfall stay off.
2. **A browser that has picked no style opens the full 3D view in Foto**,
   at the device's tier: the light one on a phone, a tablet or a weak
   device. A style picked in the Kihid sheet is still kept per browser and
   wins.
3. **The demo's scenarios show Foto**, so a scenario shows what a visitor
   gets.
4. **By day in winter the living-room tablet's hero shows a Cycles
   picture** under the live markers (amended 2026-12-02): a set made ahead
   on the laptop from the card's model (khe-house3d `house3d-stills.sh`,
   its ADR-001 point 7), picked by the sun's place, the sky and the car home
   or away, and served from a `media_dirs` folder on signed URLs, so the
   real house stays behind HA's login. The live house shows whenever the
   picture could hide something live or no longer matches: a move, the roof
   off, a picked time, a door's glow, a gate, the pergola light, the car
   driving, night, another size, camera or model. The hero goes back to its
   home view two minutes after the last touch. On every card the loading
   picture stays until the house is ready, not until the first frame.

## Alternatives considered

- **Foto's winter day alone on the tablet:** cheaper to keep, but next to
  the real light on 2026-12-02 the operator found it gloomy; three Cycles
  proofs of the hero won.
- **A scheduled job making the pictures:** no automated writer for a set
  that changes only with the house; the operator makes it again by hand.

- **Keep Päris in the hero:** cheaper by a little; the operator chose
  Foto's look.
- **Foto at the device's own tier in the hero:** the high tier's detail
  is lost at hero size and costs the most on an always-on screen.
- **Keep Lihtne for a first visit:** the wireframe is the least like the
  house.

## Consequences

- Undo: revert the commit that brought this ADR (card, tests, demo, docs)
  and the README picture's after it, and bump the Lovelace resource's `?v=`; `demo.yml` publishes the demo.
- The loading picture in Foto waits for its textures and models (the
  engine's `onLook()`), so it shows the look the household chose; on every
  load the first live frame, drawn before they arrive again, is plainer than
  the picture for a moment. The operator chose that over a picture that
  matches the first frame.
- The tablets' frame time is unmeasured; the household's look at one
  decides whether the hero stays.
- The pictures do not follow an engine bump on their own: the set is made
  again after a change to the model, the hero's size or Foto's look
  (operational notes, "The tablet's pictures"); a stale model or camera
  shows the live house. At sunset the live night takes over from the
  picture, a jump in look. Undo for decision 4: drop `pictures` from the
  tablet hero (`kodu.py`) and run `ha-dashboard.py`; the card shows the
  live house.
