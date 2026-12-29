// Eksempeldagen: sporene fra dagen på et kart sett ovenfra og som høyde over tid, med varselet for termikktopp og
// skybase lagt over. En glidebryter (og «Spill av») flytter alle pilotene samtidig, så gruppa ser hvem som fant løft
// hvor, og når. Alt bygges med createElementNS og textContent fra dataene i databasen (src/schema.js, day).

const NS = 'http://www.w3.org/2000/svg';
const TZ = 'Europe/Oslo';

function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, String(v));
  for (const k of kids) if (k != null) e.append(k);
  return e;
}

/** Sekunder som må legges til UTC for norsk tid den dagen (sommertid eller ikke). */
export function tzOffset(date) {
  const at = new Date(`${date}T12:00:00Z`);
  const h = +new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(at);
  return (h - 12) * 3600;
}
export const clock = (sec) => {
  const m = Math.floor(((sec % 86400) + 86400) % 86400 / 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** Posisjonen til et spor ved tiden t (sekunder UTC), lineært mellom punktene. null før start og etter landing. */
export function at(pts, t) {
  if (t < pts[0][3] || t > pts[pts.length - 1][3]) return null;
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid][3] <= t) lo = mid; else hi = mid; }
  const a = pts[lo], b = pts[hi], f = b[3] === a[3] ? 0 : (t - a[3]) / (b[3] - a[3]);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Rund lengde for målestokken: 1, 2, 5, 10, 20 … km, omtrent en femdel av bredden. */
export function niceKm(widthKm) {
  const raw = widthKm / 5, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).reduce((b, x) => (Math.abs(x - raw) < Math.abs(b - raw) ? x : b), p);
}

