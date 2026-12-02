# ADR-018: On four-column screens A3's hero covers the left half

- **Status:** Accepted (2026-11-17); amended (2026-11-27): the demo takes the layouts at its own column counts, and decision 4 adds a layout for three columns, and the demo widths are its window's on khe.ee; amended (2026-12-02): decision 5 puts the house in the middle from 1440 to 1715 px, for the living-room tablet
- **Related:** supersedes [ADR-010](010-a3-landscape-hero-beside-the-cards.md) decision 1 from 1364 px (decisions 1, 4 and 5 here) and extends its decision 3; [ADR-005](005-a3-glass-cards-history-sheet.md), [ADR-012](012-the-demo-is-the-houses-overview.md)

## Context

With ADR-010's layout a 1720 px screen gives the hero one column of four,
about 400 x 390 px, the same weight as Elekter, with the chips wrapping
under it. A prototype in the demo tried three forms: the chips over the
canvas (the house did not grow and the chips covered its front), the hero
two columns wide with Kliima under it (A), and the hero two columns wide
and three rows high, with Elekter and Juhtimine beside it and Kliima two
columns wide under them (B). The household chose B: at 1720 x 900 the
house is about 821 x 594 px, twice the size, the chips fit on one line,
and about 130 px scrolls at 813 px high.

B works only at four columns. HA clamps `column_span` to the column count,
so at two columns the hero would become the full-width strip ADR-010
removed, and at three the grid leaves a hole under it. HA has no span per
width.

Read from HA frontend 20261028.5 (HA 2026.11):

- `hui-card` removes a hidden card's element from the DOM
  (`_setElementVisibility`, unless the card sets `connectedWhileHidden`), so
  a hidden 3D card disconnects and unmounts its WebGL view.
- `hui-section` hides itself when all its cards are conditionally hidden,
  and `.section:has(hui-section[hidden])` is `display: none`, so such a
  section takes no grid cell. A section's own `visibility` keeps its cards
  connected.
- The view's grid flows by row unless `dense_section_placement` is set (it
  is not), so with B's spans Kliima lands in row 3, columns 3 and 4.
- The column count is `floor((content - 64 + 32) / 352)` clamped to
  `max_columns`. Four columns need 1440 px of content; HA's open sidebar is
  256 px, and HA measures the content without the scrollbar while a media
  query measures the viewport with it.

## Decision

1. **B from 1716 px, ADR-010's layout below.** 1440 px of content plus the
   256 px sidebar plus up to 20 px of scrollbar: from 1716 px the view has
   four columns whatever the sidebar does. Below, ADR-010's layout stays
   except in decision 4's and decision 5's bands; the phone does not
   change.
2. **Every layout is in the view, every card of each under HA's screen
   conditions** (here `(min-width: 1716px)` and its complement), keeping any
   visibility a card already had. The first section, ADR-010's, and its
   counterpart, two columns wide and three rows high, come first; Kliima is
   there twice, one column and two columns wide, after Juhtimine. A hidden
   card leaves the DOM, so one 3D view runs at a time, and a section of
   hidden cards takes no cell, so each layout's grid is as if the others
   were not there.
3. **The hero's stretch gets a second rule, `stretch: "beside"`.** The 3D
   card grows until its section ends where the lowest section right of it
   ends, counting those that start at or below its top (Elekter,
   Juhtimine and Kliima), never past the screen and never under its
   `height` box. A section measures to its content, not to the rows it
   spans, so Kliima in the hero's third row starts below the hero's section
   until the hero has grown, and a bound at the section's bottom would
   leave Kliima out. `stretch: true` keeps ADR-010's same-row rule. The
   height is floored, so a section a fraction of a pixel taller than the
   rows it spans cannot grow them, and the sections beside it, step by
   step.
