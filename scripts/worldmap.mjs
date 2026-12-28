// Writes src/worldmap.json: a dotted land map, sampled from Natural Earth (world-atlas, public domain).
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { feature } from 'topojson-client'; import { geoContains, geoBounds } from 'd3-geo';
const world = createRequire(import.meta.url)('world-atlas/countries-110m.json');
const F = feature(world, world.objects.countries).features.map((f) => ({ f, n: f.properties.name, b: geoBounds(f) }));
const ME = new Set(['Saudi Arabia', 'United Arab Emirates', 'Oman', 'Yemen', 'Qatar', 'Kuwait', 'Iraq', 'Jordan', 'Israel', 'Palestine', 'Lebanon', 'Syria', 'Bahrain']);
const NA = new Set(['Canada', 'United States of America', 'Mexico']);
const step = 1.9, lon0 = -138, lon1 = 74, lat0 = 68, lat1 = 4, k = 1000 / (lon1 - lon0);
const y = (lat) => (lat0 - lat) * k * 1.18, dots = [];
let row = 0;
for (let lat = lat0; lat >= lat1; lat -= step / 1.18, row++) for (let lon = lon0 + (row % 2 ? step / 2 : 0); lon <= lon1; lon += step) {
  const hit = F.find(({ f, b }) => { const inLon = b[0][0] <= b[1][0] ? lon >= b[0][0] && lon <= b[1][0] : lon >= b[0][0] || lon <= b[1][0]; return inLon && lat >= b[0][1] && lat <= b[1][1] && geoContains(f, [lon, lat]); });
  if (!hit) continue;
  const g = ME.has(hit.n) ? 3 : hit.n === 'United States of America' && lon > -92 && lat < 36.6 ? 2 : NA.has(hit.n) ? 1 : 0;
  dots.push([Math.round((lon - lon0) * k), Math.round(y(lat)), g]);
}
fs.writeFileSync('src/worldmap.json', JSON.stringify({ w: 1000, h: Math.round(y(lat1)), dots }));
console.log(dots.length, 'dots', Math.round(y(lat1)));
