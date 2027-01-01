// The house page's pure helpers (ADR-023): what its places say, where its camera stands and which colours its words take.
// Run from the repo root: node --test tests/cards/cards-page.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALARMS, FAULTS, NOW, TZ, calm, cards, st } from './cards-harness.mjs';

const {
  HousePage, PLACES, VIEWS, TOKENS, alerts, binDue, carLate, carSays, cheapest, daySpans, doorsNow, frameOf, houseStrip, insetOf, isWide, look, lookDark, lookVars, momentOf, motionSpans,
  dayRows, dayStarts, nextRain, openDoors, rainSection, spentCells, placeIn, placeOf, priceList, priceSection, runsOf, sessionsRequest, trendAsks, periodSpan, words
} = cards;
const w = words('et'), h = { ...w.house, tomorrow: w.tomorrow };
const HOUR = 3600e3, at = (hours, p, cond = p ? 'rainy' : 'cloudy') => ({ t: NOW + hours * HOUR, p, temp: 5, cond });

test('the next rain: when it begins, when it ends, dry hours, and nothing without a forecast', () => {
  // NOW is 16:00 in the house's zone
  assert.equal(nextRain([at(0, 0), at(1, 0), at(2, 0.3)], h, TZ), 'vihm algab kell 18');
  assert.equal(nextRain([at(0, 0), at(3, 0.3, 'snowy')], h, TZ), 'lumi algab kell 19');
  // rain by the amount alone has no kind
  assert.equal(nextRain([at(0, 0), at(1, 0.1, 'cloudy')], h, TZ), 'sadu algab kell 17');
  assert.equal(nextRain([at(0, 0.3), at(1, 0.2), at(2, 0)], h, TZ), 'sajab kella 18ni');
  assert.equal(nextRain([at(0, 0.3), at(1, 0.2)], h, TZ), 'sajab');
  assert.equal(nextRain([at(0, 0), at(1, 0)], h, TZ), 'lähitundidel kuiv');
  // it falls although the forecast has none
  assert.equal(nextRain([at(0, 0), at(1, 0)], h, TZ, true), 'sajab kella 17ni');
  assert.equal(nextRain([], h, TZ), '');
});

test('the washing\'s cheapest window by its sensor, today or tomorrow, null without one', () => {
  const conf = { entity: 'sensor.wash', hours: 4 }, of = s => cheapest({ 'sensor.wash': st(s) }, conf, h, NOW, TZ);
  assert.equal(of('2026-11-12T19:00:00Z').text, 'Pesu kell 21–01');
  assert.equal(of('2026-11-12T19:00:00Z').later, false);
  const next = of('2026-11-13T00:00:00Z');
  assert.deepEqual([next.text, next.later, next.end - next.start], ['Pesu homme 02–06', true, 4 * HOUR]);
  assert.equal(of('unavailable'), null);
  assert.equal(cheapest({}, conf, h, NOW, TZ), null);
});

test('the price bars mark the hour now and the window, and start above nothing so that a flat day still shows', () => {
  const start = Date.parse('2026-11-11T22:00:00Z');
  const prices = Array.from({ length: 24 }, (_, i) => ({ s: (start + i * HOUR) / 1000, t: 0.2 + i / 1000 }));
  const states = { 'sensor.fc': st('ok', { prices }) }, r = priceList(states, { forecast: 'sensor.fc', bands: [0.15, 0.25] }, NOW, { start: start + 2 * HOUR, end: start + 4 * HOUR });
  assert.equal(r.list.filter(b => b.c === 'var(--ink)').length, 1);
  assert.equal(r.list.filter(b => b.c === 'var(--good)').length, 2);
  assert.ok(r.base > 0 && r.base < Math.min(...r.list.map(b => b.v)));
  assert.equal(priceList({}, { forecast: 'sensor.fc', bands: [0.15, 0.25] }, NOW, null), null);
});

