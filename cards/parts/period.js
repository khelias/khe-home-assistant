// Energia's period card and its split (ADR-020): one period and one unit, kept in core's `explore`.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ LoadingCard, a3Color, BARS_CSS, barBox, cap, cutoffRequests, dataCutoff, dateOf, dayStart, dayStarts, esc, explore, fmtN, hh, HOUR, hourKeyOf, hourOfDay, icon, monthName, navigate, num, periodAt, periodKind, periodLimits, periodShift, periodSpan, periodTitle, pointFrac, priceLevel, sinceDay, slotNotes, stateOf, tzOf, weekdayOf, wirePoint, withUnit, words, zoneParts } = {}) {
  const KINDS = ['day', 'week', 'month', 'year'], UNITS = ['eur', 'kwh', 'cents'];
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const statsRequest = (ids, from, to, period, types) => ({ type: 'recorder/statistics_during_period', start_time: new Date(from).toISOString(), end_time: new Date(to).toISOString(), statistic_ids: ids, period, types });

  // the page's period, worked out again when the store or the hour has changed: every state change
  // of the house asks for it
  let kept = {};
  function shownSpan(now, tz) {
    const state = explore.get(), hour = hourKeyOf(now, tz);
    if (kept.state !== state || kept.hour !== hour || kept.tz !== tz) kept = { state, hour, tz, span: periodSpan(state, now, tz) };
    return kept.span;
  }

  // why there is nothing to show: today's data comes late, so a period that began today has none yet
  const emptyText = (span, now, tz, w) => (span.current && span.start === dayStarts(1, now, tz)[0] ? w.todayNotYet : w.noData);

  // a card on the store: its data is of one period, which it follows while it is in the DOM
  class ExploreCard extends LoadingCard {
    connectedCallback() {
      this._leave ??= explore.subscribe(() => { this._seen = null; if (this._config && this._hass) this._refresh(); });
      super.connectedCallback();
    }
    disconnectedCallback() {
      if (this._leave) { this._leave(); this._leave = null; }
    }
    _span(now = Date.now()) { return shownSpan(now, tzOf(this._hass)); }
    _dataKey() {
      if (!this._hass) return '';
      const { kind, start } = this._span();
      return `${kind}|${start}`;
    }
  }

  // The period card's messages. The rows go from the start of the period before, so the comparison
  // is in the same answer, to one slot past the end: a row there shows that the period's own last
  // slot is whole when a delayed counter has no hour in the last two days.
  function periodRequests(c, span, now, tz) {
    const { m, y, d } = zoneParts(span.end, tz);
    const past = { hour: span.end + HOUR, day: dayStart(y, m, d + 1, tz), month: dayStart(y, m + 1, 1, tz) }[span.period];
    return {
      ...cutoffRequests(c, now),
      rows: statsRequest([c.consumption, c.cost, c.price], span.prev.start, past, span.period, ['change', 'mean', 'max'])
    };
  }

  // where a delayed counter's data ends: its last hour's end, else the start of its newest slot
  function slotCutoff(hours, rows, id) {
    const at = dataCutoff(hours, id);
    if (at !== null) return at;
    const own = ((rows || {})[id] || []).filter(r => num(r.change) !== null);
    return own.length ? own[own.length - 1].start : -Infinity;
  }

  // A period's slots: { t, end, open, ahead, kwh, eur, price, peak, whole: { kwh, eur, price } }. A slot is
  // whole in a measure when it has ended, before the measure's cutoff, with a value, and did not
  // start before the measure's first day.
  function periodSlots(res, c, { starts, end, period }, now, tz) {
    const rows = id => new Map(((res.rows || {})[id] || []).map(r => [r.start, r]));
    const kwh = rows(c.consumption), eur = rows(c.cost), price = rows(c.price);
    const cut = { kwh: slotCutoff(res.cutoff, res.rows, c.consumption), eur: slotCutoff(res.costCutoff, res.rows, c.cost) };
    const first = { kwh: sinceDay(c.since.kwh, tz), price: sinceDay(c.since.price, tz) };
    const val = (map, t, k) => { const r = map.get(t); return r ? num(r[k]) : null; };
    return starts.map((t, j) => {
      const e = j + 1 < starts.length ? starts[j + 1] : end, open = e > now, future = t >= now;
      const s = {
        t, end: e, open, ahead: future,
        kwh: future ? null : val(kwh, t, 'change'), eur: future ? null : val(eur, t, 'change'),
        // an hour's price is known ahead
        price: future && period !== 'hour' ? null : val(price, t, 'mean'), peak: future ? null : val(price, t, 'max')
      };
      const counted = k => !open && s[k] !== null && t >= first.kwh && e <= cut[k];
      return { ...s, cut, whole: { kwh: counted('kwh'), eur: counted('eur'), price: !open && s.price !== null && t >= first.price } };
    });
  }

  // a price's mean over slots, each weighted by its length
  const meanPrice = list => { const w = sum(list, s => s.end - s.t); return w ? sum(list, s => s.price * (s.end - s.t)) / w : null; };
  const paid = list => { const k = sum(list, s => s.kwh); return k > 0 ? sum(list, s => s.eur) / k : null; };

  // what a unit counts: `of` a list of slots, whose `whole` says which of them are complete
  const MEASURES = {
    kwh: { whole: s => s.whole.kwh, of: l => sum(l, s => s.kwh) },
    eur: { whole: s => s.whole.eur, of: l => sum(l, s => s.eur) },
    paid: { whole: s => s.whole.kwh && s.whole.eur, of: paid },
    price: { whole: s => s.whole.price, of: meanPrice }
  };

  // the headline in the unit's own terms: { v, measure }, v null when there is nothing to show. The
  // paid average is of the slots both counters reach.
  function periodHeadline(slots, unit) {
    if (unit !== 'cents') {
      const own = slots.filter(s => s[unit] !== null);
      return { v: own.length ? MEASURES[unit].of(own) : null, measure: unit };
    }
    const both = slots.filter(s => s.kwh !== null && s.eur !== null);
    const { kwh, eur } = slots[0].cut, even = kwh === eur;
    const v = paid(even ? both : both.filter(s => s.end <= Math.min(kwh, eur)));
    if (v !== null) return { v, measure: 'paid' };
    const begun = slots.filter(s => !s.ahead && s.price !== null), ended = begun.filter(s => !s.open);
    return { v: meanPrice(ended.length ? ended : begun), measure: 'price' };
  }

  // The difference from the period before: { v, same }, or null. Two finished and whole periods are
  // compared whole; otherwise only the slots whole in both (`same`), and these must begin with the
  // first slot, but for a year's months.
  function periodCompare(slots, before, measure, kind) {
    const { whole, of } = MEASURES[measure];
    const diff = (a, b, same) => { const x = of(a), y = of(b); return x === null || y === null ? null : { v: x - y, same }; };
    if (slots.every(whole) && before.every(whole)) return diff(slots, before, false);
    const both = slots.map((s, j) => j < before.length && whole(s) && whole(before[j]));
    const at = both.map((ok, j) => j).filter(j => both[j]);
    return at.length && (kind === 'year' || at[0] === 0) ? diff(at.map(j => slots[j]), at.map(j => before[j]), true) : null;
  }

  // a slot by its name: '14–15', 'E 23.11', '15.11', 'oktoober'
  function slotName(s, period, kind, tz, lang = 'et') {
    const w = words(lang);
    if (period === 'hour') { const { h } = zoneParts(s.t, tz); return w.hours(`${hh(h)}–${hh((h + 1) % 24)}`); }
    if (period === 'month') return monthName(s.t, tz, w.locale);
    return kind === 'week' ? `${w.weekdaysShort[weekdayOf(s.t, tz)]} ${dateOf(s.t, tz, lang)}` : dateOf(s.t, tz, lang);
  }

  const SCALE = { eur: 1, kwh: 1, cents: 100 }, FIELD = { eur: 'eur', kwh: 'kwh', cents: 'price' };
  // a slot's decimals; an hour is little in kWh
  const decimals = (unit, hour) => (unit === 'eur' || (unit === 'kwh' && hour) ? 2 : 1);

  // Everything the period card shows but its colours, from the loaded rows (`d`, null while loading).
  function periodView(d, c, state, now, tz, lang = 'et') {
    const w = words(lang), { unit } = state, unitName = unit === 'cents' ? w.cents : w.unitNames[unit], span = periodSpan(state, now, tz), { kind, period } = span;
    const lim = periodLimits(c.since, unit, now, tz), dec = decimals(unit, false);
    const out = {
      kind, period, unit, unitName, title: periodTitle(span, now, tz, lang), back: span.start > lim.first, forward: !span.current && span.start < now,
      head: ['–', unitName], sub: '', msg: '', bars: [], stats: periodStats([], unit, period, kind, tz, lang)
    };
    if (!d) return { ...out, msg: w.loading };
    if (d.error) return { ...out, msg: w.dataFailed };
    const slots = periodSlots(d.res, c, span, now, tz), before = periodSlots(d.res, c, span.prev, now, tz);
    const k = FIELD[unit], x = SCALE[unit], fine = decimals(unit, period === 'hour'), { v, measure } = periodHeadline(slots, unit);
    const first = lim.first, from = measure === 'paid' ? sinceDay(c.since.kwh, tz) : first, starts = w.dataFrom(dateOf(from, tz, lang));
    out.head = [v === null ? '–' : fmtN(v * x, dec, lang), unit === 'cents' ? (measure === 'paid' ? w.paidAvg : w.priceAvg) : unitName];
    out.stats = periodStats(slots, unit, period, kind, tz, lang);
    if (slots.every(s => s[k] === null)) {
      return { ...out, head: ['–', unitName], msg: span.end <= first ? starts : emptyText(span, now, tz, w) };
    }
    const cmp = v === null ? null : periodCompare(slots, before, measure, kind);
    if (cmp) {
      const n = fmtN(Math.abs(cmp.v * x), dec, lang), zero = !Number(Math.abs(cmp.v * x).toFixed(dec));
      out.sub = w.versus(`${zero ? '' : cmp.v < 0 ? '−' : '+'}${n} ${unitName}`, (cmp.same ? w.sameOfPrev : w.ofPrev)[kind]);
    } else if (span.start < from) out.sub = starts;
    const notes = slotNotes(w, period);
    const note = (s, out, peak) => {
      if (s.open) return s.ahead ? '' : notes.open;
      if (s.t < first) return notes.partial;
      if (out) return w.late;
      return peak === null ? '' : w.dearestHourAt(fmtN(peak * x, 1, lang));
    };
    out.bars = slots.map(s => {
      const name = slotName(s, period, kind, tz, lang), value = s[k], out = !s.whole[k], peak = unit === 'cents' && period !== 'hour' ? s.peak : null;
      return {
        t: s.t, v: value, peak, dim: s.open || out, name, note: value === null ? '' : note(s, out, peak),
        text: value === null ? '–' : fmtN(value * x, fine, lang),
        open: period === 'hour' ? '' : w.openPeriod(period === 'month' ? name : dateOf(s.t, tz, lang))
      };
    });
    return out;
  }

  // the three numbers under the bars: [{ k, v, l }]
  function periodStats(slots, unit, period, kind, tz, lang = 'et') {
    const w = words(lang), k = FIELD[unit], x = SCALE[unit], own = slots.filter(s => s.whole[k]);
    // a month's kWh without decimals: "1234,5 kWh" takes a second line on the phone
    const dec = unit === 'kwh' && period === 'month' ? 0 : decimals(unit, period === 'hour');
    const text = v => withUnit(fmtN(v * x, dec, lang), unit === 'cents' ? '' : w.unitNames[unit]);
    const pick = (name, f, best) => {
      const list = own.filter(s => s[f] !== null), s = list.length ? list.reduce((a, b) => (best(b[f], a[f]) ? b : a)) : null;
      return { k: name, v: s ? text(s[f]) : '–', l: s ? slotName(s, period, kind, tz, lang) : '' };
    };
    const most = (name, f = k) => pick(name, f, (a, b) => a > b), least = name => pick(name, k, (a, b) => a < b);
    const mean = (name, l, of) => ({ k: name, v: own.length ? text(of(own)) : '–', l: own.length ? l : '' });
    if (unit !== 'cents') return [most(w.largest), least(w.smallest), mean(w.mean, w.perSlot[period], list => sum(list, s => s[k]) / list.length)];
    if (period === 'hour') return [least(w.cheapestHour), most(cap(w.dearestHour)), mean(w.meanPrice, '', meanPrice)];
    const month = period === 'month';
    return [least(month ? w.cheapestMonth : w.cheapestDay), most(month ? w.dearestMonth : w.dearestDay), most(cap(w.dearestHour), 'peak')];
  }

  // the axis under the bars; the week's and the year's labels stand under their own bars
  function periodAxis(view, tz, lang = 'et') {
    const w = words(lang), { kind, bars } = view;
    if (kind === 'day') return ['00', '06', '12', '18', '24'];
    if (kind === 'week') return [1, 2, 3, 4, 5, 6, 0].map(i => w.weekdaysShort[i]);
    if (kind === 'year') return w.monthsShort.map(m => m[0].toUpperCase());
    const n = bars.length || 30;
    return ['1', '8', '16', n > 29 ? '24' : '22', String(n)];
  }

  const boxOf = (n, hi) => barBox(n, hi, 130, n > 12 ? 2 : 6);

  function periodBars(view, c, pal, sel) {
    const { bars, unit } = view, hi = Math.max(0, ...bars.map(b => Math.max(b.v ?? 0, b.peak ?? 0))) * 1.05 || 1;
    const box = boxOf(bars.length || 1, hi), { bw, step } = box;
    const col = { cheap: pal.cheap, mid: pal.midBar, high: pal.highBar };
    let peak = '';
    bars.forEach((b, j) => {
      if (b.v === null) return;
      box.bar(j * step, b.v, bw, unit === 'cents' ? col[priceLevel(b.v, c.bands)] : a3Color(unit === 'eur' ? 'teal' : 'indigo')[0], b.dim ? 0.4 : 1);
      if (b.peak !== null) peak += `M${(j * step).toFixed(1)} ${box.y(b.peak).toFixed(1)}h${bw.toFixed(1)}`;
    });
    const line = peak ? `<path d="${peak}" stroke="${pal.text}" stroke-opacity="0.55" stroke-width="1.5" fill="none" vector-effect="non-scaling-stroke"/>` : '';
    return box.svg(pal, 'aria-hidden="true"', line, sel);
  }

  // the headline's three lines while slot j is shown, the period's own when it is null
  function periodPoint(view, j) {
    const b = j === null ? null : view.bars[j];
    if (!b) return [...view.head, view.sub];
    return [b.text, `${view.unitName} · ${b.name}`, b.note];
  }

  const segment = (name, keys, names, on, label) => `<span class="seg" role="group" aria-label="${esc(label)}">${keys.map((k, i) => `<button type="button" data-k="${name}${k}" aria-pressed="${k === on}">${esc(names[i])}</button>`).join('')}</span>`;

  function periodMarkup(view, c, pal, sel, tz, lang = 'et') {
    const w = words(lang), { kind, unit, bars } = view, at = sel === null || !bars[sel] ? null : sel;
    const [n, u, sub] = periodPoint(view, at), b = at === null ? null : bars[at];
    const arrow = (k, d, on, label) => `<button type="button" class="arrow" data-k="${k}" aria-label="${esc(label)}"${on ? '' : ' disabled'}><svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    const chart = view.msg ? `<div class="msg" role="status">${esc(view.msg)}</div>`
      : `<div class="chart" data-k="chart" tabindex="0" role="slider" aria-label="${esc(w.periodChart(view.title))}" aria-valuemin="0" aria-valuemax="${bars.length}" aria-valuenow="${at === null ? 0 : at + 1}" aria-valuetext="${esc(b ? `${b.name}: ${[`${n} ${view.unitName}`, b.note].filter(Boolean).join(', ')}` : `${n} ${u}`)}">${periodBars(view, c, pal, at)}</div>`;
    const axis = periodAxis(view, tz, lang).map(l => `<span>${esc(l)}</span>`).join('');
    const go = b && b.open ? `<button type="button" class="go" data-k="open" aria-label="${esc(b.open)}">${esc(w.open)} ›</button>` : '';
    const stats = view.stats.map(s => `<span><span class="k">${esc(s.k)}</span><span class="v num">${esc(s.v)}</span><span class="sub">${esc(s.l) || '&nbsp;'}</span></span>`).join('');
    return `<div class="glass box">${segment('kind-', KINDS, KINDS.map(k => w.kinds[k]), kind, w.range)}<div class="nav">${arrow('back', 'M10 2 2 10l8 8', view.back, w.prevPeriod[kind])}<h2 aria-live="polite">${esc(view.title)}</h2>${arrow('forward', 'M2 2l8 8-8 8', view.forward, w.nextPeriod[kind])}</div>${segment('unit-', UNITS, UNITS.map(k => w.unitNames[k]), unit, w.unitSwitch)}<div class="avg"><span class="n num">${esc(n)}</span><span class="u">${esc(u)}</span>${go}</div><span class="sub cmp">${esc(sub) || '&nbsp;'}</span><span>${chart}<span class="ax${kind === 'week' || kind === 'year' ? ' each' : ''}" aria-hidden="true">${axis}</span></span><span class="hr"></span><span class="stats">${stats}</span>${c.energy_path ? `<button type="button" class="foot" data-k="energy">${esc(w.haEnergy)} ›</button>` : ''}</div>`;
  }

  const PERIOD_CSS = `${BARS_CSS}
  :host{scroll-margin-top:72px}
  .seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:2px;padding:2px;border-radius:12px;background:var(--seg)}
  .seg button{height:40px;border-radius:10px;font-size:14px;font-weight:600;text-align:center;color:var(--text)}
  .seg button[aria-pressed="true"]{background:var(--segOn);box-shadow:var(--segShadow)}
  .nav{display:flex;align-items:center;justify-content:space-between}
  .nav h2{margin:0;font-size:17px;font-weight:700;text-align:center}
  .arrow{width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:var(--text)}
  .arrow:disabled{visibility:hidden}
  .avg{display:flex;align-items:baseline;gap:6px;white-space:nowrap}
  .avg .n{font-size:30px;line-height:1.15;font-weight:700;letter-spacing:-0.025em}
  .avg .u{font-size:14px;font-weight:600;color:var(--sub);overflow:hidden;text-overflow:ellipsis}
  .cmp{margin-top:-8px;min-height:18px}
  .chart{cursor:pointer;border-radius:8px}
  .chart:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
  svg.c,.msg{height:130px}
  .ax.each{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);text-align:center}
  .go{flex:none;align-self:center;height:44px;margin:-6px -8px -6px auto;padding:0 8px;font-size:15px;font-weight:600;color:var(--accent)}
  .foot{align-self:flex-start;min-height:44px;margin:-8px 0 -10px;font-size:13px;font-weight:600;color:var(--sub)}
  `;

  // the period's choice, total, comparison, bars and numbers
  class PeriodCard extends ExploreCard {
    static css = PERIOD_CSS;
    _check(c) {
      for (const k of ['consumption', 'cost', 'price', 'since']) if (!c[k]) throw new Error(`khe-period-card: ${k} is required`);
    }
    _requests(now, tz) { return periodRequests(this._config, this._span(now), now, tz); }
    _html(states, pal) {
      const c = this._config, tz = tzOf(this._hass), L = this._lang, key = this._dataKey();
      // the selected slot is of one period
      if (this._sel && this._sel.key !== key) this._sel = null;
      this._view = periodView(this._data, c, explore.get(), Date.now(), tz, L);
      this._actions = new Map([['energy', navigate(c.energy_path)]]);
      return periodMarkup(this._view, c, pal, this._selected(), tz, L);
    }
    _selected() { const j = this._sel ? this._sel.j : null, b = j === null ? null : this._view.bars[j]; return b && b.v !== null ? j : null; }
    _select(j) {
      const b = j === null ? null : this._view.bars[j];
      this._sel = b && b.v !== null && j !== this._selected() ? { key: this._dataKey(), j } : null;
      this._draw();
    }
    // the next slot with a value in a direction, the ends holding
    _move(dir) {
      const { bars } = this._view, n = bars.length;
      let j = this._selected();
      j = j === null ? (dir > 0 ? -1 : n) : j;
      do j += dir; while (j >= 0 && j < n && bars[j].v === null);
      if (j >= 0 && j < n) this._select(j);
    }
    _open() {
      const j = this._selected();
      if (j === null || this._view.period === 'hour') return;
      explore.set({ ...periodAt(this._view.period, this._view.bars[j].t, Date.now(), tzOf(this._hass)), touched: true });
    }
    _press(k) {
      const now = Date.now(), tz = tzOf(this._hass), s = explore.get();
      if (k === 'back' || k === 'forward') explore.set(periodShift(s, k === 'back' ? -1 : 1, now, tz));
      else if (k.startsWith('unit-')) explore.set({ unit: k.slice(5) });
      else if (k.startsWith('kind-')) {
        if (k.slice(5) !== this._span().kind) explore.set(periodKind(s, k.slice(5), periodLimits(this._config.since, s.unit, now, tz)));
      } else if (k === 'open') this._open();
      else return false;
      return true;
    }
    _arrow(ev) {
      const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[ev.key];
      if (dir) this._move(dir);
      else if (ev.key === 'Enter') this._open();
      else if (ev.key === 'Escape') this._select(null);
      else return;
      ev.preventDefault();
    }
    _wire() {
      const chart = this._root.querySelector('.chart');
      if (chart) {
        const V = this._view, n = this._root.querySelector('.avg .n'), u = this._root.querySelector('.avg .u'), sub = this._root.querySelector('.cmp'), rect = chart.querySelector('.sel');
        const { step } = boxOf(V.bars.length, 1), at = f => Math.min(V.bars.length - 1, Math.floor(f * V.bars.length));
        wirePoint(chart, at, j => {
          const shown = j ?? this._selected();
          rect.setAttribute('visibility', shown === null ? 'hidden' : 'visible');
          if (shown !== null) rect.setAttribute('x', (shown * step).toFixed(1));
          const [a, b, s] = periodPoint(V, shown);
          n.textContent = a; u.textContent = b; sub.textContent = s || ' ';
        }, false);
        chart.addEventListener('click', ev => this._select(at(pointFrac(chart, ev))));
        chart.addEventListener('keydown', ev => this._arrow(ev));
      }
      this._scroll();
    }
    // a period picked on another card brings this one into view, once it has drawn
    _scroll() {
      if (!this.isConnected || !explore.pending()) return;
      explore.scrolled();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const r = this.getBoundingClientRect();
        // HA's header covers the window's first 56 px
        if (r.top >= 56 && r.top + Math.min(r.height, 420) <= window.innerHeight) return;
        this.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }));
    }
    _click(ev) {
      const b = ev.target.closest('button[data-k]');
      if (b && this._press(b.dataset.k)) return;
      super._click(ev);
    }
  }

  // The split's messages: everything by the hour from where the parts begin (null past the period).
  // A year asks consumption and cost by the hour only for the month the parts begin in, and the rest
  // of the two by the month.
  const splitFrom = (c, span, tz) => { const from = Math.max(span.start, sinceDay(c.since.parts, tz)); return from < span.end ? from : null; };
  // the first month the year's split takes whole
  const firstMonth = (span, from) => span.starts.find(t => t >= from) ?? span.end;

  function splitRequests(c, span, now, tz) {
    const from = splitFrom(c, span, tz);
    if (from === null || from >= now) return {};
    const parts = c.parts.map(p => p.statistic), totals = [c.consumption, c.cost];
    const cut = cutoffRequests(c, now);
    if (span.kind !== 'year') return { ...cut, hours: statsRequest([...totals, ...parts, c.price], from, span.end, 'hour', ['change', 'mean']) };
    const m = firstMonth(span, from), next = zoneParts(span.end, tz);
    return {
      ...cut, hours: statsRequest([...parts, c.price], from, span.end, 'hour', ['change', 'mean']),
      ...(from < m ? { head: statsRequest(totals, from, m, 'hour', ['change']) } : {}),
      ...(m < span.end ? { months: statsRequest(totals, m, dayStart(next.y, next.m + 1, 1, tz), 'month', ['change']) } : {})
    };
  }

  // Who used the period's energy: { from, cut, until, kwh, eur, rows }, rows [{ ...part, kwh, eur, paid,
  // share: { kwh, eur } }] with the rest of the house last, null when the period has nothing to split.
  // Both units cover the same hours, to the earlier of the two counters' ends.
  function splitRows(res, c, span, tz) {
    const from = splitFrom(c, span, tz);
    if (from === null || !res.hours) return null;
    const rows = (key, id) => ((res[key] || {})[id] || []).filter(r => num(r.change) !== null);
    const year = span.kind === 'year', counted = year ? 'months' : 'hours';
    const newest = id => {
      const own = rows(counted, id), head = year ? rows('head', id) : [];
      if (own.length) return own[own.length - 1].start + (year ? 0 : HOUR);
      return head.length ? head[head.length - 1].start + HOUR : -Infinity;
    };
    const until = {
      kwh: Math.min(span.end, dataCutoff(res.cutoff, c.consumption) ?? newest(c.consumption)),
      eur: Math.min(span.end, dataCutoff(res.costCutoff, c.cost) ?? newest(c.cost))
    };
    const cut = Math.min(until.kwh, until.eur), inside = r => r.start >= from && r.start + HOUR <= cut;
    const total = (id, tail) => {
      if (!year) return sum(rows('hours', id).filter(inside), r => r.change);
      const months = rows('months', id).filter(r => r.start < cut);
      // the last month's row has its hours past the cut too, which the last two days' hours take out
      const over = months.length ? rows(tail, id).filter(r => r.start >= cut && r.start < firstMonth(span, cut)) : [];
      return sum(rows('head', id).filter(inside), r => r.change) + sum(months, r => r.change) - sum(over, r => r.change);
    };
    const kwh = total(c.consumption, 'cutoff'), eur = total(c.cost, 'costCutoff');
    const price = new Map(((res.hours || {})[c.price] || []).map(r => [r.start, num(r.mean)]));
    const parts = c.parts.map(p => {
      const own = rows('hours', p.statistic).filter(inside);
      const priced = own.filter(r => (price.get(r.start) ?? null) !== null);
      return { ...p, kwh: sum(own, r => r.change), priced: sum(priced, r => r.change), eur: sum(priced, r => r.change * price.get(r.start)) };
    });
    const used = { kwh: sum(parts, p => p.kwh), eur: sum(parts, p => p.eur), priced: sum(parts, p => p.priced) };
    // the kWh that have euros; a year's months do not say which hours lack them
    const costs = new Set(rows('hours', c.cost).map(r => r.start));
    const priced = year ? kwh : sum(rows('hours', c.consumption).filter(r => inside(r) && costs.has(r.start)), r => r.change);
    const den = { kwh: Math.max(kwh, used.kwh), eur: Math.max(eur, used.eur) };
    const share = (v, k) => (den[k] > 0 ? Math.round((v / den[k]) * 100) : 0);
    const row = ({ priced: k, ...p }) => ({ ...p, paid: k > 0 ? p.eur / k : null, share: { kwh: share(p.kwh, 'kwh'), eur: share(p.eur, 'eur') } });
    return {
      from, cut, kwh, eur,
      // what the headline covers: each unit to its own counter's end
      until: { ...until, cents: cut },
      rows: [
        ...parts.filter(p => !(p.hide_zero && !(p.kwh > 0))).map(row),
        row({ rest: true, icon: 'home', color: 'gray', kwh: Math.max(0, kwh - used.kwh), priced: priced - used.priced, eur: Math.max(0, eur - used.eur) })
      ]
    };
  }

  // what a split row shows in a unit: [value, share]
  function splitShown(r, unit, lang = 'et') {
    const w = words(lang), about = r.approx && unit !== 'kwh' ? '~' : '';
    if (unit === 'cents') return r.paid === null ? ['–', ''] : [`${about}${fmtN(r.paid * 100, 1, lang)}`, w.cents];
    const v = unit === 'eur' ? `${fmtN(r.eur, 2, lang)} €` : `${fmtN(r.kwh, r.kwh < 100 ? 1 : 0, lang)} kWh`;
    return [`${about}${v}`, `${r.share[unit]} %`];
  }

  // the split's note after its title: where its hours begin and end when that is inside the period
  function splitNote(s, span, unit, tz, lang = 'et') {
    const w = words(lang), list = [];
    if (s.from > span.start) list.push(w.fromDay(dateOf(s.from, tz, lang)));
    if (s.cut < s.until[unit]) list.push(w.untilTime(dateOf(s.cut, tz, lang), hourOfDay(s.cut, tz)));
    return list.join(', ');
  }

  const SPLIT_CSS = `
  .box{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:24px}
  h2{margin:0;font-size:17px;font-weight:700}
  h2 + .sub{margin-top:-8px}
  .bar{display:flex;height:14px;border-radius:7px;overflow:hidden;gap:2px}
  .bar.off{visibility:hidden}
  .rows{display:flex;flex-direction:column}
  .r{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;color:var(--text)}
  .r + .r{border-top:1px solid var(--hair)}
  .r i{flex:none;width:34px;height:34px;border-radius:17px;display:flex;align-items:center;justify-content:center;color:#fff}
  .r .m{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
  .r .n{font-size:15px;font-weight:600}
  .r .e{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:1px}
  .r .e b{font-size:15px;font-weight:700}
  .msg{display:flex;align-items:center;justify-content:center}
  `;

  // who used the period's energy: a split bar and a row per sub-meter, then the rest of the house
  class SplitCard extends ExploreCard {
    static css = SPLIT_CSS;
    _check(c) {
      for (const k of ['consumption', 'cost', 'price', 'since', 'parts']) if (!c[k]) throw new Error(`khe-split-card: ${k} is required`);
    }
    _watched() { return [this._config.fresh].filter(Boolean); }
    _requests(now, tz) { return splitRequests(this._config, this._span(now), now, tz); }
    // the rows are many, the split of them few
    _reduce(res, tz) { return { split: splitRows(res, this._config, this._span(), tz) }; }
    // so a year's hours do not stay in the page's shared fetches either
    _fetch(name, msg) { return this._span().kind === 'year' && name === 'hours' ? this._hass.callWS(msg) : super._fetch(name, msg); }
    _html(states) {
      const c = this._config, L = this._lang, w = this._w, tz = tzOf(this._hass), now = Date.now(), span = this._span(now), { unit } = explore.get();
      this._actions = new Map();
      const shell = (body, note = '') => `<div class="glass box"><h2>${esc(w.whoTook(periodTitle(span, now, tz, L)))}</h2><span class="sub">${esc(note) || '&nbsp;'}</span>${body}</div>`;
      // the rows keep their place while they load: the bar and as many rows as a split has
      const n = c.parts.filter(p => !p.hide_zero).length + 1;
      const say = t => shell(`<span class="bar off" aria-hidden="true"></span><span class="sub msg" role="status" style="min-height:${n * 53 - 2}px">${esc(t)}</span>`);
      if (splitFrom(c, span, tz) === null) return say(w.notMetered);
      const d = this._data;
      if (!d) return say(w.loading);
      if (d.error) return say(w.dataFailed);
      const s = d.res.split;
      if (!s || !(s.kwh > 0)) return say(emptyText(span, now, tz, w));
      const color = r => a3Color(r.color)[0], key = unit === 'eur' ? 'eur' : 'kwh';
      const bar = s.rows.filter(r => r[key] > 0).map(r => `<span style="flex:${r[key].toFixed(4)};background:${color(r)}"></span>`).join('');
      const late = span.current && c.fresh && stateOf(states, c.fresh) === 'off';
      const list = s.rows.map((r, i) => {
        const [v, share] = splitShown(r, unit, L), name = r.rest ? w.rest : r.name;
        const note = r.rest ? (late ? w.late : w.restNote) : '';
        const body = `<i style="background:${color(r)}">${icon(r.icon || 'bolt', 18, 'currentColor')}</i><span class="m"><span class="n">${esc(name)}</span>${note ? `<span class="sub">${esc(note)}</span>` : ''}</span><span class="e"><b class="num">${esc(v)}</b><span class="sub">${esc(share) || '&nbsp;'}</span></span>`;
        if (!r.view) return `<div class="r">${body}</div>`;
        this._actions.set(`r${i}`, navigate(r.view));
        return `<button type="button" class="r press" data-k="r${i}" aria-label="${esc([name, v, share].filter(Boolean).join(', '))}">${body}</button>`;
      }).join('');
      return shell(`<span class="bar${unit === 'cents' ? ' off' : ''}" aria-hidden="true">${bar}</span><span class="rows">${list}</span>`, splitNote(s, span, unit, tz, L));
    }
  }

  return {
    exports: { ExploreCard, PeriodCard, SplitCard, periodRequests, periodSlots, periodHeadline, periodCompare, periodView, periodStats, periodMarkup, periodPoint, splitRequests, splitRows, splitShown, splitNote },
    elements: [
      ['khe-period-card', PeriodCard, 'KHE period', 'A day, week, month or year in euros, kWh or cents (A3).'],
      ['khe-split-card', SplitCard, 'KHE split', "Who used the period's energy (A3)."]
    ]
  };
}
