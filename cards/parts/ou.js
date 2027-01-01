// The house page's Õu (ADR-023): the weather by the hour, the pergola's roof and light with their two rules, the cameras.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ esc, hasValue, stateOf, numOf, fmtN, joinEt, HOUR, actionDetail, clockAt, whenText, cellSheet, countCell, lightRows, CAM_HERO, CAM_THUMB, hoursOf, nextRain, wetHour, forecastSummary, forecastPoint, hourOfDay, cameraSlot, cameraThumbs } = {}) {
  const MEAN = { source: 'statistics', type: 'mean' }, ONOFF = { source: 'history' }, BARS = 72, QUARTERS = 4;

  function weather(x) {
    const c = x.conf.ou.weather, w = x.w, h = w.house, L = x.look, rows = hoursOf(x, c.entity, c.hours), fell = numOf(x.s[c.rain]), now = (fell || 0) * QUARTERS;
    // the sensor is the sum of the last fifteen minutes, the forecast's rows are of an hour
    // the forecast's own hour counts too: the sensor has none of it until it falls here
    const rain = now || (rows.length ? rows[0].p : 0), wet = rows.some(wetHour), soon = rows.length > 0 && wetHour(rows[0]);
    const j = wet ? x.at('rain') : null, whole = v => (Number.isInteger(+(v || 0).toFixed(1)) ? 0 : 1), mm = v => (v > 0 && v < 0.05 ? `<${fmtN(0.1, 1, x.lang)} mm` : `${fmtN(v, whole(v), x.lang)} mm`);
    const [hour, much, cond] = j === null ? [] : forecastPoint(rows, j, x.lang, x.tz), dry = rain > 0 || soon ? forecastSummary(rows.slice(1), wetHour).dry : null;
    const span = ([a, b]) => `${hourOfDay(rows[a + 1].t, x.tz)}–${hourOfDay(rows[b].t + HOUR, x.tz)}`;
    // while it falls the first dry hours after this one, else when it falls next
    const later = dry ? w.dryAt(span(dry)) : '', next = later || nextRain(rows, h, x.tz, rain > 0);
    // a sensor that does not answer has not said that it is dry
    const say = [rain > 0 ? `${mm(rain)} ${h.perHour}` : '', later, fell === null ? `${h.rainNow}: ${x.read(c.rain)}` : '', rows.length ? '' : w.noWeather].filter(Boolean).join(', ');
    const head = j === null ? L.big(now > 0 ? h.falling : soon ? h.mayFall : fell === null ? '–' : w.dry, '', say, x.history('rain', cellSheet({ entity: c.rain, name: h.rainQuarter, decimals: 2, color: 'blue', history: MEAN }, x.s, x.lang))) : L.big(much, '', [hour, cond].join(', '));
    const top = Math.max(0.5, ...rows.map(r => r.p)), most = rows.reduce((a, r) => (r.p > (a ? a.p : 0) ? r : a), null);
    const bars = rows.map((r, i) => ({ v: r.p, c: wetHour(r) ? 'var(--s1)' : 'var(--fill2)', dim: j !== null && i !== j }));
    const temps = `<div class="temps n" aria-hidden="true">${rows.filter((r, i) => i % 3 === 0).map(r => `<span><b>${r.temp === null ? '–' : `${fmtN(r.temp, 0, x.lang)}°`}</b><small>${esc(w.at(String(Number(hourOfDay(r.t, x.tz)))))}</small></span>`).join('')}</div>`;
    const chart = rows.length ? `<div class="col">${wet ? `<div class="plot" ${x.point('rain', rows.length, j, w.forecastAria(rows.length), j === null ? next : `${hour}, ${much}, ${cond}`)}>${L.bars(bars, BARS, { top })}</div>` : ''}${temps}</div>` : '';
    const cells = c.cells.map((o, i) => ({ name: o.name, value: numOf(x.s[o.entity]) === null ? x.read(o.entity) : mm(numOf(x.s[o.entity])), at: x.history(`oc${i}`, cellSheet({ ...o, history: MEAN }, x.s, x.lang)) }));
    return L.sec(head, chart, L.cells([...cells, ...(most ? [{ name: h.wettest, value: mm(most.p), note: w.at(String(Number(hourOfDay(most.t, x.tz)))) }] : [])]));
  }

  function pergola(x) {
    const c = x.conf.ou.pergola, w = x.w, h = w.house, L = x.look, on = stateOf(x.s, c.light.entity) === 'on';
    // the roof's motor only takes commands: none of the three is ever shown as pressed, what was sent is said under them
    const sent = x.sent(), said = !sent ? h.roofSilent : sent.failed ? h.notSent(sent.name) : h.sent(sent.name, clockAt(sent.at, x.tz));
    const roof = L.col(`<span class="cap">${esc(c.roofName)}</span>`, L.hbox(...c.roofs.map((r, i) => L.btn(r.name, x.command(`roof${i}`, r.name, r.tap_action), { off: stateOf(x.s, c.roof) === 'unavailable' }))), `<div role="status">${L.say(said, !!sent?.failed)}</div>`);
    const off = x.s[c.offAt], sub = on && stateOf(x.s, c.lightRule) === 'on' && hasValue(off) ? h.goesOut(whenText(off.state, x.lang, x.tz, x.now)) : on ? w.words.on : w.words.off;
    return L.sec(L.head(c.title), roof, ...lightRows(x, 'pergola', c.light, sub));
  }

  function rules(x) {
    const w = x.w, h = w.house, L = x.look, did = { roof: h.lastActed, light: h.litAt };
    return L.sec(...x.conf.ou.rules.map((r, i) => {
      const on = stateOf(x.s, r.entity) === 'on', last = ((x.s[r.rule] || {}).attributes || {}).last_triggered, end = r.ends && x.s[r.ends];
      const acted = last ? did[r.does](whenText(last, x.lang, x.tz, x.now)) : '', until = on && hasValue(end) ? h.goesOut(whenText(end.state, x.lang, x.tz, x.now)) : '';
      return x.control(`rule${i}`, r.entity, r.name, on ? [acted, until].filter(Boolean).join(', ') || w.words.on : w.words.off);
    }));
  }

  function cameras(x) {
    const c = x.conf.ou.cameras, w = x.w, h = w.house, L = x.look, list = c.list, hero = Math.min(x.ui.cam || 0, list.length - 1);
    const slots = list.map(o => { const s = x.still(o.entity); return cameraSlot(x.s[o.entity], s.last, s.failed, x.lang, x.tz); });
    const down = list.filter((o, i) => slots[i].kind === 'stale' || slots[i].kind === 'down');
    const cam = (i, big) => {
      const o = list[i], s = slots[i], at = big ? x.on(`cam${i}`, actionDetail(o.entity, o.tap_action)) : x.on(`cam${i}`, () => x.set({ cam: i }));
      return `<button type="button" class="cam press ${big ? 'hero' : ''} ${s.kind}" ${at} aria-label="${esc((big ? w.camOpen : w.camShow)(o.name))}"><span class="pic" data-still="${esc(o.entity)}" data-every="${big ? CAM_HERO : CAM_THUMB}"></span><span class="nm">${esc(o.name)}${s.text ? `<small>${esc(big ? s.text : w.house.camShort)}</small>` : ''}</span></button>`;
    };
    const watch = countCell({ count: { entities: c.detect, state: 'on' } }, x.s, x.lang), all = !watch.tone, disk = stateOf(x.s, c.disk.entity);
    return L.sec(L.head(c.title, down.length ? w.house.silent(joinEt(down.map(o => o.name), x.lang)) : h.camsWork), list.length ? `<div class="cams">${cam(hero, true)}<div class="thumbs">${cameraThumbs(list.length, hero).map(i => cam(i, false)).join('')}</div></div>` : '',
      c.recordings ? L.link(c.recordings.name, c.recordings.sub, x.on('nvr', actionDetail(null, c.recordings.tap_action))) : '',
      L.col(L.row(h.detection, all ? h.detectAll(c.detect.length) : h.detectOff(watch.note), { warn: !all }),
        L.row(c.disk.name, disk === c.disk.good ? h.diskOk : hasValue(x.s[c.disk.entity]) ? h.diskBad(disk) : w.notKnown, { warn: disk !== c.disk.good, at: x.history('disk', { title: c.disk.name, entity: c.disk.entity, color: 'blue', history: { entity: c.disk.entity, ...ONOFF } }) })));
  }

  const css = `
  .temps{display:flex;justify-content:space-between;font-size:14px;line-height:18px}
  .temps span{display:flex;flex-direction:column;align-items:center;gap:2px}
  .temps b{font-weight:600}
  .temps small{font-size:14px;color:var(--ink2)}
  .cap{font-size:15px;line-height:20px}
  .cams{display:flex;flex-direction:column;gap:8px}
  .thumbs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .cam{position:relative;display:block;width:100%;height:84px;border-radius:14px;overflow:hidden;background:var(--fill)}
  .cam.hero{height:auto;aspect-ratio:16/9}
  .cam .pic,.cam img{position:absolute;inset:0;width:100%;height:100%}
  .cam img{object-fit:cover}
  .cam.stale img{opacity:.4}
  .cam .nm{position:absolute;left:0;right:0;bottom:0;padding:18px 10px 7px;background:linear-gradient(rgba(1,7,21,0),rgba(1,7,21,.8));color:#fff;font-size:14px;line-height:18px;font-weight:600;text-shadow:none}
  .cam .nm small{display:block;font-size:13px;line-height:16px;font-weight:500}
  `;

  return { exports: { rainSection: weather }, elements: [], content: { sections: x => [weather(x), pergola(x), rules(x), cameras(x)], css } };
}
