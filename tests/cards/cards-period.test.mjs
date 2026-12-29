import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TZ, NOW, cards, iso } from './cards-harness.mjs';

const { exploreStore, explore, periodSpan, periodShift, periodLimits, periodKind, periodTitle, ExploreCard, dayStart } = cards;
const at = (y, m, d) => dayStart(y, m, d, TZ);
const on = (kind, day = null, unit = 'eur') => ({ kind, day, unit, touched: true });
const span = (kind, day, now = NOW) => periodSpan(on(kind, day), now, TZ);
const SINCE = { kwh: '2026-08-12', price: '2026-07-13', parts: '2026-09-13' };

test('a day has the hours of its zone: 25 when the clocks go back, 23 when they go forward', () => {
  const back = span('day', at(2026, 10, 25)), on24 = span('day', at(2026, 10, 24)), fwd = span('day', at(2026, 3, 29));
  assert.deepEqual([back.starts.length, on24.starts.length, fwd.starts.length], [25, 24, 23]);
  assert.equal(back.period, 'hour');
  assert.equal(back.starts[24] + 3600e3, back.end);
  assert.equal(iso(back.start), '2026-10-24T21:00:00.000Z');
  assert.equal(iso(back.end), '2026-10-25T22:00:00.000Z');
  assert.equal(back.prev.start, at(2026, 10, 24));
});

test('a week is Monday to Sunday, across a month and a year', () => {
  const w = span('week', at(2026, 10, 25));
  assert.deepEqual([w.start, w.end, w.starts.length, w.period], [at(2026, 10, 19), at(2026, 10, 26), 7, 'day']);
  assert.equal(w.starts[6], at(2026, 10, 25));
  assert.equal(span('week', at(2026, 11, 2)).start, at(2026, 11, 2));
  assert.equal(span('week', at(2026, 11, 1)).start, at(2026, 10, 26));
  const y = span('week', at(2027, 1, 1), Date.parse('2027-01-20T10:00:00Z'));
  assert.deepEqual([y.start, y.end], [at(2026, 12, 28), at(2027, 1, 4)]);
  assert.deepEqual([y.prev.start, y.prev.end], [at(2026, 12, 21), at(2026, 12, 28)]);
});

test('months and years have their own days and months', () => {
  assert.equal(span('month', at(2026, 2, 10)).starts.length, 28);
  const oct = span('month', at(2026, 10, 31));
  assert.deepEqual([oct.starts.length, oct.start, oct.end, oct.prev.start], [31, at(2026, 10, 1), at(2026, 11, 1), at(2026, 9, 1)]);
  const y = span('year', at(2026, 6, 1));
  assert.deepEqual([y.starts.length, y.period, y.starts[11], y.prev.end], [12, 'month', at(2026, 12, 1), at(2026, 1, 1)]);
});

test('a shift clamps the day of the month', () => {
  assert.equal(periodShift(on('month', at(2026, 10, 31)), -1, NOW, TZ).day, at(2026, 9, 30));
  assert.equal(periodShift(on('month', at(2026, 3, 31)), -1, NOW, TZ).day, at(2026, 2, 28));
  assert.equal(periodShift(on('year', at(2024, 2, 29)), 1, NOW, TZ).day, at(2025, 2, 28));
  assert.equal(periodShift(on('day', at(2026, 10, 26)), -1, NOW, TZ).day, at(2026, 10, 25));
  assert.equal(periodShift(on('week', at(2026, 10, 25)), -1, NOW, TZ).day, at(2026, 10, 18));
});

test('a shift into the period that holds now follows the clock again', () => {
  const back = periodShift(on('day'), -1, NOW, TZ);
  assert.deepEqual([back.day, back.touched], [at(2026, 11, 11), true]);
  assert.equal(periodShift({ ...on('day'), ...back }, 1, NOW, TZ).day, null);
  assert.equal(periodShift(on('month', at(2026, 10, 12)), 1, NOW, TZ).day, null);
});

test('another kind keeps the day, within the limits', () => {
  const lim = periodLimits(SINCE, 'eur', NOW, TZ);
  assert.deepEqual(periodKind(on('month', at(2026, 10, 15)), 'week', lim), { kind: 'week', day: at(2026, 10, 15), touched: true });
  assert.equal(periodKind(on('year', at(2026, 1, 1)), 'day', lim).day, at(2026, 8, 12));
  assert.equal(periodKind(on('year', at(2026, 12, 31)), 'day', lim).day, NOW);
  assert.equal(periodKind(on('month'), 'day', lim).day, null);
});

test('the limits are the first day of the unit and now', () => {
  assert.deepEqual(periodLimits(SINCE, 'kwh', NOW, TZ), { first: at(2026, 8, 12), last: NOW });
  assert.equal(periodLimits(SINCE, 'eur', NOW, TZ).first, at(2026, 8, 12));
  assert.equal(periodLimits(SINCE, 'cents', NOW, TZ).first, at(2026, 7, 13));
});

test('untouched, the page is on this month, and on its first two days on the month before', () => {
  const s = exploreStore().get();
  assert.deepEqual([s.unit, s.touched], ['eur', false]);
  const start = t => periodSpan(s, t, TZ).start;
  assert.equal(start(NOW), at(2026, 11, 1));
  assert.equal(start(at(2026, 11, 1)), at(2026, 10, 1));
  assert.equal(start(at(2026, 11, 3) - 1), at(2026, 10, 1));
  assert.equal(start(at(2026, 11, 3)), at(2026, 11, 1));
  assert.equal(start(at(2027, 1, 1)), at(2026, 12, 1));
  // the arrow goes on from the month that is drawn
  assert.equal(periodShift(s, -1, at(2026, 11, 2), TZ).day, at(2026, 9, 1));
  assert.equal(periodShift(s, 1, at(2026, 11, 2), TZ).day, null);
});

test('a unit does not pick a period; a period does', () => {
  const s = exploreStore();
  s.set({ unit: 'kwh' });
  assert.equal(s.get().touched, false);
  s.show({ kind: 'day', back: 1 }, NOW, TZ);
  assert.deepEqual(s.get(), { kind: 'day', day: at(2026, 11, 11), unit: 'kwh', touched: true });
  s.show({ kind: 'month', day: at(2026, 11, 1) }, NOW, TZ);
  assert.equal(s.get().day, null);
  assert.equal(s.pending(), true);
  s.scrolled();
  assert.equal(s.pending(), false);
});

test('the current period follows the clock over midnight, a picked one does not', () => {
  const before = at(2026, 11, 13) - 1, after = at(2026, 11, 13);
  assert.equal(span('day', null, before).start, at(2026, 11, 12));
  assert.equal(span('day', null, after).start, at(2026, 11, 13));
  assert.equal(span('day', at(2026, 11, 12), after).start, at(2026, 11, 12));
  assert.deepEqual([span('day', null, before).current, span('day', at(2026, 11, 12), after).current], [true, false]);
});

test('a period is named as it is read', () => {
  const name = (kind, day, lang, now = NOW) => periodTitle(span(kind, day, now), now, TZ, lang);
  assert.equal(name('day', at(2026, 11, 3)), '3. november');
  assert.equal(name('week', at(2026, 10, 28)), '26.10 – 1.11');
  assert.equal(name('month', at(2026, 10, 25)), 'oktoober 2026');
  assert.equal(name('year', at(2026, 10, 25)), '2026');
  assert.equal(name('day', at(2025, 11, 3)), '3. november 2025');
  assert.equal(name('month', at(2026, 10, 25), 'en'), 'October 2026');
});

