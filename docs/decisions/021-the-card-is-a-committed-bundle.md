# ADR-021: The 3D card is a bundle built from the engine's package and committed

- **Status:** Accepted (2026-12-10)
- **Related:** [estate ADR-053](https://github.com/khelias/khe-architecture/blob/main/decisions/053-the-3d-house-engine-is-published-as-an-npm-package.md), [ADR-019](019-the-hero-and-first-visit-show-foto.md), [ADR-001](001-own-3d-engine.md)

## Context

The 3D engine is the npm package `@khelias/house3d` (estate ADR-053), which
says the HA card is one static bundle. Before, this repo held a copied tree
of the engine that the browser read file by file, and the card was a plain
JavaScript file beside it. Two self-hosted runners serve it: the deploy
copies `house3d/` into Home Assistant, and khe-sites built the public demo
with Python alone, on Node 24, without installing anything here (since 2026-12-24
`demo.yml` builds it on a GitHub-hosted runner, still with Python alone).

## Decision

1. **The card is TypeScript in `card/src/`, and `npm run build` writes
   `house3d/`, which is committed.** It holds a fixed-name entry
   `house3d-card.js` that defines the element and imports the fixed-name
   engine module `./house3d.js?v=<version>` with one retry, so a cached old
   entry still finds a file, and Foto's assets in `assets/`.
2. **`house3d/build.json` is the record of the build**: the version (a
   digest of the inputs and of the bundler's versions), the SHA-256 of the
   card's sources, of the build configuration and of the lock entries for
   `@khelias/house3d` and `three`, and the SHA-256 of every output file. `scripts/check.sh` fails when the
   inputs or the outputs differ from it, which keeps an integrity check on
   the served files.
3. **Toolchain bumps (Vite, TypeScript, Vitest, Playwright) are not
   inputs**, so their update PRs pass; the next change to the card or the
   engine rebuilds with them.

## Alternatives considered

- **Building at deploy:** npm on two self-hosted runners, Node 26 in
  khe-sites and more workflow changes.
- **A GitHub-hosted build that hands an artifact to the homelab job:** more
  moving parts for a bundle that changes only on a hand-merged bump.
- **Wrapping the package's prebuilt viewer page bundle:** a second copy of
  the helpers the card imports; Vite bundles `./runtime` with the card, so
  there is one three.js.

## Consequences

- The deploy stays a copy, no npm runs on the homelab runners, and the demo
  build still needs only `python3`.
- About 3 MB of git per engine version.
- A change under `card/src/` or an engine bump is not done until
  `npm run build` has written it; the check refuses the commit otherwise.
- Undo: revert the commit that brought this ADR, which brings back the
  copied engine, and bump the Lovelace resource's `?v=`.