4. **On three columns the hero is two columns wide and one row high**,
   from 1364 to 1439 px, where the view has three columns whatever the
   sidebar does (1088 px of content with the sidebar and the scrollbar,
   under 1440 px without them). Elekter is beside it, Kliima two columns
   wide under it and Juhtimine beside Kliima, so the grid has no hole
   while B's order leaves one beside Juhtimine. Its hero keeps `stretch:
   true` and grows to Elekter. Elekter is there twice, two rows high for
   the other layouts and one row high here, and Kliima three times; this
   layout's cards are under `THREE`, the rest of ADR-010's under
   `NOT_THREE` too.
5. **From 1440 to 1715 px the house is in the middle** (`MIDDLE`), for the
   living-room tablet: a Galaxy Tab at 1480 x 924 px with the sidebar
   hidden, where HA gives four columns and ADR-010's layout left the house
   one column wide and a third of the screen empty. Three sections show
   only there: the controls on the left (one column, the pergola last), the
   hero two columns wide with `stretch: true`, and the numbers on the right
   (one column: the price, the four climate tiles two by two and Süsteem).
   - No headings in this band: they cost a row each, and the phone and the
     other bands keep theirs. The Kliima and Elekter heading links go with
     them; both views stay one tap away in the view tabs.
   - Presence and alarm sit over the hero's top-left corner as the chips
     card's `part: 'compact'`, passed as the 3D card's `overlay`: an
     initial per person after a dot, green at home and grey away (two
     letters when names share the first), a small
     button per alarm and a fault chip only while a fault is on, the ETAK
     credit under it and the 3D buttons top-right. The overlay element is
     made once its type is defined, since `khe-cards.js` is a separate
     resource that may still be loading, and kept across the 3D card's
     re-renders.
   - The "Kodu" title and the outdoor temperature beside it go: the hero's
     thermometer pin shows that value, and tapping it opens HA's more-info
     instead of the chips card's statistics sheet.
   - The hero sets the 3D card's `home_margin` to 4%, so the house fills
     its nearly square column, the yard's edges cropped. The engine keeps
     its low home view on such a frame; the high one is for frames below
     0.8 wide to tall.
   - The controls, Elekter and Kliima of the other layouts are under
     `NOT_MIDDLE` too, so each value and control shows once at every width.

## Alternatives considered

- **A, the hero two columns wide with Kliima under it:** the house grows
  less, and Kliima's tiles sit under the house instead of with the other
  cards.
- **The chips over the canvas:** the house did not grow and the chips
  covered its front. Decision 5 takes this form anyway: there the house is
  two columns wide at full height, and the compact strip is one 44 px row
  in the sky over the roof, not the full chips over the front.
- **B at every width from two columns:** HA's clamp turns it into a
  full-width strip at two columns and a hole at three.
- **Section `visibility` for the two layouts:** it keeps the cards
  connected, so two WebGL views would run.
- **`dense_section_placement` to fill B's hole at three columns:** it
  fills a hole by moving a later section up, out of the reading order, and
  it is a view setting, so it acts at every width.
- **One stretch rule reading the grid's rows:** the sections whose rows
  overlap the hero's, from the section's `grid-row-end` span and the
  view's resolved `grid-template-rows`. It would serve both layouts without
  a mode, but it reads more of HA's grid internals than the sections'
  rects, and those change with the frontend.
- **A card of our own reading HA's column count:** it could pick the
  layout exactly, but it would replace HA's sections and their editor with
  our own layout code, the trade ADR-010 already turned down.

## Consequences

- From 1440 to 1715 px with the sidebar open, and from 1440 to 1459 px
  with a classic scrollbar, HA gives three columns, and decision 5's
  sections wrap: the controls and the hero on the first row, the numbers
  under them. A screen condition cannot see the sidebar.
- Crossing 1716 px swaps one hero for the other, so the layer switches and
  camera a visitor set on the hero start over; they are not stored anyway
  (ADR-009).
- The stored dashboard carries four hero configs, Elekter and the controls
  twice and the climate tiles four times. HA's edit mode shows every layout
  at once, with a WebGL view per hero.
- The demo's numbers (the hero 828 x 681 px at 1720 x 900, ending 24 px
  above the screen's bottom) come from the demo, which has no sidebar; with
  HA's sidebar open the hero is about 680 px wide.
- The demo has no sidebar, so its view has three columns from 1056 px and
  four from 1408 px. `dashboard_demo` rewrites the screen conditions to
  those widths plus 20 px of scrollbar, so a laptop gets decision 4's
  layout from 1076 px and decision 5's from 1428 px; B keeps HA's 1716 px,
  so the demo shows all four layouts. Without a scrollbar, from 1408 to
  1427 px, the demo has four columns and decision 4's layout, the fourth
  column empty.
- On khe.ee the demo runs in a window on khe-sites' `/ha/` page, so these
  are the window's widths: the page keeps 40 px a side and a 1 px border,
  and a screen gets B from about 1798 px, decision 5's layout from about
  1510 px and decision 4's at 1440 px.
- In the house, decision 4 covers a band of 76 px. Other screens with
  three columns keep ADR-010's layout, such as a 1180 px tablet with the
  sidebar collapsed. The household uses the living-room tablet and phones,
  and on a laptop the sidebar folds away, so a card that reads HA's column
  count stays turned down (2026-11-27, 2026-12-02).
- At 1480 x 924 px the right column of decision 5 is about 50 px taller
  than the screen with the demo's texts, so Süsteem's last line needs a
  scroll; the household kept it there rather than moving Süsteem under the
  controls (2026-12-02).
- Each hero carries the model inline, so the stored view holds it four
  times; a hidden hero starts no WebGL view.
- A section added later right of the hero, under Kliima, would pull the
  hero down to the screen's bottom too.
- An HA bump checks, on a screen of at least 1716 px, that the hero still
  reaches past Elekter to Kliima's bottom and that the page has one canvas,
  and on the tablet that the hero in the middle reaches the screen's bottom
  with the compact strip in its top-left corner.
- Undo: revert the commit, bump the resource's `?v=` and run
  `ha-dashboard.py`.
