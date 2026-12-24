import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TZ, NOW, cards, iso } from './cards-harness.mjs';

const { explore, periodSpan, periodView, periodMarkup, dayStart, spanView, spanMarkup, SpanCard, TrendCard, PaybackCard, PeriodCard, partRequests, partSlots, payRequests, paySlots, payView, trendRequests, trendSlots, trendView, trendMarkup } = cards;
const H = 3600e3, at = (y, m, d, h = 0) => dayStart(y, m, d, TZ) + h * H;
const on = (kind, day = null, unit = 'kwh') => ({ kind, day, unit, touched: true });
const span = (kind, day = null, now = NOW) => periodSpan(on(kind, day), now, TZ);
const settle = () => new Promise(r => setImmediate(r));
const near = (a, b, why = '') => assert.ok(Math.abs(a - b) < 1e-6, `${why} ${a} is not ${b}`);
const PAL = { cheap: '#1', midBar: '#2', highBar: '#3', text: '#4', hair: '#5', sub: '#6' };
const SINCE = '2026-09-13';
globalThis.requestAnimationFrame ??= () => {};

const press = (c, k) => c._click({ target: { closest: s => (s.startsWith('button') ? { dataset: { k }, closest: () => null } : null) } });
const html = c => c.shadowRoot.lastChild.innerHTML;
// a card at the real clock, its answers from `rec`
const cardOf = async (C, conf, state, rec = () => ({})) => {
  explore.set(state);
  const c = new C();
  c.setConfig(conf);
  c.hass = { states: {}, themes: {}, config: { time_zone: TZ }, callWS: async msg => rec(msg) };
  c.isConnected = true;
  c.connectedCallback();
  await settle(); await settle();
  return c;
};
const leave = c => { c.isConnected = false; c.disconnectedCallback?.(); };
const hourOf = t => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(t));
const load = (reqs, rec) => Object.fromEntries(Object.entries(reqs).map(([k, msg]) => [k, rec(msg)]));
const sumOf = (slots, k) => slots.reduce((a, s) => a + (s[k] ?? 0), 0);

// the period's own buttons

test('span: the view\'s first day ends the arrows, whatever the unit is', () => {
  const ends = (kind, day) => { const v = spanView(span(kind, day), cards.periodLimits({ kwh: SINCE }, 'kwh', NOW, TZ), NOW, TZ); return [v.back, v.forward]; };
  assert.deepEqual(ends('day', at(2026, 9, 13)), [false, true]);
  assert.deepEqual(ends('month', at(2026, 9, 20)), [false, true]);
  assert.deepEqual(ends('month'), [true, false]);
});

test('span card: the kinds and the arrows set the page, with the unit on senti too', async () => {
  const c = await cardOf(SpanCard, { since: SINCE }, on('month', at(2026, 9, 20), 'cents'));
  assert.match(html(c), /data-k="back" aria-label="Eelmine kuu" disabled/);
  assert.ok(!html(c).includes('unit-'));
  press(c, 'kind-year');
  press(c, 'kind-day');
  assert.deepEqual([explore.get().kind, explore.get().day, explore.get().unit], ['day', at(2026, 9, 20), 'cents']);
  press(c, 'forward');
  assert.equal(explore.get().day, at(2026, 9, 21));
  // a day before the view's data is not picked, though senti has it
  explore.set(on('month', at(2026, 8, 1), 'cents'));
  press(c, 'kind-day');
  assert.equal(explore.get().day, at(2026, 9, 13));
  leave(c);
});

test('span card: without a first day it is refused', () => {
  assert.throws(() => new SpanCard().setConfig({}), /since/);
});

test('span: the period card and the span card draw the same buttons', () => {
  const s = span('month', at(2026, 10, 1)), v = spanView(s, cards.periodLimits({ kwh: SINCE }, 'kwh', NOW, TZ), NOW, TZ);
  const period = periodView(null, { consumption: 'a', cost: 'b', price: 'c', since: { kwh: SINCE, price: SINCE } }, on('month', at(2026, 10, 1)), NOW, TZ);
  assert.ok(periodMarkup(period, {}, PAL, null, TZ).includes(spanMarkup(v)));
});

