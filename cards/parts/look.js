// The house page's look (ADR-023): its colours by day and by night, its type and the pieces every place is made of.
// Loaded by cards/khe-cards.js with ?v=; zero imports. A piece is a function of plain values that returns markup;
// `at` is what makes it a control: the data-k attribute the page gave its action (house.js `on`).

export default function init({ icon, esc } = {}) {
  // The words lie on the house itself, so what colour they take follows the light on the house and never HA's theme.
  const TOKENS = {
    night: {
      ink: '#eef3fb', ink2: '#b3c1d4', good: '#8fe0bc', lit: '#ffd08a', fill: 'rgba(255,255,255,.10)', fill2: 'rgba(255,255,255,.22)',
      bar: 'rgba(238,243,251,.34)', grid: 'rgba(238,243,251,.16)', s1: '#4d94e8', s2: '#e07b39', s3: '#2fa98c', sheet: 'rgba(3,10,24,.84)', solid: '#050d1c',
      ground: '#010715', chip: 'rgba(120,150,190,.34)', scrim: 'rgba(1,7,21,.80)', scrim0: 'rgba(1,7,21,0)', halo: '0 1px 10px rgba(1,7,21,.75)', nav: '#030a18',
      warn: '#ff9d8f', trail: '#0a6c80'
    },
    day: {
      ink: '#14202e', ink2: '#43525f', good: '#0b5238', lit: '#f2b04a', fill: 'rgba(20,45,75,.09)', fill2: 'rgba(20,45,75,.20)',
      bar: 'rgba(20,32,46,.36)', grid: 'rgba(20,32,46,.16)', s1: '#2f74c9', s2: '#c0621f', s3: '#1f8a6d', sheet: 'rgba(240,244,248,.90)', solid: '#eef2f6',
      ground: '#aab4be', chip: 'rgba(255,255,255,.60)', scrim: 'rgba(214,223,232,.86)', scrim0: 'rgba(214,223,232,0)', halo: 'none', nav: '#ecf1f6',
      warn: '#a3251b', trail: '#0a6c80'
    }
  };

  // Foto has no quiet ground to lie on, so over it the words are always the light ones on dark layers
  const lookDark = ({ look, night } = {}) => look === 'photo' || !!night;

  const lookVars = dark => Object.entries(TOKENS[dark ? 'night' : 'day']).map(([k, v]) => `--${k}:${v}`).join(';');

  const LOOK_CSS = `
  button{border:0;padding:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  button:focus-visible,[role="slider"]:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
  button:disabled{opacity:.35;cursor:default}
  h2{margin:0;font-size:20px;line-height:26px;font-weight:600}
  .n{font-variant-numeric:tabular-nums}
  .sec{display:flex;flex-direction:column;gap:16px}
  .col{display:flex;flex-direction:column;gap:10px}
  .hb{display:flex;gap:8px}
  .hd{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
  .hd span{font-size:14px;line-height:18px;color:var(--ink2);text-align:right}
  .big{display:flex;flex-direction:column;gap:3px}
  .big .v{display:flex;align-items:baseline;gap:7px}
  .big b{font-size:44px;line-height:46px;font-weight:600;letter-spacing:-.02em}
  .big i{font-style:normal;font-size:15px;font-weight:500;color:var(--ink2)}
  .big .s{font-size:15px;line-height:20px;color:var(--ink2)}
  .row,.ctl,.link{display:flex;justify-content:space-between;gap:12px;width:100%}
  .row{align-items:baseline;font-size:16px;line-height:22px}
  button.row,button.lane{min-height:32px;margin:-3px 0}
  .row .r{flex:none;max-width:70%;color:var(--ink2);text-align:right;font-variant-numeric:tabular-nums}
  .row .r.warn{color:var(--warn);font-weight:600}
  .two{display:flex;flex-direction:column;gap:2px;min-width:0}
  .two small{font-size:14px;line-height:18px;color:var(--ink2)}
  .ctl,.link{align-items:center;gap:16px}
  .ctl b,.link b{font-size:16px;line-height:20px;font-weight:600}
  .link{min-height:48px}
  .link svg{flex:none;color:var(--ink2)}
  .sw{flex:none;position:relative;width:56px;height:34px;border-radius:17px;background:var(--fill2);transition:background-color 160ms ease-out}
  .sw::before{content:"";position:absolute;inset:-6px}
  .sw::after{content:"";position:absolute;left:3px;top:3px;width:28px;height:28px;border-radius:14px;background:#fff;transition:transform 200ms cubic-bezier(.2,.8,.2,1)}
  .sw[aria-checked="true"]{background:var(--lit)}
  .sw[aria-checked="true"]::after{transform:translateX(22px)}
  .seg{display:grid;gap:4px;padding:4px;border-radius:16px;background:var(--fill)}
  .seg button{height:44px;border-radius:12px;font-size:15px;font-weight:600;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background-color 160ms ease-out}
  .seg button[aria-pressed="true"]{background:var(--fill2)}
  .seg.free{padding:0;background:none}
  .seg.free button{color:var(--ink2)}
  .seg.free button[aria-pressed="true"]{color:var(--ink)}
  .sl{position:relative;height:44px;border-radius:16px;background:var(--fill);overflow:hidden;touch-action:pan-y;cursor:pointer;-webkit-user-select:none;user-select:none}
  .sl i{position:absolute;inset:0;background:var(--lit);transform-origin:0 0;transform:scaleX(var(--p,0))}
  .sl span{position:absolute;right:16px;top:12px;font-size:15px;line-height:20px;font-weight:600;pointer-events:none}
  /* the same words once more in the dark, cut to what the light covers */
  .sl .on{inset:0;padding:12px 16px;text-align:right;color:#14202e;clip-path:inset(0 calc(100% - 100% * var(--p,0)) 0 0)}
  .btn{flex:1;min-height:48px;padding:0 18px;border-radius:16px;font-size:15px;font-weight:600;text-align:center;background:var(--fill)}
  .btn[aria-pressed="true"],.btn.lit{background:var(--lit);color:#14202e}
  .step{display:flex;align-items:center;gap:2px;flex:none;border-radius:16px;background:var(--fill)}
  .step button{width:48px;height:44px;font-size:22px;text-align:center}
  .step span{min-width:34px;font-size:16px;font-weight:600;text-align:center}
  .press{transition:transform 120ms ease-out,background-color 160ms ease-out}
  .press:active:not(:disabled){transform:scale(.97)}
  .cells{display:grid;gap:16px 12px}
  .cell{display:flex;flex-direction:column;gap:2px;min-width:0}
  .cell small{font-size:14px;line-height:18px;color:var(--ink2)}
  .cell b{font-size:20px;line-height:26px;font-weight:600}
  .cell b.warn{color:var(--warn)}
  .cell .u{font-size:14px;line-height:18px;color:var(--ink2)}
  .say{font-size:14px;line-height:20px;color:var(--ink2)}
  .say.warn{color:var(--warn)}
  .ax{display:flex;justify-content:space-between;font-size:13px;line-height:16px;color:var(--ink2)}
  .bars{display:flex;align-items:flex-end;gap:2px;width:100%;touch-action:pan-y}
  .bars span{position:relative;flex:1;border-radius:3px 3px 0 0;min-height:2px}
  .bars .late{opacity:.45}
  .bars u{position:absolute;left:0;right:0;height:2px;background:var(--ink2)}
  .chart{display:block;width:100%;height:auto;overflow:visible;touch-action:pan-y}
  .lane{display:grid;grid-template-columns:104px minmax(0,1fr);align-items:center;gap:10px;min-height:24px;width:100%}
  .lane:has(.ll){grid-template-columns:104px minmax(0,1fr) 84px}
  .lane .ln{font-size:15px;line-height:20px}
  .lane .ll{font-size:15px;line-height:20px;text-align:right;color:var(--ink2)}
  .lane .gauge{height:8px;border-radius:0 4px 4px 0}
  .under{padding-left:114px}
  .pick{display:flex;gap:6px}
  .pick button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;font-size:13px;line-height:16px;color:var(--ink2)}
  .pick i{width:100%;border-radius:4px 4px 0 0;background:var(--bar)}
  .pick button[aria-pressed="true"]{color:var(--ink)}
  .pick button[aria-pressed="true"] i{background:var(--ink)}
  .strip{display:block;width:100%;height:14px;border-radius:4px;background:var(--fill)}
  .key{display:flex;align-items:center;gap:6px}
  .key::before{content:"";width:12px;height:3px;border-radius:2px;background:var(--c)}
  @media (hover:hover) and (pointer:fine){button.row:hover .r,button.cell:hover small,.link:hover b{color:var(--ink)}}
  @media (prefers-reduced-motion:reduce){.press:active:not(:disabled){transform:none}.sw,.sw::after{transition:none}}
  `;

  const small = t => (t ? `<small>${esc(t)}</small>` : '');
  // a control is a button, a value that opens nothing plain text
  const tag = at => (at ? [`button type="button" ${at}`, 'button'] : ['div', 'div']);

  const sec = (...x) => `<section class="sec">${x.join('')}</section>`;
  const col = (...x) => `<div class="col">${x.join('')}</div>`;
  const hbox = (...x) => `<div class="hb">${x.join('')}</div>`;
  const head = (t, right = '') => `<div class="hd"><h2>${esc(t)}</h2>${right ? `<span>${esc(right)}</span>` : ''}</div>`;

  function big(v, unit = '', sub = '', at = '') {
    const [open, close] = tag(at);
    return `<${open} class="big"><span class="v"><b class="n">${esc(v)}</b>${unit ? `<i>${esc(unit)}</i>` : ''}</span>${sub ? `<span class="s">${esc(sub)}</span>` : ''}</${close}>`;
  }

  function row(name, value, { sub = '', at = '', warn = false } = {}) {
    const [open, close] = tag(at);
    return `<${open} class="row"><span class="two"><span>${esc(name)}</span>${small(sub)}</span><span class="r${warn ? ' warn' : ''}">${esc(value)}</span></${close}>`;
  }

  // `at` opens the name's history: the control beside it is what acts
  function ctl(name, sub, right = '', at = '') {
    const [open, close] = at ? [`button type="button" ${at}`, 'button'] : ['span', 'span'];
    return `<div class="ctl"><${open} class="two"><b>${esc(name)}</b>${small(sub)}</${close}>${right}</div>`;
  }
  const sw = (on, label, at, off = false) => `<button type="button" role="switch" class="sw" aria-checked="${!!on}" aria-label="${esc(label)}" ${at}${off ? ' disabled' : ''}></button>`;

  // items: { t, on, at, off }; `free` leaves out the ground under them
  function seg(items, label, { cols, free = false } = {}) {
    return `<div role="group" class="seg${free ? ' free' : ''}" aria-label="${esc(label)}" style="grid-template-columns:repeat(${cols || items.length},minmax(0,1fr))">${items.map(i => `<button type="button" class="press" aria-pressed="${!!i.on}" ${i.at || ''}${i.off || !i.at ? ' disabled' : ''}>${esc(i.t)}</button>`).join('')}</div>`;
  }

  // a slider the page wires by its data-sl key
  const slider = (v, label, key, { min = 1, max = 100, text = `${v}%` } = {}) => `<div role="slider" tabindex="0" class="sl" data-sl="${esc(key)}" data-k="sl-${esc(key)}" aria-label="${esc(label)}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${v}" aria-valuetext="${esc(text)}" style="--p:${v / max}"><i></i><span class="n">${esc(text)}</span><span class="n on" aria-hidden="true">${esc(text)}</span></div>`;

  // `on` is a state it shows, `lit` only the light one of its kind
  const btn = (t, at, { on, off = false, lit = false } = {}) => `<button type="button" class="btn press${lit ? ' lit' : ''}" ${at}${on === undefined ? '' : ` aria-pressed="${!!on}"`}${off ? ' disabled' : ''}>${esc(t)}</button>`;
  const step = (name, sub, value, { less, more, down, up }) => ctl(name, sub, `<span class="step"><button type="button" class="press" aria-label="${esc(less)}" ${down || 'disabled'}>−</button><span class="n">${esc(value)}</span><button type="button" class="press" aria-label="${esc(more)}" ${up || 'disabled'}>+</button></span>`);

  // items: { name, value, at, warn, note }
  function cells(items, cols = 3) {
    return `<div class="cells" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${items.map(i => {
      const [open, close] = tag(i.at);
      return `<${open} class="cell"><small>${esc(i.name)}</small><b class="n${i.warn ? ' warn' : ''}">${esc(i.value)}</b>${i.note ? `<span class="u">${esc(i.note)}</span>` : ''}</${close}>`;
    }).join('')}</div>`;
  }

  const say = (t, warn = false) => (t ? `<span class="say${warn ? ' warn' : ''}">${esc(t)}</span>` : '');
  const link = (t, sub, at) => `<button type="button" class="link" ${at}><span class="two"><b>${esc(t)}</b>${small(sub)}</span>${icon('chevron', 20, 'currentColor')}</button>`;
  const axis = labels => `<div class="ax n" aria-hidden="true">${labels.map(l => `<span>${esc(l)}</span>`).join('')}</div>`;

  // bars from `base` up to the highest value (or `top`): { v, c, dim, peak } each, c a colour, `peak` a line over the bar
  function bars(list, height, { base = 0, top } = {}) {
    const hi = top ?? Math.max(base + 1e-9, ...list.map(b => b.v)), high = v => Math.round(((Math.max(base, v) - base) / (hi - base)) * height);
    return `<div class="bars" aria-hidden="true" style="height:${height}px">${list.map(b => { const h = Math.max(2, high(b.v)); return `<span${b.dim ? ' class="late"' : ''} style="height:${h}px;background:${b.c}">${b.peak == null ? '' : `<u style="bottom:${high(b.peak) - 2}px"></u>`}</span>`; }).join('')}</div>`;
  }

  // one row of a list of things with a line of time each
  const lane = (name, body, at = '', last = '') => { const [open, close] = tag(at); return `<${open} class="lane"><span class="ln">${esc(name)}</span>${body}${last ? `<span class="ll n">${esc(last)}</span>` : ''}</${close}>`; };

  // columns to pick one from: { v, l, aria, at, on }; v 0 to 1, null without data
  const pick = (list, height, label) => `<div role="group" class="pick" aria-label="${esc(label)}">${list.map(c => `<button type="button" aria-label="${esc(c.aria)}" aria-pressed="${!!c.on}" ${c.at} style="height:${height + 22}px"><i style="height:${Math.max(2, Math.round((c.v || 0) * height))}px"></i><span>${esc(c.l)}</span></button>`).join('')}</div>`;

  // spans over a line of time: { from, to, c } as shares of its width
  function strip(spans, label, height = 14) {
    return `<svg class="strip" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'} viewBox="0 0 1000 10" preserveAspectRatio="none" style="height:${height}px">${spans.map(s => `<rect x="${(s.from * 1000).toFixed(1)}" y="0" width="${Math.max(3, (s.to - s.from) * 1000).toFixed(1)}" height="10" style="fill:${s.c || 'var(--s1)'}"></rect>`).join('')}</svg>`;
  }

  // a share as the page writes it, the sign beside its number
  const tight = t => t.replace(/\s%/g, '%');

  return { exports: { TOKENS, lookDark, lookVars, LOOK_CSS, tight, look: { sec, col, hbox, head, big, row, ctl, sw, seg, slider, btn, step, cells, say, link, axis, bars, strip, lane, pick } }, elements: [] };
}
