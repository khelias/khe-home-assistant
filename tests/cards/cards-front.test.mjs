// Tests of front-page card helpers (price bars, tiles, palette) and languages (ADR-012).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { cards as A3, st, CONF, calm } from './cards-harness.mjs';

const { initials, compact, priceBars, priceLevel, tileState, tileActive, tileAction, modeAction, palette, joinEt, formatNumber, stateWord } = A3;

test('the Estonian list join', () => {
  assert.equal(joinEt([]), '');
  assert.equal(joinEt(['a']), 'a');
  assert.equal(joinEt(['a', 'b']), 'a ja b');
  assert.equal(joinEt(['a', 'b', 'c']), 'a, b ja c');
});

test('initials: one letter, two where first letters clash, at the first letter that differs', () => {
  assert.deepEqual(initials(['Mari', 'Jaan']), ['M', 'J']);
  assert.deepEqual(initials(['Mari', 'Marta', 'Jaan']), ['Mi', 'Mt', 'J']);
  assert.deepEqual(initials(['Jaan', 'Mart', 'Margit', 'Liis']), ['J', 'Mt', 'Mg', 'L']);
  // a pair already given goes to the name's next free letter
  assert.deepEqual(initials(['Mari', 'Marta', 'Mia']), ['Mi', 'Mt', 'Ma']);
  assert.deepEqual(initials(['Ann', 'Ann']), ['An', 'An']);
  assert.deepEqual(initials(['Ülle', 'Ühe']), ['Ül', 'Üh']);
});

test('compact: initials home and away, the alarms by state, then the faults that are on', () => {
  const list = compact(calm(), CONF);
  assert.deepEqual(list.map(c => c.key), ['p:person.mari', 'p:person.jaan', 'a:alarm_control_panel.maja', 'a:alarm_control_panel.garaaz']);
  const by = k => list.find(c => c.key === k);
  assert.deepEqual([by('p:person.mari').text, by('p:person.mari').cls, by('p:person.mari').label], ['M', 'ok', 'Mari kodus']);
  assert.deepEqual([by('p:person.jaan').text, by('p:person.jaan').cls, by('p:person.jaan').label], ['J', '', 'Jaan eemal']);
  assert.equal(compact(calm({ 'person.jaan': st('unavailable') }), CONF)[1].label, 'Jaan pole teada');
  assert.deepEqual([by('a:alarm_control_panel.maja').cls, by('a:alarm_control_panel.maja').icon, by('a:alarm_control_panel.maja').label], ['', 'shield', 'Maja valveta']);
  assert.deepEqual([by('a:alarm_control_panel.garaaz').cls, by('a:alarm_control_panel.garaaz').icon], ['ok', 'shield-check']);
  assert.equal(compact(calm({ 'alarm_control_panel.maja': st('triggered') }), CONF)[2].cls, 'bad');
  // a fault shows only while it is on, last, in red with its name
  const faulty = compact(calm({ 'binary_sensor.vent': st('on'), 'binary_sensor.fresh': st('off') }), CONF);
  assert.deepEqual(faulty.slice(4).map(c => [c.kind, c.text, c.cls]), [['fault', 'Ventilatsiooni viga', 'bad'], ['fault', 'Estfeedi andmed hilinevad', 'bad']]);
  assert.equal(compact(calm(), { ...CONF, people: [{ entity: 'person.mari', name: 'Mari' }, { entity: 'person.marta', name: 'Marta' }] })[1].text, 'Mt');
  assert.equal(compact(calm(), CONF, 'en')[0].label, 'Mari home');
});

// hourly points from local midnight of the day `now` is in, as the forecast sensor carries them
function prices(now, hours, start = 0) {
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000;
  return Array.from({ length: hours }, (_, i) => ({ s: day0 + (start + i) * 3600, p: 0.05, t: 0.1 + (i % 3) * 0.08 }));
}