test('a tapped hour says its price in cents, in the big number and to a screen reader', t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const start = Date.parse('2026-11-11T22:00:00Z'), prices = Array.from({ length: 24 }, (_, i) => ({ s: (start + i * HOUR) / 1000, t: i === 3 ? 0.183 : 0.2 }));
  const price = { level: 'sensor.level', forecast: 'sensor.fc', bands: [0.15, 0.25], windows: [{ entity: 'sensor.wash', name: 'Pesu', hours: 4 }], tomorrow: 'sensor.tomorrow', ready: 'binary_sensor.ready' };
  const hass = { config: { time_zone: TZ }, states: { 'sensor.level': st('keskmine', { arvel: 20, senti: 9 }), 'sensor.fc': st('ok', { prices }) } };
  for (const [lang, said] of [['et', '18,3 senti/kWh'], ['en', '18.3 cents/kWh']]) {
    const page = Object.assign(Object.create(HousePage.prototype), { _hass: hass, _config: { energia: { price } }, _w: words(lang), _lang: lang, _ui: {}, _acts: new Map(), _points: new Map(), _sel: { k: 'price', j: 3 } });
    const html = priceSection(page._x()), [, v, unit] = html.match(/<b class="n">([^<]*)<\/b><i>([^<]*)<\/i>/);
    assert.equal(`${v} ${unit}`, said);
    assert.equal(html.match(/aria-valuetext="([^"]*)"/)[1], said);
  }
});

// the page over made-up states, its loads answered from `res`
const pageOn = (states, config, res = null, lang = 'et') => Object.assign(Object.create(HousePage.prototype), {
  _hass: { config: { time_zone: TZ }, states }, _config: config, _w: words(lang), _lang: lang, _ui: {}, _acts: new Map(), _points: new Map(), _size: { wide: true }, _load: k => (res && res[k] ? { res: res[k] } : null)
})._x();

test("the rain now is the sensor's fifteen minutes as an hour's, the forecast's hour as it is", t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const conf = { ou: { weather: { entity: 'weather.home', hours: 14, rain: 'sensor.rain', cells: [] } } };
  const forecast = p => ({ forecast: { response: { 'weather.home': { forecast: [{ datetime: new Date(NOW).toISOString(), precipitation: p, temperature: 5, condition: 'rainy' }] } } } });
  const big = (state, p, lang) => rainSection(pageOn({ 'sensor.rain': st(state) }, conf, forecast(p), lang)).match(/class="s">([^<]*)</)[1];
  assert.match(big('0.3', 0.5), /^1,2 mm tunnis/);
  assert.match(big('0.3', 0.5, 'en'), /^1.2 mm an hour/);
  assert.match(big('0', 0.5), /^0,5 mm tunnis/);
});

const ENERGY = { energia: { consumption: 'x:use', cost: 'x:cost', today: { entity: 'sensor.today', name: 'Täna' }, yesterday: { entity: 'sensor.yday', name: 'Eile' } }, front: { price: { spent: [{ entity: 'sensor.yday', name: 'Eile' }, { entity: 'sensor.month', name: 'Sel kuul' }] } } };
const used = (today, yday, month = '90') => ({ 'sensor.today': st(today, { kulu: today === '0.0' ? '0,00 €' : '1,10 €' }), 'sensor.yday': st(yday, { kulu: yday === '0.0' ? '0,00 €' : '2,61 €' }), 'sensor.month': st(month, { kulu: month === '0' ? '0,00 €' : '9,00 €' }) });
// the meter's hours up to `hours` from the start of today
const upTo = (hours, cost = hours) => { const last = n => [{ start: dayStarts(1, NOW, TZ)[0] + (n - 1) * HOUR, change: 0.4 }]; return { cutoff: { cutoff: { 'x:use': last(hours) }, costCutoff: { 'x:cost': last(cost) } } }; };
const rowsOf = html => html.split('class="row"').slice(1).map(r => r.replace(/^[^>]*>/, '').replace(/<[^>]+>/g, '|').split('|').filter(x => x && !x.startsWith('<')));

