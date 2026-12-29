// Hva innholdet i databasen kan inneholde (src/store.js). Alt sjekkes før det lagres, og siden tegner det igjen med
// textContent og createElementNS (public/fig.js), så tekst aldri blir HTML.
//
// - subject (fag): { title, about, icon?, soon?, topics[{ id, label, about? }] }. icon: navnet på et ikon i
//   public/ikoner.js. soon: vises som «Kommer» på forsiden, uten lenke, for fag som er planlagt. topics: temaene som går
//   på tvers av nivåene (termikk, vind …), i rekkefølge. skip: nivåene (id) der temaet ikke passer, og som ikke vises.
// - level (nivå, forelder er faget): { title, about }
// - lesson (leksjon, forelder er nivået): { title, ref?, text[], points[], fig?, topic?, try[{ label, href }], quiz[{ q, a }] }
//   topic: et tema fra faget, så leksjonene om samme tema på ulike nivåer henger sammen. review: en instruktør bør lese
//   den gjennom (vises bare for eieren).
//   ref: hvilket krav i pensumet den dekker. href er relativ til den samlede siden (../vaeret/termikk) eller en annen
//   leksjon (#/leksjon/<id>), aldri en full adresse.
// - fig (tegning): { title, alt, viewBox, base[el], layers[{ id, label, text, hide?[id], els[el] }] }. hide: lag som
//   skjules mens dette laget vises (f.eks. «Med vind» i stedet for søylen uten vind). scenes[{ id, label, base[el] }]
//   og layer.scene: scenarioer man bytter mellom i samme tegning. Et element er
//   [tag, { attributter }, ...barn], der et barn er et element eller en tekst. Bare tagger og attributter fra listene
//   under: ingen lenker, skript, bilder eller hendelser.
// - exercise (øvelse på en ekte dag, forelder er faget): { title, about, before[], after[] }
// - day (eksempeldag til en øvelse, forelder er øvelsen): { title, date, place, lat, lon, elev?, station?, about?,
//   summary[], story[], before[], after[], tracks[{ label, me?, pts[[lat, lon, høyde, sekund]] }] }. En dag eieren har
//   valgt ut og analysert: varsel og målinger hentes fra Været for station og date, sporene står her. sekund er tiden
//   i UTC fra midnatt den dagen. label er aldri et navn på en annen pilot («Pilot 2»).
// - page (fri side, f.eks. kildene og forbeholdet): { title, text[], links[{ label, url }] }. url er bare https.

export const KINDS = ['subject', 'level', 'lesson', 'fig', 'exercise', 'day', 'page'];

export const TAGS = new Set(['g', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan']);
export const ATTRS = new Set(['d', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points',
  'class', 'transform', 'text-anchor', 'dx', 'dy']);
const NUM_ATTR = /^-?\d{1,5}(\.\d{1,3})?$/;
const PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]{1,4000}$/;
const POINTS = /^[0-9.,\s-]{1,2000}$/;
const CLASS = /^[a-z0-9][a-z0-9 -]{0,80}$/;
const TRANSFORM = /^((translate|rotate|scale)\(\s*-?[\d.]+(\s*[, ]\s*-?[\d.]+){0,2}\s*\)\s*){1,3}$/;
const VIEWBOX = /^-?\d{1,4}(\s+-?\d{1,4}){3}$/;
const LIMIT_ELS = 3000;
const TOPIC = /^[a-z0-9][a-z0-9-]{0,39}$/;

const str = (v, max, what) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new RangeError(`${what}: tekst på høyst ${max} tegn`);
  return v.trim();
};
const num = (v, min, max, what) => {
  const x = Number(v);
  if (v == null || v === '' || !Number.isFinite(x) || x < min || x > max) throw new RangeError(`${what}: tall fra ${min} til ${max}`);
  return x;
};
const opt = (v, max, what) => (v == null || v === '' ? null : str(v, max, what));
const arr = (v, max, what, f) => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > max) throw new RangeError(`${what}: liste med høyst ${max}`);
  return v.map(f);
};

/** Relativ adresse inne på den samlede siden: ../vaeret/termikk, #/leksjon/hang, ./. Aldri skjema eller vert. */
export function relHref(v) {
  const s = str(v, 200, 'href');
  if (/[:\\\s]/.test(s) || s.startsWith('//')) throw new RangeError('href: bare relative adresser');
  return s;
}
const httpsUrl = (v) => {
  const s = str(v, 300, 'url');
  let u;
  try { u = new URL(s); } catch { throw new RangeError('url: ugyldig'); }
  if (u.protocol !== 'https:' || u.username || u.password) throw new RangeError('url: bare https');
  return u.href;
};

