// Øvelse på en ekte dag: varselet for en dag som har vært, så det som ble målt ved stasjonen.
//
// Spørsmålene står i databasen (exercise). Dataene hentes i nettleseren fra Været på den samlede siden
// (../vaeret/api/v1/…) med personens egen innlogging, så Været avgjør hva personen får se (nivå, private stasjoner).
// Kunnskap lagrer ingen værdata. Uten tilgang til Været (eller Termikk i Været) sier siden det, og spørsmålene står igjen.
//
// Adressen husker valget: #/ovelse/<id>?stasjon=<id>&dato=2026-07-14, så instruktøren kan forberede dagen.
//
// Eksempeldagene (day i databasen) er dager eieren har valgt ut, med sporene fra dagen. De står først, og vises med
// #/ovelse/<id>?dag=<dag>. Sporene vises på kart og som høyde over tid (public/dag.js) når fasiten vises.

import { dayCharts } from './dag.js';

const TZ = 'Europe/Oslo';
const WX = () => new URL('../vaeret/', document.baseURI).href;
const COMPASS = ['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV'];
const dirName = (d) => (d == null ? '' : COMPASS[Math.round((((d % 360) + 360) % 360) / 45) % 8]);
const n0 = (v) => (v == null ? '–' : String(Math.round(v)));
const n1 = (v) => (v == null ? '–' : (Math.round(v * 10) / 10).toLocaleString('nb-NO'));
const HOURS = [9, 18];

/** Timen i norsk tid og datoen for en UTC-tid. */
export function local(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
}

/** Skybasen fra en stasjon: 125 m per grad mellom temperatur og duggpunkt, over stasjonens høyde. */
export const baseFrom = (t, td, elev) => (t == null || td == null || elev == null ? null : Math.round(elev + 125 * Math.max(0, t - td)));

/** En tilfeldig dag i juni–august forrige sommer (eller i år, når sommeren er over). */
export function summerDay(now = new Date(), rnd = Math.random) {
  const y = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const start = Date.UTC(y, 5, 1), days = 92;
  return new Date(start + Math.floor(rnd() * days) * 864e5).toISOString().slice(0, 10);
}