test('a day without meter data says so instead of zero, and yesterday says when its hours are late', t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const rows = (states, res) => rowsOf(dayRows(pageOn(states, ENERGY, res)));
  assert.deepEqual(rows(used('0.0', '18.4'), upTo(-3)), [['Täna', 'Tänased andmed pole veel kohal', '–'], ['Eile', 'andmed hilinevad', '2,61 €, 18,4 kWh']]);
  assert.deepEqual(rows(used('9.2', '18.4'), upTo(8)), [['Täna', '1,10 €, 9,2 kWh'], ['Eile', '2,61 €, 18,4 kWh']]);
  assert.deepEqual(rows(used('0.0', '0.0'), {}), [['Täna', 'Tänased andmed pole veel kohal', '–'], ['Eile', 'andmed hilinevad', '–']]);
  // the hours are not read yet: what the sensors say stands
  assert.deepEqual(rows(used('9.2', '18.4')), [['Täna', '1,10 €, 9,2 kWh'], ['Eile', '2,61 €, 18,4 kWh']]);
  assert.deepEqual(rows(used('unavailable', 'unknown')), [['Täna', '–'], ['Eile', '–']]);
});

test("the front's spent euros follow the same rule, and a month that begins today has none yet", t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const cells = (states, res) => spentCells(pageOn(states, ENERGY, res)).map(c => [c.value, c.note]);
  assert.deepEqual(cells(used('0.0', '18.4'), upTo(-3)), [['2,61 €', 'andmed hilinevad'], ['9,00 €', '']]);
  assert.deepEqual(cells(used('0.0', '0.0', '0'), {}), [['–', 'andmed hilinevad'], ['–', 'andmed hilinevad']]);
  assert.deepEqual(cells(used('9.2', '18.4'), upTo(8)), [['2,61 €', ''], ['9,00 €', '']]);
  // the cost's own hours are late, no hour came in two days, or the cost itself is not there
  assert.equal(cells(used('9.2', '18.4'), upTo(8, -3))[0][1], 'andmed hilinevad');
  assert.equal(cells(used('9.2', '18.4'), { cutoff: { cutoff: {}, costCutoff: {} } })[0][1], 'andmed hilinevad');
  assert.equal(cells({ ...used('9.2', '18.4'), 'sensor.yday': st('18.4', { kulu: '0,00 €' }) }, upTo(8))[0][0], '–');
  t.mock.timers.setTime(Date.parse('2026-12-01T00:30:00Z'));
  // a month's first kWh is less than a whole one
  assert.deepEqual(cells({ ...used('0.4', '18.4'), 'sensor.month': st('0', { kulu: '0,06 €' }) })[1], ['0,06 €', '']);
  assert.deepEqual(cells(used('0.0', '18.4', '0'))[1], ['–', 'Tänased andmed pole veel kohal']);
});

test('a door is said once it has stood open ten minutes', () => {
  const door = (state, minutes) => ({ state, attributes: {}, last_changed: new Date(NOW - minutes * 60e3).toISOString() });
  const conf = [{ entity: 'binary_sensor.a', name: 'A' }, { entity: 'binary_sensor.b', name: 'B' }, { entity: 'binary_sensor.c', name: 'C' }];
  const out = openDoors({ 'binary_sensor.a': door('on', 25), 'binary_sensor.b': door('on', 4), 'binary_sensor.c': door('off', 90) }, conf, NOW);
  assert.deepEqual(out.map(d => [d.name, d.minutes]), [['A', 25]]);
});

const CAR = { lock: 'lock.car', at: 'device_tracker.car', late: { from: 21, until: 7 }, shut: [{ entity: 'binary_sensor.doors', name: 'uksed' }, { entity: 'binary_sensor.boot', name: 'tagaluuk' }] };