// trends

const TREND = { title: 'Toas', since: SINCE, unit: '°C', series: [{ name: 'Toas', statistic: 's:room', color: 'teal' }] };
const TWO = { title: 'Küttevesi ja väljas', since: SINCE, unit: '°C', series: [{ name: 'Küttevesi', statistic: 's:water', color: 'orange' }, { name: 'Väljas', statistic: 's:out', color: 'blue' }] };
// readings by the hour, averaged over the message's period
const readings = (of, { from = at(2026, 9, 12, 9), now = NOW, gone = () => false } = {}) => msg => Object.fromEntries(msg.statistic_ids.map(id => {
  const out = new Map(), edge = t => {
    if (msg.period === 'hour') return t;
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t).split('-').map(Number);
    return msg.period === 'day' ? at(y, m, d) : at(y, m, 1);
  };
  for (let t = Math.max(from, Date.parse(msg.start_time)); t + H <= now && t < Date.parse(msg.end_time); t += H) {
    if (gone(t, id)) continue;
    const v = of[id](t), r = out.get(edge(t)) || { start: edge(t), n: 0, s: 0, min: Infinity, max: -Infinity };
    out.set(r.start, { ...r, n: r.n + 1, s: r.s + v, min: Math.min(r.min, v - 0.5), max: Math.max(r.max, v + 0.5) });
  }
  return [id, [...out.values()].map(r => ({ start: r.start, mean: r.s / r.n, min: r.min, max: r.max }))];
}));
const trend = (kind, day, of, opts = {}, c = TREND, now = NOW) => {
  const s = span(kind, day, now), res = load(trendRequests(c, s), readings(of, { now, ...opts }));
  return { s, res, slots: trendSlots(res, c, s, now, TZ), view: trendView({ res }, c, s, now, TZ) };
};
const ROOM = { 's:room': t => (t >= at(2026, 10, 15) && t < at(2026, 10, 16) ? 30 : t < at(2026, 10, 1) ? 20 : 24) };

test('trend: one request, from the period before', () => {
  const r = trendRequests(TWO, span('month', at(2026, 10, 1)));
  assert.deepEqual(Object.keys(r), ['rows']);
  assert.deepEqual([r.rows.start_time, r.rows.end_time, r.rows.period, r.rows.types, r.rows.statistic_ids], [iso(at(2026, 9, 1)), iso(at(2026, 11, 1)), 'day', ['mean', 'min', 'max'], ['s:water', 's:out']]);
  assert.deepEqual(['day', 'week', 'year'].map(k => trendRequests(TREND, span(k)).rows.period), ['hour', 'day', 'month']);
});

test('trend: the mean, the highest and the lowest with their day', () => {
  const { view } = trend('month', at(2026, 10, 1), { 's:room': t => (t >= at(2026, 10, 15) && t < at(2026, 10, 16) ? 30 : t >= at(2026, 10, 3) && t < at(2026, 10, 4) ? 18 : 24) });
  const [r] = view.rows;
  assert.deepEqual([r.mean, r.high, r.low], ['24,0°', ['30,5°', '15.10'], ['17,5°', '3.10']]);
  assert.equal(view.bars.length, 31);
  assert.equal(view.bars[14].texts[0], '30,0°');
  assert.match(view.bars[14].note, /29,5° kuni 30,5°/);
  const year = trend('year', at(2026, 10, 1), ROOM).view;
  assert.equal(year.rows[0].high[1], 'oktoober');
  assert.equal(year.bars.length, 12);
  const day = trend('day', at(2026, 10, 15), { 's:room': t => (hourOf(t) === 14 ? 26 : 22) }).view;
  assert.deepEqual([day.bars.length, day.rows[0].high], [24, ['26,5°', 'kell 14–15']]);
});

