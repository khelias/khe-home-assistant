// The house page's Toad (ADR-023): the doors, the TV wall's light, the TV, the motion with its trail on the floor, the alarm.
// Loaded by cards/khe-cards.js with ?v=; zero imports.

export default function init({ esc, hasValue, stateOf, numOf, joinEt, cap, HOUR, DAY, dayStarts, weekdayOf, dayName, clockAt, shortWhen, agoText, stateHistoryRequest, onTimes, mergeTimes, dailyRequest, stateIs, cellSheet, cellValue, cellTone, cellNote, durText, brightnessPct, sliderAction, motionRows, motionHeadline, rowLast, graphOf, trailRooms, trailRuns, todaySessions, sessionLines, tvNow, stackPoints, stackStats } = {}) {
  const ONOFF = { source: 'history' };
  const share = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));

  // the doors: { text, bad, rows: [{ name, entity, open, value, last }] }, `on` each one's openings (ms, oldest first)
  function doorsNow(states, conf, on, w, lang, now, tz) {
    const armed = conf.alarms.some(a => stateIs(stateOf(states, a.entity), 'armed_*'));
    const rows = conf.doors.map(d => {
      const st = states[d.entity], open = !!st && st.state === 'on', known = hasValue(st), t = on && on[d.entity] ? on[d.entity].at(-1) : undefined;
      return { ...d, open, known, bad: !known || (open && armed), last: !known ? w.notKnown : t === undefined ? (on ? w.house.openedLongAgo : '') : w.house.opened(shortWhen(t, now, lang, tz)) };
    });
    const open = rows.filter(r => r.open), lost = rows.filter(r => !r.known);
    const text = open.length ? w.house.doorsOpen(joinEt(open.map(r => r.name), lang)) : lost.length ? w.house.silent(joinEt(lost.map(r => r.name), lang)) : w.house.doorsShut;
    return { text, bad: rows.some(r => r.bad), rows };
  }

  function doors(x) {
    const c = x.conf.toad, ids = c.doors.map(d => d.entity), w = x.w;
    // a week back, as the front page's own day is too short to say when a door nobody uses was last open
    const d = x.load('doors', () => ({ ...stateHistoryRequest(ids, x.now), start_time: new Date(x.now - 7 * DAY).toISOString() }), { reduce: res => onTimes(res, ids), direct: true }), day = x.times(watched(c));
    const on = d && d.res ? Object.fromEntries(ids.map(id => [id, mergeTimes(d.res[id], (day && day[id]) || [])])) : null;
    const r = doorsNow(x.s, c, on, w, x.lang, x.now, x.tz), L = x.look;
    return L.sec(L.big(r.text), L.col(...r.rows.map((o, i) => L.row(o.name, o.open ? w.words.open : o.last, { warn: o.bad, at: x.history(`d${i}`, { title: o.name, entity: o.entity, color: 'blue', text: s => cap((s[o.entity] || {}).state === 'on' ? w.words.open : w.words.closed), history: { entity: o.entity, ...ONOFF } }) }))));
  }

  // a light: its switch, how bright and which white; `aria` names it where `name` alone does not, `sub` what is said of it
  function lightRows(x, k, { entity, name, aria = name, tone, tones }, sub = '') {
    const w = x.w, L = x.look, st = x.s[entity], known = hasValue(st);
    x.slide(k, pct => { x.yields(`${k}-on`, 'on'); return sliderAction(entity, pct); });
    return [
      x.control(`${k}-on`, entity, name, sub, { aria, also: `${k}-tone`, at: x.history(`${k}-past`, { title: aria, entity, color: 'yellow', history: { entity, ...ONOFF } }) }),
      known ? L.slider(brightnessPct(st), w.brightness(aria), k) : '',
      L.seg(x.choose(`${k}-tone`, tone, tones, `${k}-on`), w.house.tone(aria))
    ];
  }

  // the look's three chart colours: the two apps watched most have their own, the rest one together
  const appColor = (apps, name) => `var(--s${Math.min(3, (apps.findIndex(a => a.name === name) + 1) || 3)})`;

  // sessions over their day as shares of it
  const daySpans = (list, apps, from, to, now) => list.map(s => ({ from: share(s.start, from, to), to: share(s.end ?? now, from, to), c: appColor(apps, s.app) }));

  // a day's list as the sensor left it: its state in the day's last minute
  const sessionsRequest = (entity, end) => ({
    type: 'history/history_during_period', start_time: new Date(end - 60e3).toISOString(), end_time: new Date(end).toISOString(), entity_ids: [entity],
    include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false
  });

  function tv(x) {
    const c = x.conf.toad.tv, w = x.w, h = w.house, L = x.look, n = tvNow(c, x.s, x.now, x.lang, x.tz);
    const [today, tomorrow] = [dayStarts(1, x.now, x.tz)[0], dayStarts(1, x.now + DAY, x.tz)[0]], now = todaySessions(x.s[c.sessions], x.now, x.tz);
    const act = (k, a) => x.act(k, c.entity, a);
    const power = n.kind === 'on' ? L.btn(w.turnOff, act('tvoff', c.buttons.power_off)) : n.kind === 'off' ? L.btn(w.turnOn, act('tvon', c.buttons.power_on)) : '';
    const strip = (list, a, b, say) => `<div class="col">${L.strip(daySpans(list, c.apps, a, b, x.now), say, 18)}${L.axis(['0', '6', '12', '18', '24'])}</div>`;
    // asked again at midnight and an hour on: HA compiles the day before's last hour only after midnight
    const week = x.load('tvweek', () => dailyRequest(c.apps.map(a => a.statistic), ['change'], 7, x.now, x.tz), { stamp: `${today}|${dayStarts(1, x.now - HOUR, x.tz)[0]}` }), days = week && week.res;
    const pts = stackPoints(days, c.apps.map(a => ({ statistic: a.statistic, today: { entity: a.entity } })), 7, x.now, x.tz, x.s);
    const total = durText(pts[6].v || 0, x.lang), yesterday = numOf(x.s[c.yesterday]), { total: week7, avg } = stackStats(pts);
    // a day just begun has nothing to show yet
    const j = x.ui.tvDay ?? ((pts[6].v || 0) * 3600 >= 30 ? 6 : 5), top = Math.max(...pts.map(p => p.v || 0)) || 1, day = pts[j];
    const cols = L.pick(pts.map((p, i) => ({ v: (p.v || 0) / top, l: w.weekdaysShort[weekdayOf(p.t, x.tz)], on: i === j, aria: `${p.today ? cap(w.today) : dayName(p.t, x.tz, x.lang)}, ${p.v === null ? w.notKnown : durText(p.v, x.lang)}`, at: x.on(`tw${i}`, () => x.set({ tvDay: i })) })), 78, h.week);
    const apps = c.apps.map((a, i) => ({ ...a, h: day.parts[i] || 0 })).filter(a => a.h * 3600 >= 30).sort((a, b) => b.h - a.h);
    const lanes = apps.map((a, i) => L.lane(a.name, `<span class="gauge" style="width:${Math.max(2, (a.h / apps[0].h) * 100).toFixed(1)}%;background:${appColor(c.apps, a.name)}"></span>`, x.history(`ta${i}`, cellSheet({ name: a.name, entity: a.entity, decimals: 2, history: ONOFF }, x.s, x.lang)), durText(a.h, x.lang)));
    let past = '', list = now;
    if (j < 6) {
      const end = pts[j + 1].t, d = x.load(`tv${day.t}`, () => sessionsRequest(c.sessions, end), { stamp: 'once', reduce: res => (res[c.sessions] || []).at(-1), direct: true }), row = d && d.res;
      list = row ? todaySessions({ state: row.s, attributes: row.a }, end - 1, x.tz).map(s => ({ ...s, end: s.end ?? end })) : [];
      past = list.length ? strip(list, day.t, end, h.sessions(dayName(day.t, x.tz, x.lang))) : '';
    }
    // the running session is all of today when what came before it was less than a minute in all, apps passed on the way
    const last = now.at(-1), whole = last?.end === null && now.slice(0, -1).reduce((a, s) => a + s.end - s.start, 0) < 60e3;
    // the picked day's sessions by the clock, which the strip alone does not name
    const lines = sessionLines(list, x.now, x.lang, x.tz).map(s => L.lane(s.when, `<span class="ln">${esc(s.app)}</span>`, '', s.dur));
    const profiles = n.kind === 'on' && c.profiles.length ? `${L.ctl(h.profile, h.profileAsks)}${L.seg(c.profiles.map((p, i) => ({ t: p.name, at: act(`tp${i}`, p.tap_action) })), w.switchProfile)}` : '';
    return L.sec(L.head(c.name, n.kind === 'on' ? n.big : n.kind === 'off' ? w.words.off : w.words.unavailable), L.hbox(power, L.btn(w.remote, act('tvre', c.buttons.remote))),
      L.row(cap(w.today), total, { sub: n.kind === 'on' ? (whole ? h.watching(clockAt(last.start, x.tz)) : n.note) : last && last.end !== null ? h.lastEnded(last.app, clockAt(last.end, x.tz)) : '', at: x.history('tvh', { title: c.name, entity: c.entity, color: 'indigo', history: { entity: c.entity, ...ONOFF, active: ['on', 'playing', 'paused', 'idle', 'standby', 'buffering'] } }) }),
      strip(now, today, tomorrow, h.sessions(w.today)),
      L.row(cap(w.yesterday), yesterday === null ? '–' : durText(yesterday, x.lang)),
      week && week.error ? L.say(w.dataFailed, true) : L.col(L.row(w.kinds.week, avg === null ? '–' : durText(week7, x.lang), { sub: avg === null ? '' : w.perDay(durText(avg, x.lang)) }), cols, past), L.col(...lanes), L.col(...lines), profiles);
  }

  const watched = c => [...c.doors.map(d => d.entity), ...c.motion.groups.flatMap(g => g.rooms.map(r => r.entity))];

  // the lanes' last mark is the clock's half hour that runs now, so nothing moves while nobody does
  const laneEnd = (now, step = HOUR / 2) => (Math.floor(now / step) + 1) * step;

  // half an hour's motion is one mark: the marks that touch are one span
  function motionSpans(times, now, step = HOUR / 2) {
    const from = laneEnd(now, step) - DAY, seen = [...new Set(times.filter(t => t >= from).map(t => Math.floor((t - from) / step)))].sort((a, b) => a - b), out = [];
    for (const i of seen) { const l = out.at(-1); if (l && l.end === i) l.end = i + 1; else out.push({ at: i, end: i + 1 }); }
    return out.map(s => ({ from: (s.at * step) / DAY, to: Math.min(1, (s.end * step) / DAY) }));
  }

  function motion(x) {
    const c = x.conf.toad.motion, w = x.w, h = w.house, L = x.look, on = x.times(watched(x.conf.toad));
    const rows = motionRows(c, x.s, on || {}, x.now), m = motionHeadline(rows, x.s, x.conf.toad.alarms, x.now, x.lang, x.tz);
    const loud = m.tone === 'bad', last = rows.filter(r => r.last !== null).sort((a, b) => b.last - a.last)[0];
    const right = on === false ? w.dataFailed : !on ? '' : loud ? '' : m.tone === 'live' ? h.motionIn(m.big) : last ? h.motionLast(last.name, agoText(last.last, x.now, x.lang, x.tz)) : w.noMotion;
    let i = 0;
    const list = c.groups.map(g => L.col(...rows.filter(r => r.group === g.name).map(r => {
      const hot = loud && m.entity === r.entity, k = `m${i++}`;
      return L.lane(r.name, L.strip(motionSpans(r.times, x.now).map(s => (hot ? { ...s, c: 'var(--warn)' } : s))), `${x.history(k, { title: r.name, entity: r.entity, decimals: 0, unit: w.timesUnit, color: 'teal', text: s => ((s[r.entity] || {}).state === 'on' ? w.motionOn : w.motionOff), history: { entity: r.entity, source: 'history', counts: true } })} aria-label="${esc(w.motionRow(r.name, on ? rowLast(r, x.now, x.lang, x.tz) : w.notKnown))}"`);
    })));
    const from = [24, 18, 12, 6].map(n => clockAt(laneEnd(x.now) - n * HOUR, x.tz));
    return L.sec(L.head(h.motion, right), loud ? L.say(`${m.label}: ${m.big}, ${m.note}`, true) : '', ...list, `<div class="under">${L.axis([...from, w.now])}</div>`);
  }

  // the last movement on the floor: one walk of two rooms or more in the last five minutes, [[x, y, z], ...], or null; more
  // than one walk is more than one person, which one line cannot say
  function trail(x) {
    const c = x.conf.toad.motion, plan = c.plan, on = plan && x.times(watched(x.conf.toad));
    if (!on) return null;
    const rows = motionRows(c, x.s, on, x.now), recent = trailRooms(plan, rows, x.now, 5);
    const walks = trailRuns(graphOf(plan), recent, new Set(plan.pirs.map(p => p.room)));
    return walks.length === 1 && recent.length > 1 ? walks[0].map(([a, b]) => [+a.toFixed(2), 0.05, +b.toFixed(2)]) : null;
  }

  function alarm(x) {
    const c = x.conf.toad, w = x.w, L = x.look;
    // HA's own dialog arms it, so each part says how it stands and leads there
    const parts = c.alarms.map((a, k) => {
      const s = stateOf(x.s, a.entity), said = c.states.find(r => stateIs(s, r.state));
      return L.link(a.name, said ? said.text : w.notKnown, x.on(`a${k}`, () => x.more(a.entity)));
    });
    const rows = c.guard.map((g, i) => {
      const note = cellNote(g, x.s, x.lang), v = cellValue(g, x.s, x.lang);
      return L.row(g.name, v, { sub: note, warn: cellTone(g, x.s) === 'bad', at: x.history(`g${i}`, cellSheet(g, x.s, x.lang)) });
    });
    return L.sec(L.head(c.title), L.col(...parts), L.col(...rows), L.say(c.notice));
  }

  return { exports: { doorsNow, motionSpans, daySpans, sessionsRequest, lightRows, tvSection: tv }, elements: [], content: { sections: x => [doors(x), x.look.sec(...lightRows(x, 'light', x.conf.toad.light)), tv(x), motion(x), alarm(x)], trail } };
}
