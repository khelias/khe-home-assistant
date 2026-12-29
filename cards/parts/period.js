// The cards of a period (ADR-020): Energia's period card and its split, and on Soojuspump and
// Ventilatsioon the period's buttons, the trends, the boiler's electricity and what the recovery pays.
// One period, and one unit of the electricity, kept in core's `explore`.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ LoadingCard, a3Color, BARS_CSS, barBox, cap, cutoffRequests, dataCutoff, dateOf, dayStart, dayStarts, esc, explore, fmtN, hh, HOUR, hourKeyOf, hourlyRequest, hourOfDay, icon, monthCounterHours, monthName, navigate, num, periodAt, periodFrom, periodKind, periodLimits, periodNext, periodShift, periodSpan, periodTitle, pointFrac, priceLevel, sinceDay, slotNotes, stateOf, swatch, tzOf, weekdayOf, wirePoint, withUnit, words, zoneParts } = {}) {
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
    // a year's hours are reduced by the card and do not stay in the page's shared fetches
    _fetch(name, msg) { return this._span().kind === 'year' && (name === 'hours' || name === 'counter') ? this._hass.callWS(msg) : super._fetch(name, msg); }
    _dataKey() {
      if (!this._hass) return '';
      const { kind, start } = this._span();
      return `${kind}|${start}`;
    }
    // the days with data the arrows and the kind buttons stay within
    _limits(now, tz) { return sinceLimits(this._config.since, now, tz); }
    // the period's own buttons: whether k is one of them
    _pressSpan(k) {
      const now = Date.now(), tz = tzOf(this._hass), s = explore.get();
      if (k === 'back') explore.set(periodShift(s, -1, now, tz));
      else if (k === 'forward') explore.set(periodNext(s, this._limits(now, tz).first, now, tz));
      else if (k.startsWith('kind-')) {
        if (k.slice(5) !== this._span().kind) explore.set(periodKind(s, k.slice(5), this._limits(now, tz)));
      } else return false;
      return true;
    }
  }

  // a view whose data begins on one day, whatever the unit is
  const sinceLimits = (since, now, tz) => periodLimits({ kwh: since }, 'kwh', now, tz);

  // what the period's buttons show: { kind, title, back, forward }
  const spanView = (span, lim, now, tz, lang = 'et') => ({
    kind: span.kind, title: periodTitle(span, now, tz, lang), back: span.start > lim.first, forward: !span.current && span.start < now
  });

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
  // what a kWh cost, of those with a price where some have none
  const paid = list => { const k = sum(list, s => s.priced ?? s.kwh); return k > 0 ? sum(list, s => s.eur) / k : null; };

  // what a unit counts: `of` a list of slots, whose `whole` says which of them are complete
  const MEASURES = {
    kwh: { whole: s => s.whole.kwh, of: l => sum(l, s => s.kwh) },
    eur: { whole: s => s.whole.eur, of: l => sum(l, s => s.eur) },
    paid: { whole: s => s.whole.kwh && s.whole.eur, of: paid },
    price: { whole: s => s.whole.price, of: meanPrice }
  };

  // the headline in the unit's own terms: { v, measure }, v null when there is nothing to show. The
  // paid average is of the slots both counters reach.
  function periodHeadline(slots, unit, part = false) {
    if (unit !== 'cents') {
      const own = slots.filter(s => s[unit] !== null);
      return { v: own.length ? MEASURES[unit].of(own) : null, measure: unit };
    }
    const both = slots.filter(s => s.kwh !== null && s.eur !== null);
    const { kwh, eur } = slots[0].cut, even = kwh === eur;
    const v = paid(even ? both : both.filter(s => s.end <= Math.min(kwh, eur)));
    if (part || v !== null) return { v, measure: 'paid' };
    const begun = slots.filter(s => !s.ahead && s.price !== null), ended = begun.filter(s => !s.open);
    return { v: meanPrice(ended.length ? ended : begun), measure: 'price' };
  }

  // The difference from the period before: { v, same }, or null. Two finished and whole periods are
  // compared whole; otherwise only the slots whole in both (`same`), and these must begin with the
  // first slot, but for a year's months.
  function periodCompare(slots, before, { whole, of }, kind) {
    const diff = (a, b, same) => { const x = of(a), y = of(b); return x === null || y === null ? null : { v: x - y, same }; };
    if (slots.every(whole) && before.every(whole)) return diff(slots, before, false);
    const both = slots.map((s, j) => j < before.length && whole(s) && whole(before[j]));
    const at = both.map((ok, j) => j).filter(j => both[j]);
    return at.length && (kind === 'year' || at[0] === 0) ? diff(at.map(j => slots[j]), at.map(j => before[j]), true) : null;
  }

  // a slot by its name: '14–15', 'E 23.11', '15.11', 'oktoober'
  function slotName(s, period, kind, tz, lang = 'et') {
    const w = words(lang);
    if (period === 'hour') { const { h } = zoneParts(s.t, tz); return w.hours(`${hh(h)}–${hh((zoneParts(s.end - HOUR, tz).h + 1) % 24)}`); }
    if (period === 'month') return monthName(s.t, tz, w.locale);
    return kind === 'week' ? `${w.weekdaysShort[weekdayOf(s.t, tz)]} ${dateOf(s.t, tz, lang)}` : dateOf(s.t, tz, lang);
  }

  const SCALE = { eur: 1, kwh: 1, cents: 100 }, FIELD = { eur: 'eur', kwh: 'kwh', cents: 'price' };
  // a slot's decimals; an hour is little in kWh
  const decimals = (unit, hour) => (unit === 'eur' || (unit === 'kwh' && hour) ? 2 : 1);

  // a difference with its sign, and without one where it rounds to nothing
  function signed(v, dec, lang, unit = '') {
    const n = withUnit(fmtN(Math.abs(v), dec, lang), unit);
    return `${Number(Math.abs(v).toFixed(dec)) ? (v < 0 ? '−' : '+') : ''}${n}`;
  }

  // a slot as a card points at it: { t, v, dim, peak, name, note, open }
  function slotBar(s, { kind, period }, v, dim, first, notes, tz, lang) {
    const name = slotName(s, period, kind, tz, lang), w = words(lang);
    return {
      t: s.t, v, dim, peak: null, name, note: v === null || s.ahead ? '' : s.open ? notes.open : s.t < first ? notes.partial : '',
      open: period === 'hour' ? '' : w.openPeriod(period === 'month' ? name : dateOf(s.t, tz, lang))
    };
  }

  // Everything the period card shows but its colours, from the loaded rows (`d`, null while loading).
  function periodView(d, c, state, now, tz, lang = 'et') {
    const w = words(lang), { unit } = state, unitName = unit === 'cents' ? w.cents : w.unitNames[unit], span = periodSpan(state, now, tz), { kind, period } = span;
    const lim = periodLimits(c.since, unit, now, tz), dec = decimals(unit, false);
    const out = {
      ...spanView(span, lim, now, tz, lang), period, unit, unitName,
      head: ['–', unitName], sub: '', msg: '', bars: [], stats: periodStats([], unit, period, kind, tz, lang, c.part), share: null
    };
    if (!d) return { ...out, msg: w.loading };
    if (d.error) return { ...out, msg: w.dataFailed };
    const { slots, before, share = null } = c.part ? d.res : { slots: periodSlots(d.res, c, span, now, tz), before: periodSlots(d.res, c, span.prev, now, tz) };
    const k = FIELD[unit], x = SCALE[unit], fine = decimals(unit, period === 'hour'), { v, measure } = periodHeadline(slots, unit, !!c.part);
    const first = lim.first, from = measure === 'paid' ? sinceDay(c.since.kwh, tz) : first;
    // the price's bars reach further back than what was paid
    const starts = (from > first ? w.useFrom : w.dataFrom)(dateOf(from, tz, lang));
    out.head = [v === null ? '–' : fmtN(v * x, dec, lang), unit === 'cents' ? (measure === 'paid' ? w.paidAvg : w.priceAvg) : unitName];
    out.stats = periodStats(slots, unit, period, kind, tz, lang, c.part);
    out.share = share;
    if (slots.every(s => s[c.part ? 'kwh' : k] === null)) {
      return { ...out, head: ['–', unitName], msg: span.end <= first ? starts : emptyText(span, now, tz, w) };
    }
    const cmp = v === null ? null : periodCompare(slots, before, MEASURES[measure], kind);
    if (cmp) out.sub = w.versus(`${signed(cmp.v * x, dec, lang)} ${unitName}`, (cmp.same ? w.sameOfPrev : w.ofPrev)[kind]);
    else if (span.start < from) out.sub = starts;
    const notes = slotNotes(w, period);
    out.bars = slots.map(s => {
      const value = s[k], late = !s.whole[k], peak = unit === 'cents' && period !== 'hour' ? s.peak : null;
      const bar = slotBar(s, span, value, s.open || late, first, notes, tz, lang), plain = value !== null && !s.open && !bar.note;
      const note = !plain ? bar.note : late ? w.late : peak === null ? '' : w.dearestHourAt(fmtN(peak * x, 1, lang));
      return { ...bar, note, peak, empty: !!c.part && !value, text: value === null ? '–' : fmtN(value * x, fine, lang) };
    });
    return out;
  }

  // the three numbers under the bars: [{ k, v, l }]
  function periodStats(slots, unit, period, kind, tz, lang = 'et', part = null) {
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
    if (unit !== 'cents') return [most(w.largest), least(w.smallest), mean(w.mean, w.perSlot[part && period === 'hour' ? 'pair' : period], list => sum(list, s => s[k]) / list.length)];
    if (part) return [least(w.cheapest), most(w.dearest), mean(w.mean, '', paid)];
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

  // the bars, each in its `color`, with the dearest hour's line where a bar has one
  function periodBars({ bars }, color, pal, sel) {
    const hi = Math.max(0, ...bars.map(b => Math.max(b.v ?? 0, b.peak ?? 0))) * 1.05 || 1;
    const box = boxOf(bars.length || 1, hi), { bw, step } = box;
    let peak = '';
    bars.forEach((b, j) => {
      if (b.v === null || b.empty) return;
      box.bar(j * step, b.v, bw, color(b), b.dim ? 0.4 : 1);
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

  // the period's kinds and arrows
  function spanMarkup(view, lang = 'et') {
    const w = words(lang), { kind } = view;
    const arrow = (k, d, on, label) => `<button type="button" class="arrow" data-k="${k}" aria-label="${esc(label)}"${on ? '' : ' disabled'}><svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    return `${segment('kind-', KINDS, KINDS.map(k => w.kinds[k]), kind, w.range)}<div class="nav">${arrow('back', 'M10 2 2 10l8 8', view.back, w.prevPeriod[kind])}<h2 aria-live="polite">${esc(view.title)}</h2>${arrow('forward', 'M2 2l8 8-8 8', view.forward, w.nextPeriod[kind])}</div>`;
  }

  // a view's chart with its axis: `svg` the drawing, `name` what it is, `text` what it says now
  function chartMarkup(view, svg, at, name, text, tz, lang) {
    const { kind, bars } = view;
    const chart = view.msg ? `<div class="msg" role="status">${esc(view.msg)}</div>`
      : `<div class="chart" data-k="chart" tabindex="0" role="slider" aria-label="${esc(name)}" aria-valuemin="0" aria-valuemax="${bars.length}" aria-valuenow="${at === null ? 0 : at + 1}" aria-valuetext="${esc(text)}">${svg()}</div>`;
    const axis = periodAxis(view, tz, lang).map(l => `<span>${esc(l)}</span>`).join('');
    return `<span>${chart}<span class="ax${kind === 'week' || kind === 'year' ? ' each' : ''}" aria-hidden="true">${axis}</span></span>`;
  }

  const goMarkup = (b, w) => (b && b.open ? `<button type="button" class="go" data-k="open" aria-label="${esc(b.open)}">${esc(w.open)} ›</button>` : '');
  const statMarkup = (k, v, l) => `<span><span class="k">${esc(k)}</span><span class="v num">${esc(v)}</span><span class="sub">${esc(l) || '&nbsp;'}</span></span>`;
  const statsMarkup = list => `<span class="stats">${list.map(s => statMarkup(s.k, s.v, s.l)).join('')}</span>`;

  // a card of bars over a period, from what it shows; `before` stands over the headline, `after` under the numbers
  function barsMarkup(view, svg, sel, tz, lang, before, after) {
    const w = words(lang), { bars } = view, at = sel === null || !bars[sel] ? null : sel;
    const [n, u, sub] = periodPoint(view, at), b = at === null ? null : bars[at];
    const text = b ? `${b.name}: ${[`${n} ${view.unitName}`, b.note].filter(Boolean).join(', ')}` : `${n} ${u}`;
    return `<div class="glass box">${before}<div class="avg"><span class="n num">${esc(n)}</span><span class="u">${esc(u)}</span>${goMarkup(b, w)}</div><span class="sub cmp">${esc(sub) || '&nbsp;'}</span>${chartMarkup(view, () => svg(at), at, w.periodChart(view.title), text, tz, lang)}<span class="hr"></span>${statsMarkup(view.stats)}${after}</div>`;
  }

  function periodMarkup(view, c, pal, sel, tz, lang = 'et') {
    const w = words(lang), units = segment('unit-', UNITS, UNITS.map(k => w.unitNames[k]), view.unit, w.unitSwitch);
    const foot = c.part ? [view.share === null ? '' : w.ofHouse(view.share), c.foot].filter(Boolean).join('. ') : '';
    const after = c.part ? `<span class="sub">${esc(foot) || '&nbsp;'}</span>` : c.energy_path ? `<button type="button" class="foot" data-k="energy">${esc(w.haEnergy)} ›</button>` : '';
    const col = { cheap: pal.cheap, mid: pal.midBar, high: pal.highBar };
    const color = b => (view.unit === 'cents' ? col[priceLevel(b.v, c.bands)] : a3Color(view.unit === 'eur' ? 'teal' : 'indigo')[0]);
    return barsMarkup(view, at => periodBars(view, color, pal, at), sel, tz, lang, `${c.part ? '' : spanMarkup(view, lang)}${units}`, after);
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
  .sub.bad{color:var(--high)}
  .foot{align-self:flex-start;min-height:44px;margin:-8px 0 -10px;font-size:13px;font-weight:600;color:var(--sub)}
  @media (max-width:360px){.avg .u,.box > .sub{font-size:12px;line-height:16px;letter-spacing:-0.01em}.cmp{min-height:32px}.stats .v{font-size:14px;letter-spacing:-0.02em}.stats .k{font-size:12px;letter-spacing:-0.02em;white-space:nowrap}}
  `;

  // the period's kinds and arrows alone, for a view whose cards have none
  class SpanCard extends ExploreCard {
    static css = PERIOD_CSS;
    _check(c) { if (!c.since) throw new Error('khe-span-card: since is required'); }
    _html() {
      const now = Date.now(), tz = tzOf(this._hass);
      return `<div class="glass box">${spanMarkup(spanView(this._span(now), this._limits(now, tz), now, tz, this._lang), this._lang)}</div>`;
    }
    _click(ev) {
      const b = ev.target.closest('button[data-k]');
      if (!b || !this._pressSpan(b.dataset.k)) super._click(ev);
    }
  }

  // a card that draws the period's slots (`_view.bars`): pointing shows a slot, a tap holds it and a
  // second lets it go, and the held one opens as a period of its own
  class SlotCard extends ExploreCard {
    static css = PERIOD_CSS;
    // the selected slot is of one period
    _keepSel() { if (this._sel && this._sel.key !== this._dataKey()) this._sel = null; }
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
      if (k !== 'open') return false;
      this._open();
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
    // the headline's places and their texts while slot j is shown, the period's own when it is null
    _point(j) {
      const [n, u, sub] = periodPoint(this._view, j);
      return [['.avg .n', n], ['.avg .u', u], ['.cmp', sub || ' ']];
    }
    _wire() {
      const chart = this._root.querySelector('.chart');
      if (!chart) return;
      const n = this._view.bars.length, rect = chart.querySelector('.sel'), { step } = boxOf(n, 1);
      const places = this._point(null).map(([s]) => this._root.querySelector(s)), at = f => Math.min(n - 1, Math.floor(f * n));
      let last;
      wirePoint(chart, at, j => {
        const shown = j ?? this._selected();
        if (shown === last) return;
        last = shown;
        rect.setAttribute('visibility', shown === null ? 'hidden' : 'visible');
        if (shown !== null) rect.setAttribute('x', (shown * step).toFixed(1));
        this._point(shown).forEach(([, text], i) => { places[i].textContent = text; });
      }, false);
      chart.addEventListener('click', ev => this._select(at(pointFrac(chart, ev))));
      chart.addEventListener('keydown', ev => this._arrow(ev));
    }
    _click(ev) {
      const b = ev.target.closest('button[data-k]');
      if (b && this._press(b.dataset.k)) return;
      super._click(ev);
    }
  }

  // The period's choice, total, comparison, bars and numbers. With a `part` it is of that counter,
  // in a view whose period another card chooses: the unit's buttons alone, and its share of the house.
  class PeriodCard extends SlotCard {
    _check(c) {
      for (const k of [...(c.part ? ['part'] : ['cost']), 'consumption', 'price', 'since']) if (!c[k]) throw new Error(`khe-period-card: ${k} is required`);
    }
    _limits(now, tz) { return periodLimits(this._config.since, explore.get().unit, now, tz); }
    _requests(now, tz) { return this._config.part ? partRequests(this._config, this._span(now), now, tz) : periodRequests(this._config, this._span(now), now, tz); }
    // a part's hours are many, its slots few
    _reduce(res, tz) { return this._config.part ? partSlots(res, this._config, this._span(), Date.now(), tz) : res; }
    _html(states, pal) {
      const c = this._config, tz = tzOf(this._hass), L = this._lang;
      this._keepSel();
      this._view = periodView(this._data, c, explore.get(), Date.now(), tz, L);
      this._actions = new Map([['energy', navigate(c.energy_path)]]);
      return periodMarkup(this._view, c, pal, this._selected(), tz, L);
    }
    _press(k) {
      if (k.startsWith('unit-')) { const unit = k.slice(5), now = Date.now(), tz = tzOf(this._hass); explore.set({ ...periodFrom(explore.get(), periodLimits(this._config.since, unit, now, tz).first, now, tz), unit }); }
      else if (this._config.part || !this._pressSpan(k)) return super._press(k);
      return true;
    }
    _wire() {
      super._wire();
      if (!this._config.part) this._scroll();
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
  }

  // The split's messages: everything by the hour from where the parts begin (null past the period).
  // A year asks consumption and cost by the hour only for the month the parts begin in, and the rest
  // of the two by the month.
  // A month counter (`kind: month_counter`) has a request of its own, of the rows monthCounterHours reads.
  const isCounter = p => p.kind === 'month_counter';
  const counterRequest = (ids, from, to) => statsRequest(ids, from - 3 * HOUR, to + 4 * HOUR, 'hour', ['state']);
  const splitFrom = (c, span, tz) => { const from = Math.max(span.start, sinceDay(c.since.parts, tz)); return from < span.end ? from : null; };
  // the first month the year's split takes whole
  const firstMonth = (span, from) => span.starts.find(t => t >= from) ?? span.end;

  function splitRequests(c, span, now, tz) {
    const from = splitFrom(c, span, tz);
    if (from === null || from >= now) return {};
    const parts = c.parts.filter(p => !isCounter(p)).map(p => p.statistic), totals = [c.consumption, c.cost];
    const counters = c.parts.filter(isCounter).map(p => p.statistic);
    const cut = { ...cutoffRequests(c, now), ...(counters.length ? { counter: counterRequest(counters, from, span.end) } : {}) };
    if (span.kind !== 'year') return { ...cut, hours: statsRequest([...totals, ...parts, c.price], from, span.end, 'hour', ['change', 'mean']) };
    const m = firstMonth(span, from), next = zoneParts(span.end, tz);
    return {
      ...cut, hours: statsRequest([...parts, c.price], from, span.end, 'hour', ['change', 'mean']),
      ...(from < m ? { head: statsRequest(totals, from, m, 'hour', ['change']) } : {}),
      ...(m < span.end ? { months: statsRequest(totals, m, dayStart(next.y, next.m + 1, 1, tz), 'month', ['change']) } : {})
    };
  }

  // Who used the period's energy: { from, cut, until, kwh, eur, rows }, rows [{ ...part, from, kwh, eur, paid,
  // share: { kwh, eur } }] with the rest of the house last, null when the period has nothing to split. A
  // part with a first day of its own (`since`) inside the period has a later `from` than the split.
  // Both units cover the same hours, to the earlier of the two counters' ends.
  function splitRows(res, c, span, tz) {
    const from = splitFrom(c, span, tz);
    if (from === null || !res.hours) return null;
    const rows = (key, id) => ((res[key] || {})[id] || []).filter(r => num(r.change) !== null);
    const year = span.kind === 'year', whole = year ? 'months' : 'hours';
    const newest = id => {
      const own = rows(whole, id), head = year ? rows('head', id) : [];
      if (own.length) return own[own.length - 1].start + (year ? 0 : HOUR);
      return head.length ? head[head.length - 1].start + HOUR : -Infinity;
    };
    const until = {
      kwh: Math.min(span.end, dataCutoff(res.cutoff, c.consumption) ?? newest(c.consumption)),
      eur: Math.min(span.end, dataCutoff(res.costCutoff, c.cost) ?? newest(c.cost))
    };
    // a month counter's unconfirmed end is the cut too, where a year's total can be cut there
    const counted = new Map(c.parts.filter(isCounter).map(p => [p.statistic, monthCounterHours((res.counter || {})[p.statistic] || [], tz)]));
    const known = [...counted.values()].map(x => x.until).filter(t => t > -Infinity), late = rows('cutoff', c.consumption)[0];
    const ends = known.filter(t => !year || (late && t >= late.start));
    const cut = Math.min(until.kwh, until.eur, ...ends), inside = r => r.start >= from && r.start + HOUR <= cut;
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
      const begins = p.since ? Math.max(from, sinceDay(p.since, tz)) : from;
      const own = (isCounter(p) ? counted.get(p.statistic).rows : rows('hours', p.statistic)).filter(r => inside(r) && r.start >= begins);
      const priced = own.filter(r => (price.get(r.start) ?? null) !== null);
      return { ...p, from: begins, kwh: sum(own, r => r.change), priced: sum(priced, r => r.change), eur: sum(priced, r => r.change * price.get(r.start)) };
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
    if (unit === 'cents') return r.paid === null ? ['–', ''] : [fmtN(r.paid * 100, 1, lang), words(lang).cents];
    const v = unit === 'eur' ? `${fmtN(r.eur, 2, lang)} €` : `${fmtN(r.kwh, r.kwh < 100 ? 1 : 0, lang)} kWh`;
    return [v, `${r.share[unit]} %`];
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
  .r i{flex:none;width:34px;height:34px;border-radius:17px;display:flex;align-items:center;justify-content:center}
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
      const key = unit === 'eur' ? 'eur' : 'kwh';
      const bar = s.rows.filter(r => r[key] > 0).map(r => `<span style="flex:${r[key].toFixed(4)};background:${a3Color(r.color)[0]}"></span>`).join('');
      const late = span.current && c.fresh && stateOf(states, c.fresh) === 'off';
      const list = s.rows.map((r, i) => {
        const [v, share] = splitShown(r, unit, L), name = r.rest ? w.rest : r.name, [disc, fg] = a3Color(r.color);
        const note = r.rest ? (late ? w.late : w.restNote) : r.from > s.from ? w.fromDay(dateOf(r.from, tz, L)) : '';
        const body = `<i style="background:${disc}">${icon(r.icon || 'bolt', 18, fg)}</i><span class="m"><span class="n">${esc(name)}</span>${note ? `<span class="sub">${esc(note)}</span>` : ''}</span><span class="e"><b class="num">${esc(v)}</b><span class="sub">${esc(share) || '&nbsp;'}</span></span>`;
        if (!r.view) return `<div class="r">${body}</div>`;
        this._actions.set(`r${i}`, navigate(r.view));
        return `<button type="button" class="r press" data-k="r${i}" aria-label="${esc([name, v, share].filter(Boolean).join(', '))}">${body}</button>`;
      }).join('');
      return shell(`<span class="bar${unit === 'cents' ? ' off' : ''}" aria-hidden="true">${bar}</span><span class="rows">${list}</span>`, splitNote(s, span, unit, tz, L));
    }
  }

  // A part's slots in a period: the period's own, but two hours each in a day, as the counter ticks
  // every two.
  const partStarts = ({ starts, period }) => (period === 'hour' ? starts.filter((t, i) => i % 2 === 0) : starts);
  // hourly rows from the period before, where there are any: the first hour asked for
  const hoursFrom = (span, since, tz) => Math.max(span.prev.start, sinceDay(since, tz));

  // a part card's messages: the counter, its price and the house's use by the hour
  function partRequests(c, span, now, tz) {
    const from = hoursFrom(span, c.since.kwh, tz);
    if (from >= Math.min(span.end, now)) return {};
    return {
      cutoff: hourlyRequest(c.consumption, now),
      counter: counterRequest([c.part.statistic], from, span.end),
      hours: statsRequest([c.price, c.consumption], from, span.end, 'hour', ['change', 'mean'])
    };
  }

  // The hours of a period by slot: { t, end, open, ahead, has, kwh, eur, priced, gap }, `has` whether
  // any hour of it has data and `gap` whether one that was used has no price. `until` is where the
  // data ends.
  function usedSlots(rows, price, { starts, end }, from, until, now) {
    const slots = starts.map((t, j) => ({ t, end: starts[j + 1] ?? end, kwh: 0, eur: 0, priced: 0, gap: false }));
    let j = 0;
    for (const r of rows) {
      if (r.start < from || r.start < slots[0].t || r.start >= end || r.start + HOUR > until) continue;
      while (r.start >= slots[j].end) j++;
      const p = price.get(r.start) ?? null, s = slots[j];
      s.kwh += r.change;
      if (p === null) s.gap = s.gap || r.change !== 0;
      else { s.priced += r.change; s.eur += r.change * p; }
    }
    return slots.map(s => ({ ...s, open: s.end > now, ahead: s.t >= now, has: s.end > from && s.t < Math.min(until, now) }));
  }

  // What a part card draws: { slots, before, share }. The slots are the period card's; a price is
  // what the part paid for a kWh. The share of the house is of the hours both counters have.
  function partSlots(res, c, span, now, tz) {
    const from = sinceDay(c.since.kwh, tz), { rows, until } = monthCounterHours((res.counter || {})[c.part.statistic] || [], tz);
    const list = id => (res.hours || {})[id] || [], price = new Map(list(c.price).map(r => [r.start, num(r.mean)]));
    const of = s => usedSlots(rows, price, { ...s, starts: partStarts(s) }, from, until, now).map(({ has, gap, ...x }) => {
      const whole = has && !x.open && x.t >= from && x.end <= until, price = has ? paid([x]) : null;
      return { ...x, kwh: has ? x.kwh : null, eur: has ? x.eur : null, price, peak: null, cut: { kwh: until, eur: until }, whole: { kwh: whole, eur: whole && !gap, price: whole && !gap && price !== null } };
    });
    const house = list(c.consumption).filter(r => num(r.change) !== null);
    const cut = Math.min(span.end, until, dataCutoff(res.cutoff, c.consumption) ?? dataCutoff(res.hours, c.consumption) ?? -Infinity);
    const used = l => sum(l.filter(r => r.start >= Math.max(from, span.start) && r.start + HOUR <= cut), r => r.change), all = used(house);
    return { slots: of(span), before: of(span.prev), share: all > 0 ? Math.min(100, Math.round((used(rows) / all) * 100)) : null };
  }

  // the slot of a span or the one before that the data begins inside: its start and end, or null
  const firstSlot = (span, from) => {
    const all = [...span.prev.starts, ...span.starts, span.end], j = all.findIndex((t, i) => t < from && from < (all[i + 1] ?? -Infinity));
    return j < 0 ? null : [all[j], all[j + 1]];
  };

  // The payback card's messages: the recovered heat and the reheating by the slot (by the hour in
  // the slot the data begins inside), the unit's own electricity and its price by the hour.
  function payRequests(c, span, now, tz) {
    const from = hoursFrom(span, c.since, tz);
    if (from >= Math.min(span.end, now)) return {};
    const first = firstSlot(span, sinceDay(c.since, tz));
    return {
      rows: statsRequest([c.recovered, c.heater], span.prev.start, span.end, span.period, ['change']),
      ...(first ? { head: statsRequest([c.recovered, c.heater], sinceDay(c.since, tz), first[1], 'hour', ['change']) } : {}),
      hours: statsRequest([c.used, c.price], from, span.end, 'hour', ['change', 'mean'])
    };
  }

  // { slots, before, heater }: slots [{ t, end, open, ahead, back, used, eur, whole, priced }], net as
  // the counters are and `priced` when every hour used has a price, and the period's reheating
  function paySlots(res, c, span, now, tz) {
    const from = sinceDay(c.since, tz), list = (k, id) => ((res[k] || {})[id] || []).filter(r => num(r.change) !== null);
    const price = new Map(((res.hours || {})[c.price] || []).map(r => [r.start, num(r.mean)])), hours = list('hours', c.used);
    const until = dataCutoff(res.hours, c.used) ?? -Infinity, back = new Map(list('rows', c.recovered).map(r => [r.start, r.change]));
    const first = firstSlot(span, from), head = id => sum(list('head', id), r => r.change);
    if (first && back.has(first[0])) back.set(first[0], head(c.recovered));
    const of = s => usedSlots(hours, price, s, from, until, now).map(({ has, kwh, eur, gap, t, end, open, ahead }) => {
      const b = has ? back.get(t) ?? null : null, own = has && b !== null;
      return { t, end, open, ahead, back: own ? b : null, used: own ? kwh : null, eur: own ? eur : null, whole: own && !open && t >= from && end <= until, priced: !gap };
    });
    return { slots: of(span), before: of(span.prev), heater: sum(list('rows', c.heater).filter(r => r.start >= Math.max(span.start, from)), r => r.change) + (first && first[0] >= span.start ? head(c.heater) : 0) };
  }

  const RATIO = { whole: s => s.whole, of: list => { const k = sum(list, s => s.used); return k > 0 ? sum(list, s => s.back) / k : null; } };
  const PAY = { back: ['green', 'kWh', 1], used: ['indigo', 'kWh', 2], eur: ['teal', '€', 2] };

  // everything the payback card shows but its colours, as periodView
  function payView(d, c, unit, span, now, tz, lang = 'et') {
    const w = words(lang), [, name, dec] = PAY[unit], { kind, period } = span, first = sinceDay(c.since, tz);
    const stat = (k, v) => ({ k: w.pay[k], v, l: '' });
    const out = { kind, period, title: periodTitle(span, now, tz, lang), unit, unitName: name, head: ['–', w.payRatio], sub: '', msg: '', bars: [], stats: Object.keys(PAY).map(k => stat(k, '–')), heater: 0 };
    if (!d) return { ...out, msg: w.loading };
    if (d.error) return { ...out, msg: w.dataFailed };
    const { slots = [], before = [], heater = 0 } = d.res, own = slots.filter(s => s.back !== null), starts = w.dataFrom(dateOf(first, tz, lang));
    if (!own.length) return { ...out, msg: span.end <= first ? starts : emptyText(span, now, tz, w) };
    const ratio = RATIO.of(own), cmp = periodCompare(slots, before, RATIO, kind), notes = slotNotes(w, period);
    const about = v => fmtN(v, Math.abs(v) < 100 ? 1 : 0, lang);
    out.head = [ratio === null ? '–' : fmtN(ratio, 1, lang), w.payRatio];
    out.sub = cmp ? w.versus(signed(cmp.v, 1, lang), (cmp.same ? w.sameOfPrev : w.ofPrev)[kind]) : span.start < first ? starts : '';
    out.stats = Object.keys(PAY).map(k => { const v = sum(own, s => s[k]); return stat(k, k === 'eur' ? `${fmtN(v, 2, lang)} €` : `${about(v)} kWh`); });
    out.heater = heater;
    out.bars = slots.map(s => ({
      ...slotBar(s, span, s[unit], !s.whole || (unit === 'eur' && !s.priced), first, notes, tz, lang), empty: !(s[unit] > 0),
      text: s[unit] === null ? '–' : fmtN(s[unit], dec, lang)
    }));
    return out;
  }

  // whether the ventilation pays for itself: the heat it brings back for a kWh it takes, and the
  // period's heat, electricity or euros as bars, in a choice of its own
  class PaybackCard extends SlotCard {
    _check(c) {
      for (const k of ['recovered', 'used', 'heater', 'price', 'since']) if (!c[k]) throw new Error(`khe-payback-card: ${k} is required`);
    }
    _requests(now, tz) { return payRequests(this._config, this._span(now), now, tz); }
    _reduce(res, tz) { return paySlots(res, this._config, this._span(), Date.now(), tz); }
    _html(states, pal) {
      const c = this._config, tz = tzOf(this._hass), L = this._lang, w = this._w, now = Date.now();
      this._keepSel();
      const V = this._view = payView(this._data, c, this._unit ?? 'back', this._span(now), now, tz, L), units = Object.keys(PAY);
      this._actions = new Map();
      const svg = at => periodBars(V, () => a3Color(PAY[V.unit][0])[0], pal, at);
      const heat = V.heater > 0 ? `<span class="sub bad">${esc(w.heaterUsed(fmtN(V.heater, 1, L)))}</span>` : '';
      return barsMarkup(V, svg, this._selected(), tz, L, segment('unit-', units, units.map(k => w.pay[k]), V.unit, w.unitSwitch), heat);
    }
    _press(k) {
      if (!k.startsWith('unit-')) return super._press(k);
      this._unit = k.slice(5);
      this._draw();
      return true;
    }
  }

  // a trend card's messages: its statistics' rows from the start of the period before
  const trendRequests = (c, span) => ({ rows: statsRequest(c.series.map(x => x.statistic), span.prev.start, span.end, span.period, ['mean', 'min', 'max']) });

  // a trend's slots: { t, end, open, ahead, list: [{ mean, lo, hi }], whole }, a series without a row
  // in a slot null in it, and the slot whole when it has ended with every series and did not start
  // before the data
  function trendSlots(res, c, { starts, end }, now, tz) {
    const first = sinceDay(c.since, tz), maps = c.series.map(x => new Map((((res || {}).rows || {})[x.statistic] || []).map(r => [r.start, r])));
    return starts.map((t, j) => {
      const e = starts[j + 1] ?? end, open = e > now;
      const list = maps.map(m => { const r = m.get(t), mean = r ? num(r.mean) : null; return mean === null ? null : { mean, lo: num(r.min) ?? mean, hi: num(r.max) ?? mean }; });
      return { t, end: e, open, ahead: t >= now, first, until: Math.min(e, now), list, whole: !open && t >= first && list.every(Boolean) };
    });
  }

  // a series' mean over slots, each weighted by the time it has data for
  function trendMean(slots, i) {
    const own = slots.filter(s => s.list[i]), long = s => Math.max(0, s.until - Math.max(s.t, s.first)), all = sum(own, long);
    return all ? sum(own, s => s.list[i].mean * long(s)) / all : own.length ? sum(own, s => s.list[i].mean) / own.length : null;
  }

  // Everything a trend card shows but its colours: `rows` a series' [{ name, mean, diff, high, low }]
  // and `bars` the slots as they are pointed at.
  function trendView(d, c, span, now, tz, lang = 'et') {
    const w = words(lang), { kind, period } = span, first = sinceDay(c.since, tz), dec = c.decimals ?? 1, text = v => withUnit(fmtN(v, dec, lang), c.unit);
    const none = c.series.map(x => ({ name: x.name || '', mean: '–', diff: '', high: ['–', ''], low: ['–', ''] }));
    const out = { kind, period, title: periodTitle(span, now, tz, lang), onAverage: w.onAverage, sub: '', msg: '', bars: [], slots: [], rows: none };
    if (!d) return { ...out, msg: w.loading };
    if (d.error) return { ...out, msg: w.dataFailed };
    const slots = trendSlots(d.res, c, span, now, tz), before = trendSlots(d.res, c, span.prev, now, tz), starts = w.dataFrom(dateOf(first, tz, lang));
    if (slots.every(s => s.list.every(x => !x))) return { ...out, msg: span.end <= first ? starts : emptyText(span, now, tz, w) };
    const cmp = c.series.map((_, i) => periodCompare(slots, before, { whole: s => s.whole, of: l => trendMean(l, i) }, kind)), some = cmp.find(Boolean);
    const extreme = (i, k, better) => {
      const own = slots.filter(s => s.list[i]);
      if (!own.length) return ['–', ''];
      const s = own.reduce((a, b) => (better(b.list[i][k], a.list[i][k]) ? b : a));
      return [text(s.list[i][k]), slotName(s, period, kind, tz, lang)];
    };
    out.rows = c.series.map((x, i) => {
      const mean = trendMean(slots, i);
      return { name: x.name || '', mean: mean === null ? '–' : text(mean), diff: cmp[i] ? signed(cmp[i].v, dec, lang, c.unit) : '', high: extreme(i, 'hi', (a, b) => a > b), low: extreme(i, 'lo', (a, b) => a < b) };
    });
    const than = some && (some.same ? w.sameOfPrev : w.ofPrev)[kind];
    out.sub = some ? w.versus(c.series.length > 1 ? '' : out.rows[0].diff, than).trim() : span.start < first ? starts : '';
    if (some && c.series.length > 1) out.sub = cap(out.sub);
    const notes = slotNotes(w, period);
    out.slots = slots;
    out.bars = slots.map(s => {
      const v = s.list.find(Boolean), b = slotBar(s, span, v ? v.mean : null, !s.whole, first, notes, tz, lang);
      const between = c.series.length === 1 && v && v.hi > v.lo ? w.fromTo(text(v.lo), text(v.hi)) : '';
      return { ...b, texts: s.list.map(x => (x ? text(x.mean) : '–')), note: [between, b.note].filter(Boolean).join(', ') };
    });
    return out;
  }

  // a trend card's lines over its slots, with the band from the lowest to the highest of a single
  // series; a slot not whole before the data begins is drawn lighter
  function trendLines(view, c, pal, sel) {
    const { slots } = view, n = slots.length, all = slots.flatMap(s => s.list.filter(Boolean)), one = c.series.length === 1;
    const lo = Math.min(...all.map(x => (one ? x.lo : x.mean))), hi = Math.max(...all.map(x => (one ? x.hi : x.mean))), pad = (hi - lo) * 0.08 || 0.5;
    const box = boxOf(n, 1), x = j => j * box.step + box.bw / 2, y = v => 130 - 4 - ((v - lo + pad) / (hi - lo + 2 * pad)) * (130 - 8), at = (j, v) => `${x(j).toFixed(1)} ${y(v).toFixed(1)}`;
    const early = j => slots[j].t < slots[j].first;
    const draw = c.series.map((series, i) => {
      const color = a3Color(series.color)[0], runs = [];
      slots.forEach((s, j) => {
        if (!s.list[i]) return;
        const run = runs[runs.length - 1];
        if (run && run[run.length - 1] === j - 1) run.push(j); else runs.push([j]);
      });
      return runs.map(run => {
        // a run of one slot is a dash as wide as its bar would be
        if (run.length === 1) return `<path d="M${(x(run[0]) - Math.max(1, box.bw / 2)).toFixed(1)} ${y(slots[run[0]].list[i].mean).toFixed(1)}h${Math.max(2, box.bw).toFixed(1)}" stroke="${color}" stroke-opacity="${early(run[0]) ? 0.4 : 1}" stroke-width="2.5" fill="none" vector-effect="non-scaling-stroke"/>`;
        const k = run.findIndex(j => !early(j)), cut = k < 0 ? run.length - 1 : k;
        return [[run.slice(0, cut + 1), 0.4], [run.slice(cut), 1]].filter(([l]) => l.length > 1).map(([l, op]) => {
          const pt = key => j => at(j, slots[j].list[i][key]);
          const band = one ? `<path d="M${l.map(pt('hi')).join('L')}L${[...l].reverse().map(pt('lo')).join('L')}Z" fill="${color}" fill-opacity="${op * 0.18}"/>` : '';
          return `${band}<path d="M${l.map(pt('mean')).join('L')}" stroke="${color}" stroke-opacity="${op}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/>`;
        }).join('');
      }).join('');
    });
    return box.svg(pal, 'aria-hidden="true"', draw.join(''), sel);
  }

  // a trend card's markup: one series' headline and its highest and lowest, or a column of each and
  // a row of its ends
  function trendMarkup(view, c, pal, sel, tz, lang = 'et') {
    const w = words(lang), { bars, rows } = view, at = sel === null || !bars[sel] ? null : sel, b = at === null ? null : bars[at], go = goMarkup(b, w);
    const p = trendPoint(view, at), one = rows.length === 1, dot = i => swatch(a3Color(c.series[i].color)[0]);
    const head = one ? `<div class="avg"><span class="n num">${esc(p.texts[0])}</span><span class="u">${esc(p.u)}</span>${go}</div><span class="sub cmp">${esc(p.sub) || '&nbsp;'}</span>`
      : `<div class="cols">${rows.map((r, i) => `<span class="s${i}"><span class="k">${dot(i)}${esc(r.name)}</span><span class="n num">${esc(p.texts[i])}</span><span class="sub d">${esc(p.diffs[i]) || '&nbsp;'}</span></span>`).join('')}</div><div class="avg"><span class="sub cmp">${esc(p.sub) || '&nbsp;'}</span>${go}</div>`;
    const text = b ? `${b.name}: ${[...rows.map((r, i) => `${r.name} ${b.texts[i]}`.trim()), b.note].filter(Boolean).join(', ')}` : rows.map(r => `${r.name} ${r.mean}`.trim()).join(', ');
    const foot = one ? `<span class="stats two">${statMarkup(w.highest, ...rows[0].high)}${statMarkup(w.lowest, ...rows[0].low)}</span>`
      : `<span class="ends"><span></span><span class="k">${esc(w.highest)}</span><span class="k">${esc(w.lowest)}</span>${rows.map((r, i) => `<span class="k">${dot(i)}${esc(r.name)}</span>${[r.high, r.low].map(([v, l]) => `<span><b class="num">${esc(v)}</b> <span class="sub">${esc(l)}</span></span>`).join('')}`).join('')}</span>`;
    return `<div class="glass box">${head}${chartMarkup(view, () => trendLines(view, c, pal, at), at, w.trendChart(c.title, view.title), text, tz, lang)}<span class="hr"></span>${foot}</div>`;
  }

  // the headline's texts while slot j is shown, the period's own when it is null
  function trendPoint(view, j) {
    const b = j === null ? null : view.bars[j];
    if (!b) return { texts: view.rows.map(r => r.mean), diffs: view.rows.map(r => r.diff), u: view.onAverage, sub: view.sub };
    return { texts: b.texts, diffs: b.texts.map(() => ''), u: b.name, sub: view.rows.length > 1 ? [b.name, b.note].filter(Boolean).join(', ') : b.note };
  }

  const TREND_CSS = `${PERIOD_CSS}
  .cols{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}
  .cols > span{display:flex;flex-direction:column;gap:1px;min-width:0}
  .k{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--sub);min-width:0}
  .k i{flex:none}
  .cols .n{font-size:24px;line-height:1.2;font-weight:700;letter-spacing:-0.02em}
  .cols + .avg{margin-top:-4px;min-height:18px}
  .cols + .avg .go{margin-block:-13px}
  .avg .cmp{margin-top:0;overflow:hidden;text-overflow:ellipsis}
  .stats.two{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ends{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:baseline}
  .ends b{font-size:15px;font-weight:700}
  .ends .sub{display:block;white-space:nowrap}
  @media (max-width:360px){.ends .sub{font-size:12px}}
  `;

  // one to three measured things as lines over the period, with their means and extremes
  class TrendCard extends SlotCard {
    static css = TREND_CSS;
    _check(c) {
      if (!c.since || !(c.series || []).length) throw new Error('khe-trend-card: series and since are required');
    }
    _requests(now) { return trendRequests(this._config, this._span(now)); }
    _html(states, pal) {
      const c = this._config, tz = tzOf(this._hass), now = Date.now();
      this._keepSel();
      this._actions = new Map();
      this._view = trendView(this._data, c, this._span(now), now, tz, this._lang);
      return trendMarkup(this._view, c, pal, this._selected(), tz, this._lang);
    }
    _point(j) {
      const p = trendPoint(this._view, j), one = p.texts.length === 1;
      const own = one ? [['.avg .n', p.texts[0]], ['.avg .u', p.u]] : p.texts.flatMap((t, i) => [[`.s${i} .n`, t], [`.s${i} .d`, p.diffs[i] || ' ']]);
      return [...own, ['.cmp', p.sub || ' ']];
    }
  }

  return {
    exports: { statsRequest, periodAxis, trendPoint, MEASURES, slotName, ExploreCard, PeriodCard, SplitCard, SpanCard, TrendCard, PaybackCard, spanView, spanMarkup, partRequests, partSlots, payRequests, paySlots, payView, trendRequests, trendSlots, trendView, trendMarkup, periodRequests, periodSlots, periodHeadline, periodCompare, periodView, periodStats, periodMarkup, periodPoint, splitRequests, splitRows, splitShown, splitNote },
    elements: [
      ['khe-period-card', PeriodCard, 'KHE period', 'A day, week, month or year in euros, kWh or cents (A3).'],
      ['khe-split-card', SplitCard, 'KHE split', "Who used the period's energy (A3)."],
      ['khe-span-card', SpanCard, 'KHE span', 'The period a page shows: its kind and its arrows (A3).'],
      ['khe-trend-card', TrendCard, 'KHE trend', 'One to three readings over the period (A3).'],
      ['khe-payback-card', PaybackCard, 'KHE payback', 'What the heat recovery gives for its electricity (A3).']
    ]
  };
}
