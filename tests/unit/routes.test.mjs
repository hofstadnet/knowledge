// API-et: bare innloggede med tilgang fra Konto ser innhold, utkast og skriving er bare for eieren, og skriving krever
// samme opprinnelse og JSON. Oppdiktede adresser på example.invalid.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from '../support/d1.mjs';
import { handleApi, menu } from '../../src/routes.js';
import { clearKontoCache } from '../../src/access.js';
import { put } from '../../src/store.js';
import { ITEMS } from '../support/innhold.mjs';

const OWNER = 'eier@example.invalid', ELEV = 'elev@example.invalid';
beforeEach(() => clearKontoCache());

// Lokalt (localhost) gjelder DEV_USER som innlogget; ellers trengs JWT fra Access, som testene ikke har.
async function env({ user = OWNER, konto = {} } = {}) {
  const db = fakeD1();
  for (const it of ITEMS) await put(db, it);
  return {
    DB: db, OWNER_EMAIL: OWNER, DEV_USER: user,
    ACCOUNT: { access: async (email, site) => (konto.down ? Promise.reject(new Error('nede')) : { ok: true, allowed: site === 'kunnskap' && email === ELEV && !konto.deny, level: { id: 'basic' }, rights: [] }) },
  };
}
const call = async (e, path, { method = 'GET', body, host = 'localhost', headers = {} } = {}) => {
  const h = { 'Sec-Fetch-Site': 'same-origin', ...headers };
  if (body !== undefined) h['Content-Type'] ??= 'application/json';
  const r = await handleApi(new Request(`http://${host}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), e);
  return { status: r.status, body: r.status === 302 ? null : await r.json(), headers: r.headers };
};

test('uten innlogging: ingen tilgang og tom meny', async () => {
  const e = await env();
  assert.equal((await call(e, '/api/v1/tree', { host: 'kunnskap.example.invalid' })).status, 403);
  assert.deepEqual((await call(e, '/api/produkt/v1/meny', { host: 'kunnskap.example.invalid' })).body.items, []);
});

test('en elev med kryss i Konto ser det publiserte, ikke utkast eller innholdsdelen', async () => {
  const e = await env({ user: ELEV });
  const t = await call(e, '/api/v1/tree');
  assert.equal(t.status, 200);
  assert.equal(t.body.subjects[0].levels[1].lessons.length, 1);
  assert.equal((await call(e, '/api/v1/lessons/prove-a')).body.fig.id, 'prove-tegning');
  assert.equal((await call(e, '/api/v1/lessons/prove-utkast')).status, 404);
  assert.equal((await call(e, '/api/admin/export')).status, 404);
  assert.equal((await call(e, '/api/admin/items/page/x', { method: 'PUT', body: { body: { title: 'x', text: [] } } })).status, 404);
  assert.equal((await call(e, '/api/me')).body.owner, false);
  assert.deepEqual((await call(e, '/api/produkt/v1/meny')).body.items.map((i) => i.id), ['oversikt', 'fag-prove-fag']);
});

test('samme tema på alle nivåene, uten utkast for elever', async () => {
  const e = await env({ user: ELEV });
  const t = await call(e, '/api/v1/tree');
  assert.deepEqual(t.body.subjects[0].topics.map((x) => x.id), ['prove-tema', 'tomt-tema']);
  assert.equal(t.body.subjects[0].levels[0].lessons[0].topic, 'prove-tema');
  const l = (await call(e, '/api/v1/lessons/prove-a')).body;
  assert.equal(l.topic.label, 'Prøvetema');
  assert.deepEqual(l.topic.levels.map((x) => [x.id, x.lessons.map((y) => y.id)]), [['prove-niva', ['prove-a']], ['prove-niva-2', ['prove-b']]]);
  assert.equal((await call(e, '/api/v1/lessons/prove-utkast')).status, 404);
  // Merket for instruktøren vises bare for eieren
  assert.equal(l.review, undefined);
  assert.equal(t.body.subjects[0].levels[0].lessons[0].review, undefined);
});

test('eieren ser hva instruktøren bør lese, og nivåer temaet hopper over vises ikke', async () => {
  const o = await env({ user: OWNER });
  assert.equal((await call(o, '/api/v1/lessons/prove-a')).body.review, true);
  assert.equal((await call(o, '/api/v1/tree')).body.subjects[0].levels[0].lessons[0].review, true);
  assert.deepEqual((await call(o, '/api/v1/tree')).body.subjects[0].topics[1].skip, ['prove-niva']);
});

test('uten kryss for Kunnskap i Konto: ingen tilgang', async () => {
  const e = await env({ user: ELEV, konto: { deny: true } });
  assert.equal((await call(e, '/api/v1/tree')).status, 403);
});

test('svarer ikke Konto, får andre enn eieren 503, aldri innhold', async () => {
  const e = await env({ user: ELEV, konto: { down: true } });
  const r = await call(e, '/api/v1/tree');
  assert.equal(r.status, 503);
  assert.equal(r.body.code, 'access_unavailable');
  const o = await env({ konto: { down: true } });
  assert.equal((await call(o, '/api/v1/tree')).status, 200);
});

test('eieren lagrer nye versjoner og ser utkast', async () => {
  const e = await env();
  assert.equal((await call(e, '/api/v1/lessons/prove-utkast')).status, 200);
  const body = { parent: null, published: false, body: { title: 'Ny side', text: ['Tekst'] } };
  assert.equal((await call(e, '/api/admin/items/page/ny', { method: 'PUT', body })).body.version, 1);
  const two = await call(e, '/api/admin/items/page/ny', { method: 'PUT', body: { ...body, body: { title: 'Ny side 2', text: ['T'] }, base: 1 } });
  assert.equal(two.body.version, 2);
  const stale = await call(e, '/api/admin/items/page/ny', { method: 'PUT', body: { ...body, base: 1 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.version, 2);
  assert.equal((await call(e, '/api/admin/items/page/ny/versions')).body.length, 2);
  // Sletting fra en gammel versjon gir konflikt; slettet innhold kommer bare tilbake med restore
  assert.equal((await call(e, '/api/admin/items/page/ny?base=1', { method: 'DELETE' })).status, 409);
  assert.equal((await call(e, '/api/admin/items/page/ny?base=2', { method: 'DELETE' })).body.removed, true);
  const old = await call(e, '/api/admin/items/page/ny', { method: 'PUT', body: { ...body, base: 2 } });
  assert.equal(old.status, 409);
  assert.equal(old.body.deleted, true);
  assert.equal((await call(e, '/api/admin/items/page/ny', { method: 'PUT', body })).status, 409);
  assert.deepEqual((await call(e, '/api/admin/export')).body.removed.map((r) => [r.id, r.version]), [['ny', 2]]);
  const back = await call(e, '/api/admin/items/page/ny', { method: 'PUT', body: { ...body, restore: true } });
  assert.equal(back.body.version, 3);
  assert.equal(back.body.restored, true);
  assert.equal((await call(e, '/api/admin/items/page/ny/versions/1')).body.title, 'Ny side');
  assert.equal((await call(e, '/api/admin/items/fig/ond', { method: 'PUT', body: { body: { title: 'F', alt: 'a', viewBox: '0 0 1 1', base: [['script', {}]] } } })).status, 400);
  assert.equal((await call(e, '/api/admin/items/ukjent/x')).status, 400);
  const ex = await call(e, '/api/admin/export');
  assert.equal(ex.body.items.lesson.length, 3);
  assert.deepEqual((await call(e, '/api/produkt/v1/meny')).body.items.at(-1).id, 'innhold');
});

test('skriving krever samme opprinnelse og JSON', async () => {
  const e = await env();
  const body = { body: { title: 'X', text: ['x'] } };
  assert.equal((await call(e, '/api/admin/items/page/x', { method: 'PUT', body, headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal((await call(e, '/api/admin/items/page/x', { method: 'PUT', body, headers: { Origin: 'https://ond.example.invalid' } })).status, 403);
  assert.equal((await call(e, '/api/admin/items/page/x', { method: 'PUT', body, headers: { 'Content-Type': 'text/plain' } })).status, 403);
  e.APP_ORIGINS = 'https://app.example.invalid';
  assert.equal((await call(e, '/api/admin/items/page/x', { method: 'PUT', body, headers: { Origin: 'https://app.example.invalid' } })).status, 200);
});

test('menyen har høyst 14 punkter og 8 fag', () => {
  const subjects = Array.from({ length: 20 }, (_, i) => ({ id: `f${i}`, title: `Fag ${i}` }));
  const m = menu({ owner: true }, subjects);
  assert.equal(m.items.filter((i) => i.group === 'Fag').length, 8);
  assert.ok(m.items.length <= 14);
  assert.deepEqual(menu(null).items, []);
  assert.deepEqual(menu({ unavailable: true }).items, []);
});

test('søket i skallet gir leksjoner', async () => {
  const e = await env({ user: ELEV });
  assert.deepEqual((await call(e, '/api/produkt/v1/sok?q=skyer')).body.hits.map((h) => h.href), ['#/leksjon/prove-b']);
  assert.deepEqual((await call(e, '/api/produkt/v1/sok?q=s')).body.hits, []);
});

test('en publisert dag eller leksjon under en øvelse eller et nivå som ikke er publisert, finnes ikke for elever', async () => {
  const e = await env({ user: ELEV });
  assert.equal((await call(e, '/api/v1/days/prove-eksempeldag')).status, 200);
  assert.equal((await call(e, '/api/v1/lessons/prove-a')).status, 200);
  await put(e.DB, { kind: 'exercise', id: 'prove-dag', parent: 'prove-fag', published: false, body: { title: 'Prøvedag', about: 'Øv på en dag.' } });
  await put(e.DB, { kind: 'level', id: 'prove-niva', parent: 'prove-fag', sort: 1, published: false, body: { title: 'Første nivå', about: 'Det første.' } });
  clearKontoCache();
  assert.equal((await call(e, '/api/v1/days/prove-eksempeldag')).status, 404);
  assert.equal((await call(e, '/api/v1/exercises/prove-dag')).status, 404);
  assert.equal((await call(e, '/api/v1/lessons/prove-a')).status, 404);
  // Eieren ser dem fortsatt
  const o = await env();
  await put(o.DB, { kind: 'exercise', id: 'prove-dag', parent: 'prove-fag', published: false, body: { title: 'Prøvedag', about: 'Øv på en dag.' } });
  assert.equal((await call(o, '/api/v1/days/prove-eksempeldag')).status, 200);
});