// a card on the store, whose loads the test answers itself
class Probe extends ExploreCard {
  draws = 0;
  _requests() { return { rows: { key: this._dataKey() } }; }
  _fetch(name, msg) { return new Promise((ok, fail) => asked.push({ key: msg.key, ok, fail })); }
  _html() { this.draws++; return this._data ? (this._data.error ? 'error' : String(this._data.res.rows)) : 'loading'; }
  text() { return this.shadowRoot.lastChild.innerHTML; }
}
let asked = [], n = 0;
const settle = () => new Promise(r => setImmediate(r));
const probe = conf => {
  asked = [];
  explore.set({ kind: 'month', day: null, unit: 'eur', touched: true });
  const c = new Probe();
  c.setConfig(conf ?? { probe: ++n });
  c.hass = { states: {}, themes: {}, config: { time_zone: TZ } };
  return c;
};
const connect = c => { c.isConnected = true; c.connectedCallback(); };
const leave = c => { c.isConnected = false; c.disconnectedCallback?.(); };
const pick = day => explore.set({ kind: 'day', day, touched: true });

test('a period switched during a load drops the late answer', async () => {
  const c = probe();
  connect(c);
  pick(at(2026, 10, 1));
  assert.equal(asked.length, 2);
  asked[0].ok('month');
  await settle();
  assert.equal(c.text(), 'loading');
  asked[1].ok('day');
  await settle();
  assert.equal(c.text(), 'day');
  leave(c);
});

test('a period switched while the card is out of the DOM never draws the old one', async () => {
  const c = probe();
  connect(c);
  leave(c);
  pick(at(2026, 10, 1));
  asked[0].ok('month');
  await settle();
  assert.notEqual(c.text(), 'month');
  connect(c);
  assert.equal(c.text(), 'loading');
  asked[1].ok('day');
  await settle();
  assert.equal(c.text(), 'day');
  leave(c);
});

test('a period switched away and back loads again when the first answer was dropped', async () => {
  const c = probe();
  connect(c);
  leave(c);
  pick(at(2026, 10, 1));
  asked[0].ok('month');
  await settle();
  explore.set({ kind: 'month', day: null });
  connect(c);
  assert.equal(asked.length, 2);
  asked[1].ok('again');
  await settle();
  assert.equal(c.text(), 'again');
  leave(c);
});

test('a kept load is drawn only on the period it is of', async () => {
  const conf = { probe: 'kept' }, c = probe(conf);
  connect(c);
  asked[0].ok('month');
  await settle();
  leave(c);
  const same = probe(conf);
  connect(same);
  assert.equal(same.text(), 'month');
  assert.equal(asked.length, 0);
  leave(same);
  const other = probe(conf);
  pick(at(2026, 10, 1));
  connect(other);
  assert.equal(other.text(), 'loading');
  assert.equal(asked.length, 1);
  leave(other);
});

test('a failed load says so, and another period does not wait for its retry', async () => {
  const c = probe();
  connect(c);
  asked[0].fail(new Error('no'));
  await settle();
  assert.equal(c.text(), 'error');
  pick(at(2026, 10, 1));
  assert.equal(asked.length, 2);
  assert.equal(c.text(), 'loading');
  leave(c);
});

test('a failed load tries again by itself, and an answer that cannot be reduced is a failed one', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: NOW });
  const c = probe();
  connect(c);
  asked[0].fail(new Error('no'));
  await settle();
  assert.equal(c.text(), 'error');
  c._reduce = () => { throw new Error('shape'); };
  t.mock.timers.tick(61e3);
  assert.equal(asked.length, 2);
  asked[1].ok('odd');
  await settle();
  assert.equal(c.text(), 'error');
  delete c._reduce;
  t.mock.timers.tick(61e3);
  asked[2].ok('month');
  await settle();
  assert.equal(c.text(), 'month');
  leave(c);
});

test('a card is subscribed once while connected and not at all after', () => {
  const c = probe(), before = explore.size();
  connect(c);
  connect(c);
  assert.equal(explore.size(), before + 1);
  leave(c);
  assert.equal(explore.size(), before);
  connect(c);
  assert.equal(explore.size(), before + 1);
  const d = c.draws;
  explore.set({ unit: 'kwh' });
  assert.equal(c.draws, d + 1);
  leave(c);
});

