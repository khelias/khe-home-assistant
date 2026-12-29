// The car's panel on the house page (ADR-023), which a tap on the car opens over any place: whether it is locked and
// shut, how far it goes, and the button that locks it; and when the front page says that it stands unlocked.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ hasValue, stateOf, numOf, faultsOn, joinEt, zoneParts } = {}) {
  // home, unlocked and late enough that nobody goes out again; what is not known is not said to be wrong
  function carLate(states, conf, now, tz) {
    if (!conf || stateOf(states, conf.lock) !== 'unlocked' || stateOf(states, conf.at) !== 'home') return false;
    const { h } = zoneParts(now, tz);
    return h >= conf.late.from || h < conf.late.until;
  }

  // which of these sensors are on, by name, and whether any does not answer
  const onOf = (states, list) => ({ on: faultsOn(states, list).map(i => i.name), silent: list.some(i => !hasValue(states[i.entity])) });

  // where it is and what stands open, in one line
  function carSays(states, conf, w, lang) {
    const c = w.house.car, at = states[conf.at], { on, silent } = onOf(states, conf.shut);
    return [hasValue(at) ? (at.state === 'home' ? w.home : w.away) : '', on.length ? c.open(joinEt(on, lang)) : silent ? c.shutUnknown : c.shut].filter(Boolean).join(', ');
  }

  function sections(x) {
    const c = x.conf.car, w = x.w, h = w.house.car, L = x.look, lock = x.s[c.lock], known = hasValue(lock);
    const days = numOf(x.s[c.service]);
    const due = hasValue(x.s[c.warning.entity]) && stateOf(x.s, c.warning.entity) !== c.warning.good;
    const checks = c.checks.map(g => {
      const { on, silent } = onOf(x.s, g.list);
      return L.row(g.name, on.length ? h.check(joinEt(on, x.lang)) : silent ? w.notKnown : h.fine, { warn: on.length > 0 });
    });
    return [
      L.sec(L.big(known ? h.lock[lock.state] || lock.state : w.house.silent(h.name), '', carSays(x.s, c, w, x.lang)),
        L.cells([{ name: h.range, value: x.read(c.range) }, { name: h.service, value: days === null ? x.read(c.service) : h.days(Math.round(days)), warn: due }, { name: h.fuel, value: x.read(c.fuel, 0, { unit: 'l' }) }]),
        ...(stateOf(x.s, c.lock) === 'unlocked' ? [L.col(L.hbox(L.btn(h.doLock, x.act('lock', c.lock, c.tap_action), { lit: true })), L.say(h.asks))] : [])),
      L.sec(L.col(...checks, L.row(h.odometer, x.read(c.odometer))))
    ];
  }

  return { exports: { carLate, carSays }, elements: [], content: { sections } };
}
