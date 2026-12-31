// API-et til Kunnskap (src/index.js tar imot forespørslene). Egen fil fordi en Worker bare får eksportere handlere.
// Kunnskap: kurs og guider for piloter, vist under /kunnskap/ på den samlede siden (hofstadnet/app).
//
// - Innholdet står i D1 (src/store.js), ikke i repoet (beslutning 0001). Sidene i public/ er bare skall som henter alt
//   fra API-et, så uten innlogging vises ingenting av innholdet.
// - fetch: API-et under /api/ (JWT fra Access og tilgangen fra Konto, src/access.js), /konto/ og /api/konto/ til den
//   felles kontoen (src/konto.js), og filene i public/.
// - Øvelsene på ekte dager henter varsel og målinger fra Været i nettleseren (../vaeret/api/v1/…), med personens egen
//   innlogging og tilgang der. Kunnskap kopierer ingen værdata.

import { userFor, sameSiteWrite } from './access.js';
import { tree, lesson, plain, search, exerciseWithDays } from './api.js';
import { put, get, versions, version, remove, removedList, list, ensureSchema } from './store.js';
import { KINDS } from './schema.js';

export const PRODUKT_VERSION = 1;

const json = (data, status = 200, cache = 'no-store') => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' },
});

// Ikonene fellespakken i Konto kjenner (shell/v1/icons.js). Andre fagikoner (public/ikoner.js) gir boka i menyen.
const SHELL_ICONS = new Set(['vaeret', 'flylogg', 'status', 'kunnskap']);

/** Menyen i delen: oversikten, ett punkt per fag, og innholdet for eieren. Tom uten tilgang. */
export function menu(user, subjects = []) {
  if (!user || user.unavailable) return { v: PRODUKT_VERSION, items: [] };
  const items = [{ id: 'oversikt', label: 'Oversikt', href: '#/', icon: 'oversikt', group: 'Kunnskap' }];
  for (const s of subjects.filter((x) => !x.soon).slice(0, 8)) items.push({ id: `fag-${s.id}`.slice(0, 40), label: s.title, href: `#/fag/${s.id}`, icon: SHELL_ICONS.has(s.icon) ? s.icon : 'kunnskap', group: 'Fag' });
  if (user.owner) items.push({ id: 'innhold', label: 'Innhold', href: '#/innhold', icon: 'innstillinger', group: 'Eier' });
  return { v: PRODUKT_VERSION, items: items.slice(0, 14) };
}

// Konflikt (409): noen har lagret eller slettet siden. version er siste versjon, deleted at tingen er slettet og bare kan
// legges inn igjen med restore. Andre RangeError er feil i det som ble sendt (400).
const conflictOr400 = (e) => ('conflict' in e
  ? json({ error: e.message, version: e.conflict ?? null, deleted: !!e.deleted }, 409)
  : json({ error: e.message }, 400));

async function produkt(path, url, user, env) {
  const cache = 'private, max-age=60';
  if (!user || user.unavailable) {
    if (path.endsWith('/meny')) return json({ v: PRODUKT_VERSION, items: [] }, 200, cache);
    if (path.endsWith('/kort')) return json({ v: PRODUKT_VERSION, cards: [] }, 200, cache);
    if (path.endsWith('/sok')) return json({ v: PRODUKT_VERSION, hits: [] }, 200, cache);
    return json({ error: 'Ikke funnet' }, 404);
  }
  if (path === '/api/produkt/v1/meny') return json(menu(user, (await tree(env.DB, { owner: user.owner })).subjects), 200, cache);
  if (path === '/api/produkt/v1/kort') return json({ v: PRODUKT_VERSION, cards: [] }, 200, cache);
  if (path === '/api/produkt/v1/sok') {
    const q = String(url.searchParams.get('q') || '').slice(0, 80);
    return json({ v: PRODUKT_VERSION, hits: q.trim().length >= 2 ? await search(env.DB, q, { owner: user.owner }) : [] }, 200, cache);
  }
  return json({ error: 'Ikke funnet' }, 404);
}

const kindOf = (s) => (KINDS.includes(s) ? s : null);