test('the car is said to be unlocked at home from nine to seven, and only when that is known', () => {
  const late = (t, lock = 'unlocked', where = 'home') => carLate({ 'lock.car': st(lock), 'device_tracker.car': st(where) }, CAR, Date.parse(t), TZ);
  assert.deepEqual(['2026-11-12T18:59:00Z', '2026-11-12T19:00:00Z', '2026-11-13T04:59:00Z', '2026-11-13T05:00:00Z'].map(t => late(t)), [false, true, true, false]);
  const night = '2026-11-12T20:00:00Z';
  assert.deepEqual([late(night, 'locked'), late(night, 'unavailable'), late(night, 'unlocked', 'not_home'), late(night, 'unlocked', 'unavailable')], [false, false, false, false]);
  assert.equal(carLate({}, CAR, Date.parse(night), TZ), false);
  assert.equal(carLate({}, undefined, Date.parse(night), TZ), false);
});

test('the car is shut only when every door says so, and names what is open', () => {
  const says = (doors, boot, where = 'home') => carSays({ 'device_tracker.car': st(where), 'binary_sensor.doors': st(doors), 'binary_sensor.boot': st(boot) }, CAR, w, 'et');
  assert.equal(says('off', 'off'), 'kodus, uksed ja aknad kinni');
  assert.equal(says('off', 'on', 'not_home'), 'eemal, lahti on tagaluuk');
  assert.equal(says('on', 'unknown'), 'kodus, lahti on uksed');
  assert.equal(says('off', 'unavailable', 'unavailable'), 'uste ja akende seis pole teada');
});

test('what waits for someone stands under the faults and over what is only so', () => {
  const states = { 'binary_sensor.leak': st('on'), 'alarm_control_panel.shed': st('armed_away') };
  const conf = { alarms: [{ entity: 'alarm_control_panel.shed', name: 'Kuur' }], faults: [{ entity: 'binary_sensor.leak', name: 'Leke' }], late: [], system: [] };
  assert.deepEqual(alerts(states, conf, w, 'et', [{ key: 'car-late', tone: 'warn', text: '' }]).map(a => a.tone), ['bad', 'warn', 'note']);
});

test('the bin is asked for on its evening and the morning after, until it is out', () => {
  const bin = { entity: 'input_boolean.bin', day: 4, from: 19, until: 8 }, due = (t, s = 'off') => binDue({ 'input_boolean.bin': st(s) }, bin, Date.parse(t), TZ);
  // 2026-11-12 is a Thursday
  assert.equal(due('2026-11-12T16:59:00Z'), false);
  assert.equal(due('2026-11-12T17:00:00Z'), true);
  assert.equal(due('2026-11-13T05:30:00Z'), true);
  assert.equal(due('2026-11-13T06:00:00Z'), false);
  assert.equal(due('2026-11-12T18:00:00Z', 'on'), false);
  assert.equal(due('2026-11-12T18:00:00Z', 'unavailable'), false);
  assert.equal(binDue({}, undefined, NOW, TZ), false);
});

test('what needs someone stands worst first: a fire over a set alarm, late data last', () => {
  const [late, faults] = [FAULTS.filter(f => f.bad), FAULTS.filter(f => !f.bad)], conf = { alarms: ALARMS, faults, late, system: [] };
  const said = over => alerts(calm(over), conf, w, 'et').map(a => [a.tone, a.entity]);
  assert.deepEqual(said({ 'alarm_control_panel.garaaz': st('disarmed') }), []);
  assert.deepEqual(said({ 'binary_sensor.smoke': st('on'), 'binary_sensor.fresh': st('off') }), [
    ['bad', 'binary_sensor.smoke'], ['note', 'alarm_control_panel.garaaz'], ['note', 'binary_sensor.fresh']
  ]);
  assert.deepEqual(said({ 'alarm_control_panel.maja': st('triggered'), 'binary_sensor.smoke': st('on') })[0], ['bad', 'alarm_control_panel.maja']);
  // a value is said once
  const low = alerts(calm({ 'sensor.phone': st('25', { unit_of_measurement: '%' }) }), { alarms: [], faults: [], late: [], system: [{ entity: 'sensor.phone', name: 'Telefon', value: true, ok: { above: 30 } }] }, w, 'et');
  assert.deepEqual(low.map(a => [a.tone, a.text]), [['note', 'Telefon: 25 %']]);
});

