// Kunnskap i nettleseren. Alt innhold kommer fra API-et (src/api.js) og bygges med textContent: siden selv har ingen
// tekst fra kursene, så uten innlogging vises bare «Logg inn».
//
// Rutene etter #: #/ (oversikt), #/fag/<id>, #/leksjon/<id>, #/ovelse/<id>, #/side/<id>, #/innhold (eieren).
// Storskjerm (knappen på leksjonen, eller tasten S): leksjonen som lysbilder som fyller skjermen uten å rulle
// (storskjerm.js). Piltastene blar i lagene i tegningen, mellom bildene og til neste leksjon. Esc lukker.

import { renderFig } from './fig.js';
import { exercise } from './ovelse.js';
import { editor } from './innhold.js';
import { ikon, nivaMerke } from './ikoner.js';
import { deck } from './storskjerm.js';

export const $ = (s, root = document) => root.querySelector(s);
export function el(tag, cls, text, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
}
export class HttpError extends Error { constructor(status) { super(`HTTP ${status}`); this.status = status; } }
export async function get(path) {
  const r = await fetch(path, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new HttpError(r.status);
  return r.json();
}
/** Lenke inne i siden. Adresser fra innholdet er alltid relative (src/schema.js). */
const link = (text, href, cls) => { const a = el('a', cls, text); a.href = href; return a; };

const main = () => $('#main');
let me = null, tree = null, figCtl = null;

function loginNote() {
  const a = link('Logg inn', 'api/login', 'hn-btn primary');
  main().replaceChildren(el('section', 'kn-empty', null,
    el('h1', 'page-title', 'Kunnskap'),
    el('p', null, 'Kurs og guider for piloter. Logg inn for å se innholdet. Har du ikke tilgang, spør eieren.'), a));
}
function errorNote(e) {
  if (e?.status === 403) return loginNote();
  // 503 betyr at Konto ikke svarer (src/routes.js, src/konto.js). Samme tekst som I dag, Konto og Været
  // (docs/like-funksjoner.md i hofstadnet/account).
  if (e?.status === 503) {
    const again = el('button', 'hn-btn primary', 'Prøv igjen');
    again.type = 'button';
    again.addEventListener('click', () => route());
    return main().replaceChildren(el('section', 'kn-empty', null,
      el('h1', 'page-title', 'Får ikke sjekket innloggingen akkurat nå'),
      el('p', null, 'Kontoen svarer ikke. Prøv igjen om litt.'), again));
  }
  const msg = e?.status === 404 ? 'Fant ikke denne siden. Den kan være flyttet eller ikke publisert.' : 'Fikk ikke hentet innholdet nå. Prøv igjen om litt.';
  main().replaceChildren(el('section', 'kn-empty', null, el('p', null, msg), link('Til oversikten', '#/', 'hn-btn')));
}

const draft = (x) => (x.published ? null : el('span', 'kn-draft', 'Utkast'));
// Bare eieren får review fra API-et: leksjoner en instruktør bør lese gjennom
const review = (x) => (x.review ? el('span', 'kn-draft kn-review', 'Til instruktøren') : null);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const lessonsOf = (s) => s.levels.flatMap((l) => l.lessons);

/** Forsiden: hva Kunnskap er, hvordan den brukes, og ett kort per fag. Nye fag legges inn i databasen og kommer med
 * her av seg selv, også de som er planlagt (soon). */
function overview() {
  // Overskrift og ingress som de andre delene: logoen står i menyen, ikke over overskriften (docs/like-funksjoner.md i account)
  const kids = [el('section', 'kn-hero', null,
    el('div', null, null, el('h1', 'page-title', 'Kunnskap'),
      el('p', 'kn-lead', 'Kurs og guider for piloter. Velg et fag og jobb deg gjennom nivåene, alene eller sammen med gruppa i teoritimen.')))];
  const how = [
    ['tegning', 'Klikkbare tegninger', 'Bla lag for lag, bytt scenario og last ned som bilde eller GIF.'],
    ['storskjerm', 'Storskjerm', 'Store tegninger for teoritimen. Piltastene blar, tasten S slår av og på.'],
    ['sporsmal', 'Spørsmål før fasit', 'Svaret vises først når du trykker, så gruppa kan tenke selv.'],
    ['ekte', 'Ekte dager', 'Øv på varsel og målinger fra Været for dager som har vært.'],
  ];
  kids.push(el('ul', 'kn-how', null, ...how.map(([i, t, d]) => el('li', null, null, el('span', 'kn-how-ico', null, ikon(i)), el('strong', null, t), el('span', null, d)))));
  kids.push(el('h2', null, 'Fag'));
  if (!tree.subjects.length) kids.push(el('p', 'hn-empty', me?.owner ? 'Ingen fag ennå. Legg inn innhold under Innhold.' : 'Ingen fag ennå.'));
  const grid = el('div', 'kn-subjects');
  for (const s of tree.subjects) grid.append(subjectCard(s));
  kids.push(grid);
  const pages = tree.pages.map((p) => link(p.title, `#/side/${p.id}`));
  if (pages.length) kids.push(el('p', 'quiet kn-pages', null, ...pages.flatMap((a, i) => (i ? [' · ', a] : [a]))));
  main().replaceChildren(...kids);
}

function subjectCard(s) {
  const head = el('div', 'kn-card-head', null, el('span', 'kn-subject-logo', null, ikon(s.icon)),
    el('div', null, null, el('h3', null, null, s.soon ? s.title : link(s.title, `#/fag/${s.id}`), draft(s), s.soon ? el('span', 'kn-soon', 'Kommer') : null),
      s.soon ? null : el('p', 'kn-stats', [plural(s.levels.length, 'nivå', 'nivåer'), plural(lessonsOf(s).length, 'leksjon', 'leksjoner'),
        plural(lessonsOf(s).filter((x) => x.fig).length, 'tegning', 'tegninger')].join(' · '))));
  const card = el('section', `kn-subject${s.soon ? ' is-soon' : ''}`, null, head, s.about ? el('p', 'kn-about', s.about) : null);
  if (s.soon) return card;
  const lv = el('ul', 'kn-level-list');
  s.levels.forEach((l, i) => {
    const a = link(null, `#/fag/${s.id}?niva=${l.id}`, 'kn-level-row');
    a.append(nivaMerke(i, s.levels.length), el('span', 'kn-level-name', l.title), el('span', 'kn-level-n', plural(l.lessons.length, 'leksjon', 'leksjoner')), ikon('pil', 'kn-ico kn-go'));
    lv.append(el('li', null, null, a));
  });
  card.append(lv);
  const first = lessonsOf(s)[0];
  const acts = el('div', 'kn-card-acts');
  if (first) acts.append(link('Start første leksjon', `#/leksjon/${first.id}`, 'hn-btn primary'));
  for (const e of s.exercises) acts.append(link(e.title, `#/ovelse/${e.id}`, 'hn-btn'));
  if (acts.children.length) card.append(acts);
  return card;
}

function subject(id, levelId, vis) {
  const s = tree.subjects.find((x) => x.id === id);
  if (!s) return errorNote({ status: 404 });
  if (s.soon) return errorNote({ status: 404 });
  const kids = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', s.title), el('div', 'kn-subject-head', null, el('span', 'kn-subject-logo', null, ikon(s.icon)), el('h1', 'page-title', s.title))];
  if (s.about) kids.push(el('p', 'quiet', s.about));
  // To måter å se faget på: etter nivå (trinnene i utdanningen) eller etter tema (samme tema på alle nivåene)
  const topics = s.topics || [];
  const byTopic = vis === 'tema' && topics.length > 0;
  if (topics.length) {
    const how = el('div', 'kn-view');
    how.setAttribute('role', 'group');
    how.setAttribute('aria-label', 'Vis faget');
    for (const [k, label] of [['niva', 'Etter nivå'], ['tema', 'Etter tema']]) {
      const a = link(label, k === 'tema' ? `#/fag/${s.id}?vis=tema` : `#/fag/${s.id}`, 'kn-view-a');
      a.setAttribute('aria-current', String((k === 'tema') === byTopic));
      how.append(a);
    }
    kids.push(how);
  }
  if (byTopic) {
    const grid = el('div', 'kn-topics');
    for (const t of topics) {
      const card = el('section', 'kn-topic-card', null, el('h2', null, t.label));
      if (t.about) card.append(el('p', 'quiet', t.about));
      const rows = el('div', 'kn-topic-rows');
      s.levels.forEach((lv, i) => {
        if ((t.skip || []).includes(lv.id)) return;
        const ls = lv.lessons.filter((x) => x.topic === t.id);
        const row = el('div', ls.length ? 'kn-topic-row' : 'kn-topic-row is-empty', null, el('span', 'kn-topic-level', null, nivaMerke(i, s.levels.length), el('span', null, lv.title)));
        const what = el('span', 'kn-topic-lessons');
        if (ls.length) ls.forEach((x) => what.append(el('span', null, null, link(x.title, `#/leksjon/${x.id}`), draft(x), review(x))));
        else what.append(el('span', 'quiet', 'Ingen leksjon på dette nivået'));
        row.append(what);
        rows.append(row);
      });
      card.append(rows);
      grid.append(card);
    }
    kids.push(grid);
    for (const e of s.exercises) kids.push(el('section', 'kn-exercise-card', null, el('h2', null, null, link(e.title, `#/ovelse/${e.id}`), draft(e)), el('p', 'quiet', 'Varselet for en dag som har vært, så det som ble målt. For gruppa på storskjerm.')));
    main().replaceChildren(...kids);
    return;
  }
  // Nivåene som faner (samme innhold, ulik dybde), og leksjonene i nivået som kort
  const level = s.levels.find((l) => l.id === levelId) || s.levels[0];
  if (s.levels.length) {
    const seg = el('div', 'seg kn-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Nivå');
    for (const [i, l] of s.levels.entries()) {
      const b = link(null, `#/fag/${s.id}?niva=${l.id}`, 'seg-a');
      b.append(nivaMerke(i, s.levels.length), el('span', null, l.title));
      b.setAttribute('aria-current', String(l === level));
      seg.append(b);
    }
    kids.push(seg);
  }
  if (level) {
    if (level.about) kids.push(el('p', 'kn-level-about', level.about));
    const ol = el('ol', 'kn-lessons');
    level.lessons.forEach((x) => ol.append(el('li', null, null, link(x.title, `#/leksjon/${x.id}`), draft(x), review(x), x.ref ? el('span', 'kn-ref', x.ref) : null, x.fig ? el('span', 'kn-tag', 'Tegning') : null, x.topic ? el('span', 'kn-tag kn-tag-topic', topics.find((t) => t.id === x.topic)?.label || '') : null)));
    kids.push(ol);
  }
  for (const e of s.exercises) kids.push(el('section', 'kn-exercise-card', null, el('h2', null, null, link(e.title, `#/ovelse/${e.id}`), draft(e)), el('p', 'quiet', 'Varselet for en dag som har vært, så det som ble målt. For gruppa på storskjerm.')));
  main().replaceChildren(...kids);
}

let slides = null;
async function lessonView(id) {
  const l = await get(`api/v1/lessons/${encodeURIComponent(id)}`);
  pager = { prev: l.prev && `#/leksjon/${l.prev.id}`, next: l.next && `#/leksjon/${l.next.id}` };
  if (document.body.classList.contains('kn-big')) {
    slides = deck(main(), l, { el, renderFig,
      next: l.next ? () => { location.hash = pager.next; } : null,
      prev: l.prev ? () => { location.hash = pager.prev; } : null,
      close: toggleBig });
    return;
  }
  const s = tree.subjects.find((x) => x.id === l.level?.subject);
  const kids = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', s ? link(s.title, `#/fag/${s.id}?niva=${l.level.id}`) : null, l.level ? ` › ${l.level.title}` : null)];
  const big = el('button', 'hn-btn kn-big-btn', document.body.classList.contains('kn-big') ? 'Lukk storskjerm' : 'Storskjerm');
  big.type = 'button';
  big.addEventListener('click', toggleBig);
  kids.push(el('div', 'kn-lesson-head', null, el('h1', 'page-title', l.title), draft(l), review(l), big));
  if (l.ref) kids.push(el('p', 'kn-ref', `Pensum: ${l.ref}`));
  // Samme tema på de andre nivåene: gå opp eller ned i dybde
  if (l.topic && l.topic.levels.some((lv) => lv.lessons.length && lv.id !== l.level?.id)) {
    const nav = el('nav', 'kn-depth');
    nav.setAttribute('aria-label', `${l.topic.label} på andre nivåer`);
    nav.append(el('span', 'kn-depth-label', null, 'Tema: ', link(l.topic.label, `#/fag/${l.level.subject}?vis=tema`)));
    const seg = el('div', 'kn-depth-levels');
    for (const lv of l.topic.levels) {
      const here = lv.id === l.level?.id;
      const to = here ? null : lv.lessons[0];
      const kid = to ? link(null, `#/leksjon/${to.id}`, 'kn-depth-a') : el('span', 'kn-depth-a');
      kid.append(nivaMerke(lv.n, l.topic.levels.length), el('span', null, lv.title));
      if (here) kid.setAttribute('aria-current', 'true');
      else if (!to) { kid.classList.add('is-empty'); kid.title = 'Ingen leksjon på dette nivået ennå'; }
      else kid.title = to.title;
      seg.append(kid);
    }
    nav.append(seg);
    kids.push(nav);
  }
  const body = el('div', 'kn-lesson');
  const text = el('div', 'kn-text');
  for (const p of l.text) text.append(el('p', null, p));
  if (l.points.length) { const ul = el('ul', 'kn-points'); for (const p of l.points) ul.append(el('li', null, p)); text.append(ul); }
  body.append(text);
  figCtl = null;
  if (l.fig) { const f = el('figure', null); figCtl = renderFig(f, l.fig); body.append(f); }
  kids.push(body);
  if (l.try.length) kids.push(el('div', 'kn-try', null, el('span', 'quiet', 'Prøv selv: '), ...l.try.map((t) => link(t.label, t.href, 'hn-btn'))));
  if (l.quiz.length) {
    const q = el('section', 'kn-quiz', null, el('h2', null, 'Spørsmål til gruppa'));
    l.quiz.forEach((x, i) => {
      const d = el('details', 'kn-q');
      d.append(el('summary', null, `${i + 1}. ${x.q}`), el('p', null, x.a));
      q.append(d);
    });
    kids.push(q);
  }
  const nav = el('nav', 'kn-pager');
  nav.setAttribute('aria-label', 'Leksjonene');
  nav.append(l.prev ? link(`‹ ${l.prev.title}`, `#/leksjon/${l.prev.id}`, 'hn-btn') : el('span'), l.next ? link(`${l.next.title} ›`, `#/leksjon/${l.next.id}`, 'hn-btn primary') : el('span'));
  kids.push(nav);
  main().replaceChildren(...kids);
}

async function pageView(id) {
  const p = await get(`api/v1/pages/${encodeURIComponent(id)}`);
  const kids = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', p.title), el('h1', 'page-title', p.title)];
  for (const t of p.text) kids.push(el('p', null, t));
  if (p.links.length) {
    const ul = el('ul', 'kn-links');
    for (const l of p.links) {
      if (!l.url) { ul.append(el('li', null, l.label)); continue; }
      const a = link(l.label, l.url);
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      ul.append(el('li', null, null, a));
    }
    kids.push(ul);
  }
  main().replaceChildren(...kids);
}

let pager = null;
function toggleBig() {
  const on = document.body.classList.toggle('kn-big');
  // Leksjonen tegnes på nytt: som lysbilder på storskjerm, som vanlig side ellers
  if (document.body.dataset.route === 'leksjon') route();
  if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('kn-big')) toggleBig(); });
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 's' || e.key === 'S') { if (document.body.dataset.route === 'leksjon') toggleBig(); return; }
  if (e.key === 'Escape' && document.body.classList.contains('kn-big')) { toggleBig(); return; }
  if (slides && document.body.classList.contains('kn-big')) { if (slides.key(e)) e.preventDefault(); return; }
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const fwd = e.key === 'ArrowRight';
  // Først lagene i tegningen, så neste leksjon
  if (figCtl) { const at = figCtl.at(); if (fwd ? at < figCtl.count - 1 : at > 0) { figCtl.step(fwd ? 1 : -1); e.preventDefault(); return; } }
  const to = pager && (fwd ? pager.next : pager.prev);
  if (to) { location.hash = to; e.preventDefault(); }
});

