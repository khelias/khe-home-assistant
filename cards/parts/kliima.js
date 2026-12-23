// The house page's Kliima (ADR-023): the room and the heating, the hot water, the ventilation, and their past behind one
// picker and one period.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ hasValue, stateOf, numOf, attrText, valueText, whenText, modeAction, cellSheet, stepState, stepText, stepValue, fmtN, explore, partRequests, partSlots, payRequests, paySlots, periodView, payView, shown, kinds, nav, units, levelColor, seen, tight, barsOver, trendOver } = {}) {
  const MEAN = { source: 'statistics', type: 'mean' };
  const [BLOCK, PAY] = [132, { back: 'var(--s3)', used: 'var(--s1)', eur: 'var(--s1)' }];
  // a value with its name, which opens its history
  const cell = (x, k, c) => ({ name: c.name, value: x.read(c.entity, c.decimals, c), at: x.history(k, cellSheet({ ...c, history: MEAN }, x.s, x.lang)) });
  const lower = t => (t ? t[0].toLowerCase() + t.slice(1) : t);

  function heating(x) {
    const c = x.conf.kliima.heating, w = x.w, h = w.house, L = x.look, on = stateOf(x.s, c.entity), fault = stateOf(x.s, c.fault) === 'on';
    const { cur, lim } = stepState(x.s[c.shift]), v = x.pending('shift', cur), to = dir => stepValue(v, dir, lim);
    const step = dir => (v === null || to(dir) === v ? '' : x.on(`shift${dir}`, () => x.settle('shift', to(dir), n => [c.shift.split('.')[0], 'set_value', { entity_id: c.shift, value: n }])));
    const rec = x.s[c.auto.advice], ra = (rec || {}).attributes || {};
    return L.sec(
      L.big(x.read(c.room.entity, 1), h.indoors, fault ? h.heatFault : on === 'on' ? h.heatOn : on === 'off' ? h.heatOff : w.notKnown, x.history('room', cellSheet({ ...c.room, history: MEAN }, x.s, x.lang))),
      L.cells(c.cells.map((o, i) => cell(x, `hc${i}`, o))),
      L.step(c.shiftName, x.failed('shift') ? w.failed : h.shiftSay, v === null ? '–' : stepText(v), { less: w.shiftDown, more: w.shiftUp, down: step(-1), up: step(1) }),
      L.col(L.ctl(c.auto.name, hasValue(rec) ? h.shiftNow(stepText(numOf(rec)), ra.pohjus || '') : w.notKnown, x.toggle('hauto', c.auto.entity, c.auto.name),
        x.history('hah', { title: c.auto.title, entity: c.auto.advice, decimals: 0, unit: '°C', color: 'orange', history: { entity: c.auto.advice, ...MEAN } })),
      ra.tana_plaan ? L.say(ra.tana_plaan) : ''));
  }

  function water(x) {
    const c = x.conf.kliima.water, w = x.w, h = w.house, L = x.look, tank = x.s[c.entity], target = attrText(tank, 'temperature', x.lang), fast = stateOf(x.s, c.entity) === c.boost.state;
    const rec = x.s[c.auto.advice], auto = stateOf(x.s, c.auto.entity) === 'on', rule = ((x.s[c.auto.rule] || {}).attributes || {}).last_triggered;
    const sub = [hasValue(rec) ? h.targetAdvice(valueText(rec, 0, x.lang)) : w.notKnown, ((rec || {}).attributes || {}).reziim, auto && rule ? h.lastActed(whenText(rule, x.lang, x.tz, x.now)) : ''].filter(Boolean).join(', ');
    return L.sec(L.head(c.title), L.big(x.read(c.temp.entity), h.inTank, target ? `${lower(w.target(target))}${w.notBelow(c.floor)}` : '', x.history('tank', cellSheet({ ...c.temp, history: MEAN }, x.s, x.lang))),
      L.hbox(L.btn(c.boost.name, x.act('boost', c.entity, fast ? c.boost.stop : c.boost.start), { on: fast, off: !hasValue(tank) })), fast ? L.say(c.boost.running) : '',
      L.ctl(c.auto.name, sub, x.toggle('wauto', c.auto.entity, c.auto.name),
        x.history('wah', { title: c.auto.title, entity: c.auto.advice, decimals: 0, unit: '°C', color: 'blue', history: { entity: c.auto.advice, ...MEAN } })));
  }

  function air(x) {
    const c = x.conf.kliima.air, w = x.w, h = w.house, L = x.look, mode = stateOf(x.s, c.mode), off = stateOf(x.s, c.power) === 'off', known = hasValue(x.s[c.mode]);
    const own = c.modes.some(m => m.option === mode), alarms = stateOf(x.s, c.alarms);
    const right = off ? h.unitOff : !known ? w.words.unavailable : [own ? '' : lower(stateOf(x.s, c.label)), stateOf(x.s, c.eco) === 'on' ? 'ECO' : '', stateOf(x.s, c.flow.entity) === 'on' ? c.flow.name : ''].filter(Boolean).join(', ');
    return L.sec(L.head(c.title, right), alarms && hasValue(x.s[c.alarms]) ? L.say(h.unitAlarms(alarms), true) : '',
      L.seg(c.modes.map((m, i) => ({ t: m.name, on: m.option === mode, at: known ? x.on(`vm${i}`, modeAction(c.mode, m, mode)) : '' })), w.mode(c.title)),
      L.cells(c.cells.map((o, i) => cell(x, `vc${i}`, o))),
      L.row(c.exchanger.name, `${c.exchanger.word} ${x.read(c.exchanger.entity)}`, { at: x.history('vx', cellSheet({ ...c.exchanger, history: MEAN }, x.s, x.lang)) }));
  }

  // the boiler's electricity in a unit of its own choice, and its share of the house
  function boilerPast(x, c, unit) {
    const p = shown(x, c.since, unit), d = x.load(`elek|${p.key}`, () => partRequests(c, p.span, x.now, x.tz), { reduce: res => partSlots(res, c, p.span, x.now, x.tz), direct: p.span.kind === 'year' });
    const view = x.memo('elek', [...seen(x, d), explore.get()], () => periodView(d, c, explore.get(), x.now, x.tz, x.lang)), b = barsOver(x, 'elek', view, levelColor(unit, c.bands), BLOCK);
    const L = x.look, foot = [view.share === null ? '' : tight(x.w.ofHouse(view.share)), c.foot].filter(Boolean).join('. ');
    return { bar: b.bar, body: `${units(x)}${b.head}${b.chart}${b.stats}${L.say(foot)}` };
  }

  // whether the ventilation pays for itself: the heat it brings back, what it takes and what that costs
  function payPast(x, c) {
    const p = shown(x, c.since), unit = x.ui.pay || 'back', d = x.load(`pay|${p.key}`, () => payRequests(c, p.span, x.now, x.tz), { reduce: res => paySlots(res, c, p.span, x.now, x.tz), direct: p.span.kind === 'year' });
    const view = x.memo('pay', [...seen(x, d), p.key, unit], () => payView(d, c, unit, p.span, x.now, x.tz, x.lang)), L = x.look, w = x.w;
    const b = barsOver(x, 'pay', view, () => PAY[unit], BLOCK);
    return { bar: b.bar, body: `${L.seg(Object.keys(PAY).map(k => ({ t: w.pay[k], on: k === unit, at: x.on(`pay-${k}`, () => x.set({ pay: k })) })), w.unitSwitch)}${b.head}${b.chart}${b.stats}${view.heater > 0 ? L.say(w.heaterUsed(fmtN(view.heater, 1, x.lang)), true) : ''}` };
  }

  function past(x) {
    const list = x.conf.kliima.past, L = x.look, pick = list.find(c => c.key === x.ui.past) || list[0];
    const p = shown(x, pick.since), out = pick.part ? boilerPast(x, pick, explore.get().unit) : pick.recovered ? payPast(x, pick) : trendOver(x, `past-${pick.key}`, p, pick);
    return L.sec(L.head(x.w.house.past), L.seg(list.map(c => ({ t: c.name, on: c === pick, at: x.on(`past-${c.key}`, () => x.set({ past: c.key })) })), x.w.house.past, { cols: 4, free: true }), kinds(x, p), nav(x, p, out.bar), out.body);
  }

  return { exports: {}, elements: [], content: { sections: x => [heating(x), water(x), air(x), past(x)] } };
}
