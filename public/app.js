// Kunnskap i nettleseren. Alt innhold kommer fra API-et (src/api.js) og bygges med textContent: siden selv har ingen
// tekst fra kursene, så uten innlogging vises bare «Logg inn».
//
// Rutene etter #: #/ (oversikt), #/fag/<id>, #/leksjon/<id>, #/ovelse/<id>, #/side/<id>, #/innhold (eieren).
// Storskjerm (knappen på leksjonen, eller tasten S): større tekst, uten meny, piltastene blar i lagene i tegningen og
// mellom leksjonene, og svarene på spørsmålene er skjult til de åpnes.

import { renderFig } from './fig.js';
import { exercise } from './ovelse.js';
import { editor } from './innhold.js';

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
  const msg = e?.status === 404 ? 'Fant ikke denne siden. Den kan være flyttet eller ikke publisert.' : 'Fikk ikke hentet innholdet nå. Prøv igjen om litt.';
  main().replaceChildren(el('section', 'kn-empty', null, el('p', null, msg), link('Til oversikten', '#/', 'hn-btn')));
}

const draft = (x) => (x.published ? null : el('span', 'kn-draft', 'Utkast'));

function overview() {
  const kids = [el('h1', 'page-title', 'Kunnskap')];
  if (!tree.subjects.length) kids.push(el('p', 'quiet', me?.owner ? 'Ingen fag ennå. Legg inn innhold under Innhold.' : 'Ingen fag ennå.'));
  for (const s of tree.subjects) {
    const card = el('section', 'kn-subject', null, el('h2', null, null, link(s.title, `#/fag/${s.id}`), draft(s)), s.about ? el('p', 'quiet', s.about) : null);
    const lv = el('div', 'kn-levels');
    for (const l of s.levels) lv.append(link(`${l.title} · ${l.lessons.length} ${l.lessons.length === 1 ? 'leksjon' : 'leksjoner'}`, `#/fag/${s.id}?niva=${l.id}`, 'kn-level-chip'));
    card.append(lv);
    kids.push(card);
  }
  const pages = tree.pages.map((p) => link(p.title, `#/side/${p.id}`));
  if (pages.length) kids.push(el('p', 'quiet kn-pages', null, ...pages.flatMap((a, i) => (i ? [' · ', a] : [a]))));
  main().replaceChildren(...kids);
}

function subject(id, levelId) {
  const s = tree.subjects.find((x) => x.id === id);
  if (!s) return errorNote({ status: 404 });
  const kids = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', s.title), el('h1', 'page-title', s.title)];
  if (s.about) kids.push(el('p', 'quiet', s.about));
  // Nivåene som faner (samme innhold, ulik dybde), og leksjonene i nivået som kort
  const level = s.levels.find((l) => l.id === levelId) || s.levels[0];
  if (s.levels.length) {
    const seg = el('div', 'seg kn-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Nivå');
    for (const l of s.levels) {
      const b = link(l.title, `#/fag/${s.id}?niva=${l.id}`, 'seg-a');
      b.setAttribute('aria-current', String(l === level));
      seg.append(b);
    }
    kids.push(seg);
  }
  if (level) {
    if (level.about) kids.push(el('p', 'kn-level-about', level.about));
    const ol = el('ol', 'kn-lessons');
    level.lessons.forEach((x) => ol.append(el('li', null, null, link(x.title, `#/leksjon/${x.id}`), draft(x), x.ref ? el('span', 'kn-ref', x.ref) : null, x.fig ? el('span', 'kn-tag', 'Tegning') : null)));
    kids.push(ol);
  }
  for (const e of s.exercises) kids.push(el('section', 'kn-exercise-card', null, el('h2', null, null, link(e.title, `#/ovelse/${e.id}`), draft(e)), el('p', 'quiet', 'Varselet for en dag som har vært, så det som ble målt. For gruppa på storskjerm.')));
  main().replaceChildren(...kids);
}

async function lessonView(id) {
  const l = await get(`api/v1/lessons/${encodeURIComponent(id)}`);
  const s = tree.subjects.find((x) => x.id === l.level?.subject);
  const kids = [el('p', 'kn-crumb', null, link('Kunnskap', '#/'), ' › ', s ? link(s.title, `#/fag/${s.id}?niva=${l.level.id}`) : null, l.level ? ` › ${l.level.title}` : null)];
  const big = el('button', 'hn-btn kn-big-btn', document.body.classList.contains('kn-big') ? 'Lukk storskjerm' : 'Storskjerm');
  big.type = 'button';
  big.addEventListener('click', toggleBig);
  kids.push(el('div', 'kn-lesson-head', null, el('h1', 'page-title', l.title), draft(l), big));
  if (l.ref) kids.push(el('p', 'kn-ref', `Pensum: ${l.ref}`));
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
  pager = { prev: l.prev && `#/leksjon/${l.prev.id}`, next: l.next && `#/leksjon/${l.next.id}` };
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
  const b = $('.kn-big-btn');
  if (b) b.textContent = on ? 'Lukk storskjerm' : 'Storskjerm';
  if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('kn-big')) toggleBig(); });
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 's' || e.key === 'S') { if ($('.kn-lesson-head')) toggleBig(); return; }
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
  document.body.dataset.route = path.split('/')[1] || 'oversikt';
  try {
    if (!me) me = await get('api/me');
    if (!tree || path === '/') tree = await get('api/v1/tree');
    let m;
    if ((m = path.match(/^\/fag\/([a-z0-9-]+)$/))) subject(m[1], q.get('niva'));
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