test('bars: 48 points, 24 before tomorrow is published, and the current hour', () => {
  const now = new Date(2026, 9, 16, 14, 30);
  const b = priceBars(prices(now, 48), now);
  assert.equal(b.bars.length, 48);
  assert.equal(b.today, 24);
  assert.equal(b.current, 14);
  assert.ok(b.bars[13].past && !b.bars[14].past && b.bars[14].now);
  assert.ok(!b.bars[23].tomorrow && b.bars[24].tomorrow);
  const only = priceBars(prices(now, 24), now);
  assert.equal(only.bars.length, 24);
  assert.equal(only.today, 24);
  // yesterday's and the day after tomorrow's hours are left out
  assert.equal(priceBars(prices(now, 80, -10), now).bars.length, 48);
});

test('bars: 23 and 25 hours on the DST days', () => {
  const spring = new Date(2026, 2, 29, 12);
  assert.equal(priceBars(prices(spring, 23), spring).today, 23);
  const autumn = new Date(2026, 9, 25, 12);
  const b = priceBars(prices(autumn, 25 + 24), autumn);
  assert.equal(b.today, 25);
  assert.equal(b.bars.length, 49);
  // at noon on the 25-hour day the current bar is the 13th hour since midnight
  assert.equal(b.current, 13);
});

test("bars: today and tomorrow are the house's days, not the browser's", () => {
  // the browser here is in Tallinn; a house in Bangkok is five hours ahead, one in London two behind
  const now = new Date('2026-11-12T20:30:00Z'), first = Date.parse('2026-11-11T00:00:00Z') / 1000;
  const all = Array.from({ length: 96 }, (_, i) => ({ s: first + i * 3600, t: 0.1 }));
  for (const [tz, day0, hour, span] of [['Asia/Bangkok', '2026-11-12T17:00:00Z', 3, 'täna 03–04'], ['Europe/London', '2026-11-12T00:00:00Z', 20, 'täna 20–21'], ['Europe/Tallinn', '2026-11-11T22:00:00Z', 22, 'täna 22–23']]) {
    const b = priceBars(all, now, undefined, tz);
    assert.equal(b.bars[0].s, Date.parse(day0), tz);
    assert.deepEqual([b.bars.length, b.today, b.current], [48, 24, hour], tz);
    assert.equal(A3.hourSpan(b.bars[b.current], 'et', tz), span);
  }
});

test('bars: missing prices, a price above the scale and the colour bands', () => {
  const now = new Date(2026, 9, 16, 14, 30);
  assert.equal(priceBars(undefined, now), null);
  assert.equal(priceBars([], now), null);
  const high = prices(now, 24).map((p, i) => (i === 3 ? { ...p, t: 0.9 } : p));
  const b = priceBars(high, now);
  assert.equal(b.bars[3].height, 1);
  assert.ok(b.bars[0].height > 0 && b.bars[0].height < 1);
  assert.deepEqual([0.149, 0.15, 0.249, 0.25].map(t => priceLevel(t)), ['cheap', 'mid', 'mid', 'high']);
  assert.equal(priceLevel(0.12, [0.1, 0.2]), 'mid');
  assert.equal(priceBars(prices(now, 24), now, [0.01, 0.02]).bars[0].level, 'high');
});

test('tile: active states, state text and the unavailable state', () => {
  assert.ok(tileActive(st('on')));
  assert.ok(tileActive(st('armed_night')));
  assert.ok(tileActive(st('performance')));
  assert.ok(!tileActive(st('off')));
  assert.ok(!tileActive(st('disarmed')));
  assert.ok(tileActive(st('kitchen'), ['*']));
  assert.ok(!tileActive(st('unavailable'), ['*']));
  assert.ok(tileActive(st('open'), ['open', 'opening']));
  const states = { 'switch.heat': st('on'), 'sensor.water': st('32.5', { unit_of_measurement: '°C' }), 'water_heater.dhw': st('on', { current_temperature: 51 }), 'select.mode': st('normal'), 'sensor.in': st('19.6', { unit_of_measurement: '°C' }), 'cover.roof': st('closed') };
  assert.deepEqual(tileState({ entity: 'switch.heat', state_text: ['state', 'sensor.water'] }, states), { lit: true, unavailable: false, text: 'sees · 32,5°' });
  assert.equal(tileState({ entity: 'water_heater.dhw', state_text: ['current_temperature'] }, states).text, '51°');
  assert.equal(tileState({ entity: 'select.mode', active: ['*'], state_text: [{ entity: 'sensor.in', label: 'sisse' }, { entity: 'sensor.out', label: 'välja' }] }, states).text, 'sisse 19,6°');
  assert.equal(tileState({ entity: 'cover.roof' }, states).text, 'kinni');
  assert.equal(tileState({ entity: 'cover.roof', state_text: 'Katus' }, states).text, 'Katus');
  assert.deepEqual(tileState({ entity: 'light.gone' }, states), { lit: false, unavailable: true, text: 'pole saadaval' });
  assert.deepEqual(tileState({ entity: 'switch.heat' }, { 'switch.heat': st('unavailable') }), { lit: false, unavailable: true, text: 'pole saadaval' });
});