test('the doors in one line, an open one warned of while the alarm is set', () => {
  const conf = { alarms: ALARMS, doors: [{ entity: 'binary_sensor.a', name: 'Välisuks' }, { entity: 'binary_sensor.b', name: 'Tagauks' }] };
  const of = (a, b, alarm = 'disarmed') => doorsNow({ 'binary_sensor.a': st(a), 'binary_sensor.b': st(b), 'alarm_control_panel.maja': st(alarm) }, conf, { 'binary_sensor.a': [NOW - HOUR], 'binary_sensor.b': [] }, w, 'et', NOW, TZ);
  assert.equal(of('off', 'off').text, 'Uksed kinni');
  assert.equal(of('off', 'off').rows[1].last, 'avati üle nädala tagasi');
  assert.deepEqual([of('on', 'off').text, of('on', 'off').bad], ['Välisuks lahti', false]);
  assert.equal(of('on', 'off', 'armed_home').bad, true);
  assert.deepEqual([of('off', 'unavailable').text, of('off', 'unavailable').bad], ['Tagauks ei vasta', true]);
});

test('motion as spans of the clock\'s half hours over a day, neighbours joined, the last one running now', () => {
  // NOW is on the hour, so the lane ends half an hour on
  const day = 24 * HOUR, from = NOW + HOUR / 2 - day, times = [from + HOUR / 4, from + 0.75 * HOUR, from + 10 * HOUR, from - HOUR];
  const spans = motionSpans(times, NOW);
  assert.equal(spans.length, 2);
  assert.deepEqual([spans[0].from, spans[0].to], [0, HOUR / day]);
  // ten minutes on, nothing has moved
  assert.deepEqual(motionSpans(times, NOW + 600e3), spans);
  assert.equal(motionSpans([NOW], NOW)[0].to, 1);
});

test("a day's sessions as shares of it, and the past day's list asked for at its last minute", () => {
  const list = daySpans([{ start: NOW, end: null, app: 'B' }], [{ name: 'A' }, { name: 'B' }], NOW - HOUR, NOW + 3 * HOUR, NOW + HOUR);
  assert.deepEqual(list, [{ from: 0.25, to: 0.5, c: 'var(--s2)' }]);
  const m = sessionsRequest('sensor.tv', NOW);
  assert.deepEqual([m.start_time, m.end_time, m.no_attributes], [new Date(NOW - 60e3).toISOString(), new Date(NOW).toISOString(), false]);
});

const MODEL = { ceiling: 2.6, rooms: [{ rects: [[0, 0, 6, 4]] }, { rects: [[6.2, 0, 10, 8]] }, { rects: [[30, 0, 34, 4]] }, { floor: 'paving', rects: [[-5, -9, 12, 0]] }], devices: [{ role: 'pergola-light', pos: [3, 2, 9] }] };

test('a view frames the house without its outbuildings and paving, its street side or its pergola', () => {
  assert.deepEqual(frameOf('rooms', MODEL).slice(0, 4), [0, 0, 10, 8]);
  assert.deepEqual(frameOf('street', MODEL).slice(0, 4), [0, 0, 10, 8 * 0.3]);
  assert.deepEqual(frameOf('pergola', MODEL), [1.5, 7, 5.5, 14, 3, 0]);
  // a house without a pergola or rooms is framed whole
  assert.equal(frameOf('pergola', { rooms: MODEL.rooms }), undefined);
  assert.equal(frameOf('rooms', {}), undefined);
  // Maja shows the whole plot where there is room beside it, the buildings, outbuildings too, on an upright phone, and the
  // house with the yard next to it on a large screen
  assert.equal(placeOf(VIEWS.maja, MODEL, false), 'home');
  assert.deepEqual(placeOf(VIEWS.maja, MODEL).box, [1, -9, 33, 2, 3, 0]);
  const { box, azimuth, elevation } = placeOf({ ...VIEWS.maja, ...VIEWS.maja.large }, MODEL, false);
  assert.deepEqual([azimuth, elevation, ...box.slice(0, 4)], [25, 27, -11, -7, 15, 15]);
  assert.equal('box' in placeOf(VIEWS.ou, {}), false);
  assert.deepEqual(placeOf(VIEWS.toad, MODEL).box.slice(0, 4), [0, 0, 10, 8]);
});

