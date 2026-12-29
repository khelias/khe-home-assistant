// The house page's period (ADR-020, ADR-023): its choice, and the bars and lines drawn over it, for Kliima and Energia.
// Loaded by cards/khe-cards.js with ?v=; zero imports. What they say is worked out by period.js.

export default function init({ esc, cap, icon, num, HOUR, explore, priceLevel, periodSpan, periodShift, periodFrom, periodNext, periodLimits, periodKind, spanView, statsRequest, periodAxis, periodPoint, trendRequests, trendView, trendPoint, periodAt } = {}) {
  const KINDS = ['day', 'week', 'month', 'year'];

  const UNITS = ['eur', 'kwh', 'cents'];
  // a unit whose data begins later than the period shown moves it to its first day
  const units = (x, since) => x.look.seg(UNITS.map(u => ({ t: x.w.unitNames[u], on: explore.get().unit === u, at: x.on(`unit-${u}`, () => explore.set({ ...periodFrom(explore.get(), periodLimits(since, u, x.now, x.tz).first, x.now, x.tz), unit: u })) })), x.w.unitSwitch);

  // a bar's colour in the unit shown: a price by its level, the rest in one
  const LEVEL = { cheap: 'var(--good)', mid: 'var(--s1)', high: 'var(--s2)' };
  const levelColor = (unit, bands) => o => (unit === 'cents' ? LEVEL[priceLevel(o.v, bands)] : 'var(--s1)');

  // a trend's colour, by the name the history sheet has for it, in the look's own
  const LINES = { orange: '--s2', blue: '--s1', green: '--s3' };

  // the period shown: { span, lim, key }, `since` { kwh, price } or a day
  function shown(x, since, unit = 'kwh') {
    const span = periodSpan(explore.get(), x.now, x.tz);
    return { span, lim: periodLimits(typeof since === 'string' ? { kwh: since } : since, unit, x.now, x.tz), key: `${span.kind}|${span.start}` };
  }

  const kinds = (x, p) => x.look.seg(KINDS.map(k => ({ t: x.w.kinds[k], on: k === p.span.kind, at: x.on(`kind-${k}`, () => { if (k !== p.span.kind) explore.set(periodKind(explore.get(), k, p.lim)); }) })), x.w.range);

  // the arrows with the period's name between them, or with a slot picked what opens it as a period of its own
  function nav(x, p, bar) {
    const w = x.w, v = spanView(p.span, p.lim, x.now, x.tz, x.lang), back = () => explore.set(periodShift(explore.get(), -1, x.now, x.tz)), on = () => explore.set(periodNext(explore.get(), p.lim.first, x.now, x.tz));
    const arrow = (k, on, label, f) => `<button type="button" class="arr press ${k}" ${x.on(k, f)} aria-label="${esc(label)}"${on ? '' : ' disabled'}>${icon('chevron', 20, 'currentColor')}</button>`;
    const mid = bar && bar.open ? `<button type="button" class="open press" ${x.on('open', () => { explore.set({ ...periodAt(p.span.period, bar.t, x.now, x.tz), touched: true }); })}>${esc(bar.open)}</button>` : `<span aria-live="polite">${esc(cap(v.title))}</span>`;
    return `<div class="per">${arrow('back', v.back, w.prevPeriod[v.kind], back)}${mid}${arrow('forward', v.forward, w.nextPeriod[v.kind], on)}</div>`;
  }

  const axis = (x, view) => {
    const list = periodAxis(view, x.tz, x.lang), each = view.kind === 'week' || view.kind === 'year';
    return `<div class="ax n${each ? ' each' : ''}" aria-hidden="true">${list.map(l => `<span>${esc(l)}</span>`).join('')}</div>`;
  };

  // the slot pointed at or picked on a chart, null for none
  const slotAt = (x, k, view) => { const j = x.at(k), b = j === null ? null : view.bars[j]; return b && b.v !== null ? j : null; };

  // a chart with its axis: drawn, or what there is to say instead
  function chart(x, k, view, text, draw) {
    const n = view.bars.length;
    return `<div class="col">${view.msg ? `<div class="msg" role="status">${esc(view.msg)}</div>` : `<div class="plot" ${x.point(k, n, slotAt(x, k, view), x.w.periodChart(view.title), text, i => view.bars[i].v !== null)}>${draw()}</div>`}${axis(x, view)}</div>`;
  }

  // a period's bars: the headline, the chart and the three numbers under it; `color` of a bar
  function barsOver(x, k, view, color, height = 84) {
    const L = x.look, j = slotAt(x, k, view), [v, unit, sub] = periodPoint(view, j), b = j === null ? null : view.bars[j];
    const top = Math.max(0, ...view.bars.map(o => Math.max(o.v ?? 0, o.peak ?? 0))) || 1;
    const list = view.bars.map((o, i) => ({ v: o.v === null ? 0 : o.v, c: o.v === null || o.empty ? 'var(--fill2)' : color(o), dim: (j !== null && i !== j) || (o.v !== null && o.dim && j !== i), peak: o.peak }));
    return {
      bar: b,
      head: L.big(v, unit, sub || ' '),
      chart: chart(x, k, view, b ? `${b.name}: ${[`${v} ${view.unitName}`, b.note].filter(Boolean).join(', ')}` : `${v} ${unit}`, () => L.bars(list, height, { top })),
      stats: L.cells(view.stats.map(s => ({ name: s.k, value: s.v, note: s.l })))
    };
  }

  // Lines of a period's readings. The numbers are the period's slots; the line itself is finer where a slot is a day of a
  // week or a month of a year.
  const FINE = { week: 'hour', year: 'week' };
  const trendAsks = (c, span) => ({ ...trendRequests(c, span), ...(FINE[span.kind] ? { fine: statsRequest(c.series.map(s => s.statistic), span.start, span.end, FINE[span.kind], ['mean']) } : {}) });

  const W = 350, H = 132;
  // each series' points as [share of the period, value], in runs with no gap
  function runsOf(rows, span, step) {
    const out = [], len = span.end - span.start;
    let last = null;
    for (const r of rows || []) {
      const v = num(r.mean), t = r.start;
      if (v === null || t < span.start || t >= span.end) continue;
      if (last === null || t - last > step * 1.6) out.push([]);
      out[out.length - 1].push([Math.min(1, (t + step / 2 - span.start) / len), v]);
      last = t;
    }
    return out;
  }
  const STEP = { hour: HOUR, day: 24 * HOUR, week: 168 * HOUR, month: 730 * HOUR };

  function linesSvg(series, j, n) {
    const all = series.flatMap(s => s.runs.flat().map(p => p[1]));
    if (!all.length) return '';
    const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.12 || 1, y = v => (H - ((v - lo + pad) / (hi - lo + 2 * pad)) * H).toFixed(1), X = f => (f * (W - 5)).toFixed(1);
    const grid = [lo, hi].map(v => `<path d="M0 ${y(v)}H${W}" style="stroke:var(--grid)" fill="none"/>`).join('');
    const band = j === null ? '' : `<rect x="${((j * W) / n).toFixed(1)}" y="0" width="${(W / n).toFixed(1)}" height="${H}" rx="3" style="fill:var(--fill2)"/>`;
    const lines = series.map(s => {
      const end = s.runs.at(-1)?.at(-1);
      return s.runs.map(r => (r.length > 1 ? `<path d="M${r.map(p => `${X(p[0])} ${y(p[1])}`).join('L')}" fill="none" style="stroke:var(${s.c})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : `<circle cx="${X(r[0][0])}" cy="${y(r[0][1])}" r="2" style="fill:var(${s.c})"/>`)).join('')
        + (end && s.live ? `<circle cx="${X(end[0])}" cy="${y(end[1])}" r="4.5" style="fill:var(${s.c});stroke:var(--solid)" stroke-width="2"/>` : '');
    }).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" aria-hidden="true">${band}${grid}${lines}</svg>`;
  }

  // what a view worked out from loaded data hangs on
  const seen = (x, d) => [d && d.res, d && d.error, x.minute];

  // a trend: its values (the period's means, or a slot's), the lines, how it compares, and each one's lowest and highest
  function trendOver(x, k, p, c) {
    const L = x.look, w = x.w, d = x.load(`${k}|${p.key}`, () => trendAsks(c, p.span)), view = x.memo(k, [...seen(x, d), p.key], () => trendView(d, c, p.span, x.now, x.tz, x.lang));
    const j = slotAt(x, k, view), at = trendPoint(view, j), b = j === null ? null : view.bars[j], one = c.series.length === 1;
    const period = FINE[p.span.kind] || p.span.period, rows = (d && d.res && (d.res.fine || d.res.rows)) || {};
    const lines = c.series.map(s => ({ c: LINES[s.color], runs: runsOf(rows[s.statistic], p.span, STEP[period]), live: p.span.current }));
    const head = `<div class="vals2">${c.series.map((s, i) => `<span class="cell"><small class="key" style="--c:var(${LINES[s.color]})">${esc(s.name)}</small><b class="n">${esc(at.texts[i])}</b>${one || !at.diffs[i] ? '' : `<span class="u">${esc(at.diffs[i])}</span>`}</span>`).join('')}<span class="on">${esc(b ? b.name : w.onAverage)}</span></div>`;
    const ends = view.rows.map(r => ({ r, sub: r.low[1] || r.high[1] ? w.house.days(r.low[1], r.high[1]) : '' }));
    const says = b ? (one ? at.sub : b.note) : view.sub;
    return {
      bar: b,
      body: `${head}${chart(x, k, view, c.series.map((s, i) => `${s.name} ${at.texts[i]}`).join(', '), () => linesSvg(lines, j, view.bars.length))}${L.say(says || ' ')}${L.col(...ends.map(({ r, sub }) => L.row(one ? w.house.lowHighName : r.name, r.low[0] === '–' ? '–' : w.fromTo(r.low[0], r.high[0]), { sub })))}`
    };
  }

  const css = `
  .per{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:16px;font-weight:600}
  .arr{width:48px;height:44px;border-radius:14px;background:var(--fill);display:flex;align-items:center;justify-content:center}
  .arr.back svg{transform:scaleX(-1)}
  .open{height:44px;padding:0 18px;border-radius:14px;background:var(--fill2);font-size:15px;font-weight:600}
  .plot{cursor:pointer;border-radius:8px;touch-action:pan-y;-webkit-user-select:none;user-select:none}
  .plot:focus-visible{outline:2px solid var(--ink);outline-offset:4px}
  .msg{display:flex;align-items:center;justify-content:center;min-height:84px;font-size:14px;color:var(--ink2);text-align:center}
  .ax.each{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);text-align:center}
  .vals2{display:flex;gap:24px;align-items:flex-end}
  .vals2 .on{margin-left:auto;font-size:14px;line-height:22px;color:var(--ink2);text-align:right}
  `;

  return { exports: { shown, kinds, nav, units, levelColor, seen, barsOver, trendOver, trendAsks, runsOf }, elements: [], content: { css } };
}