/** Kart og høydekurve for dagen. fc: timene fra varselet ({ hour, top_m, base_m }) i norsk tid, eller tomt. */
export function dayCharts(el, day, fc = []) {
  const tracks = day.tracks;
  const off = tzOffset(day.date);
  const t0 = Math.min(...tracks.map((t) => t.pts[0][3])), t1 = Math.max(...tracks.map((t) => t.pts[t.pts.length - 1][3]));

  // Kartet: rett projeksjon rundt midten, med km i begge retninger
  const all = tracks.flatMap((t) => t.pts).concat([[day.lat, day.lon, 0, 0]]);
  const lat0 = (Math.min(...all.map((p) => p[0])) + Math.max(...all.map((p) => p[0]))) / 2;
  const lon0 = (Math.min(...all.map((p) => p[1])) + Math.max(...all.map((p) => p[1]))) / 2;
  const kx = 111.32 * Math.cos(lat0 * Math.PI / 180), ky = 110.57;
  const xy = (la, lo) => [(lo - lon0) * kx, (lat0 - la) * ky];
  const P = all.map((p) => xy(p[0], p[1]));
  const minX = Math.min(...P.map((p) => p[0])), maxX = Math.max(...P.map((p) => p[0]));
  const minY = Math.min(...P.map((p) => p[1])), maxY = Math.max(...P.map((p) => p[1]));
  const W = 900, H = 560, pad = 40;
  const k = Math.min((W - 2 * pad) / Math.max(1, maxX - minX), (H - 2 * pad) / Math.max(1, maxY - minY));
  const ox = (W - (maxX - minX) * k) / 2 - minX * k, oy = (H - (maxY - minY) * k) / 2 - minY * k;
  const map = (la, lo) => { const [x, y] = xy(la, lo); return [ox + x * k, oy + y * k]; };

  const mapSvg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'kn-map', role: 'img', 'aria-label': `Sporene ${day.place} ${day.date}, sett ovenfra` });
  mapSvg.append(s('rect', { x: 0, y: 0, width: W, height: H, class: 'kn-map-bg' }));
  // Rutenett hver målestokk-lengde, så avstandene kan leses
  const step = niceKm((W - 2 * pad) / k);
  for (let gx = Math.ceil(minX / step) * step; gx <= maxX + step; gx += step) mapSvg.append(s('line', { x1: ox + gx * k, y1: 0, x2: ox + gx * k, y2: H, class: 'kn-grid' }));
  for (let gy = Math.ceil(minY / step) * step; gy <= maxY + step; gy += step) mapSvg.append(s('line', { x1: 0, y1: oy + gy * k, x2: W, y2: oy + gy * k, class: 'kn-grid' }));
  tracks.forEach((t, i) => {
    mapSvg.append(s('polyline', { points: t.pts.map((p) => map(p[0], p[1]).map((v) => v.toFixed(1)).join(',')).join(' '), class: `kn-trk kn-trk-${(i % 8) + 1}${t.me ? ' is-me' : ''}` }));
    const [ex, ey] = map(...t.pts[t.pts.length - 1]);
    mapSvg.append(s('circle', { cx: ex.toFixed(1), cy: ey.toFixed(1), r: 5, class: `kn-land kn-trk-${(i % 8) + 1}` }));
  });
  const [sx, sy] = map(day.lat, day.lon);
  mapSvg.append(s('path', { d: `M${sx.toFixed(1)} ${(sy - 11).toFixed(1)} l10 18 h-20 z`, class: 'kn-start' }),
    s('text', { x: (sx + 14).toFixed(1), y: (sy - 6).toFixed(1), class: 'kn-map-label' }, day.place));
  // Målestokk og nord
  mapSvg.append(s('line', { x1: pad, y1: H - 22, x2: pad + step * k, y2: H - 22, class: 'kn-scale' }),
    s('text', { x: pad, y: H - 30, class: 'kn-map-label' }, `${step} km`),
    s('path', { d: `M${W - 34} 46 l10 -26 l10 26 l-10 -7 z`, class: 'kn-north' }),
    s('text', { x: W - 24, y: 62, 'text-anchor': 'middle', class: 'kn-map-label' }, 'N'));
  const dots = tracks.map((t, i) => { const c = s('circle', { r: t.me ? 8 : 6, class: `kn-dot kn-trk-${(i % 8) + 1}` }); mapSvg.append(c); return c; });
  const timeLabel = s('text', { x: pad, y: 34, class: 'kn-map-time' }, '');
  mapSvg.append(timeLabel);

  // Høydekurven: tid langs x i norsk tid, høyde langs y, med varslet termikktopp og skybase
  const BW = 900, BH = 320, L = 56, R = 16, T = 16, B = 34;
  const fcIn = fc.filter((h) => h.top_m != null || h.base_m != null);
  const maxAlt = Math.max(...tracks.flatMap((t) => t.pts.map((p) => p[2])), ...fcIn.map((h) => Math.max(h.top_m || 0, h.base_m || 0)));
  const yMax = Math.ceil((maxAlt + 200) / 500) * 500;
  const tx = (sec) => L + ((sec - t0) / Math.max(1, t1 - t0)) * (BW - L - R);
  const ty = (alt) => T + (1 - Math.max(0, alt) / yMax) * (BH - T - B);
  const baro = s('svg', { viewBox: `0 0 ${BW} ${BH}`, class: 'kn-baro', role: 'img', 'aria-label': 'Høyden over tid for hver pilot, med varslet termikktopp og skybase' });
  baro.append(s('rect', { x: 0, y: 0, width: BW, height: BH, class: 'kn-map-bg' }));
  for (let a = 0; a <= yMax; a += 500) baro.append(s('line', { x1: L, y1: ty(a), x2: BW - R, y2: ty(a), class: 'kn-grid' }), s('text', { x: L - 8, y: ty(a) + 5, 'text-anchor': 'end', class: 'kn-axis' }, String(a)));
  baro.append(s('text', { x: L + 6, y: T + 14, class: 'kn-axis' }, 'moh.'));
  for (let h = Math.ceil((t0 + off) / 3600); (h * 3600 - off) <= t1; h++) {
    const x = tx(h * 3600 - off);
    baro.append(s('line', { x1: x, y1: T, x2: x, y2: BH - B, class: 'kn-grid' }), s('text', { x, y: BH - 12, 'text-anchor': 'middle', class: 'kn-axis' }, `${String(h % 24).padStart(2, '0')}`));
  }
  // Varselet som trapper: én verdi per time, fra halv til halv
  const stepLine = (key, cls, label) => {
    const hs = fcIn.filter((h) => h[key] != null).map((h) => [h.hour * 3600 - off, h[key]]).filter(([sec]) => sec >= t0 - 1800 && sec <= t1 + 1800);
    if (!hs.length) return;
    const d = hs.map(([sec, v], i) => `${i ? 'L' : 'M'}${Math.max(L, tx(sec - 1800)).toFixed(1)} ${ty(v).toFixed(1)} H${Math.min(BW - R, tx(sec + 1800)).toFixed(1)}`).join(' ');
    baro.append(s('path', { d, class: cls }));
    // Merkelappen ved høyre kant: termikktoppen over linja, skybasen under, så de ikke dekker hverandre
    const [, lv] = hs[hs.length - 1];
    baro.append(s('text', { x: BW - R - 6, y: ty(lv) + (key === 'base_m' ? 18 : -8), 'text-anchor': 'end', class: `kn-axis ${cls}-label` }, label));
  };
  stepLine('top_m', 'kn-fc-top', 'Varslet termikktopp');
  stepLine('base_m', 'kn-fc-base', 'Varslet skybase');
  tracks.forEach((t, i) => baro.append(s('polyline', { points: t.pts.map((p) => `${tx(p[3]).toFixed(1)},${ty(p[2]).toFixed(1)}`).join(' '), class: `kn-trk kn-trk-${(i % 8) + 1}${t.me ? ' is-me' : ''}` })));
  const cursor = s('line', { y1: T, y2: BH - B, class: 'kn-cursor' });
  baro.append(cursor);

  // Forklaringen: hvem er hvem, med farge, høyeste høyde og lengste avstand
  const legend = el('ul', 'kn-legend');
  const readouts = tracks.map((t, i) => {
    const top = Math.max(...t.pts.map((p) => p[2]));
    const sw = s('svg', { viewBox: '0 0 24 8', class: 'kn-swatch', 'aria-hidden': 'true' }, s('line', { x1: 1, y1: 4, x2: 23, y2: 4, class: `kn-trk kn-trk-${(i % 8) + 1}${t.me ? ' is-me' : ''}` }));
    const now = el('span', 'kn-now');
    legend.append(el('li', null, null, sw, el('strong', null, t.label), el('span', 'quiet', ` høyest ${top} moh., ${clock(t.pts[0][3] + off)}–${clock(t.pts[t.pts.length - 1][3] + off)}`), now));
    return now;
  });

  // Tiden: glidebryter og avspilling
  const slider = el('input', 'kn-time');
  Object.assign(slider, { type: 'range', min: String(t0), max: String(t1), step: '10', value: String(t0) });
  slider.setAttribute('aria-label', 'Tid på dagen');
  const play = el('button', 'hn-btn primary', 'Spill av dagen');
  play.type = 'button';
  const show = (t) => {
    timeLabel.textContent = `kl. ${clock(t + off)}`;
    cursor.setAttribute('x1', tx(t).toFixed(1)); cursor.setAttribute('x2', tx(t).toFixed(1));
    tracks.forEach((tr, i) => {
      const p = at(tr.pts, t);
      dots[i].classList.toggle('is-off', !p);
      readouts[i].textContent = p ? `nå ${Math.round(p[2])} moh.` : '';
      if (p) { const [x, y] = map(p[0], p[1]); dots[i].setAttribute('cx', x.toFixed(1)); dots[i].setAttribute('cy', y.toFixed(1)); }
    });
  };
  let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; play.textContent = 'Spill av dagen'; };
  slider.addEventListener('input', () => { stop(); show(+slider.value); });
  play.addEventListener('click', () => {
    if (raf) { stop(); return; }
    play.textContent = 'Stopp';
    let v = +slider.value >= t1 ? t0 : +slider.value, last = performance.now();
    const span = 30_000; // hele dagen på et halvt minutt
    const tick = (now) => {
      v += ((now - last) / span) * (t1 - t0); last = now;
      if (v >= t1) { v = t1; slider.value = String(v); show(v); stop(); return; }
      slider.value = String(v); show(v);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  show(t0);

  const controls = el('div', 'kn-timebar', null, play, slider);
  return el('div', 'kn-day-charts', null,
    el('figure', 'kn-chart', null, mapSvg, el('figcaption', 'quiet', `Sporene sett ovenfra. Rutene er ${step} km. Trekanten er startstedet, prikkene er der pilotene landet.`)),
    controls,
    el('figure', 'kn-chart', null, baro, el('figcaption', 'quiet', fcIn.length ? 'Høyden over tid. De stiplede linjene er varslet termikktopp og skybase time for time.' : 'Høyden over tid.')),
    legend);
}