test('tile actions: body, icon and the unavailable tile still acting', () => {
  const nav = { action: 'navigate', navigation_path: '/lovelace/soojuspump' };
  assert.deepEqual(tileAction({ entity: 'switch.heat', tap_action: nav }), { config: { entity: 'switch.heat', tap_action: nav }, action: 'tap' });
  // the icon does what the body does unless it has its own action
  assert.deepEqual(tileAction({ entity: 'switch.heat', tap_action: nav }, 'icon').config.tap_action, nav);
  const off = { action: 'perform-action', perform_action: 'media_player.turn_off', target: { entity_id: 'media_player.tv' }, confirmation: { text: 'Lülitad teleri välja?' } };
  assert.deepEqual(tileAction({ entity: 'media_player.tv', tap_action: nav, icon_tap_action: off }, 'icon').config.tap_action, off);
  assert.deepEqual(tileAction({ entity: 'sensor.x' }).config.tap_action, { action: 'more-info' });
  assert.equal(tileAction({ entity: 'sensor.x', tap_action: { action: 'none' } }), null);
});

test('modes: the running one does nothing, another emits select_option with its confirmation', () => {
  const mode = { name: 'Köök', option: 'kitchen', confirm: 'Ventilatsioon režiimile Köök?' };
  assert.equal(modeAction('select.mode', mode, 'kitchen'), null);
  const a = modeAction('select.mode', mode, 'normal');
  assert.deepEqual(a, {
    config: {
      entity: 'select.mode',
      tap_action: { action: 'perform-action', perform_action: 'select.select_option', target: { entity_id: 'select.mode' }, data: { option: 'kitchen' }, confirmation: { text: 'Ventilatsioon režiimile Köök?' } }
    },
    action: 'tap'
  });
  assert.equal(modeAction('select.mode', { name: 'X', option: 'boost' }, 'normal').config.tap_action.confirmation, undefined);
});

test('the dark flag flips the palette', () => {
  const light = palette(false), dark = palette(true);
  assert.equal(light.ink, '#17191a');
  assert.equal(dark.ink, '#eef1f0');
  assert.equal(dark.onAccent, '#0b0d0d');
  assert.notEqual(light.tile, dark.tile);
  assert.deepEqual(light.lit.warm, ['#F6D9C4', '#A3471A']);
  assert.deepEqual(dark.lit.warm, ['#E9A06B', '#2A1608']);
  assert.equal(dark.dark, true);
});

test('numbers and state words in Estonian', () => {
  assert.equal(formatNumber('21.4'), '21,4');
  assert.equal(formatNumber(8.8, 1), '8,8');
  assert.equal(formatNumber('x'), null);
  assert.equal(formatNumber(-0.04, 1), '0,0');
  assert.equal(formatNumber('-0.0'), '0,0');
  assert.equal(formatNumber(-0.05, 1), '−0,1');
  assert.equal(stateWord(st('9.2', { unit_of_measurement: 'kWh' })), '9,2 kWh');
  assert.equal(stateWord(st('armed_home')), 'valves');
  assert.equal(stateWord(st('disarmed')), 'valveta');
  assert.equal(stateWord(undefined), 'pole saadaval');
});