test('the sheet takes the foot of a phone, the panel the side of a wide screen', () => {
  assert.deepEqual([isWide(390, 844), isWide(844, 390), isWide(1480, 924), isWide(820, 1180)], [false, true, true, false]);
  assert.equal(insetOf({ place: 'kliima', wide: false, width: 390, height: 800, sheet: 0.5, front: 200 }).bottom, 376);
  assert.equal(insetOf({ place: 'maja', wide: false, width: 390, height: 800, sheet: 1, front: 200 }).bottom, 200);
  const side = insetOf({ place: 'kliima', wide: true, width: 1480, height: 924, sheet: 0.5, front: 0 });
  assert.ok(side.right > 432 && !side.bottom);
  assert.deepEqual(insetOf({ place: 'maja', wide: true, width: 1480, height: 924, sheet: 1, front: 0, side: true }).right, side.right);
});

test('the address names a place, and anything else none', () => {
  assert.deepEqual(['#kliima', '#', '', undefined, '#settings'].map(placeIn), ['kliima', null, null, null, null]);
  assert.deepEqual(PLACES, ['maja', 'toad', 'kliima', 'energia', 'ou']);
});

test('the words follow the light on the house: dark by night, light by day, and always light ones over Foto', () => {
  assert.deepEqual([['baked', true], ['baked', false], ['photo', true], ['photo', false]].map(([look, night]) => lookDark({ look, night })), [true, false, true, true]);
  assert.deepEqual(Object.keys(TOKENS.day), Object.keys(TOKENS.night));
  assert.ok(lookVars(true).includes(`--ink:${TOKENS.night.ink}`));
  assert.ok(lookVars(false).includes(`--ink:${TOKENS.day.ink}`));
});

// WCAG contrast of two hex colours
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('every word reads on the sheet by day and by night, and a chart colour stands out from it', () => {
  for (const t of Object.values(TOKENS)) {
    for (const k of ['ink', 'ink2', 'good', 'warn']) assert.ok(contrast(t[k], t.solid) >= 4.5, k);
    for (const k of ['s1', 's2', 's3']) assert.ok(contrast(t[k], t.solid) >= 3, k);
  }
});

test('a line breaks where readings are missing and stays within its period', () => {
  const span = { start: 0, end: 10 * HOUR }, row = (i, mean) => ({ start: i * HOUR, mean });
  const runs = runsOf([row(-1, 9), row(0, 1), row(1, 2), row(5, 3), row(6, null), row(10, 9)], span, HOUR);
  assert.deepEqual(runs, [[[0.05, 1], [0.15, 2]], [[0.55, 3]]]);
  assert.deepEqual(runsOf(undefined, span, HOUR), []);
});

test("a week's line is drawn from hours, a month's from its days alone", () => {
  const conf = { since: '2026-09-13', series: [{ statistic: 'sensor.t' }] }, ask = kind => trendAsks(conf, periodSpan({ kind, day: null, touched: true }, NOW, TZ));
  assert.deepEqual([ask('week').rows.period, ask('week').fine.period], ['day', 'hour']);
  assert.deepEqual([ask('year').rows.period, ask('year').fine.period], ['month', 'week']);
  assert.equal(ask('month').fine, undefined);
});