// the period card and the split, on a small recorder of made-up hours: 1 kWh an hour at 0.10 €/kWh,
// 2 kWh at 0.30 from 18 to 20
const H = 3600e3;
const { PeriodCard, SplitCard, periodRequests, periodSlots, periodHeadline, MEASURES, periodCompare, periodView, periodStats, periodMarkup, splitRequests, splitRows, splitShown, splitNote } = cards;
const CONF = { consumption: 's:kwh', cost: 's:eur', price: 's:price', bands: [0.15, 0.25], since: SINCE, energy_path: '/energy' };
const SPLIT = {
  ...CONF, parts: [
    { name: 'Boiler', statistic: 'boiler', kind: 'month_counter', icon: 'flame', color: 'orange', view: '/a' },
    { name: 'Ventilatsioon', statistic: 'vent', icon: 'vent', color: 'blue', view: '/b' },
    { name: 'Järelküte', statistic: 'heater', icon: 'thermometer', color: 'red', view: '/c', hide_zero: true }
  ]
};
const local = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });
const hourOf = t => Number(local.format(t));
const dear = t => [18, 19].includes(hourOf(t));
const HOURS = {
  's:kwh': t => (dear(t) ? 2 : 1), 's:price': t => (dear(t) ? 0.3 : 0.1), 's:eur': t => (dear(t) ? 0.6 : 0.1),
  boiler: t => ([0, 1].includes(new Date(t).getUTCHours()) ? 1 : 0), vent: () => 0.1, heater: () => 0
};
// what a month counter shows in the hour from t: the use since the month began, as it was at the last
// two-hour tick, the month's last tick being the one at its end
const monthOf = t => { const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t).split('-').map(Number); return at(y, m, 1); };
const counter = (use, t, odd = 0) => {
  const tick = Math.floor((t - odd * H) / (2 * H)) * 2 * H + odd * H;
  let v = 0;
  for (let h = monthOf(tick - 1); h < tick; h += H) v += use(h);
  return Math.round(v);
};
// a statistic's rows from its first day to the end of its data, summed by the message's period
function recorder({ now, kwh = now, eur = now, hours = HOURS, skip = () => false, states = {} } = {}) {
  const first = id => at(...({ 's:price': [2026, 7, 13], 's:kwh': [2026, 8, 12], 's:eur': [2026, 8, 12] }[id] ?? [2026, 9, 13]));
  const last = id => ({ 's:kwh': kwh, 's:eur': eur, 's:price': Math.ceil(now / 864e5) * 864e5 + 864e5 }[id] ?? now);
  const edge = (t, period) => {
    if (period === 'hour') return t;
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t).split('-').map(Number);
    return period === 'day' ? at(y, m, d) : at(y, m, 1);
  };
  return msg => Object.fromEntries(msg.statistic_ids.map(id => {
    const out = new Map(), end = msg.end_time ? Date.parse(msg.end_time) : Infinity;
    for (let t = first(id); t + H <= last(id); t += H) {
      const s = edge(t, msg.period);
      if (s < Date.parse(msg.start_time) || s >= end || skip(id, t)) continue;
      if (msg.types.includes('state')) { out.set(t, { start: t, state: (states[id] ?? (x => counter(hours[id], x)))(t) }); continue; }
      const v = (hours[id] ?? (() => 0))(t), r = out.get(s) || { start: s, change: 0, sum: 0, n: 0, max: -Infinity };
      out.set(s, { ...r, change: r.change + v, sum: r.sum + v, n: r.n + 1, max: Math.max(r.max, v) });
    }
    return [id, msg.types.includes('state') ? [...out.values()] : [...out.values()].map(r => ({ start: r.start, change: r.change, mean: r.sum / r.n, max: r.max }))];
  }).filter(([, rows]) => rows.length));
}
const load = (reqs, rec) => ({ res: Object.fromEntries(Object.entries(reqs).map(([k, msg]) => [k, rec(msg)])) });
const period = (state, now, rec = {}) => {
  const s = periodSpan(state, now, TZ), d = load(periodRequests(CONF, s, now, TZ), recorder({ now, ...rec }));
  return { s, d, slots: periodSlots(d.res, CONF, s, now, TZ), before: periodSlots(d.res, CONF, s.prev, now, TZ), view: periodView(d, CONF, state, now, TZ) };
};
// the hours from a to b in the test's own sum
const total = (id, a, b) => { let v = 0; for (let t = a; t < b; t += H) v += HOURS[id](t); return v; };
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why ?? ''} ${a} is not ${b}`);

test('period: the request spans the period before and one slot past the end', () => {
  const r = periodRequests(CONF, span('month', at(2026, 10, 5)), NOW, TZ);
  assert.deepEqual([r.rows.start_time, r.rows.end_time, r.rows.period], [iso(at(2026, 9, 1)), iso(at(2026, 11, 2)), 'day']);
  assert.deepEqual(r.rows.statistic_ids, ['s:kwh', 's:eur', 's:price']);
  const day = periodRequests(CONF, span('day', at(2026, 10, 25)), NOW, TZ).rows;
  assert.deepEqual([day.start_time, day.end_time, day.period], [iso(at(2026, 10, 24)), iso(at(2026, 10, 26) + H), 'hour']);
  const year = periodRequests(CONF, span('year', null), NOW, TZ).rows;
  assert.deepEqual([year.start_time, year.end_time], [iso(at(2025, 1, 1)), iso(at(2027, 2, 1))]);
  // the cutoff's message is the month card's own, so one hour's answer serves both
  assert.deepEqual(r.cutoff, cards.hourlyRequest('s:kwh', NOW));
});

test('period: every kind in every unit is the sum of its hours', () => {
  for (const [kind, day, from, to] of [
    ['day', at(2026, 10, 25), at(2026, 10, 25), at(2026, 10, 26)], ['week', at(2026, 10, 20), at(2026, 10, 19), at(2026, 10, 26)],
    ['month', at(2026, 10, 5), at(2026, 10, 1), at(2026, 11, 1)], ['year', null, at(2026, 8, 12), NOW]
  ]) {
    const { slots } = period(on(kind, day), NOW);
    const kwh = total('s:kwh', from, to), eur = total('s:eur', from, to);
    near(periodHeadline(slots, 'kwh').v, kwh, kind);
    near(periodHeadline(slots, 'eur').v, eur, kind);
    const cents = periodHeadline(slots, 'cents');
    assert.equal(cents.measure, 'paid');
    near(cents.v, eur / kwh, kind);
  }
});

test('period: the headline says what it is, in its unit', () => {
  const head = (unit, kind, day) => period(on(kind, day, unit), NOW).view.head;
  assert.deepEqual(head('kwh', 'day', at(2026, 10, 25)), ['27,0', 'kWh']);
  assert.deepEqual(head('eur', 'day', at(2026, 10, 25)), ['3,50', '€']);
  assert.deepEqual(head('cents', 'day', at(2026, 10, 25)), ['13,0', 'senti/kWh, keskmiselt makstud']);
  // August's first days have a price but no consumption
  const price = period(on('day', at(2026, 8, 5), 'cents'), NOW).view;
  assert.deepEqual(price.head, ['11,7', 'senti/kWh, keskmine hind']);
});

test('period: an hour or a day of a delayed counter is late, the open one is open', () => {
  const now = NOW, cut = NOW - 5 * H;
  const { slots, view } = period(on('day', null, 'kwh'), now, { kwh: cut, eur: cut });
  const i = slots.findIndex(s => s.t === cut);
  assert.deepEqual([slots[i - 1].whole.kwh, slots[i].kwh], [true, null]);
  assert.equal(view.bars[i].v, null);
  const month = period(on('month', null, 'kwh'), now, { kwh: at(2026, 11, 11) + 5 * H, eur: cut });
  const b = month.view.bars;
  assert.deepEqual([b[9].dim, b[10].dim, b[10].note, b[11].v], [false, true, 'andmed hilinevad', null]);
  const open = period(on('month', null, 'kwh'), now).view.bars;
  assert.deepEqual([open[11].dim, open[11].note, open[12].v], [true, 'päev pole läbi', null]);
  // late and open slots are in the total and out of the numbers
  assert.equal(month.view.stats[1].l, '1.11');
  near(periodHeadline(month.slots, 'kwh').v, total('s:kwh', at(2026, 11, 1), at(2026, 11, 11) + 5 * H));
});

test('period: a missing hour of cost is no hour of the paid average', () => {
  const gone = at(2026, 10, 20) + 18 * H, { slots } = period(on('day', at(2026, 10, 20)), NOW, { skip: (id, t) => id === 's:eur' && t === gone });
  assert.equal(slots[18].eur, null);
  near(periodHeadline(slots, 'eur').v, 22 * 0.1 + 0.6);
  near(periodHeadline(slots, 'kwh').v, 26);
  near(periodHeadline(slots, 'cents').v, (22 * 0.1 + 0.6) / 24);
});

test('period: unequal cutoffs give the paid average to the earlier one', () => {
  const now = at(2026, 11, 12) + 12 * H, { slots } = period(on('day'), now, { kwh: now, eur: at(2026, 11, 12) + 5 * H });
  near(periodHeadline(slots, 'kwh').v, 12);
  near(periodHeadline(slots, 'cents').v, 0.1);
  const month = period(on('month'), now, { kwh: now, eur: at(2026, 11, 11) + 12 * H });
  near(periodHeadline(month.slots, 'cents').v, total('s:eur', at(2026, 11, 1), at(2026, 11, 11)) / total('s:kwh', at(2026, 11, 1), at(2026, 11, 11)));
});

test('period: with no hour in two days the newest slot is late, a finished period is not', () => {
  const now = NOW, stop = at(2026, 11, 9) + 12 * H;
  const cur = period(on('month', null, 'kwh'), now, { kwh: stop, eur: stop }).view.bars;
  assert.deepEqual([cur[7].dim, cur[8].dim], [false, true]);
  const past = period(on('month', at(2026, 10, 5), 'kwh'), now, { kwh: stop, eur: stop }).view.bars;
  assert.ok(past.every(b => !b.dim));
});

test('period: two whole periods are compared whole, an unfinished one to the same slots', () => {
  const oct = period(on('month', at(2026, 10, 5), 'kwh'), NOW);
  const diff = total('s:kwh', at(2026, 10, 1), at(2026, 11, 1)) - total('s:kwh', at(2026, 9, 1), at(2026, 10, 1));
  assert.equal(periodCompare(oct.slots, oct.before, MEASURES.kwh, 'month').same, false);
  near(periodCompare(oct.slots, oct.before, MEASURES.kwh, 'month').v, diff);
  assert.equal(oct.view.sub, `+${diff.toFixed(1).replace('.', ',')} kWh võrreldes eelmise kuuga`);
  const nov = period(on('month', null, 'kwh'), NOW), cmp = periodCompare(nov.slots, nov.before, MEASURES.kwh, 'month');
  assert.equal(cmp.same, true);
  near(cmp.v, 0);
  assert.equal(nov.view.sub, '0,0 kWh võrreldes eelmise kuu sama ajaga');
  // the same days of the month before, and no comparison when the first is not whole in both
  const gap = period(on('month', null, 'kwh'), NOW, { skip: (id, t) => id === 's:kwh' && t >= at(2026, 10, 1) && t < at(2026, 10, 2) });
  assert.equal(periodCompare(gap.slots, gap.before, MEASURES.kwh, 'month'), null);
  assert.equal(gap.view.sub, '');
});

test('period: a day missing inside the window is left out of both sides', () => {
  const gone = (id, t) => id === 's:kwh' && t >= at(2026, 10, 5) && t < at(2026, 10, 6);
  const nov = period(on('month', null, 'kwh'), NOW, { skip: gone, hours: { ...HOURS, 's:kwh': t => HOURS['s:kwh'](t) + (t >= at(2026, 11, 1) ? 1 : 0) } });
  const cmp = periodCompare(nov.slots, nov.before, MEASURES.kwh, 'month');
  assert.equal(cmp.same, true);
  near(cmp.v, 10 * 24);
  assert.equal(nov.view.sub, '+240,0 kWh võrreldes eelmise kuu sama ajaga');
});

test('period: today before its first hour has ended has the price of the hour, not of those ahead', () => {
  const now = at(2026, 11, 12) + H / 2, { slots, view } = period(on('day', null, 'cents'), now, { hours: { ...HOURS, 's:price': t => (t < at(2026, 11, 12) + H ? 0.2 : 0.9) } });
  assert.ok(slots.some(s => s.ahead && s.price === 0.9), 'the hours ahead are drawn');
  near(periodHeadline(slots, 'cents').v, 0.2);
  assert.deepEqual(view.head, ['20,0', 'senti/kWh, keskmine hind']);
});

test('period: without the cost alone, kWh stays and senti is the price', () => {
  const no = { skip: id => id === 's:eur' }, see = unit => period(on('month', at(2026, 10, 1), unit), NOW, no).view;
  assert.equal(see('eur').msg, 'Selle aja kohta andmeid pole');
  assert.deepEqual([see('kwh').msg, see('cents').msg, see('cents').head[1]], ['', '', 'senti/kWh, keskmine hind']);
});

test('period: the paid average says where its own data begins, the price\'s where the price does', () => {
  assert.equal(period(on('month', at(2026, 8, 20), 'cents'), NOW).view.sub, 'Tarbimise andmed algavad 12.8');
  assert.equal(period(on('year', null, 'cents'), NOW).view.sub, 'Tarbimise andmed algavad 12.8');
});

test('period: from before the data a unit or a step on goes to its first day', () => {
  const march = on('day', at(2026, 3, 10), 'cents'), first = at(2026, 8, 12);
  assert.equal(cards.periodFrom(march, first, NOW, TZ).day, first);
  assert.equal(cards.periodNext(march, first, NOW, TZ).day, first);
  const later = on('month', at(2026, 8, 3), 'cents');
  assert.equal(cards.periodFrom(later, first, NOW, TZ), later);
  assert.equal(cards.periodNext(later, first, NOW, TZ).day, at(2026, 9, 3));
});

test('period: a period that began today has no data yet, whatever its kind', () => {
  const now = at(2026, 12, 1) + 4 * H, stop = at(2026, 11, 30) + 20 * H, rec = { kwh: stop, eur: stop };
  for (const kind of ['day', 'month']) assert.equal(period(on(kind, null, 'kwh'), now, rec).view.msg, 'Tänased andmed pole veel kohal', kind);
  assert.equal(period(on('month', null, 'kwh'), now + 24 * H, rec).view.msg, 'Selle aja kohta andmeid pole');
});

test('period: the hour that comes twice is named by its start', () => {
  const bars = period(on('day', at(2026, 10, 25), 'kwh'), NOW).view.bars;
  assert.deepEqual([bars[3].name, bars[4].name, bars[24].name], ['kell 03–04', 'kell 03–04', 'kell 23–00']);
});

test('period: what starts before the data is never compared, and senti only like with like', () => {
  // September against a partial August, and August against a July without consumption
  const sep = period(on('month', at(2026, 9, 5), 'kwh'), NOW);
  assert.equal(periodCompare(sep.slots, sep.before, MEASURES.kwh, 'month'), null);
  const cents = period(on('month', at(2026, 9, 5), 'cents'), NOW);
  assert.equal(periodHeadline(cents.slots, 'cents').measure, 'paid');
  assert.equal(periodCompare(cents.slots, cents.before, MEASURES.paid, 'month'), null);
  // two weeks before the consumption are compared by the price's mean
  const w = period(on('week', at(2026, 8, 5), 'cents'), NOW);
  assert.equal(periodHeadline(w.slots, 'cents').measure, 'price');
  near(periodCompare(w.slots, w.before, MEASURES.price, 'week').v, 0);
  assert.match(w.view.sub, /senti\/kWh võrreldes eelmise nädalaga$/);
});

test('period: a year takes the months it has, the first of them partial', () => {
  const { view, slots } = period(on('year', null, 'kwh'), NOW);
  assert.equal(view.bars.length, 12);
  assert.deepEqual(view.bars.map(b => b.v !== null), [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0].map(Boolean));
  assert.equal(view.bars[7].note, 'osaline kuu');
  assert.deepEqual(slots.map(s => s.whole.kwh), [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0].map(Boolean));
  assert.equal(view.stats[0].l, 'oktoober');
  assert.equal(view.sub, 'Andmed algavad 12.8');
  assert.equal(view.bars[9].open, 'Ava oktoober');
});

test('period: empty today, a statistic without rows, a failed load and before the data', () => {
  const now = at(2026, 11, 12) + 2 * H, stop = at(2026, 11, 11);
  const msg = (state, n, rec) => period(state, n, rec).view.msg;
  assert.equal(msg(on('day', null, 'kwh'), now, { kwh: stop, eur: stop }), 'Tänased andmed pole veel kohal');
  assert.equal(msg(on('day', at(2026, 11, 10), 'kwh'), NOW, { skip: id => id === 's:kwh' }), 'Selle aja kohta andmeid pole');
  assert.equal(msg(on('day', at(2026, 8, 5), 'kwh'), NOW), 'Andmed algavad 12.8');
  assert.equal(periodView(null, CONF, on('day'), NOW, TZ).msg, 'Laen…');
  assert.equal(periodView({ error: true }, CONF, on('day'), NOW, TZ).msg, 'Andmeid ei saanud lugeda');
  // no numbers and no bars in any of them, and three named stats
  const v = period(on('day', null, 'kwh'), now, { kwh: stop, eur: stop }).view;
  assert.deepEqual([v.head, v.bars, v.stats.map(s => s.v)], [['–', 'kWh'], [], ['–', '–', '–']]);
  // a price has tomorrow's hours and today's, so senti are never empty today
  assert.equal(period(on('day', null, 'cents'), now, { kwh: stop, eur: stop }).view.msg, '');
});

test('period: the hours still to come are empty but for their price', () => {
  const { view, slots } = period(on('day', null, 'cents'), NOW);
  const i = slots.findIndex(s => s.t > NOW);
  assert.ok(i > 0 && view.bars.slice(i).every(b => b.v !== null && b.dim && b.note === ''));
  assert.equal(period(on('day', null, 'eur'), NOW).view.bars[i].v, null);
  assert.equal(view.stats[1].l, 'kell 00–01', 'the hours to come are out of the numbers');
});

test('period: the numbers under the bars, by unit and kind', () => {
  const names = (unit, kind, day) => period(on(kind, day, unit), NOW).view.stats.map(s => s.k);
  assert.deepEqual(names('eur', 'month', at(2026, 10, 1)), ['Suurim', 'Väikseim', 'Keskmine']);
  assert.deepEqual(names('cents', 'month', at(2026, 10, 1)), ['Odavaim päev', 'Kalleim päev', 'Kalleim tund']);
  assert.deepEqual(names('cents', 'year', null), ['Odavaim kuu', 'Kalleim kuu', 'Kalleim tund']);
  assert.deepEqual(names('cents', 'day', at(2026, 10, 1)), ['Odavaim tund', 'Kalleim tund', 'Keskmine hind']);
  const day = period(on('day', at(2026, 10, 1), 'kwh'), NOW).view.stats;
  assert.deepEqual(day.map(s => [s.v, s.l]), [['2,00 kWh', 'kell 18–19'], ['1,00 kWh', 'kell 00–01'], ['1,08 kWh', 'tunnis']]);
  // the dearest hour over a month is the day's own maximum
  assert.equal(period(on('month', at(2026, 10, 1), 'cents'), NOW).view.stats[2].v, '30,0');
  assert.deepEqual(periodStats([], 'eur', 'day', 'month', TZ).map(s => s.v), ['–', '–', '–']);
  const month = { t: at(2026, 11, 1), kwh: 1234.5, whole: { kwh: true } };
  assert.equal(periodStats([month], 'kwh', 'month', 'year', TZ)[0].v, '1235 kWh');
});

test('period: the arrows end where the data and the clock do', () => {
  const ends = (kind, day, unit = 'kwh') => { const v = period(on(kind, day, unit), NOW).view; return [v.back, v.forward]; };
  assert.deepEqual(ends('day', null), [true, false]);
  assert.deepEqual(ends('day', at(2026, 8, 12)), [false, true]);
  assert.deepEqual(ends('month', at(2026, 8, 20)), [false, true]);
  assert.deepEqual(ends('day', at(2026, 8, 12), 'cents'), [true, true]);
  assert.deepEqual(ends('day', at(2026, 10, 1)), [true, true]);
});

const PAL = { cheap: '#1', midBar: '#2', highBar: '#3', text: '#4', hair: '#5', sub: '#6' };

test('period: a screen reader gets the choice, the slot and the arrows by name', () => {
  const { view } = period(on('month', at(2026, 10, 1), 'kwh'), NOW);
  const html = periodMarkup(view, CONF, PAL, null, TZ);
  assert.match(html, /role="group" aria-label="Ajavahemik"/);
  assert.match(html, /data-k="kind-month" aria-pressed="true"/);
  assert.match(html, /data-k="unit-kwh" aria-pressed="true"/);
  assert.match(html, /aria-label="Eelmine kuu"/);
  assert.match(html, /role="slider" aria-label="Tulbad, oktoober 2026" aria-valuemin="0" aria-valuemax="31" aria-valuenow="0"/);
  assert.ok(!html.includes('data-k="open"'));
  const picked = periodMarkup(view, CONF, PAL, 14, TZ);
  assert.match(picked, /aria-valuenow="15" aria-valuetext="15\.10: 26,0 kWh"/);
  assert.match(picked, /data-k="open" aria-label="Ava 15\.10">Ava ›</);
  // an hour opens nothing
  const day = periodMarkup(period(on('day', at(2026, 10, 1)), NOW).view, CONF, PAL, 3, TZ);
  assert.ok(!day.includes('class="go"'));
  // no arrow past the ends, and the price's dearest hour as a line of its own
  assert.match(periodMarkup(period(on('month'), NOW).view, CONF, PAL, null, TZ), /data-k="forward" aria-label="Järgmine kuu" disabled/);
  const lines = unit => periodMarkup(period(on('month', at(2026, 10, 1), unit), NOW).view, CONF, PAL, null, TZ).includes('stroke-opacity="0.55"');
  assert.deepEqual([lines('cents'), lines('eur')], [true, false]);
  assert.match(periodMarkup(view, CONF, PAL, null, TZ, 'en'), /aria-label="Previous month"/);
});

// a month counter's rows from a to b as the recorder gives them, with some of them false or missing
const { monthCounterHours } = cards;
const rowsOf = (use, a, b, { odd = 0, over = {}, gone = () => false } = {}) => {
  const out = [];
  for (let t = a; t < b; t += H) if (!gone(t)) out.push({ start: t, state: over[t] ?? counter(use, t, odd) });
  return out;
};
const asked3 = (a, b) => [a - 3 * H, b + 4 * H];
const within = (res, a, b) => res.rows.filter(r => r.start >= a && r.start + H <= b);
const usedIn = (res, a, b) => within(res, a, b).reduce((x, r) => x + r.change, 0);
const OCT = [at(2026, 10, 1), at(2026, 11, 1)], NOV = [at(2026, 11, 1), at(2026, 12, 1)];
const night = t => ([0, 1].includes(new Date(t).getUTCHours()) ? 1.5 : 0);
const useOf = (use, a, b) => { let v = 0; for (let t = a; t < b; t += H) v += use(t); return v; };
const D10 = at(2026, 11, 10);

test('month counter: its use is of the two hours before a tick', () => {
  const res = monthCounterHours(rowsOf(night, ...asked3(D10, D10 + 24 * H)), TZ);
  assert.deepEqual(within(res, D10, D10 + 24 * H), [{ start: D10 + 2 * H, change: 1.5 }, { start: D10 + 3 * H, change: 1.5 }]);
  const late = t => ([22, 23].includes(hourOf(t)) ? 1 : 0), own = monthCounterHours(rowsOf(late, ...asked3(D10, D10 + 24 * H)), TZ);
  assert.deepEqual(within(own, D10, D10 + 24 * H).map(r => r.start), [D10 + 22 * H, D10 + 23 * H], 'the evening is of its own day');
  const odd = t => ([3, 4].includes(hourOf(t)) ? 1 : 0), o = monthCounterHours(rowsOf(odd, ...asked3(D10, D10 + 24 * H), { odd: 1 }), TZ);
  assert.deepEqual(within(o, D10, D10 + 24 * H).map(r => r.start), [D10 + 3 * H, D10 + 4 * H], 'ticks on odd hours');
});

test('month counter: a false reading of an hour or two is nothing', () => {
  const [a, b] = [D10, D10 + 24 * H], v = counter(night, D10 + 12 * H);
  for (const x of [v + 40, v - 20, 0]) for (const n of [1, 2]) {
    const over = Object.fromEntries([...Array(n)].map((_, i) => [D10 + (12 + i) * H, x]));
    const res = monthCounterHours(rowsOf(night, ...asked3(a, b), { over }), TZ);
    near(usedIn(res, a, b), 3, `${x} for ${n}`);
    assert.ok(res.rows.every(r => r.change > 0));
  }
});

test('month counter: a month is whole when it alone is asked for', () => {
  for (const [a, b] of [OCT, NOV]) near(usedIn(monthCounterHours(rowsOf(night, ...asked3(a, b)), TZ), a, b), useOf(night, a, b));
});

test('month counter: it resets in the first hours of the 1st', () => {
  const [a, b] = [at(2026, 10, 30), at(2026, 11, 3)];
  // the first two hours of the month are used, and the last two of the month before
  const use = t => ([0, 1, 22, 23].includes(hourOf(t)) ? 1 : 0);
  const res = monthCounterHours(rowsOf(use, ...asked3(a, b)), TZ);
  for (let d = a; d < b; d += 24 * H) near(usedIn(res, d, d + 24 * H), 4, iso(d));
  assert.ok(res.rows.every(r => r.change > 0));
});

test('month counter: a reset to the value the month ended on is still one', () => {
  // 2 kWh in all of November, and 2 in the first two hours of December
  const use = t => ([at(2026, 11, 20), at(2026, 11, 20) + H, at(2026, 12, 1), at(2026, 12, 1) + H].includes(t) ? 1 : 0);
  const [a, b] = [at(2026, 12, 1), at(2026, 12, 2)], rows = rowsOf(use, ...asked3(a, b));
  assert.deepEqual([...new Set(rows.map(r => r.state))], [2]);
  const res = monthCounterHours(rows, TZ);
  near(usedIn(res, a, b), 2);
  near(usedIn(res, a, a + 2 * H), 2);
});

test('month counter: a false reading just before the reset is not the reset', () => {
  const a = at(2026, 11, 30) + 16 * H, vals = [40, 41, 41, 42, 42, 43, 43, 60, 44, 44, 0, 1, 1, 1, 2, 2, 3, 3];
  const res = monthCounterHours(vals.map((state, i) => ({ start: a + i * H, state })), TZ);
  near(usedIn(res, NOV[1], a + vals.length * H), 2, 'the new month has what its own counter says');
  assert.ok(res.rows.every(r => r.change > 0 && r.change < 2));
});

test('month counter: a gap over the first day keeps the month\'s use', () => {
  const [a, b] = [at(2026, 11, 29), at(2026, 12, 4)], gone = t => t >= NOV[1] - 3 * H && t < NOV[1] + 30 * H;
  const res = monthCounterHours(rowsOf(night, ...asked3(a, b), { gone }), TZ);
  near(usedIn(res, NOV[1], b), 9);
  assert.ok(res.rows.every(r => r.change > 0));
  // also where the month ended on less than the first row has
  const few = t => (t < at(2026, 12, 1) ? 0 : night(t)), low = monthCounterHours(rowsOf(few, ...asked3(a, b), { gone }), TZ);
  near(usedIn(low, NOV[1], b), 9);
});

test('month counter: the use of a gap is of the ticks in it', () => {
  const gone = t => t >= D10 + H && t < D10 + 7 * H, [a, b] = [D10, D10 + 24 * H];
  const res = monthCounterHours(rowsOf(night, ...asked3(a, b), { gone }), TZ);
  near(usedIn(res, a, b), 3);
  near(usedIn(res, D10, D10 + 8 * H), 3);
  // of a missing afternoon with no use, nothing
  const calm = monthCounterHours(rowsOf(night, ...asked3(a, b), { gone: t => t >= D10 + 12 * H && t < D10 + 18 * H }), TZ);
  assert.deepEqual(within(calm, a, b).map(r => r.start), [D10 + 2 * H, D10 + 3 * H]);
});

test('month counter: the newest two rows are not known yet', () => {
  const rows = rowsOf(night, D10 - 3 * H, D10 + 6 * H), res = monthCounterHours(rows, TZ);
  // 00 to 05 are there, 04's tick is in the newest two
  assert.equal(usedIn(res, D10, D10 + 6 * H), 0);
  assert.ok(res.until <= D10 + 4 * H);
  const spike = { ...rows.at(-1), state: 400 };
  assert.equal(usedIn(monthCounterHours([...rows.slice(0, -2), spike, spike], TZ), D10, D10 + 6 * H), 0, 'nor is a false one drawn');
  const later = monthCounterHours(rowsOf(night, D10 - 3 * H, D10 + 9 * H), TZ);
  near(usedIn(later, D10, D10 + 6 * H), 3);
  assert.ok(later.until >= D10 + 4 * H);
  assert.deepEqual(monthCounterHours([], TZ), { rows: [], until: -Infinity });
});

// the card itself, on the test recorder, at the real clock
const cardOf = async (C, conf, state, hass = {}) => {
  explore.set(state);
  const c = new C(), now = Date.now();
  c.setConfig(conf);
  c.hass = { states: {}, themes: {}, config: { time_zone: TZ }, callWS: async msg => recorder({ now })(msg), ...hass };
  connect(c);
  await settle(); await settle();
  return c;
};
const press = (c, k) => c._click({ target: { closest: s => (s.startsWith('button') ? { dataset: { k }, closest: () => null } : null) } });
const html = c => c.shadowRoot.lastChild.innerHTML;
globalThis.requestAnimationFrame ??= () => {};

test('period card: a click holds a slot over redraws, a second lets it go', async () => {
  const c = await cardOf(PeriodCard, { ...CONF }, on('month', at(2026, 10, 1), 'kwh'));
  assert.equal(c._view.bars.length, 31);
  c._select(14);
  assert.match(html(c), /Ava 15\.10/);
  c._draw();
  assert.equal(c._selected(), 14);
  press(c, 'unit-eur');
  assert.equal(c._selected(), 14, 'a unit keeps the selection');
  assert.match(html(c), /<span class="n num">3,40<\/span>/);
  c._select(14);
  assert.equal(c._selected(), null);
  assert.ok(!html(c).includes('Ava 15'));
  c._select(14);
  press(c, 'back');
  assert.equal(c._selected(), null, 'another period drops it');
  leave(c);
});

test('period card: the keys move over the slots with a value, and Enter opens one', async () => {
  const c = await cardOf(PeriodCard, { ...CONF, k: 2 }, on('year', at(2026, 10, 1), 'kwh'));
  const key = k => { let stopped = false; c._arrow({ key: k, preventDefault: () => { stopped = true; } }); return stopped; };
  assert.ok(key('ArrowRight'));
  assert.equal(c._selected(), 7, 'August is the first month with data');
  key('ArrowLeft');
  assert.equal(c._selected(), 7);
  key('ArrowRight');
  assert.equal(c._selected(), 8);
  assert.equal(key('a'), false);
  key('Enter');
  const s = explore.get();
  assert.deepEqual([s.kind, s.day], ['month', at(2026, 9, 1)]);
  assert.equal(c._selected(), null);
  key('Escape');
  leave(c);
});

test('period card: the buttons set the kind, the unit and the period', async () => {
  const c = await cardOf(PeriodCard, { ...CONF, k: 3 }, on('month', at(2026, 10, 1), 'kwh'));
  press(c, 'kind-day');
  assert.deepEqual([explore.get().kind, explore.get().day], ['day', at(2026, 10, 1)]);
  press(c, 'back');
  assert.equal(explore.get().day, at(2026, 9, 30));
  press(c, 'forward');
  press(c, 'unit-cents');
  assert.deepEqual([explore.get().day, explore.get().unit], [at(2026, 10, 1), 'cents']);
  leave(c);
});

const split = (state, now, rec = {}, conf = SPLIT) => {
  const s = periodSpan(state, now, TZ), reqs = splitRequests(conf, s, now, TZ);
  return { s, reqs, rows: splitRows(load(reqs, recorder({ now, ...rec })).res, conf, s, TZ) };
};

test('split: the parts by the hour, their euros by the hour\'s price, the rest last', () => {
  const { rows: r } = split(on('month', at(2026, 10, 1)), NOW);
  const [a, b] = [at(2026, 10, 1), at(2026, 11, 1)], sumOf = f => { let v = 0; for (let t = a; t < b; t += H) v += f(t); return v; };
  assert.deepEqual(r.rows.map(x => (x.rest ? 'rest' : x.name)), ['Boiler', 'Ventilatsioon', 'rest'], 'Järelküte is out at 0');
  near(r.rows[0].kwh, sumOf(HOURS.boiler));
  near(r.rows[0].eur, sumOf(t => HOURS.boiler(t) * HOURS['s:price'](t)));
  near(r.rows[1].eur, sumOf(t => 0.1 * HOURS['s:price'](t)));
  near(r.kwh, total('s:kwh', a, b));
  near(r.rows.reduce((x, y) => x + y.kwh, 0), r.kwh);
  near(r.rows.reduce((x, y) => x + y.eur, 0), r.eur);
  near(r.rows[0].paid, r.rows[0].eur / r.rows[0].kwh);
});

test('split: parts that begin inside the period, and a period before them', () => {
  const { s, rows: r } = split(on('month', at(2026, 9, 1)), NOW);
  assert.equal(r.from, at(2026, 9, 13));
  near(r.kwh, total('s:kwh', at(2026, 9, 13), at(2026, 10, 1)));
  assert.equal(splitNote(r, s, 'kwh', TZ), 'alates 13.9');
  const before = split(on('month', at(2026, 8, 20)), NOW);
  assert.deepEqual([before.reqs, before.rows], [{}, null]);
});

test('split: a part that begins after the others counts from its own day, and says so', async () => {
  const plug = { name: 'Server', statistic: 'vent', icon: 'server', color: 'yellow', since: '2026-10-20', hide_zero: true };
  const conf = { ...SPLIT, parts: [...SPLIT.parts, plug] };
  const part = state => split(state, NOW, {}, conf).rows.rows.find(r => r.name === 'Server');
  const oct = part(on('month', at(2026, 10, 1)));
  assert.equal(oct.from, at(2026, 10, 20));
  near(oct.kwh, total('vent', at(2026, 10, 20), at(2026, 11, 1)));
  assert.equal(part(on('month', at(2026, 11, 1))).from, at(2026, 11, 1));
  assert.equal(part(on('month', at(2026, 9, 20))), undefined, 'hidden before it');
  const c = await cardOf(SplitCard, { ...conf, k: 'since' }, on('month', at(2026, 10, 1)));
  assert.match(html(c), /Server<\/span><span class="sub">alates 20\.10/);
  // yellow has a dark icon of its own
  assert.match(html(c), /"#1c1c1e"/);
  leave(c);
});

test('split: both units to the earlier counter\'s end, with a note where it is less', () => {
  const now = at(2026, 11, 12) + 12 * H, eur = at(2026, 11, 11) + 5 * H;
  const { s, rows: r } = split(on('month'), now, { kwh: now, eur });
  assert.equal(r.cut, eur);
  near(r.kwh, total('s:kwh', at(2026, 11, 1), eur));
  near(r.eur, total('s:eur', at(2026, 11, 1), eur));
  near(r.rows[1].kwh, 0.1 * ((eur - at(2026, 11, 1)) / H));
  assert.deepEqual([splitNote(r, s, 'kwh', TZ), splitNote(r, s, 'eur', TZ)], ['kuni 11.11 kell 05', '']);
});

test('split: the boiler\'s unconfirmed hours are in no row, and the card says so', () => {
  const now = at(2026, 11, 12) + 12 * H, known = monthCounterHours(rowsOf(HOURS.boiler, at(2026, 11, 1), now), TZ).until;
  assert.ok(known < now);
  for (const kind of ['day', 'week', 'month', 'year']) {
    const { s, rows: r } = split(on(kind), now), from = Math.max(s.start, at(2026, 9, 13));
    assert.equal(r.cut, known, kind);
    near(r.rows[0].kwh, total('boiler', from, known), kind);
    near(r.rows.at(-1).kwh, total('s:kwh', from, known) - total('boiler', from, known) - 0.1 * ((known - from) / H), kind);
    assert.match(splitNote(r, s, 'kwh', TZ), /kuni 12\.11|kuni kell/, kind);
  }
});

test('split: a counter silent for days does not cut a year it cannot be cut at', () => {
  const now = at(2026, 11, 12) + 12 * H, stop = at(2026, 11, 5);
  const skip = (id, t) => id === 'boiler' && t >= stop;
  assert.equal(split(on('year'), now, { skip }).rows.cut, now);
  const none = split(on('year'), now, { skip: id => id === 'boiler' }).rows;
  assert.deepEqual([none.cut, none.rows[0].kwh], [now, 0]);
});

test('split: a total below its parts never makes the rest negative or the shares pass 100', () => {
  const { rows: r } = split(on('day', at(2026, 10, 1)), NOW, { hours: { ...HOURS, 's:kwh': () => 0.05, 's:eur': () => 0.001 } });
  const rest = r.rows.at(-1);
  assert.deepEqual([rest.kwh, rest.eur, rest.paid], [0, 0, null]);
  for (const k of ['kwh', 'eur']) assert.ok(r.rows.reduce((a, x) => a + x.share[k], 0) <= 101);
  assert.deepEqual(splitShown(rest, 'cents'), ['–', '']);
});

test('split: the year is light, and the same as its hours', () => {
  const from = at(2026, 9, 13);
  for (const [why, rec] of [['live', {}], ['late', { kwh: NOW - 5 * H, eur: NOW - 9 * H }], ['cost ahead', { kwh: NOW - 9 * H }]]) {
    const { reqs, rows: r } = split(on('year'), NOW, rec), known = monthCounterHours(rowsOf(HOURS.boiler, at(2026, 11, 1), NOW), TZ).until;
    const cut = Math.min(rec.kwh ?? NOW, rec.eur ?? NOW, known);
    assert.deepEqual([reqs.head.statistic_ids, reqs.head.start_time, reqs.head.end_time], [['s:kwh', 's:eur'], iso(from), iso(at(2026, 10, 1))]);
    assert.deepEqual([reqs.months.period, reqs.hours.statistic_ids.includes('s:kwh')], ['month', false]);
    assert.equal(r.cut, cut, why);
    near(r.kwh, total('s:kwh', from, cut), why);
    near(r.eur, total('s:eur', from, cut), why);
    near(r.rows[1].kwh, 0.1 * ((cut - from) / H), why);
  }
  // a year that has ended: no hour is past the cut
  const later = at(2027, 2, 10), { rows: r } = split(on('year', at(2026, 10, 1)), later);
  near(r.kwh, total('s:kwh', from, at(2027, 1, 1)));
  // the first hours of a year, with the delayed counter still in the year before
  const jan = at(2027, 1, 1) + 10 * H, early = split(on('year'), jan, { kwh: jan - 12 * H, eur: jan - 12 * H });
  assert.ok(!early.rows || early.rows.kwh === 0);
});

test('split: the first hours of a month, the counter still in the one before', () => {
  const now = at(2026, 11, 1) + 6 * H, cut = at(2026, 10, 31) + 20 * H;
  const { rows: r } = split(on('year'), now, { kwh: cut, eur: cut });
  near(r.kwh, total('s:kwh', at(2026, 9, 13), cut));
  const skew = split(on('year'), now, { kwh: now, eur: cut });
  near(skew.rows.kwh, total('s:kwh', at(2026, 9, 13), cut));
});

test('split: without a cutoff it goes to the newest row, and a finished period is whole', () => {
  const stop = at(2026, 11, 9) + 12 * H, rec = { kwh: stop, eur: stop };
  const cur = split(on('month'), NOW, rec);
  assert.equal(cur.rows.cut, stop);
  near(cur.rows.kwh, total('s:kwh', at(2026, 11, 1), stop));
  const past = split(on('month', at(2026, 10, 1)), NOW, rec);
  near(past.rows.kwh, total('s:kwh', at(2026, 10, 1), at(2026, 11, 1)));
  assert.equal(splitNote(past.rows, past.s, 'kwh', TZ), '');
});

test('split: an hour without price and cost is in no one\'s paid average', () => {
  const gone = at(2026, 10, 20) + 3 * H, skip = (id, t) => ['s:eur', 's:price'].includes(id) && t === gone;
  const { rows: r } = split(on('day', at(2026, 10, 20)), NOW, { skip });
  const [vent, rest] = [r.rows.find(x => x.name === 'Ventilatsioon'), r.rows.at(-1)];
  near(vent.kwh, 2.4);
  near(vent.paid, (0.1 * (21 * 0.1 + 2 * 0.3)) / 2.3);
  near(rest.paid, ((0.9 * 21 - 1) * 0.1 + 1.9 * 2 * 0.3) / (0.9 * 21 - 1 + 1.9 * 2));
});

test('split: what a row shows in each unit', () => {
  const r = { kwh: 12.34, eur: 1.5, paid: 0.1215, share: { kwh: 40, eur: 30 } };
  assert.deepEqual(splitShown(r, 'kwh'), ['12,3 kWh', '40 %']);
  assert.deepEqual(splitShown(r, 'eur'), ['1,50 €', '30 %']);
  assert.deepEqual(splitShown(r, 'cents'), ['12,2', 'senti/kWh']);
  assert.deepEqual(splitShown({ ...r, kwh: 250 }, 'kwh', 'en'), ['250 kWh', '40 %']);
});

test('split card: it follows the period, links its rows and says when there is nothing', async () => {
  const conf = { ...SPLIT, fresh: 'binary_sensor.fresh' };
  const c = await cardOf(SplitCard, conf, on('month', at(2026, 10, 1), 'eur'));
  assert.match(html(c), /Kuhu kulus · oktoober 2026/);
  assert.match(html(c), /aria-label="Boiler, [\d,]+ €, \d+ %"/);
  assert.match(html(c), /Küte ja muu maja/);
  press(c, 'r0');
  assert.equal(c.fired.length, 1);
  explore.set({ day: at(2026, 8, 20) });
  assert.match(html(c), /Boilerit ja ventilatsiooni eraldi veel ei mõõdetud\./);
  explore.set({ day: at(2026, 10, 1), unit: 'cents' });
  await settle(); await settle();
  assert.match(html(c), /class="bar off"/);
  leave(c);
});

test('period card: the pointer reads a slot without holding it', async () => {
  const c = await cardOf(PeriodCard, { ...CONF, k: 4 }, on('month', at(2026, 10, 1), 'kwh'));
  c._select(14);
  const held = html(c), on_ = {}, text = {}, rect = {};
  const chart = {
    getBoundingClientRect: () => ({ left: 0, width: 310 }),
    addEventListener: (k, f) => { (on_[k] ??= []).push(f); },
    querySelector: () => ({ setAttribute: (k, v) => { rect[k] = v; } })
  };
  const root = c._root;
  c._root = { querySelector: s => (s === '.chart' ? chart : { set textContent(v) { text[s] = v; } }) };
  c._wire();
  const point = (k, ev) => on_[k].forEach(f => f({ pointerType: 'mouse', buttons: 0, ...ev }));
  point('pointermove', { clientX: 25 });
  assert.equal(text['.avg .n'], cards.periodPoint(c._view, 2)[0]);
  assert.match(text['.avg .u'], /3\.10/);
  assert.equal(c._selected(), 14, 'a preview holds nothing');
  point('pointerleave', {});
  assert.equal(text['.avg .n'], cards.periodPoint(c._view, 14)[0]);
  assert.equal(rect.visibility, 'visible');
  // a finger only scrolls; its tap is the click
  text['.avg .n'] = 'as it was';
  point('pointermove', { pointerType: 'touch', buttons: 1, clientX: 25 });
  assert.equal(text['.avg .n'], 'as it was');
  point('click', { clientX: 25 });
  assert.equal(c._selected(), 2);
  c._root = root;
  c._draw();
  assert.notEqual(html(c), held);
  leave(c);
});

test('month card: its figures and its months set the period, in the unit that is on', async () => {
  const conf = { month: 'm', today: 't', yesterday: 'y', consumption: 's:kwh', cost: 's:eur' };
  const c = await cardOf(cards.MonthCard, conf, on('year', null, 'kwh'));
  const now = Date.now();
  for (const k of ['month', 'today', 'yesterday']) assert.match(html(c), new RegExp(`<button[^>]*data-k="${k}"`));
  const rows = [...html(c).matchAll(/<button[^>]*data-k="m(\d+)"/g)].map(m => Number(m[1]));
  assert.ok(rows.length, 'a month is a button');
  press(c, 'yesterday');
  assert.deepEqual([explore.get().kind, explore.get().unit], ['day', 'kwh']);
  assert.equal(explore.get().day, periodSpan(on('day'), now, TZ).prev.start);
  press(c, `m${rows[rows.length - 1]}`);
  assert.deepEqual([explore.get().kind, periodSpan(explore.get(), now, TZ).start], ['month', rows[rows.length - 1]]);
  press(c, 'month');
  assert.deepEqual([explore.get().kind, explore.get().day], ['month', null]);
  assert.equal(explore.pending(), true);
  explore.scrolled();
  assert.equal(c.fired.length, 0, 'it stays on the page');
  assert.ok(!/<button(?:(?!<\/button>)[\s\S])*<button/.test(html(c)), 'no button inside a button');
  leave(c);
});

test('use row: each figure opens its period on Energia, one without a period opens nothing', async () => {
  const conf = { level: 'l', forecast: 'f', bands: [0.15, 0.25], style: 'a3', usage_path: '/lovelace/energia',
    usage: [{ entity: 'a', name: 'Täna', period: { kind: 'day' } }, { entity: 'b', name: 'Eile', period: { kind: 'day', back: 1 } }, { entity: 'x', name: 'Muu' }] };
  const c = await cardOf(cards.PriceCard, conf, on('month', null, 'kwh'));
  assert.deepEqual([...html(c).matchAll(/data-k="(use\d)"/g)].map(m => m[1]), ['use0', 'use1']);
  press(c, 'use1');
  assert.deepEqual([explore.get().kind, explore.get().day], ['day', periodSpan(on('day'), Date.now(), TZ).prev.start]);
  assert.equal(c.fired.length, 1);
  assert.equal(c.fired[0].detail.config.tap_action.navigation_path, '/lovelace/energia');
  press(c, 'use2');
  assert.equal(c.fired.length, 1);
  explore.scrolled();
  leave(c);
});

test('split card: a late counter is named on the current period only', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const late = { states: { 'binary_sensor.fresh': { state: 'off' } } };
  const c = await cardOf(SplitCard, { ...SPLIT, fresh: 'binary_sensor.fresh', k: 2 }, on('month'), late);
  assert.ok(html(c).includes('andmed hilinevad'));
  explore.set({ day: at(2026, 10, 1) });
  await settle(); await settle();
  assert.match(html(c), /Küte ja muu maja/);
  assert.ok(!html(c).includes('andmed hilinevad'));
  leave(c);
});

test('split card: a year keeps the split, not its hours', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const sent = [], callWS = async msg => { sent.push(msg); return recorder({ now: NOW })(msg); };
  const hours = () => sent.filter(m => m.period === 'hour' && (m.statistic_ids.includes('boiler') || m.statistic_ids.includes('vent'))).length;
  const open = async k => { const c = await cardOf(SplitCard, { ...SPLIT, k }, on('year'), { callWS }); leave(c); return c; };
  const c = await open('a'), rest = sent.length - hours();
  assert.deepEqual(Object.keys(c._data.res), ['split']);
  await open('b');
  assert.equal(hours(), 4, 'the hours are not in the shared fetches');
  assert.equal(sent.length - hours(), rest, 'the rest is');
});

test('period card: one left open goes to the new month on the 3rd', async t => {
  const before = at(2026, 11, 3) - 60e3;
  t.mock.timers.enable({ apis: ['Date'], now: before });
  const c = await cardOf(PeriodCard, { ...CONF, k: 5 }, { ...on('month', null, 'kwh'), touched: false });
  assert.equal(c._view.title, 'oktoober 2026');
  t.mock.timers.setTime(before + 120e3);
  c.hass = { ...c.hass, states: {} };
  await settle(); await settle();
  assert.equal(c._view.title, 'november 2026');
  assert.equal(c._view.bars.length, 30);
  leave(c);
});

test('period card: a period picked elsewhere brings it into view once, and only from off the screen', async () => {
  const was = { raf: globalThis.requestAnimationFrame, window: globalThis.window }, seen = [];
  let reduce = false;
  globalThis.requestAnimationFrame = f => f();
  globalThis.window = { innerHeight: 800, matchMedia: () => ({ matches: reduce }) };
  try {
    const c = await cardOf(PeriodCard, { ...CONF, k: 6 }, on('month', at(2026, 10, 1), 'kwh'));
    let top = 1000;
    c.getBoundingClientRect = () => ({ top, height: 500 });
    c.scrollIntoView = o => seen.push(o.behavior);
    const show = day => { explore.show({ kind: 'day', day }, Date.now(), TZ); c._draw(); };
    show(at(2026, 10, 5));
    assert.deepEqual([seen, explore.pending()], [['smooth'], false]);
    top = 100;
    show(at(2026, 10, 6));
    assert.equal(seen.length, 1, 'in view it stays');
    top = -50; reduce = true;
    show(at(2026, 10, 7));
    assert.deepEqual(seen, ['smooth', 'auto']);
    press(c, 'back');
    assert.equal(seen.length, 2, 'its own buttons do not scroll');
    leave(c);
  } finally {
    globalThis.requestAnimationFrame = was.raf;
    if (was.window === undefined) delete globalThis.window; else globalThis.window = was.window;
  }
});

test('split card: its height holds while another period loads', async () => {
  const c = await cardOf(SplitCard, { ...SPLIT, k: 'h' }, on('month'));
  c.offsetHeight = 320;
  explore.set({ day: at(2026, 10, 1) });
  assert.equal(c._data, null);
  assert.equal(c.style.minHeight, '320px');
  await settle(); await settle();
  assert.equal(c.style.minHeight, '');
  const callWS = c.hass.callWS;
  c._hass.callWS = async () => { throw new Error('no answer'); };
  explore.set({ day: at(2026, 9, 1) });
  assert.equal(c.style.minHeight, '320px');
  await settle(); await settle();
  assert.equal(c._data.error, true);
  assert.equal(c.style.minHeight, '', 'the error does not keep the height');
  c._hass.callWS = callWS;
  leave(c);
});