export async function handleApi(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  const user = await userFor(req, env);
  // Innloggingen: Access står foran /api/ på den samlede siden, så hit kommer man bare innlogget. Faste adresser.
  if (req.method === 'GET' && path === '/api/login') {
    return new Response(null, { status: 302, headers: { Location: user ? '../' : '../?ingen-tilgang', 'Cache-Control': 'no-store' } });
  }
  if (req.method === 'GET' && path.startsWith('/api/produkt/v1/')) return produkt(path, url, user, env);
  if (!user) return json({ error: 'Ingen tilgang' }, 403);
  if (user.unavailable) {
    console.log(JSON.stringify({ job: 'access', error: 'access_unavailable' }));
    return json({ error: 'Kan ikke sjekke tilgangen akkurat nå, prøv igjen om litt', code: 'access_unavailable' }, 503);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameSiteWrite(req, env)) return json({ error: 'Ingen tilgang' }, 403);
  const owner = !!user.owner;
  const db = env.DB;
  let m;
  if (req.method === 'GET' && path === '/api/me') return json({ owner, level: owner ? 'admin' : (user.level || null) });
  if (req.method === 'GET' && path === '/api/v1/tree') return json(await tree(db, { owner }));
  if (req.method === 'GET' && (m = path.match(/^\/api\/v1\/lessons\/([a-z0-9-]{1,60})$/))) {
    const l = await lesson(db, m[1], { owner });
    return l ? json(l) : json({ error: 'Ikke funnet' }, 404);
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/v1\/exercises\/([a-z0-9-]{1,60})$/))) {
    const x = await exerciseWithDays(db, m[1], { owner });
    return x ? json(x) : json({ error: 'Ikke funnet' }, 404);
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/v1\/days\/([a-z0-9-]{1,60})$/))) {
    const x = await plain(db, 'day', m[1], { owner });
    return x ? json(x) : json({ error: 'Ikke funnet' }, 404);
  }
  if (req.method === 'GET' && (m = path.match(/^\/api\/v1\/(pages)\/([a-z0-9-]{1,60})$/))) {
    const x = await plain(db, 'page', m[2], { owner });
    return x ? json(x) : json({ error: 'Ikke funnet' }, 404);
  }
  // Resten er for eieren: skrive innhold, se og hente gamle versjoner, og hele innholdet som JSON
  if (!owner) return json({ error: 'Ikke funnet' }, 404);
  if (req.method === 'GET' && path === '/api/admin/export') {
    await ensureSchema(db);
    const out = {};
    for (const k of KINDS) out[k] = await list(db, k, { owner: true });
    return json({ v: 1, at: new Date().toISOString(), items: out, removed: await removedList(db) });
  }
  if ((m = path.match(/^\/api\/admin\/items\/([a-z]{2,10})\/([a-z0-9-]{1,60})(?:\/versions(?:\/(\d{1,6}))?)?$/))) {
    const kind = kindOf(m[1]), id = m[2];
    if (!kind) return json({ error: 'ukjent type' }, 400);
    const sub = path.includes('/versions');
    if (req.method === 'GET' && sub && m[3]) { const v = await version(db, kind, id, Number(m[3])); return v ? json(v) : json({ error: 'Ikke funnet' }, 404); }
    if (req.method === 'GET' && sub) return json(await versions(db, kind, id));
    if (req.method === 'GET') { const x = await get(db, kind, id, { owner: true }); return x ? json(x) : json({ error: 'Ikke funnet' }, 404); }
    if (req.method === 'PUT' && !sub) {
      let b;
      try { b = await req.json(); } catch { return json({ error: 'ugyldig JSON' }, 400); }
      try {
        return json(await put(db, { kind, id, parent: b.parent ?? null, sort: b.sort ?? 0, published: !!b.published, body: b.body, base: b.base ?? null, restore: b.restore === true }));
      } catch (e) {
        if (e instanceof RangeError) return conflictOr400(e);
        throw e;
      }
    }
    if (req.method === 'DELETE' && !sub) {
      const q = new URL(req.url).searchParams.get('base');
      try { return json(await remove(db, kind, id, { base: /^\d{1,6}$/.test(q || '') ? Number(q) : null })); } catch (e) {
        if (e instanceof RangeError) return conflictOr400(e);
        throw e;
      }
    }
  }
  return json({ error: 'Ikke funnet' }, 404);
}