/** Ett element i en tegning, sjekket og renset. count teller elementene i hele tegningen. */
export function checkEl(el, count = { n: 0 }, depth = 0) {
  if (typeof el === 'string') return str(el, 200, 'tekst i tegningen');
  if (!Array.isArray(el) || el.length < 1) throw new RangeError('element: [tag, attributter, ...barn]');
  if (++count.n > LIMIT_ELS || depth > 8) throw new RangeError('tegningen er for stor');
  const [tag, attrs = {}, ...kids] = el;
  if (!TAGS.has(tag)) throw new RangeError(`ukjent tag: ${String(tag).slice(0, 20)}`);
  if (typeof attrs !== 'object' || Array.isArray(attrs) || attrs === null) throw new RangeError('attributter: objekt');
  const out = {};
  for (const [k, raw] of Object.entries(attrs)) {
    if (!ATTRS.has(k)) throw new RangeError(`ukjent attributt: ${k.slice(0, 20)}`);
    const v = String(raw);
    const ok = k === 'd' ? PATH.test(v) : k === 'points' ? POINTS.test(v) : k === 'class' ? CLASS.test(v)
      : k === 'transform' ? TRANSFORM.test(v) : k === 'text-anchor' ? /^(start|middle|end)$/.test(v) : NUM_ATTR.test(v);
    if (!ok) throw new RangeError(`ugyldig verdi for ${k}`);
    out[k] = v;
  }
  if (kids.some((k) => typeof k === 'string') && tag !== 'text' && tag !== 'tspan') throw new RangeError('tekst bare i text og tspan');
  return [tag, out, ...kids.map((k) => checkEl(k, count, depth + 1))];
}