async function route() {
  const [path, query] = (location.hash.replace(/^#/, '') || '/').split('?');
  const q = new URLSearchParams(query || '');
  pager = null;
  figCtl = null;
  slides?.stop();
  slides = null;
  document.body.dataset.route = path.split('/')[1] || 'oversikt';
  try {
    // Innloggingen og innholdstreet hentes samtidig, så en treg Konto ikke legger tiden til treet.
    [me, tree] = await Promise.all([
      me || get('api/me'),
      !tree || path === '/' ? get('api/v1/tree') : tree,
    ]);
    let m;
    if ((m = path.match(/^\/fag\/([a-z0-9-]+)$/))) subject(m[1], q.get('niva'), q.get('vis'));
    else if ((m = path.match(/^\/leksjon\/([a-z0-9-]+)$/))) await lessonView(m[1]);
    else if ((m = path.match(/^\/ovelse\/([a-z0-9-]+)$/))) await exercise(main(), m[1], { get, el, link, q });
    else if ((m = path.match(/^\/side\/([a-z0-9-]+)$/))) await pageView(m[1]);
    else if (path === '/innhold' && me.owner) await editor(main(), { get, el, tree });
    else overview();
    window.scrollTo(0, 0);
  } catch (e) {
    errorNote(e);
  }
}

window.addEventListener('hashchange', route);
route();
