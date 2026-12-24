// The house page's model controls (ADR-023): with Õu's sheet drawn down, the time and the season the house stands in, its
// layers and the roof, or what a tapped item of Tulevik is. Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ esc, icon, hh } = {}) {
  // a day in the middle of each season, and of the winter without snow
  const DAYS = { winter: [0, 15], bare: [11, 10], spring: [3, 20], summer: [6, 1], autumn: [9, 5] }, SEASONS = Object.keys(DAYS);
  const LAYERS = ['future', 'surroundings', 'trees', 'car'];
  const QUARTERS = 95;

  const quarterOf = d => d.getHours() * 4 + Math.floor(d.getMinutes() / 15);
  const clock = q => `${hh(Math.floor(q / 4))}:${hh((q % 4) * 15)}`;

  // the moment picked, { q, season } with null for the present one's: null when it is now
  function momentOf(when, now) {
    const { q = null, season = null } = when || {};
    if (q === null && !season) return null;
    const n = new Date(now), at = q ?? quarterOf(n), [m, d] = season ? DAYS[season] : [n.getMonth(), n.getDate()];
    return new Date(n.getFullYear(), m, d, 0, at * 15);
  }

  function item(x, it) {
    const L = x.look;
    return `<div class="item"><div class="hd"><span class="two"><h2>${esc(it.title)}</h2><small>${esc(it.sub)}</small></span><button type="button" class="shut press" ${x.on('m-shut', () => x.set({ item: null }))} aria-label="${esc(x.w.close)}">${icon('close', 20, 'currentColor')}</button></div>${L.say(it.pv)}${it.facts.length ? `<ul>${it.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : L.say(it.empty)}</div>`;
  }

  function low(x) {
    const sc = x.scene(), L = x.look, m = x.w.house.model;
    if (!sc) return [];
    const it = x.ui.item && x.item(x.ui.item);
    if (it) return [item(x, it)];
    const when = x.ui.when || {}, now = sc.at && when.q == null ? sc.at : new Date(x.now), q = when.q ?? quarterOf(now), live = when.q == null && !when.season;
    const show = (patch, held) => x.moment({ ...x.ui.when, ...patch }, held);
    x.slide('m-time', { step: 1, text: clock, live: v => show({ q: v }, true), done: v => show({ q: v }), undo: () => x.moment(when) });
    const time = `<div class="when">${L.slider(q, m.time, 'm-time', { min: 0, max: QUARTERS, text: when.q == null ? `${hh(now.getHours())}:${hh(now.getMinutes())}` : clock(q) })}${L.btn(m.now, x.on('m-now', () => x.moment({})), { on: live })}</div>`;
    const season = L.seg(SEASONS.map(s => ({ t: m.seasons[s], on: s === sc.season, at: x.on(`m-${s}`, () => show({ season: s === sc.today ? null : s })) })), m.season);
    const chips = LAYERS.map(id => sc.layers.find(l => l.id === id)).filter(Boolean).map(l => L.btn(m.layers[l.id], x.on(`m-${l.id}`, () => x.layer(l.id, !l.on)), { on: l.on }));
    chips.push(L.btn(m.roof, x.on('m-roof', () => x.roof(!!x.ui.bare)), { on: !x.ui.bare }));
    return [`<div class="ctrl">${time}${season}<div class="chips">${chips.join('')}</div></div>`];
  }

  const css = `
  .ctrl{display:flex;flex-direction:column;gap:8px}
  .when{display:flex;gap:8px}
  .when .sl{flex:1}
  .when .btn{flex:none;min-height:44px}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chips .btn{flex:1 0 auto;min-height:44px;padding:0 7px;font-size:14px}
  .ctrl .seg{padding:0}
  /* the light's colour is the slider's alone */
  .ctrl .btn[aria-pressed="true"]{background:var(--fill2);color:var(--ink)}
  .ctrl .btn[aria-pressed="false"]{color:var(--ink2)}
  /* low enough on a short phone for the sheet to have somewhere to go down to */
  .item{display:flex;flex-direction:column;gap:10px;max-height:min(196px,calc(46vh - 180px));overflow:hidden auto;scrollbar-width:none}
  .wide .item{max-height:min(420px,60vh)}
  .item .hd{align-items:flex-start}
  .item .two{text-align:left;color:var(--ink)}
  .item ul{margin:0;padding:0 0 0 18px;display:flex;flex-direction:column;gap:6px;font-size:15px;line-height:20px}
  .shut{flex:none;width:44px;height:44px;border-radius:22px;background:var(--fill);display:flex;align-items:center;justify-content:center}
  `;

  return { exports: { momentOf, houseStrip: low }, elements: [], content: { low, css } };
}
