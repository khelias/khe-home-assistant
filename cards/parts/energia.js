// The house page's Energia (ADR-023): what the period cost, the price by the hour, who used it, and the months.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ esc, hasValue, stateOf, numOf, formatNumber, fmtN, parseEt, cap, HOUR, explore, metered, zoneParts, monthName, dateOf, hourOfDay, cutoffRequests, dataCutoff, monthsRequest, monthRows, monthTable, periodRequests, periodView, splitRequests, splitRows, splitShown, splitNote, periodTitle, priceList, cheapest, shown, kinds, nav, barsOver, units, levelColor, seen, tight, navigate } = {}) {
  // the period's own config: its `price` is the price's statistic
  const conf = x => ({ ...x.conf.energia, price: x.conf.energia.price_stat });

  // the months' rows with the pace of this one, from the page's monthly statistics
  function monthsNow(x) {
    const c = conf(x), d = x.load('months', () => ({ ...cutoffRequests(c, x.now), months: monthsRequest([c.consumption, c.cost], x.now, x.tz) })), st = x.s[c.month.entity], a = hasValue(st) ? st.attributes || {} : {}, cost = parseEt(a.kulu);
    if (!d || d.error) return { d };
    return x.memo('months', [...seen(x, d), st], () => {
      const cutoff = { kwh: dataCutoff(d.res.cutoff, c.consumption), eur: dataCutoff(d.res.costCutoff, c.cost) };
      return { d, ...monthTable(monthRows(d.res.months, c.consumption, c.cost, x.now, x.tz, cutoff), { eur: cost, kwh: numOf(st) }, cutoff, x.now, x.tz, x.lang) };
    });
  }

  const go = (x, period) => () => { explore.show(period, x.now, x.tz); explore.scrolled(); x.top(); };

  function dayRows(x) {
    const c = x.conf.energia, L = x.look;
    const day = (k, r, back) => { const st = x.s[r.entity], m = metered(x, r.entity); return L.row(r.name, m.none ? '–' : `${m.eur}, ${formatNumber(st.state, 1, x.lang)} kWh`, { sub: m.note, at: x.on(k, go(x, { kind: 'day', back })) }); };
    return L.col(day('today', c.today, 0), day('yday', c.yesterday, 1));
  }

  function period(x, m) {
    const c = conf(x), w = x.w, h = w.house, L = x.look, { unit } = explore.get(), p = shown(x, c.since, unit);
    const d = x.load(`per|${p.key}`, () => periodRequests(c, p.span, x.now, x.tz)), view = x.memo('per', [...seen(x, d), explore.get()], () => periodView(d, c, explore.get(), x.now, x.tz, x.lang));
    const b = barsOver(x, 'per', view, levelColor(unit, c.bands));
    // this month in euros also says where it is heading, and what the last one was
    const pace = p.span.current && p.span.kind === 'month' && unit === 'eur' && !b.bar && m.cur ? h.pace(String(Math.round(m.cur.paceEur)), w.inMonth[(zoneParts(x.now, x.tz).m + 10) % 12], m.rows[0] ? String(Math.round(m.rows[0].eur)) : '') : '';
    return L.sec(b.head, pace ? L.say(pace) : '', b.chart, nav(x, p, b.bar), kinds(x, p), units(x, c.since), b.stats, dayRows(x));
  }

  function price(x) {
    const c = x.conf.energia.price, w = x.w, h = w.house, L = x.look, st = x.s[c.level], a = hasValue(st) ? st.attributes || {} : {}, now = formatNumber(a.arvel, 1, x.lang);
    const say = { ...h, tomorrow: w.tomorrow }, window = cheapest(x.s, c.windows[0], say, x.now, x.tz), bars = priceList(x.s, c, x.now, window, x.tz), n = bars ? bars.list.length : 0, j = bars ? x.at('price') : null, pick = j === null ? null : bars.list[j], picked = pick ? fmtN(pick.v * 100, 1, x.lang) : '';
    // the price runs an hour into tomorrow before tomorrow's own are out
    const both = bars && bars.list.filter(b => b.tomorrow).length > 6;
    const head = pick ? L.big(picked, w.cents, `${cap(pick.tomorrow ? w.tomorrow : w.today)} ${w.hours(`${hourOfDay(pick.s, x.tz)}–${hourOfDay(pick.s + HOUR, x.tz)}`)}`)
      : L.big(now || '–', w.cents, [hasValue(st) && a.senti !== undefined ? w.exchange(formatNumber(a.senti, 1, x.lang)) : '', a.hinnang || ''].filter(Boolean).join('. '), x.history('price', { title: w.priceTitle, entity: c.level, price: true, forecast: c.forecast, bands: c.bands }));
    const chart = bars ? `<div class="col"><div class="plot" ${x.point('price', n, j, w.hourPrices(both), pick ? `${picked} ${w.cents}` : '')}>${L.bars(bars.list.map((b, i) => ({ ...b, dim: j !== null && i !== j })), 84, { base: bars.base })}</div>${L.axis(both ? [w.today, w.tomorrow] : ['0', '6', '12', '18', '24'])}</div>` : L.say(w.noForecast);
    const wins = c.windows.map(v => { const at = cheapest(x.s, v, say, x.now, x.tz), s = (x.s[v.entity] || {}).attributes || {}; return L.row(v.name, at ? h.window(at.later ? w.tomorrow : '', `${hourOfDay(at.start, x.tz)}–${hourOfDay(at.end, x.tz)}`) : '–', { sub: at ? h.windowSay(formatNumber(s.keskmine, 1, x.lang), s.vahe) : '' }); });
    const tom = x.s[c.tomorrow], ready = stateOf(x.s, c.ready) === 'on' && hasValue(tom), ta = ready ? tom.attributes || {} : {};
    return L.sec(L.head(h.price, hasValue(st) ? st.state : ''), head, chart, L.col(...wins, ready && ta.tekst ? L.say(ta.tekst) : L.row(cap(w.tomorrow), h.tomorrowLater)));
  }

  function split(x) {
    const c = conf(x), w = x.w, L = x.look, { unit } = explore.get(), p = shown(x, c.since, unit), title = periodTitle(p.span, x.now, x.tz, x.lang);
    const d = x.load(`split|${p.key}`, () => splitRequests(c, p.span, x.now, x.tz), { reduce: res => splitRows(res, c, p.span, x.tz), direct: p.span.kind === 'year' });
    const say = t => L.sec(L.head(w.house.whoTook, title), L.say(t));
    if (!d) return say(w.loading);
    if (d.error) return say(w.dataFailed);
    const s = d.res;
    if (!s) return say(w.notMetered);
    if (!(s.kwh > 0)) return say(w.noData);
    const k = unit === 'eur' ? 'eur' : 'kwh', late = p.span.current && stateOf(x.s, c.fresh) === 'off', top = Math.max(...s.rows.map(r => r[k])) || 1;
    const rows = [...s.rows].sort((a, b) => b[k] - a[k]).map((r, i) => {
      const [v, share] = splitShown(r, unit, x.lang), note = r.rest ? (late ? w.late : w.restNote) : r.from > s.from ? w.fromDay(dateOf(r.from, x.tz, x.lang)) : '';
      const inner = `<span class="uh"><span class="two"><span>${esc(r.rest ? w.rest : r.name)}</span>${note ? `<small>${esc(note)}</small>` : ''}</span><span class="n r">${esc(v)}<small>${esc(tight(share))}</small></span></span>${unit === 'cents' ? '' : `<i style="width:${Math.max(0.8, (r[k] / top) * 100).toFixed(1)}%"></i>`}`;
      return r.place ? `<button type="button" class="use press" ${x.on(`who${i}`, () => x.go(r.place))}>${inner}</button>` : `<div class="use">${inner}</div>`;
    });
    const note = splitNote(s, p.span, unit, x.tz, x.lang);
    return L.sec(L.head(w.house.whoTook, title), note ? L.say(note) : '', L.col(...rows));
  }

  function months(x, m) {
    const c = x.conf.energia, w = x.w, h = w.house, L = x.look, name = t => cap(monthName(t, x.tz, w.locale)), whole = v => String(Math.round(v));
    const line = (r, cells, dim) => `<button type="button" class="mrow${dim ? ' late' : ''}" ${x.on(`mo${r.t}`, go(x, { kind: 'month', day: r.t }))}><span>${esc(r.ago ? `${name(r.t)} ${zoneParts(r.t, x.tz).y}` : name(r.t))}</span>${cells.map((v, i) => `<span class="n${i ? '' : ' eur'}">${esc(v)}</span>`).join('')}</button>`;
    const body = !m.d ? L.say(w.loading) : m.d.error ? L.say(w.historyFailed) : `<div class="mtab"><div class="mrow top" aria-hidden="true"><span></span><span>€</span><span>kWh</span><span>${esc(w.unitNames.cents)}</span></div>${m.cur ? line(m.cur, [`~${whole(m.cur.paceEur)}`, `~${whole(m.cur.paceKwh)}`, fmtN((m.cur.paceEur / m.cur.paceKwh) * 100, 1, x.lang)]) : ''}${m.rows.map(r => line(r, [whole(r.eur), whole(r.kwh), r.price === null ? '–' : fmtN(r.price, 1, x.lang)], r.out)).join('')}</div>${m.say ? L.say(tight(m.say).replace(/ (?=€)/g, '\u00a0')) : ''}${L.say(w.noFees)}`;
    return L.sec(L.head(h.months), body, L.link(c.all.name, c.all.sub, x.on('all', navigate(c.all.path))));
  }

  const css = `
  .use{display:flex;flex-direction:column;gap:5px;width:100%;font-size:16px;line-height:22px}
  .use .uh{display:flex;justify-content:space-between;gap:12px}
  .use .r{text-align:right;white-space:nowrap}
  .use .r small{display:inline-block;min-width:40px;margin-left:6px;font-size:14px;color:var(--ink2)}
  .use .two small{font-size:14px}
  .use i{height:6px;border-radius:0 3px 3px 0;background:var(--s1)}
  .mtab{display:flex;flex-direction:column}
  .mrow{display:grid;grid-template-columns:minmax(0,1fr) 60px 60px 56px;gap:8px;align-items:center;min-height:36px;width:100%;font-size:16px;line-height:22px;color:var(--ink2)}
  .mrow > :first-child,.mrow .eur{color:var(--ink);font-weight:600}
  .mrow span:not(:first-child){text-align:right}
  .mrow.top{min-height:22px;font-size:14px}
  .mrow.late{opacity:.6}
  `;

  return { exports: { priceSection: price, dayRows }, elements: [], content: { sections: x => { const m = monthsNow(x); return [period(x, m), price(x), split(x), months(x, m)]; }, css } };
}
