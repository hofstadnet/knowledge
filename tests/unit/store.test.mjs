// Innholdet i databasen: hver lagring er en ny versjon, gamle versjoner blir stående, og utkast vises bare for eieren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from '../support/d1.mjs';
import { put, get, list, versions, version, remove, removedList } from '../../src/store.js';
import { tree, lesson, search } from '../../src/api.js';
import { ITEMS } from '../support/innhold.mjs';

const load = async (db) => { for (const it of ITEMS) await put(db, it); return db; };

test('hver endring gir en ny versjon, og de gamle kan hentes', async () => {
  const db = fakeD1();
  const a = { kind: 'page', id: 'side', published: true, body: { title: 'Første', text: ['a'] } };
  assert.equal((await put(db, a)).version, 1);
  assert.deepEqual(await put(db, a), { version: 1, unchanged: true });
  assert.equal((await put(db, { ...a, body: { title: 'Andre', text: ['b'] } })).version, 2);
  assert.deepEqual((await versions(db, 'page', 'side')).map((v) => v.version), [2, 1]);
  assert.equal((await version(db, 'page', 'side', 1)).title, 'Første');
  assert.equal((await get(db, 'page', 'side')).title, 'Andre');
});

test('lagring fra en gammel versjon gir konflikt', async () => {
  const db = fakeD1();
  const a = { kind: 'page', id: 'side', published: true, body: { title: 'A', text: ['a'] } };
  await put(db, a);
  await put(db, { ...a, body: { title: 'B', text: ['b'] }, base: 1 });
  await assert.rejects(put(db, { ...a, body: { title: 'C', text: ['c'] }, base: 1 }), (e) => e.conflict === 2);
});

test('sletting tar bort fra lesingen, men versjonene blir, og bare restore legger den inn igjen', async () => {
  const db = fakeD1();
  await put(db, { kind: 'page', id: 'side', published: true, body: { title: 'A', text: ['a'] } });
  assert.deepEqual(await remove(db, 'page', 'side'), { removed: true, version: 1 });
  assert.deepEqual(await remove(db, 'page', 'side'), { removed: false });
  assert.equal(await get(db, 'page', 'side'), null);
  assert.equal((await versions(db, 'page', 'side')).length, 1);
  assert.deepEqual(await removedList(db), [{ kind: 'page', id: 'side', version: 1, at: (await db.prepare('SELECT at FROM removed').first()).at }]);
  // Uten restore: konflikt, også uten base (import)
  await assert.rejects(put(db, { kind: 'page', id: 'side', published: true, body: { title: 'B', text: ['b'] } }), (e) => e.deleted === true && e.conflict === 1);
  assert.deepEqual(await put(db, { kind: 'page', id: 'side', published: true, body: { title: 'B', text: ['b'] }, restore: true }), { version: 2, restored: true });
  assert.equal((await get(db, 'page', 'side')).title, 'B');
  assert.deepEqual(await removedList(db), []);
});

test('en gammel redigering etter sletting gir konflikt, ikke ny publisert versjon (Codex F06)', async () => {
  const db = fakeD1();
  const a = { kind: 'page', id: 'side', published: true, body: { title: 'A', text: ['a'] } };
  await put(db, a);
  await remove(db, 'page', 'side');
  await assert.rejects(put(db, { ...a, body: { title: 'Gammel', text: ['x'] }, base: 1 }), (e) => e.deleted === true);
  assert.equal(await get(db, 'page', 'side', { owner: true }), null);
  assert.equal((await versions(db, 'page', 'side')).length, 1);
});

test('sletting fra en gammel versjon gir konflikt', async () => {
  const db = fakeD1();
  const a = { kind: 'page', id: 'side', published: true, body: { title: 'A', text: ['a'] } };
  await put(db, a);
  await put(db, { ...a, body: { title: 'B', text: ['b'] }, base: 1 });
  await assert.rejects(remove(db, 'page', 'side', { base: 1 }), (e) => e.conflict === 2);
  assert.ok(await get(db, 'page', 'side'));
});