/** Det viktigste fra varselet og målingene i dagslys, som korte setninger til «Slik ble det». */
export function compare(fc, obs, elev) {
  const day = (h) => h >= HOURS[0] && h <= HOURS[1];
  const f = fc.filter((x) => day(x.hour)), o = obs.filter((x) => day(x.hour));
  const max = (a, k) => { const v = a.map((x) => x[k]).filter((x) => x != null); return v.length ? Math.max(...v) : null; };
  const mid = (a, k) => { const v = a.filter((x) => x.hour >= 12 && x.hour <= 15).map((x) => x[k]).filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const out = [];
  const fw = max(f, 'wind_ms'), ow = max(o, 'wind_ms'), og = max(o, 'gust_ms');
  if (fw != null && ow != null) {
    const d = ow - fw;
    out.push(Math.abs(d) < 1.5 ? `Vinden traff omtrent: varslet høyst ${n1(fw)} m/s i laget, målt høyst ${n1(ow)} m/s ved stasjonen.`
      : d > 0 ? `Det blåste mer enn varslet: høyst ${n1(ow)} m/s målt mot ${n1(fw)} m/s i varselet.` : `Det blåste mindre enn varslet: høyst ${n1(ow)} m/s målt mot ${n1(fw)} m/s i varselet.`);
  }
  if (og != null && ow != null && og - ow >= 4) out.push(`Kastene var opptil ${n1(og)} m/s, ${n1(og - ow)} m/s over snittet: urolig luft.`);
  const fb = mid(f, 'base_m');
  const ob = mid(o.map((x) => ({ ...x, base: baseFrom(x.temp_c, x.dewpoint_c, elev) })), 'base');
  if (fb != null && ob != null) {
    const d = ob - fb;
    out.push(Math.abs(d) < 200 ? `Skybasen traff godt kl. 12–15: ca. ${n0(fb)} moh. i varselet og ca. ${n0(ob)} moh. regnet fra stasjonen.`
      : `Skybasen ble ${d > 0 ? 'høyere' : 'lavere'} enn varslet kl. 12–15: ca. ${n0(ob)} moh. regnet fra stasjonen mot ${n0(fb)} moh. i varselet.`);
  }
  const rain = o.reduce((s, x) => s + (x.precip_mm || 0), 0);
  if (rain >= 0.5) out.push(`Det kom ${n1(rain)} mm nedbør ved stasjonen mellom kl. ${HOURS[0]} og ${HOURS[1]}.`);
  return out;
}

const table = (el, head, rows) => {
  const t = el('table', 'kn-table');
  const tr = el('tr');
  for (const h of head) tr.append(el('th', null, h));
  t.append(el('thead', null, null, tr));
  const tb = el('tbody');
  for (const r of rows) { const x = el('tr'); for (const c of r) x.append(el('td', null, c)); tb.append(x); }
  t.append(tb);
  return el('div', 'kn-table-wrap', null, t);
};

async function wxGet(get, path) {
  return get(new URL(path, WX()).href);
}

export async function exercise(box, id, { get, el, link, q }) {
  const ex = await get(`api/v1/exercises/${encodeURIComponent(id)}`);
  const days = ex.days || [];
  const dayId = q.get('dag');
  if (dayId && days.some((d) => d.id === dayId)) return dayView(box, ex, dayId, { get, el, link });
  const head = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', ex.title), el('h1', 'page-title', ex.title)];
  if (ex.about) head.push(el('p', 'quiet', ex.about));
  if (days.length) {
    const grid = el('div', 'kn-days');
    for (const d of days) {
      const nice = new Date(`${d.date}T12:00:00Z`).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' });
      const a = link(null, `#/ovelse/${id}?dag=${d.id}`, 'kn-day-card');
      a.append(...[el('strong', null, d.title), el('span', 'quiet', `${d.place} · ${nice}`),
        el('span', 'kn-day-stats', `${d.pilots} spor · lengst ${String(d.km).replace('.', ',')} km fra start`),
        d.about ? el('span', null, d.about) : null, d.published ? null : el('span', 'kn-draft', 'Utkast')].filter(Boolean));
      grid.append(a);
    }
    head.push(el('h2', null, 'Eksempeldager'), el('p', 'quiet', 'Dager som er valgt ut og analysert på forhånd, med sporene fra dagen. Velg en, se på varselet sammen, og vis så hvordan det gikk.'), grid);
  }
  const pick = el('form', 'kn-pick');
  const stIn = el('input');
  stIn.id = 'kn-station'; stIn.setAttribute('list', 'kn-stations'); stIn.placeholder = 'Skriv navnet på stasjonen'; stIn.autocomplete = 'off';
  const dl = el('datalist');
  dl.id = 'kn-stations';
  const dIn = el('input');
  dIn.type = 'date'; dIn.id = 'kn-date'; dIn.min = '2022-01-01'; dIn.max = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  dIn.value = /^\d{4}-\d{2}-\d{2}$/.test(q.get('dato') || '') ? q.get('dato') : summerDay();
  const rnd = el('button', 'hn-btn', 'Tilfeldig sommerdag'); rnd.type = 'button';
  const go = el('button', 'hn-btn primary', 'Vis varselet'); go.type = 'submit';
  const lab = (t, input) => el('label', null, null, el('span', null, t), input);
  pick.append(lab('Stasjon', stIn), dl, lab('Dag', dIn), rnd, go);
  const status = el('p', 'quiet kn-status');
  status.setAttribute('aria-live', 'polite');
  const stage = el('div', 'kn-stage');
  if (days.length) {
    const more = el('details', 'kn-more', null, el('summary', null, 'Velg en annen dag og stasjon selv'), pick, status, stage);
    if (q.get('stasjon')) more.open = true;
    box.replaceChildren(...head, more);
  } else box.replaceChildren(...head, pick, status, stage);

  let stations = [];
  try {
    stations = (await wxGet(get, 'api/v1/stations')).filter((s) => s.visibility !== 'owner' && s.kind !== 'private');
    for (const s of stations) { const o = el('option'); o.value = s.name; dl.append(o); }
    const pre = stations.find((s) => s.id === q.get('stasjon'));
    if (pre) stIn.value = pre.name;
  } catch (e) {
    status.textContent = e?.status === 403 ? 'Øvelsen henter varsel og målinger fra Været, og du har ikke tilgang dit. Spør eieren, eller la instruktøren vise den.' : 'Fikk ikke kontakt med Været nå. Spørsmålene under kan brukes likevel.';
    stage.append(questions(el, 'Spørsmål til gruppa', ex.before));
    return;
  }
  rnd.addEventListener('click', () => { dIn.value = summerDay(); });
  pick.addEventListener('submit', async (e) => {
    e.preventDefault();
    const st = stations.find((s) => s.name === stIn.value.trim()) || stations.find((s) => s.name.toLowerCase() === stIn.value.trim().toLowerCase());
    if (!st) { status.textContent = 'Velg en stasjon fra lista.'; return; }
    if (!dIn.value) { status.textContent = 'Velg en dag som har vært.'; return; }
    history.replaceState(null, '', `#/ovelse/${id}?stasjon=${encodeURIComponent(st.id)}&dato=${dIn.value}`);
    await run(stage, status, st, dIn.value, ex, { get, el });
  });
  if (q.get('stasjon') && stIn.value) pick.requestSubmit();
}

function questions(el, title, list) {
  const s = el('section', 'kn-quiz', null, el('h2', null, title));
  const ol = el('ol', 'kn-before');
  for (const x of list) ol.append(el('li', null, x));
  s.append(ol);
  return s;
}

/** En eksempeldag: varselet og målingene fra Været for stasjonen, så sporene og fasiten fra databasen. */
async function dayView(box, ex, dayId, { get, el, link }) {
  const day = await get(`api/v1/days/${encodeURIComponent(dayId)}`);
  const nice = new Date(`${day.date}T12:00:00Z`).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const head = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', link(ex.title, `#/ovelse/${ex.id}`), ' › ', day.title),
    el('h1', 'page-title', day.title), el('p', 'quiet', `${day.place}, ${nice}`)];
  if (day.about) head.push(el('p', null, day.about));
  if (day.summary.length) head.push(el('ul', 'kn-facts', null, ...day.summary.map((x) => el('li', null, x))));
  const status = el('p', 'quiet kn-status');
  status.setAttribute('aria-live', 'polite');
  const stage = el('div', 'kn-stage');
  box.replaceChildren(...head, status, stage);
  const q = { before: day.before.length ? day.before : ex.before, after: day.after.length ? day.after : ex.after };
  await run(stage, status, { id: day.station, name: day.place, elevation_m: day.elev }, day.date, q, { get, el }, day);
}