const CHECK = {
  subject: (b) => {
    const seen = new Set();
    return {
      title: str(b.title, 80, 'title'), about: opt(b.about, 400, 'about'), icon: opt(b.icon, 30, 'icon'), soon: b.soon === true,
      topics: arr(b.topics, 30, 'topics', (t) => {
        const id = String(t?.id ?? '');
        if (!TOPIC.test(id) || seen.has(id)) throw new RangeError('topics.id: unik id');
        seen.add(id);
        const skip = arr(t.skip, 10, 'topics.skip', (x) => (TOPIC.test(String(x)) ? String(x) : (() => { throw new RangeError('topics.skip: id'); })()));
        return { id, label: str(t.label, 60, 'topics.label'), about: opt(t.about, 300, 'topics.about'), skip };
      }),
    };
  },
  level: (b) => ({ title: str(b.title, 80, 'title'), about: opt(b.about, 600, 'about') }),
  lesson: (b) => ({
    title: str(b.title, 120, 'title'),
    ref: opt(b.ref, 300, 'ref'),
    text: arr(b.text, 30, 'text', (s) => str(s, 2000, 'text')),
    points: arr(b.points, 20, 'points', (s) => str(s, 400, 'points')),
    fig: b.fig == null ? null : (/^[a-z0-9][a-z0-9-]{0,59}$/.test(b.fig) ? b.fig : (() => { throw new RangeError('fig: id'); })()),
    review: b.review === true,
    topic: b.topic == null || b.topic === '' ? null : (TOPIC.test(String(b.topic)) ? String(b.topic) : (() => { throw new RangeError('topic: id'); })()),
    try: arr(b.try, 8, 'try', (t) => ({ label: str(t?.label, 80, 'try.label'), href: relHref(t?.href) })),
    quiz: arr(b.quiz, 20, 'quiz', (q) => ({ q: str(q?.q, 600, 'quiz.q'), a: str(q?.a, 1500, 'quiz.a') })),
  }),
  fig: (b) => {
    const count = { n: 0 };
    if (!VIEWBOX.test(String(b.viewBox))) throw new RangeError('viewBox: fire tall');
    const ids = new Set();
    return {
      title: str(b.title, 120, 'title'),
      alt: str(b.alt, 600, 'alt'),
      viewBox: String(b.viewBox),
      base: arr(b.base, 400, 'base', (e) => checkEl(e, count)),
      // Scenarioer man kan bytte mellom i samme tegning (f.eks. flatmark og fjell): eget grunnlag per scenario, og lag
      // som bare hører til ett av dem (layer.scene). Lag uten scene vises i alle.
      scenes: arr(b.scenes, 4, 'scenes', (sc) => {
        const id = String(sc?.id ?? '');
        if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) throw new RangeError('scenes.id: id');
        return { id, label: str(sc.label, 40, 'scenes.label'), base: arr(sc.base, 400, 'scenes.base', (e) => checkEl(e, count)) };
      }),
      layers: arr(b.layers, 24, 'layers', (l) => {
        const id = String(l?.id ?? '');
        if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || ids.has(id)) throw new RangeError('layers.id: unik id');
        ids.add(id);
        const hide = arr(l.hide, 12, 'layers.hide', (h) => {
          if (typeof h !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(h)) throw new RangeError('layers.hide: id til et lag');
          return h;
        });
        const scene = l.scene == null ? null : String(l.scene);
        if (scene != null && !(b.scenes || []).some((sc) => sc?.id === scene)) throw new RangeError('layers.scene: ukjent scenario');
        return { id, label: str(l.label, 60, 'layers.label'), text: str(l.text, 800, 'layers.text'), ...(hide.length ? { hide } : {}), ...(scene ? { scene } : {}), els: arr(l.els, 400, 'layers.els', (e) => checkEl(e, count)) };
      }),
    };
  },
  exercise: (b) => ({
    title: str(b.title, 120, 'title'),
    about: opt(b.about, 800, 'about'),
    before: arr(b.before, 20, 'before', (s) => str(s, 300, 'before')),
    after: arr(b.after, 20, 'after', (s) => str(s, 300, 'after')),
  }),
  day: (b) => {
    const date = String(b.date ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00Z`))) throw new RangeError('date: ÅÅÅÅ-MM-DD');
    const station = b.station == null || b.station === '' ? null : String(b.station);
    if (station != null && !/^[a-z0-9][a-z0-9-]{0,40}$/.test(station)) throw new RangeError('station: id i Været');
    let n = 0, others = 0;
    const tracks = arr(b.tracks, 12, 'tracks', (t) => {
      const pts = arr(t?.pts, 800, 'tracks.pts', (p) => {
        if (!Array.isArray(p) || p.length !== 4) throw new RangeError('tracks.pts: [bredde, lengde, høyde, sekund]');
        const [la, lo, al, sec] = p.map(Number);
        if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180 && al > -500 && al < 9000 && sec >= 0 && sec <= 172800)) throw new RangeError('tracks.pts: utenfor gyldige verdier');
        return [Math.round(la * 1e5) / 1e5, Math.round(lo * 1e5) / 1e5, Math.round(al), Math.round(sec)];
      });
      if (pts.length < 2) throw new RangeError('tracks.pts: minst to punkter');
      n += pts.length;
      // Andre piloter heter bare «Pilot 2», «Pilot 3» … (beslutning 0002). Et annet navn blir byttet ut her
      const me = t.me === true, label = str(t.label, 40, 'tracks.label');
      if (!me) others++;
      return { label: me || /^Pilot \d{1,2}$/.test(label) ? label : `Pilot ${others + 1}`, me, pts };
    });
    if (n > 6000) throw new RangeError('tracks: for mange punkter');
    return {
      title: str(b.title, 120, 'title'),
      date, place: str(b.place, 80, 'place'), lat: num(b.lat, -90, 90, 'lat'), lon: num(b.lon, -180, 180, 'lon'),
      elev: b.elev == null ? null : num(b.elev, -500, 9000, 'elev'), station,
      about: opt(b.about, 800, 'about'),
      summary: arr(b.summary, 10, 'summary', (x) => str(x, 400, 'summary')),
      story: arr(b.story, 12, 'story', (x) => str(x, 600, 'story')),
      before: arr(b.before, 20, 'before', (x) => str(x, 300, 'before')),
      after: arr(b.after, 20, 'after', (x) => str(x, 300, 'after')),
      tracks,
    };
  },
  page: (b) => ({
    title: str(b.title, 120, 'title'),
    text: arr(b.text, 30, 'text', (s) => str(s, 2000, 'text')),
    links: arr(b.links, 30, 'links', (l) => ({ label: str(l?.label, 200, 'links.label'), url: l?.url == null ? null : httpsUrl(l.url) })),
  }),
};

/** Sjekker og renser kroppen for typen. Kaster RangeError med en kort forklaring. */
export function checkBody(kind, body) {
  if (!CHECK[kind]) throw new RangeError('ukjent type');
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RangeError('kroppen må være et objekt');
  return CHECK[kind](body);
}
