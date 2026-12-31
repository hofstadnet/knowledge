// Det siden leser (public/app.js): treet med fag, nivåer og leksjoner, og én leksjon med tegningen sin. Bare det som
// er publisert, unntatt for eieren, som også ser utkast.

import { list, get } from './store.js';

/**
 * Den ene regelen for om en leksjon er synlig: leksjonen selv, nivået den står under og faget nivået står under må alle
 * være synlige for brukeren (publisert, eller eieren). levels og subjects er det list() gir for samme bruker. Brukes av
 * treet, leksjonen og søket, så et søketreff alltid kan åpnes.
 */
export function lessonVisible(l, levels, subjects) {
  if (!l) return false;
  if (!l.parent) return true;
  const level = levels.get(l.parent);
  if (!level) return false;
  return !level.parent || subjects.has(level.parent);
}
const byId = (xs) => new Map(xs.map((x) => [x.id, x]));

/** Fagene med nivåene, leksjonstitlene og øvelsene, i rekkefølge. Ingen tekst fra leksjonene. */
export async function tree(db, { owner = false } = {}) {
  const [subjects, levels, lessons, exercises, pages] = await Promise.all(
    ['subject', 'level', 'lesson', 'exercise', 'page'].map((k) => list(db, k, { owner })));
  const head = (x) => ({ id: x.id, title: x.title, published: x.published });
  return {
    subjects: subjects.map((s) => ({
      ...head(s), about: s.about, icon: s.icon, soon: !!s.soon, topics: s.topics || [],
      levels: levels.filter((l) => l.parent === s.id).map((l) => ({
        ...head(l), about: l.about,
        lessons: lessons.filter((x) => x.parent === l.id).map((x) => ({ ...head(x), ref: x.ref, fig: !!x.fig, topic: x.topic || null, ...(owner && x.review ? { review: true } : {}) })),
      })),
      exercises: exercises.filter((e) => e.parent === s.id).map(head),
    })),
    pages: pages.map(head),
  };
}

/** Én leksjon med tegningen, og forrige og neste leksjon i samme fag. null når den ikke finnes for brukeren. */
export async function lesson(db, id, { owner = false } = {}) {
  const l = await get(db, 'lesson', id, { owner });
  if (!l) return null;
  const level = l.parent ? await get(db, 'level', l.parent, { owner }) : null;
  const subject = level?.parent ? await get(db, 'subject', level.parent, { owner }) : null;
  // En publisert leksjon under et nivå eller fag som ikke er publisert, finnes ikke for andre enn eieren
  if (!lessonVisible(l, byId(level ? [level] : []), byId(subject ? [subject] : []))) return null;
  const fig = l.fig ? await get(db, 'fig', l.fig, { owner }) : null;
  // Rekkefølgen i faget: nivåene etter sort, og leksjonene etter sort i hvert nivå
  let order = [], topic = null;
  if (level?.parent) {
    const levels = await list(db, 'level', { owner, parent: level.parent });
    const byLevel = [];
    for (const lv of levels) {
      const ls = await list(db, 'lesson', { owner, parent: lv.id });
      byLevel.push([lv, ls]);
      order = order.concat(ls.map((x) => ({ id: x.id, title: x.title })));
    }
    // Samme tema på alle nivåene i faget, så man kan gå opp eller ned i dybde
    if (l.topic) {
      const subj = await get(db, 'subject', level.parent, { owner });
      const t = (subj?.topics || []).find((x) => x.id === l.topic);
      topic = { id: l.topic, label: t?.label || l.topic, levels: byLevel.map(([lv, ls], i) => [lv, ls, i]).filter(([lv]) => !(t?.skip || []).includes(lv.id)).map(([lv, ls, i]) => ({ id: lv.id, title: lv.title, n: i, lessons: ls.filter((x) => x.topic === l.topic).map((x) => ({ id: x.id, title: x.title })) })) };
    }
  }
  const i = order.findIndex((x) => x.id === id);
  return {
    id: l.id, title: l.title, ref: l.ref, text: l.text, points: l.points, try: l.try, quiz: l.quiz, version: l.version, published: l.published,
    level: level ? { id: level.id, title: level.title, subject: level.parent } : null,
    topic,
    ...(owner && l.review ? { review: true } : {}),
    fig: fig ? { id: fig.id, title: fig.title, alt: fig.alt, viewBox: fig.viewBox, base: fig.base, scenes: fig.scenes || [], layers: fig.layers } : null,
    prev: i > 0 ? order[i - 1] : null,
    next: i >= 0 && i < order.length - 1 ? order[i + 1] : null,
  };
}

/** Én øvelse eller én fri side. */
export async function plain(db, kind, id, { owner = false } = {}) {
  const x = await get(db, kind, id, { owner });
  if (!x) return null;
  // En eksempeldag under en øvelse som ikke er publisert, finnes ikke for andre enn eieren
  if (kind === 'day' && x.parent && !(await exerciseVisible(db, x.parent, { owner }))) return null;
  const { at, sort, ...rest } = x;
  return rest;
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

/** Søk i titlene og teksten til leksjonene: høyst 8 treff for skallet (api/produkt/v1/sok). */
export async function search(db, q, { owner = false } = {}) {
  const words = norm(q).split(/\s+/).filter((w) => w.length >= 2).slice(0, 5);
  if (!words.length) return [];
  const [lessons, levels, subjects] = await Promise.all(['lesson', 'level', 'subject'].map((k) => list(db, k, { owner })));
  const lvs = byId(levels), subj = byId(subjects);
  const lv = new Map(levels.map((l) => [l.id, l.title]));
  const scored = [];
  for (const l of lessons) {
    if (!lessonVisible(l, lvs, subj)) continue;
    const title = norm(l.title), body = norm([l.ref, ...(l.text || []), ...(l.points || [])].join(' '));
    if (!words.every((w) => title.includes(w) || body.includes(w))) continue;
    scored.push({ score: words.filter((w) => title.includes(w)).length, l });
  }
  scored.sort((a, b) => b.score - a.score || a.l.sort - b.l.sort);
  return scored.slice(0, 8).map(({ l }) => ({ kind: 'leksjon', label: l.title, sub: lv.get(l.parent) ? `Leksjon · ${lv.get(l.parent)}` : 'Leksjon', href: `#/leksjon/${l.id}` }));
}

/** En øvelse med eksempeldagene (bare tittel, dato og sted). */
async function exerciseVisible(db, id, { owner = false } = {}) {
  const x = await get(db, 'exercise', id, { owner });
  return x && (!x.parent || (await get(db, 'subject', x.parent, { owner }))) ? x : null;
}

export async function exerciseWithDays(db, id, { owner = false } = {}) {
  const x = await exerciseVisible(db, id, { owner });
  if (!x) return null;
  const days = await list(db, 'day', { owner, parent: id });
  return { ...x, days: days.map((d) => ({ id: d.id, title: d.title, date: d.date, place: d.place, about: d.about, published: d.published, pilots: d.tracks.length, km: longest(d.tracks) })) };
}

/** Lengste avstand fra start i luftlinje blant sporene, i km med én desimal. */
export function longest(tracks) {
  let best = 0;
  for (const t of tracks) {
    const [la0, lo0] = t.pts[0];
    for (const [la, lo] of t.pts) best = Math.max(best, km(la0, lo0, la, lo));
  }
  return Math.round(best * 10) / 10;
}
const km = (a, b, c, d) => {
  const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