async function run(stage, status, st, date, ex, { get, el }, day = null) {
  stage.replaceChildren();
  const nice = new Date(`${date}T12:00:00Z`).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  let fc = [], snd = null, why = '';
  // Eldre eksempeldager har ingen stasjon: varsel og målinger er ikke lagret så langt tilbake, så dagen er med for sporene
  if (!st.id && day) why = 'Det finnes ikke lagret varsel eller målinger fra denne dagen.';
  if (st.id) {
    status.textContent = 'Henter varselet …';
    try {
      snd = await wxGet(get, `api/v1/stations/${encodeURIComponent(st.id)}/thermal?date=${date}`);
      fc = (snd.hours || []).map((h) => ({ ...h, ...local(h.valid) })).filter((h) => h.date === date && h.hour >= HOURS[0] && h.hour <= HOURS[1]);
      if (!fc.length) why = 'Varselet for denne dagen mangler.';
    } catch (e) {
      why = e?.status === 403 ? 'Varselet med termikk krever nivået Premium i Været.' : e?.status === 404 ? 'Det finnes ikke noe varsel for denne stasjonen. Velg en annen, gjerne en fjellstasjon.' : 'Fikk ikke hentet varselet nå.';
    }
  }
  // Uten varsel er en egen dag ferdig her. En eksempeldag går videre til sporene og fasiten.
  if (!fc.length && !day) { status.textContent = why || 'Varselet for denne dagen mangler. Prøv en annen dag.'; return; }
  status.textContent = '';
  const elev = st.elevation_m ?? snd?.elevation_m ?? null;
  const step1 = el('section', 'kn-step', null,
    el('h2', null, `1. Varselet for ${nice}`),
    el('p', 'quiet', `${st.name}${elev != null ? `, ${n0(elev)} moh.` : '.'} Modellens varsel for dagen, med termikk regnet ut fra temperaturen i høyden. Vind er snittet i laget med termikk.`),
    fc.length ? table(el, ['Kl.', 'Vind', 'Termikktopp', 'Skybase', 'Sky', 'W*', 'CAPE'], fc.map((h) => [
      String(h.hour).padStart(2, '0'), `${n1(h.wind_ms)} m/s ${dirName(h.dir_deg)}`, `${n0(h.top_m)} moh.`, h.base_m != null ? `${n0(h.base_m)} moh.` : '–',
      h.cu ? 'Cumulus' : 'Blått', `${n1(h.wstar_ms)} m/s`, n0(h.cape_jkg)])) : el('p', 'kn-note', `${why} Diskuter dagen ut fra det som står over.`),
    questions(el, 'Diskuter før dere går videre', ex.before));
  const reveal = el('button', 'hn-btn primary kn-reveal', 'Vis hvordan det ble');
  reveal.type = 'button';
  stage.append(step1, reveal);
  reveal.addEventListener('click', async () => {
    reveal.disabled = true;
    reveal.textContent = 'Henter målingene …';
    // Hele døgnet i norsk tid, litt romslig: timene filtreres på datoen etterpå
    const from = Math.floor(Date.parse(`${date}T00:00:00Z`) / 1000) - 3 * 3600, to = from + 30 * 3600;
    let obs = [];
    if (st.id) try { obs = await wxGet(get, `api/v1/stations/${encodeURIComponent(st.id)}/hours?from=${from}&to=${to}`); } catch { /* sies under */ }
    const rows = (Array.isArray(obs) ? obs : []).map((h) => ({ ...h, ...local(h.time) })).filter((h) => h.date === date && h.hour >= HOURS[0] && h.hour <= HOURS[1]);
    reveal.remove();
    const step2 = el('section', 'kn-step', null, el('h2', null, day ? '2. Slik ble det' : '2. Slik ble det ved stasjonen'));
    if (!rows.length) {
      if (st.id) step2.append(el('p', 'quiet', 'Stasjonen har ingen målinger den dagen. Diskuter likevel hva dere ville sett etter.'));
    } else {
      step2.append(
        table(el, ['Kl.', 'Vind', 'Kast', 'Retning', 'Temp.', 'Duggpunkt', 'Skybase (anslag)'], rows.map((h) => [
          String(h.hour).padStart(2, '0'), `${n1(h.wind_ms)} m/s`, `${n1(h.gust_ms)} m/s`, dirName(h.dir_deg), `${n1(h.temp_c)} °C`, `${n1(h.dewpoint_c)} °C`,
          baseFrom(h.temp_c, h.dewpoint_c, elev) != null ? `${n0(baseFrom(h.temp_c, h.dewpoint_c, elev))} moh.` : '–'])),
        el('p', 'quiet', 'Skybasen er regnet fra temperatur og duggpunkt ved stasjonen (125 m per grad). Den er et anslag, ikke en måling av skyene.'));
      const facts = compare(fc, rows, elev);
      if (facts.length) { const ul = el('ul', 'kn-facts'); for (const f of facts) ul.append(el('li', null, f)); step2.append(ul); }
    }
    if (day) {
      step2.append(el('h3', null, 'Sporene fra dagen'), dayCharts(el, day, fc));
      if (day.story.length) step2.append(el('h3', null, 'Slik gikk det'), ...day.story.map((x) => el('p', null, x)));
    }
    step2.append(questions(el, 'Diskuter etterpå', ex.after));
    stage.append(step2);
  });
}