test('trend: whole slots are compared, and only like with like', () => {
  // October's whole days against September's, which begin on the 13th: no slot of the first is whole
  const oct = trend('month', at(2026, 10, 1), ROOM).view;
  assert.equal(oct.rows[0].diff, '');
  const week = trend('week', at(2026, 10, 12), ROOM).view;
  assert.equal(week.rows[0].diff, '+0,9°');
  assert.match(week.sub, /\+0,9°/);
  assert.equal(trend('week', at(2026, 10, 5), { 's:room': () => 24 }).view.rows[0].diff, '0,0°');
  // a day without data is out of both sides
  const gone = t => t >= at(2026, 10, 15) && t < at(2026, 10, 16);
  assert.equal(trend('week', at(2026, 10, 12), ROOM, { gone }).view.rows[0].diff, '0,0°');
});

test('trend: a missing day is a gap in the line, not a zero', () => {
  const gone = t => t >= at(2026, 10, 15) && t < at(2026, 10, 16), { slots, view } = trend('month', at(2026, 10, 1), ROOM, { gone });
  assert.deepEqual([slots[14].list, slots[14].whole, view.bars[14].v], [[null], false, null]);
  const lines = h => (h.match(/stroke-linejoin/g) || []).length;
  assert.equal(lines(trendMarkup(view, TREND, PAL, null, TZ)), 2);
  assert.equal(lines(trendMarkup(trend('month', at(2026, 10, 1), ROOM).view, TREND, PAL, null, TZ)), 1);
});

test('trend: the day the data began on is drawn lighter and left out of the comparison', () => {
  const { slots, view } = trend('week', at(2026, 9, 12), ROOM);
  assert.deepEqual(slots.map(s => [!!s.list[0], s.whole]).slice(3), [[false, false], [false, false], [true, false], [true, true]]);
  assert.match(view.sub, /Andmed algavad 13\.9/);
  assert.match(trendMarkup(view, TREND, PAL, null, TZ), /stroke-opacity="0\.4"/);
  assert.equal(view.bars[5].dim, true);
});

test('trend: a day in October has 25 hours and one in March 23', () => {
  const of = { 's:room': () => 21 };
  assert.equal(trend('day', at(2026, 10, 25), of).view.bars.length, 25);
  const spring = Date.parse('2027-03-30T09:00:00Z'), d = trend('day', at(2027, 3, 28), of, {}, TREND, spring).view;
  assert.deepEqual([d.bars.length, d.rows[0].mean], [23, '21,0°']);
  assert.match(trend('week', at(2026, 10, 25), ROOM).view.rows[0].mean, /^24,0°$/);
});

test('trend: the period that is on is of what has been', () => {
  const { view, slots } = trend('month', null, ROOM), open = slots.findIndex(s => s.open);
  assert.equal(slots[open].whole, false);
  assert.ok(slots.slice(open + 1).every(s => s.ahead && !s.list[0]));
  assert.match(view.bars[open].note, /päev pole läbi/);
});

test('trend: before the data, without any and after a failed load', () => {
  assert.match(trend('month', at(2026, 8, 1), ROOM).view.msg, /Andmed algavad 13\.9/);
  assert.match(trendMarkup(trend('month', at(2026, 8, 1), ROOM).view, TREND, PAL, null, TZ), /role="status"/);
  assert.ok(trend('month', at(2026, 10, 1), ROOM, { gone: () => true }).view.msg);
  const s = span('month', at(2026, 10, 1));
  assert.ok(trendView({ error: true }, TREND, s, NOW, TZ).msg);
  assert.ok(trendView(null, TREND, s, NOW, TZ).msg);
  assert.equal(trendView({ res: {} }, TWO, s, NOW, TZ).rows.length, 2);
});