test('sletting mellom sjekken og skrivingen lagrer ingenting', async () => {
  const db = fakeD1();
  const a = { kind: 'page', id: 'side', published: true, body: { title: 'A', text: ['a'] } };
  await put(db, a);
  // Slettes rett etter at put har lest items (første first())
  const prep = db.prepare;
  let n = 0;
  db.prepare = (sql) => {
    const st = prep(sql);
    if (!/^SELECT version, body/.test(sql)) return st;
    return { bind: (...x) => { const b = st.bind(...x); return { ...b, first: async () => { const r = await b.first(); if (n++ === 0) db.raw.exec("DELETE FROM items; INSERT INTO removed VALUES ('page','side',1,0)"); return r; } }; } };
  };
  await assert.rejects(put(db, { ...a, body: { title: 'B', text: ['b'] }, base: 1 }), (e) => e.deleted === true);
  db.prepare = prep;
  assert.equal(await get(db, 'page', 'side', { owner: true }), null);
  assert.equal((await versions(db, 'page', 'side')).length, 1);
});

test('ugyldig id og kropp stoppes før lagring', async () => {
  const db = fakeD1();
  await assert.rejects(put(db, { kind: 'page', id: '../x', body: { title: 'A', text: [] } }), /ugyldig id/);
  await assert.rejects(put(db, { kind: 'fig', id: 'f', body: { title: 'F', alt: 'a', viewBox: '0 0 1 1', base: [['script', {}]] } }), /ukjent tag/);
});

test('utkast vises bare for eieren', async () => {
  const db = await load(fakeD1());
  assert.equal((await list(db, 'lesson')).some((l) => l.id === 'prove-utkast'), false);
  assert.equal((await list(db, 'lesson', { owner: true })).some((l) => l.id === 'prove-utkast'), true);
  assert.equal(await lesson(db, 'prove-utkast'), null);
  assert.ok(await lesson(db, 'prove-utkast', { owner: true }));
});

test('treet og leksjonen henger sammen på tvers av nivåene', async () => {
  const db = await load(fakeD1());
  const t = await tree(db);
  assert.equal(t.subjects[0].id, 'prove-fag');
  assert.deepEqual(t.subjects[0].levels.map((l) => l.id), ['prove-niva', 'prove-niva-2']);
  assert.equal(t.subjects[0].levels[0].lessons[0].fig, true);
  assert.equal('text' in t.subjects[0].levels[0].lessons[0], false);
  const a = await lesson(db, 'prove-a');
  assert.equal(a.fig.layers.length, 3);
  assert.deepEqual(a.fig.scenes.map((s) => s.id), ['flat', 'bakke']);
  assert.equal(a.prev, null);
  assert.equal(a.next.id, 'prove-b');
  assert.equal((await lesson(db, 'prove-b')).prev.id, 'prove-a');
});

test('søket finner leksjoner på titler og tekst, uten aksenter', async () => {
  const db = await load(fakeD1());
  assert.deepEqual((await search(db, 'BOBLER')).map((h) => h.href), ['#/leksjon/prove-a']);
  assert.deepEqual(await search(db, 'ikke'), []);
  assert.equal((await search(db, 'ikke', { owner: true })).length, 1);
});

test('søket gir bare leksjoner som kan åpnes: ikke under et nivå eller fag som ikke er publisert (F21)', async () => {
  const db = fakeD1();
  await put(db, { kind: 'subject', id: 'fag-ute', published: true, body: { title: 'Fag ute' } });
  await put(db, { kind: 'subject', id: 'fag-utkast', published: false, body: { title: 'Fag i utkast' } });
  await put(db, { kind: 'level', id: 'niva-ute', parent: 'fag-ute', published: true, body: { title: 'Nivå ute' } });
  await put(db, { kind: 'level', id: 'niva-utkast', parent: 'fag-ute', published: false, body: { title: 'Nivå i utkast' } });
  await put(db, { kind: 'level', id: 'niva-skjult-fag', parent: 'fag-utkast', published: true, body: { title: 'Nivå i skjult fag' } });
  const ls = { title: 'Oppdiktet glidetall', ref: 'X', text: ['oppdiktet'], points: [] };
  for (const [id, parent] of [['ute', 'niva-ute'], ['under-utkast', 'niva-utkast'], ['under-skjult-fag', 'niva-skjult-fag']]) {
    await put(db, { kind: 'lesson', id, parent, published: true, body: ls });
  }
  const hits = await search(db, 'glidetall');
  assert.deepEqual(hits.map((h) => h.href), ['#/leksjon/ute']);
  for (const h of hits) assert.ok(await lesson(db, h.href.split('/').pop()), 'hvert treff kan åpnes');
  assert.equal(await lesson(db, 'under-utkast'), null);
  assert.equal(await lesson(db, 'under-skjult-fag'), null);
  assert.equal((await search(db, 'glidetall', { owner: true })).length, 3, 'eieren ser alt');
});
