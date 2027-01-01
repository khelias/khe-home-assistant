// The house page's first place, Maja (ADR-023): the weather and who is home, what needs someone, the price and three
// values; and the settings panel, which every place opens.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ icon, esc, hasValue, stateOf, numOf, formatNumber, fmtN, stateWord, joinEt, HOUR, zoneParts, dayStarts, cutoffRequests, dataCutoff, parseEt, weekdayOf, hourOfDay, navigate, priceBars, initials, faultsOn, carLate, statusItems, forecastRequest, forecastHours, wetHour } = {}) {
  const MINUTE = 60e3;

  // the hours of the forecast, from the page's shared request
  const hoursOf = (x, entity, hours) => { const d = x.load('forecast', () => forecastRequest(entity)); return d && d.res ? forecastHours(d.res, entity, x.now, hours) : []; };

  const SNOW = new Set(['snowy', 'snowy-rainy']), RAIN = new Set(['rainy', 'pouring', 'lightning-rainy']);

  // what falls next out of a forecast's rows, one line: when it starts, or while it falls when it ends; '' without rows
  function nextRain(rows, w, tz, falling = false) {
    if (!rows.length) return '';
    const at = r => String(Number(hourOfDay(r.t, tz)));
    if (falling || wetHour(rows[0])) {
      const dry = rows.findIndex((r, i) => i > 0 && !wetHour(r));
      return dry < 0 ? w.wetOn : w.wetUntil(at(rows[dry]));
    }
    const first = rows.find(wetHour);
    if (!first) return w.dryAhead;
    return w.wetFrom(SNOW.has(first.cond) ? w.snow : RAIN.has(first.cond) ? w.rain : w.wet, at(first));
  }

  // the washing's cheapest window, which a sensor names by its start: { start, end, later, text }, `later` when it is not
  // today; or null. Other hours can be cheaper still: the washing starts only while someone is up
  function cheapest(states, conf, w, now, tz) {
    const st = conf && states[conf.entity], start = hasValue(st) ? Date.parse(st.state) : NaN;
    if (!Number.isFinite(start)) return null;
    const end = start + conf.hours * HOUR, later = zoneParts(now, tz).d !== zoneParts(start, tz).d;
    return { start, end, later, text: w.washAt(later ? w.tomorrow : '', `${hourOfDay(start, tz)}–${hourOfDay(end, tz)}`) };
  }

  // the hours' prices as the look's bars: the hour now in ink, the cheapest window green; and where the bars start, so
  // that a day's small differences show
  function priceList(states, conf, now, window, tz) {
    const fc = states[conf.forecast], b = priceBars(fc && fc.attributes && fc.attributes.prices, new Date(now), conf.bands, tz);
    if (!b) return null;
    const v = b.bars.map(x => x.t), lo = Math.min(...v), hi = Math.max(...v);
    const list = b.bars.map(x => ({ v: x.t, s: x.s, now: x.now, tomorrow: x.tomorrow, c: x.now ? 'var(--ink)' : window && x.s >= window.start && x.s < window.end ? 'var(--good)' : 'var(--bar)' }));
    return { list, base: Math.max(0, lo - (hi - lo) * 0.6), today: b.today };
  }

  // the doors open for longer than `minutes`: { name, entity, minutes }
  function openDoors(states, doors, now, minutes = 10) {
    return (doors || []).map(d => ({ ...d, minutes: Math.floor((now - Date.parse((states[d.entity] || {}).last_changed || '')) / MINUTE) }))
      .filter(d => stateOf(states, d.entity) === 'on' && d.minutes >= minutes);
  }

  // the bin's evening and the morning after it, until someone says it is out
  function binDue(states, bin, now, tz) {
    if (!bin || stateOf(states, bin.entity) !== 'off') return false;
    const { h } = zoneParts(now, tz), day = weekdayOf(now, tz);
    return (day === bin.day && h >= bin.from) || (day === (bin.day + 1) % 7 && h < bin.until);
  }

  // [{ key, text, tone, entity, open }]: what is wrong or armed now, worst first; tone 'bad' red, 'warn' yellow, 'note'
  // quiet; `open` is what a tap does where that is not the entity's dialog. `asks` are what waits for someone to act.
  function alerts(states, conf, w, lang, asks = []) {
    const alarm = (conf.alarms || []).map(a => ({ ...a, s: stateOf(states, a.entity) || 'unavailable' })).filter(a => a.s !== 'disarmed');
    const loud = alarm.filter(a => a.s === 'triggered' || a.s === 'pending');
    return [
      ...loud.map(a => ({ key: `al-${a.entity}`, tone: 'bad', entity: a.entity, text: a.s === 'triggered' ? w.alarmIn(a.name) : w.pendingIn(a.name) })),
      ...faultsOn(states, conf.faults).map(f => ({ key: `f-${f.entity}`, tone: 'bad', entity: f.entity, text: f.name })),
      ...asks,
      ...alarm.filter(a => !loud.includes(a)).map(a => ({ key: `al-${a.entity}`, tone: 'note', entity: a.entity, text: w.house.alarmState(a.name, stateWord(states[a.entity], lang)) })),
      ...faultsOn(states, conf.late).map(f => ({ key: `f-${f.entity}`, tone: 'note', entity: f.entity, text: f.name })),
      ...statusItems(states, { items: conf.system }, lang).map((i, n) => ({ key: `s-${i.entity}`, tone: i.tone, entity: i.entity, text: w.house.failing(conf.system[n].name, stateWord(states[i.entity], lang)) })).filter(i => i.tone === 'bad').map(i => ({ ...i, tone: 'note' }))
    ];
  }

  function weather(x) {
    const f = x.conf.front, w = x.w, st = x.s[f.outdoor.entity];
    const v = hasValue(st) ? `${formatNumber(st.state, 1, x.lang)}°` : '–';
    const at = x.history('out', { title: f.outdoor.name, entity: f.outdoor.entity, decimals: 1, unit: '°C', color: 'teal', history: { entity: f.outdoor.entity, source: 'statistics', type: 'mean' } });
    const rain = nextRain(hoursOf(x, f.weather, 14), w.house, x.tz, (numOf(x.s[f.rain]) || 0) > 0);
    const late = carLate(x.s, x.conf.car, x.now, x.tz) ? [{ key: 'car-late', tone: 'warn', text: w.house.car.late, open: () => x.side('car') }] : [];
    const pills = alerts(x.s, f, w, x.lang, late).map(a => `<button type="button" class="pill press ${a.tone}" ${x.on(a.key, a.open || (() => x.more(a.entity)))}>${a.tone === 'bad' ? icon('alert', 22, 'currentColor') : ''}${esc(a.text)}</button>`).join('');
    return `<button type="button" class="press" ${at} aria-label="${esc(w.history(`${f.outdoor.name} ${v}`))}"><span class="t n">${v}</span></button><span class="r">${esc(rain)}</span>${pills ? `<span class="pills">${pills}</span>` : ''}`;
  }

  function people(x) {
    const list = x.conf.front.people || [], tags = initials(list.map(p => p.name)), w = x.w;
    return `${list.map((p, i) => {
      const home = stateOf(x.s, p.entity) === 'home';
      return `<button type="button" class="press${home ? '' : ' away'}" ${x.on(`p${i}`, () => x.more(p.entity))} aria-label="${esc(`${p.name}, ${home ? w.home : hasValue(x.s[p.entity]) ? w.away : w.notKnown}`)}">${esc(tags[i])}</button>`;
    }).join('')}<button type="button" class="press" ${x.on('set', () => x.side('settings'))} aria-label="${esc(w.settings)}">${icon('tune', 20, 'currentColor')}</button>`;
  }

  const note = (ic, title, sub, button = '') => `<div class="note"><i>${icon(ic, 24, 'currentColor')}</i><span class="two"><b>${esc(title)}</b><small>${esc(sub)}</small></span>${button}</div>`;

  function front(x) {
    const f = x.conf.front, w = x.w, h = w.house, L = x.look, p = f.price;
    const outdoor = numOf(x.s[f.outdoor.entity]);
    const notes = [
      ...openDoors(x.s, f.doors, x.now).map(d => note('door', h.doorOpen(d.name), h.openFor(d.minutes, outdoor === null ? '' : fmtN(outdoor, 1, x.lang)))),
      ...(binDue(x.s, f.bin, x.now, x.tz) ? [note('bin', h.binOut, h.binSub(zoneParts(x.now, x.tz).h < 12), `<button type="button" class="press" ${x.act('bin', f.bin.entity, { action: 'perform-action', perform_action: 'input_boolean.turn_on', target: { entity_id: f.bin.entity } })}>${esc(h.binDone)}</button>`)] : [])
    ];
    const level = x.s[p.level], now = hasValue(level) ? formatNumber((level.attributes || {}).arvel, 1, x.lang) : null;
    const window = cheapest(x.s, p.window, { ...h, tomorrow: w.tomorrow }, x.now, x.tz), bars = priceList(x.s, p, x.now, window, x.tz);
    const open = x.on('price', () => x.go('energia'));
    const cheap = window ? `<span class="best">${esc(window.text)}</span>` : '';
    const price = `<button type="button" class="price press" ${open} aria-label="${esc(h.priceAria(now ? `${now} ${w.cents}` : w.notKnown, window ? window.text : ''))}"><span class="ph"><span class="v"><b class="n">${now || '–'}</b><i>${esc(w.cents)}</i></span>${x.wide ? '' : cheap}</span>${bars ? L.bars(bars.list, x.wide ? 64 : 46, { base: bars.base }) : ''}${x.wide ? cheap : ''}</button>`;
    // the hot water has a section of its own further down in Kliima
    const water = x.conf.kliima?.water?.temp.entity;
    const values = f.values.map((v, i) => { const t = x.read(v.entity, v.decimals); return `<button type="button" class="val press" ${x.on(`v${i}`, () => x.go('kliima', v.entity === water ? 'tank' : ''))} aria-label="${esc(`${v.name} ${t}, ${h.opens(h.place.kliima)}`)}"><small>${esc(v.name)}</small><b class="n">${esc(t)}</b></button>`; }).join('');
    const spent = x.wide && p.spent ? L.cells(spentCells(x), 2) : '';
    return `<div class="right">${notes.length && !x.wide ? `<div class="notes">${notes.join('')}</div>` : ''}${price}${spent}${notes.length && x.wide ? `<div class="notes">${notes.join('')}</div>` : ''}</div><div class="vals">${values}</div>`;
  }

  // What the meter's data lets be said of a sum of it: { none, eur, note }, `eur` its cost as the sensor writes it. The data comes hours late and the sensors add up
  // what has come, so nothing yet is their 0 (a month's kWh are whole ones, so its cost counts too), and yesterday lacks its last hours until those are in.
  function metered(x, entity) {
    const c = x.conf.energia, w = x.w, st = x.s[entity], [today] = dayStarts(1, x.now, x.tz), yesterday = entity === c.yesterday.entity;
    if (!hasValue(st)) return { none: true, eur: '–', note: '' };
    const { kulu } = st.attributes || {}, eur = parseEt(kulu) ? kulu : '–';
    if (!(numOf(st) > 0) && eur === '–') return { none: true, eur, note: entity === c.today.entity || (!yesterday && zoneParts(x.now, x.tz).d === 1) ? w.todayNotYet : w.late };
    if (!yesterday) return { none: false, eur, note: '' };
    const d = x.load('cutoff', () => cutoffRequests(c, x.now), { stamp: `${Math.floor(x.now / HOUR)}|${st.state}`, direct: true });
    const late = d && d.res && Math.min(dataCutoff(d.res.cutoff, c.consumption) ?? 0, dataCutoff(d.res.costCutoff, c.cost) ?? 0) < today;
    return { none: false, eur, note: late ? w.late : '' };
  }

  const spentCells = x => x.conf.front.price.spent.map(s => { const m = metered(x, s.entity); return { name: s.name, value: m.eur, note: m.note }; });

  // the settings panel: the network and the updates, then the settings pages, HA's own menu and whose map is drawn
  function settings(x) {
    const c = x.conf.settings, w = x.w, h = w.house, L = x.look, good = statusItems(x.s, { items: c.system }, x.lang);
    const rows = c.system.map((r, i) => {
      const ok = good[i].tone === 'ok', v = r.value ? x.read(r.entity) : ok ? h.works : stateWord(x.s[r.entity], x.lang);
      return L.row(r.name, v, { at: x.on(`sy${i}`, () => x.more(r.entity)), warn: !ok });
    });
    const due = (c.updates || []).filter(u => stateOf(x.s, u.entity) === 'on');
    rows.push(L.row(h.updates, due.length ? joinEt(due.map(u => u.name), x.lang) : h.upToDate, due.length ? { at: x.on('upd', navigate(c.path)) } : {}));
    return [
      L.sec(L.head(h.network), L.col(...rows)),
      L.sec(L.head(h.settingsHead), L.col(L.ctl(h.marks, h.marksSub, x.marks(h.marks)), ...(x.conf.car ? [L.link(h.car.name, h.car.sub, x.on('car', () => x.side('car')))] : []), ...c.links.map((l, i) => L.link(l.name, l.sub, x.on(`l${i}`, l.leaves ? () => { x.side(false); x.fire(navigate(l.path)); } : navigate(l.path)))), L.link(h.menu, h.menuSub, x.on('menu', () => x.menu())))),
      L.say(x.credit)
    ];
  }

  const css = `
  .pills{display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin-top:10px;max-width:260px;text-shadow:none}
  .pill{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 16px;border-radius:22px;background:var(--sheet);font-size:14px;line-height:18px;font-weight:500}
  .pill.bad{min-height:48px;padding:0 16px 0 14px;border-radius:24px;background:#c6352b;color:#fff;font-size:16px;font-weight:600}
  .pill.warn{color:var(--warn);font-weight:600}
  .notes{display:flex;flex-direction:column;gap:8px}
  .note{display:flex;align-items:center;gap:12px;padding:10px 10px 10px 14px;border-radius:20px;background:var(--sheet);text-shadow:none}
  .note i{display:flex;color:var(--lit)}
  .note .two{flex:1}
  .note b{font-size:16px;line-height:20px;font-weight:600}
  .note button{height:44px;padding:0 18px;border-radius:14px;background:var(--fill2);font-size:15px;font-weight:600}
  .right{display:flex;flex-direction:column;gap:12px}
  .price{display:flex;flex-direction:column;gap:12px;width:100%}
  .ph{display:flex;align-items:baseline;justify-content:space-between;gap:6px}
  .ph .v{display:flex;align-items:baseline;gap:7px}
  .ph b{font-size:44px;line-height:46px;font-weight:600;letter-spacing:-.02em}
  .ph i{font-style:normal;font-size:15px;font-weight:500;color:var(--ink2)}
  .best{font-size:15px;line-height:20px;font-weight:600;color:var(--good);text-align:right;white-space:nowrap}
  .vals{display:flex;gap:12px;margin-top:12px}
  .val{flex:1;display:flex;flex-direction:column;gap:2px;min-height:56px}
  .val small{font-size:14px;line-height:18px;color:var(--ink2)}
  .val b{font-size:26px;line-height:32px;font-weight:600;letter-spacing:-.01em}
  .wide .right{position:absolute;right:0;top:0;width:272px;gap:28px}
  .wide .price{gap:14px}
  .wide .ph b{font-size:60px;line-height:62px;letter-spacing:-.025em}
  .wide .ph i{font-size:17px}
  .wide .best{font-size:17px;line-height:22px;text-align:left}
  /* under the weather, and what is wrong or armed under it (--wx, its height) */
  .wide .vals{position:absolute;left:0;top:max(118px,calc(var(--wx,0px) + 22px));margin:0;flex-direction:column;gap:22px}
  .wide .val b{font-size:30px;line-height:36px}
  /* a phone on its side: the values end above the people's buttons */
  .wide.low .vals{top:max(104px,calc(var(--wx,0px) + 8px));gap:8px}
  .wide.low .val{min-height:0}
  .wide.low .val b{font-size:22px;line-height:26px}
  `;

  return { exports: { metered, spentCells, nextRain, cheapest, priceList, openDoors, binDue, alerts, hoursOf }, elements: [], content: { weather, people, front, settings, css } };
}