test('trend: two lines keep their names, their ends and no band', () => {
  const of = { 's:water': () => 32, 's:out': t => (t < at(2026, 10, 12) ? 5 : 3) }, { view } = trend('week', at(2026, 10, 12), of, {}, TWO);
  assert.deepEqual(view.rows.map(r => [r.name, r.mean, r.diff]), [['Küttevesi', '32,0°', '0,0°'], ['Väljas', '3,0°', '−2,0°']]);
  assert.ok(!/[+−]/.test(view.sub));
  const h = trendMarkup(view, TWO, PAL, 2, TZ);
  assert.ok(!h.includes('fill-opacity="0.18"'));
  assert.match(h, /aria-valuetext="[^"]*Küttevesi 32,0°, Väljas 3,0°"/);
  assert.match(h, /data-k="open"/);
  // a slot only one of them has is drawn and not compared
  const gone = (t, id) => id === 's:out' && t >= at(2026, 10, 13) && t < at(2026, 10, 14), part = trend('week', at(2026, 10, 12), of, { gone }, TWO);
  assert.deepEqual([part.slots[1].whole, part.view.bars[1].texts], [false, ['32,0°', '–']]);
});

test('trend card: pointing reads a slot, its button opens the slot\'s period', async () => {
  const rec = readings({ 's:room': () => 22 }, { now: Date.now() });
  const c = await cardOf(TrendCard, { ...TREND }, on('month', at(2026, 10, 1)), rec);
  assert.equal(c._view.bars.length, 31);
  assert.deepEqual(c._point(4), [['.avg .n', '22,0°'], ['.avg .u', '5.10'], ['.cmp', '21,5° kuni 22,5°']]);
  c._select(4);
  press(c, 'open');
  assert.deepEqual([explore.get().kind, explore.get().day], ['day', at(2026, 10, 5)]);
  leave(c);
  assert.throws(() => new TrendCard().setConfig({ since: SINCE }), /series/);
});

// the boiler's electricity

const PART = { part: { statistic: 'boiler' }, consumption: 's:kwh', price: 's:price', since: { kwh: SINCE, price: SINCE }, foot: 'Küte oma elektrit ei mõõda' };
const dear = t => [18, 19].includes(hourOf(t));
const USE = { 's:kwh': t => (dear(t) ? 2 : 1), 's:price': t => (dear(t) ? 0.3 : 0.1), boiler: t => ([0, 1].includes(new Date(t).getUTCHours()) ? 1 : 0) };
const monthOf = t => { const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t).split('-').map(Number); return at(y, m, 1); };
const counter = t => {
  const tick = Math.floor(t / (2 * H)) * 2 * H;
  let v = 0;
  for (let h = monthOf(tick - 1); h < tick; h += H) v += USE.boiler(h);
  return v;
};
const hourly = ({ now = NOW, from = at(2026, 9, 12, 20), kwh = now, gone = () => false } = {}) => msg => Object.fromEntries(msg.statistic_ids.map(id => {
  const rows = [], end = Math.min(Date.parse(msg.end_time ?? iso(now)), id === 's:kwh' ? kwh : now);
  for (let t = Math.max(from, Math.ceil(Date.parse(msg.start_time) / H) * H); t + H <= end; t += H) {
    if (gone(t, id)) continue;
    rows.push(msg.types.includes('state') ? { start: t, state: counter(t) } : { start: t, change: USE[id](t), mean: USE[id](t) });
  }
  return [id, rows];
}));
const part = (state, opts = {}, now = NOW) => {
  const s = periodSpan(state, now, TZ), res = partSlots(load(partRequests(PART, s, now, TZ), hourly({ now, ...opts })), PART, s, now, TZ);
  return { s, res, view: periodView({ res }, PART, state, now, TZ) };
};

