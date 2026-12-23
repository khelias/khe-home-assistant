// The demo cameras' pictures: the made-up house drawn by the 3D engine from each camera's place,
// by day and night, summer and winter (demo/stills/, scripts/demo-stills.mjs). The page picks the
// one for its hour as the 3D view does its light, and today's season. No DOM and no imports, so the tests
// run it in Node.

const D2R = Math.PI / 180;

// the sun's altitude in degrees, within about half a degree: enough to tell day from night
export function sunAltitude(date, lat, lon) {
  const d = date.getTime() / 86400e3 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * D2R;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  const e = 23.439 * D2R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
  const hour = (280.46062 + 360.98564737 * d + lon) * D2R - ra;
  return Math.asin(Math.sin(lat * D2R) * Math.sin(dec) + Math.cos(lat * D2R) * Math.cos(dec) * Math.cos(hour)) / D2R;
}

// winter from November to March, as the 3D engine draws it
const isWinter = date => date.getMonth() >= 10 || date.getMonth() <= 2;

export function stillName(entity, date, { latitude, longitude }, today = date) {
  const season = isWinter(today) ? 'winter' : 'summer';
  const time = sunAltitude(date, latitude, longitude) > -3 ? 'day' : 'night';
  return `${entity.replace(/^camera\./, '')}-${season}-${time}.webp`;
}

// the cards add a time parameter so no cache answers; after the # it stays in the browser, so the
// same picture is not fetched again every ten seconds
export const stillUrl = (entity, date, place, today) => `./stills/${stillName(entity, date, place, today)}?v=__DEMO_VERSION__#`;