/* ---------- the cards' languages (ADR-012) ---------- */

const keysOf = o => Object.entries(o).map(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? `${k}{${keysOf(v)}}` : Array.isArray(v) ? `${k}[${v.length}]` : k)).sort().join(',');

test('languages: English has every Estonian key, list length and sensor tone', () => {
  assert.deepEqual(A3.LANGUAGES, ['et', 'en']);
  assert.equal(keysOf(A3.words('en')), keysOf(A3.words('et')));
  const tones = lang => Object.values(A3.sensorWords(lang).tone).sort().join();
  assert.equal(tones('en'), tones('et'));
  assert.equal(keysOf(A3.sensorWords('en')).replace(/tone\{[^}]*\}/g, ''), keysOf(A3.sensorWords('et')).replace(/tone\{[^}]*\}/g, ''));
  // an unknown language reads Estonian
  assert.equal(A3.words('fr'), A3.words('et'));
});

test('languages: no Estonian letter outside the Estonian tables and comments', () => {
  const cardsDir = new URL('../../cards/', import.meta.url);
  const partsDir = new URL('../../cards/parts/', import.meta.url);
  const files = [
    ['khe-cards.js', new URL('khe-cards.js', cardsDir)],
    ...readdirSync(partsDir).filter(f => f.endsWith('.js')).sort().map(f => [`parts/${f}`, new URL(f, partsDir)])
  ];
  const leaks = [];
  for (const [label, url] of files) {
    let src = readFileSync(url, 'utf8');
    if (label === 'parts/i18n.js') src = src.replace(/const ET(_SENSOR)? = \{[\s\S]*?\n\};/g, '');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n').map(l => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, ''));
    for (const l of code) {
      if (/[õäöüšž]/i.test(l)) leaks.push(`${label}: ${l.trim()}`);
    }
  }
  assert.deepEqual(leaks, []);
});

test('languages: the helpers in English', () => {
  assert.equal(joinEt(['a', 'b', 'c'], 'en'), 'a, b and c');
  assert.equal(formatNumber('21.4', undefined, 'en'), '21.4');
  assert.equal(formatNumber(8.8, 1, 'en'), '8.8');
  assert.equal(stateWord(st('armed_home'), 'en'), 'armed');
  assert.equal(stateWord(st('9.2', { unit_of_measurement: 'kWh' }), 'en'), '9.2 kWh');
  assert.equal(A3.levelTone('very expensive', 'en'), 'high');
  assert.equal(A3.levelTone('cheap', 'en'), 'good');
  // an Estonian sensor word on an English card has no tone of its own
  assert.equal(A3.levelTone('kallis', 'en'), 'mid');
  assert.equal(A3.dayName(Date.parse('2026-11-10T22:00:00Z'), 'Europe/Tallinn', 'en'), 'Wednesday 11/11');
  const at = (d, h, m = 0) => new Date(2026, 10, d, h, m).getTime(), now = at(12, 21);
  assert.equal(A3.hourSpan({ s: at(13, 23), tomorrow: true }, 'en'), 'tomorrow 23–00');
  assert.equal(A3.whenLabel(at(11, 22), '24h', true, now, 'en'), 'yesterday 22–23');
  assert.equal(A3.whenLabel(at(11, 9), '7d', false, now, 'en'), 'Wednesday 11/11 at 09');
  assert.equal(A3.inLastMonth(Date.parse('2027-01-10T12:00:00Z'), 'Europe/Tallinn', 'en'), 'in December');
  assert.equal(A3.stepNote(0, 'en'), 'Heating water right on the curve');
  assert.equal(A3.stepNote(-2, 'en'), 'Heating water 2° cooler than the curve');
  assert.deepEqual(A3.splitValue(st('5.087', { unit_of_measurement: '°C' }), 1, 'en'), { value: '5.1°', unit: '' });
  assert.equal(A3.axisLabels('24h', 0, 3600e3, 'en')[4], 'now');
  assert.equal(A3.statusLine({}, { status: { entity: 'binary_sensor.x', ok: 'Works' } }, 'en').text, 'State not known');
});