test('data once in stands while a new hour\'s answer fails, which is asked for again only after a minute', async t => {
  const page = Object.create(HousePage.prototype), settle = () => new Promise(r => setImmediate(r));
  let asked = 0, fail = false;
  Object.assign(page, { _loads: new Map(), _later() {}, _hass: { callWS: () => { asked++; return fail ? Promise.reject(new Error('busy')) : Promise.resolve({ n: asked }); } } });
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const load = hour => page._load('k', () => ({ a: { type: 'one' }, b: { type: 'two' } }), { hour, direct: true, reduce: r => r.a.n + r.b.n });
  assert.equal(load(1), null);
  await settle();
  assert.deepEqual([load(1).res, asked], [3, 2]);
  fail = true;
  load(2);
  await settle();
  for (let i = 0; i < 50; i++) load(2);
  await settle();
  assert.deepEqual([load(2).res, load(2).error, asked], [3, false, 4]);
  t.mock.timers.tick(61e3);
  fail = false;
  load(2);
  await settle();
  assert.deepEqual([load(2).res, asked], [11, 6]);
});

test('the moment picked: now is null, an hour is today\'s, a season its middle day at the hour it is', () => {
  const now = new Date(2026, 11, 24, 12, 50).getTime(), of = when => { const d = momentOf(when, now); return d && [d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]; };
  assert.equal(of({}), null);
  assert.equal(of(undefined), null);
  assert.deepEqual(of({ q: 0 }), [11, 24, 0, 0]);
  assert.deepEqual(of({ q: 88 }), [11, 24, 22, 0]);
  assert.deepEqual(of({ season: 'summer' }), [6, 1, 12, 45]);
  assert.deepEqual(of({ q: 88, season: 'spring' }), [3, 20, 22, 0]);
});

test('Õu\'s strip: the scene in both languages, nothing before the house stands, an item in its place', () => {
  const layers = ['markers', 'trees', 'car', 'surroundings', 'future', 'winter'].map(id => ({ id, on: id === 'trees' }));
  for (const lang of ['et', 'en']) {
    const w = words(lang), x = { now: NOW, w, look, ui: {}, scene: () => ({ layers, season: 'winter', today: 'winter' }), on: k => `data-k="${k}"`, slide() {}, set() {}, layer() {}, moment() {} };
    const [strip] = houseStrip(x);
    for (const t of [w.house.model.now, ...Object.values(w.house.model.seasons), w.house.model.layers.future, w.house.model.layers.surroundings, w.house.model.roof]) assert.ok(strip.includes(t), t);
    // the devices are Toad's, and the season has its own choice
    assert.ok(!/undefined|m-markers/.test(strip));
    assert.equal(strip.split('"m-winter"').length, 2);
    assert.deepEqual(houseStrip({ ...x, scene: () => null }), []);
    const it = { title: 'Tub <1>', sub: 'Plan', facts: ['A & B'], empty: null, pv: null };
    const [card] = houseStrip({ ...x, ui: { item: 'tub' }, item: () => it });
    assert.ok(/Tub &(lt|#60);1/.test(card) && /A &(amp|#38); B/.test(card) && !card.includes('m-time'));
  }
});

test('the sheet drawn down leaves the house all but its foot', () => {
  assert.deepEqual(insetOf({ place: 'ou', wide: false, width: 390, height: 844, sheet: 0.535, front: 0, low: 266 }), { top: 76, bottom: 266 });
  assert.equal(insetOf({ place: 'ou', wide: true, width: 1480, height: 924, sheet: 0.535, front: 0, low: 84 }).right, undefined);
  // the lot whole on a wide screen, without its corners on an upright one
  const model = { rooms: [{ rects: [[0, 0, 10, 8]] }], site: { lot: [[-10, -10], [30, -10], [30, 40], [-10, 40]] } }, view = { ...VIEWS.ou, ...VIEWS.ou.low };
  assert.deepEqual(placeOf(view, model, false).box, [-10, -10, 30, 40, 0, 0]);
  const box = placeOf(view, model).box;
  assert.ok(box[0] > -10 && box[2] < 30 && box[1] > -10 && box[3] < 40);
  assert.deepEqual(placeOf(view, { rooms: model.rooms }, false).box.slice(0, 4), [0, 0, 10, 8]);
  // the settings over it take their side again
  assert.ok(insetOf({ place: 'ou', wide: true, width: 1480, height: 924, sheet: 0.535, front: 0, side: true, low: 84 }).right > 300);
});