test('boiler: a whole month, its euros by the hour and what a kWh cost', () => {
  const { res, view } = part(on('month', at(2026, 10, 1)));
  assert.equal(res.slots.length, 31);
  near(sumOf(res.slots, 'kwh'), 62);
  near(sumOf(res.slots, 'eur'), 6.2);
  assert.ok(res.slots.every(s => Math.abs(s.price - 0.1) < 1e-9));
  assert.deepEqual(view.head[0], '62,0');
  // 31 days and an hour of the house: 24 kWh and 2 on each, the extra hour 1
  assert.equal(res.share, Math.round((62 / (31 * 26 + 1)) * 100));
  const c = periodMarkup(view, PART, PAL, null, TZ);
  assert.match(c, /8 % majast\. Küte oma elektrit ei mõõda/);
  assert.ok(!c.includes('kind-') && !c.includes('data-k="back"'));
  assert.match(c, /data-k="unit-cents"/);
});

test('boiler: a day is of two-hour bars, and nothing used is no bar', () => {
  const d = at(2026, 10, 15), { res, view } = part(on('day', d));
  assert.equal(res.slots.length, 12);
  assert.deepEqual(view.bars.filter(b => !b.empty).map(b => b.name), ['kell 02–04', 'kell 04–06']);
  assert.equal(res.slots[0].kwh, 0);
  const cents = part(on('day', d, 'cents')).view;
  assert.deepEqual(cents.bars.filter(b => b.v !== null).length, 2);
  assert.deepEqual(cents.stats.map(x => x.k), ['Odavaim', 'Kalleim', 'Keskmine']);
  assert.equal(part(on('day', at(2026, 10, 25))).res.slots.length, 13, 'a day of 25 hours ends in a bar of one');
  assert.match(view.stats[2].l, /kahe tunniga/);
});

test('boiler: the ticks not known yet are no slot, and the share is of the hours both have', () => {
  const now = at(2026, 11, 12, 11), { res } = part(on('day'), {}, now), known = res.slots.filter(s => s.kwh !== null);
  assert.ok(known.length < 6 && known.length >= 3);
  assert.ok(res.slots.slice(known.length).every(s => s.kwh === null && s.price === null));
  // the house's data ends before the boiler's use of the night: no share of what it has not
  assert.equal(part(on('day'), { kwh: at(2026, 11, 12, 2) }, now).res.share, 0);
  assert.equal(part(on('day'), { kwh: at(2026, 11, 11, 20) }, now).res.share, null);
});

test('boiler: an hour without a price is in the kWh and in no whole euro slot', () => {
  const gone = (t, id) => id === 's:price' && t === at(2026, 10, 15, 3), { res } = part(on('month', at(2026, 10, 1)), { gone });
  const s = res.slots[14];
  assert.deepEqual([s.kwh, s.whole.kwh, s.whole.eur, s.whole.price], [2, true, false, false]);
  near(s.eur, 0.1); near(s.price, 0.1);
  // what a kWh cost is of the kWh with a price, in the headline as in the bar
  const { head, stats } = part(on('month', at(2026, 10, 1), 'cents'), { gone }).view;
  assert.deepEqual([head, stats[2].v], [['10,0', 'senti/kWh, keskmiselt makstud'], '10,0']);
});

test('boiler: a day of nothing used is a zero, and has no price', () => {
  const idle = msg => Object.fromEntries(Object.entries(hourly()(msg)).map(([id, rows]) => [id, rows.map(r => ('state' in r ? { ...r, state: 5 } : r))]));
  const s = periodSpan(on('day', at(2026, 10, 15)), NOW, TZ), res = partSlots(load(partRequests(PART, s, NOW, TZ), idle), PART, s, NOW, TZ);
  const view = unit => periodView({ res }, PART, on('day', at(2026, 10, 15), unit), NOW, TZ);
  assert.deepEqual([view('kwh').head[0], view('cents').head, view('cents').msg], ['0,0', ['–', 'senti/kWh, keskmiselt makstud'], '']);
  assert.ok(view('cents').bars.every(b => b.empty && b.text === '–'));
});

test('boiler: the pairs of a day whose clock goes forward are named by the clock', () => {
  const t = at(2026, 3, 29), slots = [{ t: t + 2 * H, end: t + 4 * H }, { t, end: t + 2 * H }];
  assert.deepEqual(slots.map(s => cards.slotName(s, 'hour', 'day', TZ)), ['kell 02–05', 'kell 00–02']);
});

