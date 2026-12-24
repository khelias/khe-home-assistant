// The card's own CSS, in its shadow root. The last rules give the engine's overlay the colours and
// fonts v1 had inside it: the engine's OVERLAY_STYLE reads them as variables and selects on
// .h3d, .h3d-narrow and .h3d-real, which the card sets on its .view.
export const STYLE = `
:host { display: block; height: var(--house3d-height, 480px); }
/* what the button bar top right leaves for the top left corner */
.wrap { --bar-room: 84px; }
.wrap.to-full { --bar-room: 132px; }
.wrap { display: block; position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: var(--ha-card-border-radius, 12px);
  --ink: #e4ecff; --muted: #8a9bc2; --line: #6fe3ff; --amber: #ffc56e; --alert: #ff8b7b; --bg: #060c1b;
  --glass: rgba(26, 30, 42, 0.62); --glass-edge: rgba(255, 255, 255, 0.2); --row: rgba(255, 255, 255, 0.08); --pressed: rgba(255, 255, 255, 0.92);
  --blur: blur(16px);
  color: var(--ink); font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", var(--paper-font-body1_-_font-family, system-ui), sans-serif; }
:host([panel]) .wrap { border-radius: 0; }
.view { position: absolute; inset: 0; }
.loadhouse { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; transition: opacity 0.3s ease; }
.loadhouse.gone { opacity: 0; }
.loadhouse svg { grid-area: 1 / 1; width: 72px; height: 56px; fill: var(--line); }
.loadhouse .empty { opacity: 0.15; }
.loadhouse .full { clip-path: inset(calc((1 - var(--done, 0)) * 100%) 0 0 0); transition: clip-path 0.3s ease-out; }
.loadhouse:not(.run) .empty { animation: breathe 2.2s ease-in-out infinite; }
@keyframes breathe { 50% { opacity: 0.4; } }
/* the engine's room labels sit stacked in the corner until its first frame */
.wrap:has(.loadhouse:not(.gone)) .h3d-overlay { visibility: hidden; }
.loadhouse.small { place-items: end start; padding: 12px 12px calc(12px + env(safe-area-inset-bottom, 0px)) calc(12px + env(safe-area-inset-left, 0px)); }
.loadhouse.small svg { width: 24px; height: 19px; }
.poster { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; transition: opacity 0.3s ease; }
.poster.gone { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .loadhouse:not(.run) .empty { animation: none; } .loadhouse, .loadhouse .full, .poster { transition: none; } }
/* glass: what stays still blurs what is under it; the moving markers are the engine's, unblurred */
.bar, .sheet, .campanel, .credit span { background: var(--glass); -webkit-backdrop-filter: var(--blur); backdrop-filter: var(--blur);
  border: 0.5px solid var(--glass-edge); box-shadow: 0 16px 48px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1); }
.bar { position: absolute; top: 12px; right: 12px; display: flex; align-items: center; padding: 4px; border-radius: 999px; }
.seg { display: flex; padding: 3px; gap: 2px; background: var(--row); border-radius: 999px; }
.bar .seg { padding: 0; background: transparent; }
.seg button, .icon-btn { font: inherit; font-size: 14px; font-weight: 600; line-height: 1; color: rgba(255, 255, 255, 0.75); background: transparent; border: 0; border-radius: 999px; padding: 0 16px; height: 44px; cursor: pointer; white-space: nowrap; }
.seg button[aria-pressed="true"], .now[aria-pressed="true"] { color: #10131a; background: var(--pressed); }
.icon-btn { display: grid; place-items: center; width: 44px; padding: 0; color: rgba(255, 255, 255, 0.85); }
.icon-btn svg { width: 20px; height: 20px; }
button:focus-visible, .credit summary:focus-visible { outline: 2px solid var(--amber); outline-offset: 2px; }
.sheet[hidden] { display: none; }
.sheet { position: absolute; top: 72px; right: 12px; width: 320px; max-height: calc(100% - 88px); overflow: auto;
  border-radius: 24px; display: grid; gap: 14px; padding: 16px; box-sizing: border-box; }
.head { display: grid; grid-template-columns: 1fr 40px; gap: 12px; align-items: start; }
.head h2 { margin: 0; font-size: 19px; font-weight: 600; line-height: 1.2; }
.head p { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
.close { width: 40px; height: 40px; margin: -6px -6px 0 0; border-radius: 20px; border: 0; background: var(--row); color: var(--ink); cursor: pointer; display: grid; place-items: center; }
.close svg { width: 18px; height: 18px; }
.list { display: grid; gap: 6px; }
.list button { display: grid; grid-template-columns: 22px 1fr auto; gap: 10px; align-items: center; text-align: left; width: 100%; min-height: 44px;
  font: inherit; font-size: 14px; line-height: 1.2; color: var(--ink); background: var(--row); border: 0; border-radius: 14px; padding: 10px 12px; cursor: pointer; }
.list button svg { width: 18px; height: 18px; color: rgba(255, 255, 255, 0.8); }
.list button.on svg { color: var(--amber); }
.list button.alert svg { color: var(--alert); }
.list .st { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
.empty { color: var(--muted); }
.pv { margin: 0; padding: 10px 12px; border-radius: 14px; background: var(--row); font-variant-numeric: tabular-nums; }
.facts { margin: 0; padding-left: 18px; display: grid; gap: 6px; }
.list.switches button { grid-template-columns: 1fr auto; }
.sw { position: relative; width: 44px; height: 26px; border-radius: 13px; background: rgba(255, 255, 255, 0.16); transition: background-color .15s; }
.sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); transition: transform .15s; }
[aria-checked="true"] .sw { background: var(--line); }
[aria-checked="true"] .sw::after { transform: translateX(18px); }
@media (prefers-reduced-motion: reduce) { .sw, .sw::after { transition: none; } }
.row { display: grid; grid-template-columns: 1fr auto; gap: 10px; align-items: center; }
.sheet .seg button { height: 34px; padding: 0 12px; font-size: 13px; }
.slider { display: grid; gap: 6px; }
.slider output { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.slider input { width: 100%; margin: 0; accent-color: #fff; }
.now { justify-self: start; font: inherit; font-size: 13px; font-weight: 600; line-height: 1; color: var(--ink); background: var(--row); border: 0; border-radius: 999px; padding: 0 14px; height: 34px; cursor: pointer; }
.msg { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 16px; color: var(--muted); text-align: center; background: var(--bg); }
.msg small { font-size: 12px; opacity: .8; }
.msg .now { justify-self: center; }
.credit { position: absolute; z-index: 0; top: 0; left: 0; max-width: 100%; display: flex; align-items: center; font-size: 11px; line-height: 1.3; color: var(--ink); }
.credit summary { list-style: none; display: grid; place-items: center; width: 44px; height: 44px; flex: none; cursor: pointer; opacity: .75; border-radius: 999px; }
.credit summary::-webkit-details-marker { display: none; }
.credit summary svg { width: 18px; height: 18px; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.7)); }
.credit[open] summary, .credit summary:hover { opacity: 1; }
.credit span { padding: 5px 10px; border-radius: 10px; box-shadow: none; pointer-events: none; }
/* an overlay card in the top left corner, the credit under it; taps reach what the card takes */
.corner { position: absolute; z-index: 0; top: 12px; left: 12px; max-width: calc(100% - var(--bar-room)); display: flex; flex-direction: column; align-items: flex-start; gap: 4px; pointer-events: none; }
.corner .overlay { max-width: 100%; }
.corner .credit { position: relative; max-width: 100%; pointer-events: auto; }
/* the controls stay above an open credit line */
.bar, .sheet, .campanel { z-index: 1; }
/* narrow follows the card's own width: a panel view on a wide screen can still be narrow */
.narrow .bar { top: auto; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); right: 50%; transform: translateX(50%); }
/* a hero keeps its buttons in the corner and drops its sheet from them */
:host([hero]) .credit { max-width: calc(100% - var(--bar-room)); }
:host([hero]) .narrow .bar { top: 12px; bottom: auto; right: 12px; transform: none; }
:host([hero]) .narrow .sheet { top: 68px; bottom: 8px; max-height: none; }
/* the sheet ends above the bar, so its buttons stay in reach */
.narrow .sheet { top: auto; left: 8px; right: 8px; bottom: calc(76px + env(safe-area-inset-bottom, 0px)); width: auto;
  max-height: calc(100% - 92px - env(safe-area-inset-bottom, 0px)); }
/* a camera's picture: bottom left, above the bar when narrow, across the bottom of a hero */
.campanel[hidden] { display: none; }
.campanel { position: absolute; left: 12px; bottom: 12px; width: 360px; max-width: calc(100% - 24px); box-sizing: border-box; padding: 8px; border-radius: 26px; }
.campanel .pic { position: relative; aspect-ratio: 16 / 9; cursor: pointer; border-radius: 18px; overflow: hidden; background: rgba(0, 0, 0, 0.35); }
.campanel .pic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.campanel .pic img:not([src]) { display: none; }
.campanel .pic.stale img { opacity: 0.45; }
.campanel .ph { position: absolute; inset: 0; display: none; place-items: center; color: var(--muted); font-size: 13px; }
.campanel .pic.none .ph { display: grid; }
.campanel .foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 2px 2px 10px; }
.campanel .txt { min-width: 0; }
.campanel .nm { font-size: 17px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.campanel .sub { margin-top: 2px; font-size: 13px; color: rgba(255, 255, 255, 0.6); font-variant-numeric: tabular-nums; }
.campanel .sub:empty { display: none; }
.campanel .acts { display: flex; gap: 6px; flex: none; }
.campanel .acts button { display: grid; place-items: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 20px; background: var(--row); color: var(--ink); cursor: pointer; }
.campanel .acts button[hidden] { display: none; }
.campanel .acts svg { width: 18px; height: 18px; }
.narrow .campanel { left: 8px; right: 8px; width: auto; max-width: none; bottom: calc(76px + env(safe-area-inset-bottom, 0px)); }
:host([hero]) .campanel { left: 8px; right: 8px; bottom: 8px; width: auto; max-width: 600px; }
:host([hero]) .campanel .pic { --pic-max: calc(var(--house3d-height, 480px) - 150px); min-height: min(236px, var(--pic-max)); max-height: var(--pic-max); }
:host([bare]) .wrap { border: 0; border-radius: 0; background: none; box-shadow: none; }
:host([bare]) .campanel { left: calc(12px + var(--house3d-left, 0px)); right: calc(12px + var(--house3d-right, 0px)); bottom: calc(12px + var(--house3d-bottom, 0px)); width: auto; max-width: 520px; }
:host([bare]) .campanel .pic { max-height: calc(100dvh - var(--house3d-bottom, 0px) - 98px); }
@media (prefers-reduced-transparency: reduce) {
  .bar, .sheet, .campanel, .credit span { background: rgba(26, 30, 42, 0.97); -webkit-backdrop-filter: none; backdrop-filter: none; } }
/* the engine's overlay: v1's colours, and the dark ground under a house still loading its look */
.view.h3d { --h3d-line: #6fe3ff; --h3d-ink: #fff; --h3d-muted: #8a9bc2; --h3d-amber: #ffd682; --h3d-alert: #ff5a4c;
  --h3d-mono: "IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, monospace;
  --h3d-ui: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; --h3d-fill: rgba(13, 21, 48, 0.68);
  background: radial-gradient(ellipse at 50% 55%, #0c1631 0%, #060c1b 70%) #060c1b; }
@media (prefers-reduced-transparency: reduce) { .view.h3d { --h3d-fill: rgba(13, 21, 48, 0.95); } }
`;