test('boiler: before its data there is no request, and the first day is whole', () => {
  assert.deepEqual(partRequests(PART, span('month', at(2026, 7, 1)), NOW, TZ), {});
  const v = part(on('month', at(2026, 8, 1)));
  assert.ok(v.view.msg);
  const sep = part(on('month', at(2026, 9, 1))).res;
  assert.deepEqual(sep.slots.map(s => s.kwh).slice(10, 14), [null, null, 2, 2]);
});

test('boiler: two whole months are compared, a part of one is not', () => {
  const now = Date.parse('2026-12-10T09:00:00Z');
  assert.match(part(on('month', at(2026, 11, 1)), {}, now).view.sub, /^−2,0 kWh võrreldes/);
  assert.match(part(on('month', at(2026, 10, 1)), {}, now).view.sub, /^(?!.*võrreldes)/);
});

test('boiler: a year is asked for alone, and only its slots are kept', async () => {
  const asked = [], c = await cardOf(PeriodCard, { ...PART }, on('year', at(2026, 10, 1)), msg => { asked.push(msg); return hourly({ now: Date.now() })(msg); });
  assert.equal(c._view.bars.length, 12);
  assert.deepEqual(Object.keys(c._data.res).sort(), ['before', 'share', 'slots']);
  assert.equal(asked.length, 3);
  press(c, 'unit-eur');
  assert.equal(explore.get().unit, 'eur');
  press(c, 'back');
  assert.equal(explore.get().day, at(2026, 10, 1), 'the period is another card\'s');
  leave(c);
  assert.throws(() => new PeriodCard().setConfig({ part: PART.part }), /consumption/);
});

// what the recovery pays

const PAY = { recovered: 'back', used: 'fan', heater: 'heat', price: 's:price', since: SINCE };
const FAN = { back: t => (t === at(2026, 10, 7, 12) ? -1 : 1), fan: () => 0.05, heat: t => (t === at(2026, 11, 2, 3) ? 1.5 : 0), 's:price': USE['s:price'] };
const fans = ({ now = NOW, gone = () => false } = {}) => msg => Object.fromEntries(msg.statistic_ids.map(id => {
  const out = new Map(), edge = t => {
    if (msg.period === 'hour') return t;
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(t).split('-').map(Number);
    return msg.period === 'day' ? at(y, m, d) : at(y, m, 1);
  };
  for (let t = Math.max(at(2026, 9, 12, 20), Date.parse(msg.start_time)); t + H <= now && t < Date.parse(msg.end_time); t += H) {
    if (gone(t, id)) continue;
    const e = edge(t), r = out.get(e) || { start: e, change: 0 };
    out.set(e, { start: e, change: r.change + FAN[id](t), mean: FAN[id](t) });
  }
  return [id, [...out.values()]];
}));
const pay = (kind, day, unit = 'back', opts = {}, now = NOW) => {
  const s = span(kind, day, now), res = paySlots(load(payRequests(PAY, s, now, TZ), fans({ now, ...opts })), PAY, s, now, TZ);
  return { res, view: payView({ res }, PAY, unit, s, now, TZ) };
};

test('payback: the heat for a kWh, net of the hour that went backwards', () => {
  const { res, view } = pay('month', at(2026, 10, 1)), hours = 31 * 24 + 1;
  near(sumOf(res.slots, 'back'), hours - 2);
  near(sumOf(res.slots, 'used'), hours * 0.05);
  near(sumOf(res.slots, 'eur'), 0.05 * ((hours - 62) * 0.1 + 62 * 0.3));
  assert.deepEqual(view.head, ['19,9', 'kWh soojust 1 kWh elektrist']);
  assert.deepEqual(view.stats.map(s => [s.k, s.v]), [['Tagasi', '743 kWh'], ['Elekter', '37,3 kWh'], ['€', '4,35 €']]);
  assert.match(pay('day', at(2026, 10, 7)).view.head[0], /^18,3$/);
});

test('payback: its bars are of its own choice, and a slot without either counter is none', () => {
  assert.equal(pay('month', at(2026, 10, 1), 'used').view.bars[0].text, '1,20');
  assert.equal(pay('month', at(2026, 10, 1), 'eur').view.unitName, '€');
  const gone = (t, id) => id === 'back' && t >= at(2026, 10, 15) && t < at(2026, 10, 16), { res, view } = pay('month', at(2026, 10, 1), 'back', { gone });
  assert.deepEqual([res.slots[14].back, res.slots[14].used, view.bars[14].v], [null, null, null]);
  assert.equal(pay('day', at(2026, 10, 7)).view.bars[12].empty, true, 'nothing is drawn below zero');
});

test('payback: the reheater shows in the period it used anything', () => {
  near(pay('month', at(2026, 11, 1)).res.heater, 1.5);
  assert.equal(pay('month', at(2026, 10, 1)).res.heater, 0);
  assert.equal(pay('day', at(2026, 11, 3)).res.heater, 0);
});

test('payback: a ratio is compared with whole slots of both', () => {
  const now = Date.parse('2026-12-10T09:00:00Z');
  assert.match(pay('month', at(2026, 11, 1), 'back', {}, now).view.sub, /\+0,1/);
  assert.match(pay('month', at(2026, 9, 20)).view.sub, /Andmed algavad 13\.9/);
  assert.deepEqual(payRequests(PAY, span('month', at(2026, 7, 1)), NOW, TZ), {});
  assert.ok(pay('month', at(2026, 8, 1)).view.msg);
  assert.ok(payView({ error: true }, PAY, 'back', span('month'), NOW, TZ).msg);
});

test('payback: an hour without a price is out of the euros alone', () => {
  const gone = (t, id) => id === 's:price' && t === at(2026, 10, 15, 3), now = Date.parse('2026-12-10T09:00:00Z');
  const dim = unit => pay('month', at(2026, 10, 1), unit, { gone }).view.bars[14].dim;
  assert.deepEqual([dim('back'), dim('used'), dim('eur')], [false, false, true]);
  assert.match(pay('month', at(2026, 11, 1), 'back', { gone }, now).view.sub, /eelmise/);
});

test('payback: the year has the heat of the hours it has the electricity of', () => {
  const { res } = pay('year', at(2026, 11, 1)), hours = (from, to) => (to - from) / H;
  near(res.slots[8].back, hours(at(2026, 9, 13), at(2026, 10, 1)));
  near(res.slots[8].used, 0.05 * hours(at(2026, 9, 13), at(2026, 10, 1)));
  assert.ok(!res.slots[8].whole);
  near(res.slots[9].back, pay('month', at(2026, 10, 1)).res.slots.reduce((a, s) => a + s.back, 0));
});

test('payback card: its buttons are its own, not the page\'s unit', async () => {
  const c = await cardOf(PaybackCard, { ...PAY }, on('month', at(2026, 10, 1), 'cents'), fans({ now: Date.now() }));
  assert.match(html(c), /data-k="unit-back" aria-pressed="true"/);
  press(c, 'unit-eur');
  assert.match(html(c), /data-k="unit-eur" aria-pressed="true"/);
  assert.equal(explore.get().unit, 'cents');
  assert.ok(!html(c).includes('Järelküte'));
  explore.set(on('month', at(2026, 11, 1), 'cents'));
  await settle(); await settle();
  assert.match(html(c), /Järelküte võttis 1,5 kWh/);
  leave(c);
  const asked = [], y = await cardOf(PaybackCard, { ...PAY }, on('year', at(2026, 10, 1)), msg => { asked.push(msg); return fans({ now: Date.now() })(msg); });
  assert.deepEqual(Object.keys(y._data.res).sort(), ['before', 'heater', 'slots']);
  leave(y);
});
