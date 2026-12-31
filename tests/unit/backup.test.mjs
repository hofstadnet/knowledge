// Sikkerhetskopien av innholdet og gjenopprettingen fra den.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from '../support/d1.mjs';
import { fakeR2 } from '../support/r2.mjs';
import { put, get, versions } from '../../src/store.js';
import { backup, latestBackup, KEEP_DAYS } from '../../src/backup.js';
import { buildRestore } from '../../scripts/restore.mjs';
import { ITEMS } from '../support/innhold.mjs';

const NOW = Date.parse('2027-01-10T03:23:00Z');
const env = async () => { const e = { DB: fakeD1(), BACKUP: fakeR2() }; for (const it of ITEMS) await put(e.DB, it); return e; };
const filesOf = (e, date) => Object.fromEntries([...e.BACKUP.map].filter(([k]) => k.startsWith(`backup/${date}/`)).map(([k, v]) => [k.split('/').pop(), v]));

test('kopien har innholdet og alle versjonene, og manifestet sist', async () => {
  const e = await env();
  await put(e.DB, { ...ITEMS[0], body: { title: 'Endret', about: 'x' } });
  const r = await backup(e, NOW);
  assert.equal(r.ok, true);
  const man = JSON.parse(e.BACKUP.map.get('backup/2027-01-10/manifest.json'));
  assert.equal(man.rows.items, ITEMS.length);
  assert.equal(man.rows.versions, ITEMS.length + 1);
  assert.equal(await latestBackup(e.BACKUP), '2027-01-10');
});

test('gamle kopier slettes etter KEEP_DAYS', async () => {
  const e = await env();
  await backup(e, NOW - (KEEP_DAYS + 2) * 86400e3);
  await backup(e, NOW);
  assert.equal([...e.BACKUP.map.keys()].some((k) => k.includes(new Date(NOW - (KEEP_DAYS + 2) * 86400e3).toISOString().slice(0, 10))), false);
});

test('gjenopprettingen setter innholdet tilbake og beholder nyere versjoner', async () => {
  const e = await env();
  await backup(e, NOW);
  const { sql, rows } = buildRestore(filesOf(e, '2027-01-10'));
  assert.equal(rows.items, ITEMS.length);
  // Noe lagres etter kopien, og så settes databasen tilbake
  await put(e.DB, { ...ITEMS[0], body: { title: 'Etter kopien', about: 'x' } });
  for (const s of sql.trim().split('\n')) await e.DB.prepare(s).run();
  assert.equal((await get(e.DB, 'subject', 'prove-fag')).title, 'Prøvefag');
  assert.equal((await versions(e.DB, 'subject', 'prove-fag')).length, 2);
  // Neste lagring får et nytt nummer, ikke et som finnes fra før
  assert.equal((await put(e.DB, { ...ITEMS[0], body: { title: 'Igjen', about: 'x' } })).version, 3);
});

test('gjenopprettingen stopper når en del ikke stemmer', async () => {
  const e = await env();
  await backup(e, NOW);
  const files = filesOf(e, '2027-01-10');
  assert.throws(() => buildRestore({ ...files, 'items.json': '[]' }), /stemmer ikke/);
  assert.throws(() => buildRestore({ ...files, 'manifest.json': '{"parts":[]}' }), /mangler i manifestet/);
});

test('slettemerkene er med i kopien, så slettet innhold ikke kommer tilbake etter gjenoppretting (Codex F06)', async () => {
  const { remove } = await import('../../src/store.js');
  const e = await env();
  const page = ITEMS.find((x) => x.kind === 'page') || ITEMS[0];
  await remove(e.DB, page.kind, page.id);
  await backup(e, NOW);
  const files = filesOf(e, '2027-01-10');
  assert.equal(JSON.parse(files['manifest.json']).rows.removed, 1);
  const { sql, rows } = buildRestore(files);
  assert.equal(rows.removed, 1);
  for (const s of sql.trim().split('\n')) await e.DB.prepare(s).run();
  await assert.rejects(put(e.DB, { ...page, base: null }), (x) => x.deleted === true);
  // Eldre kopier uten slettemerker kan fortsatt leses inn
  const man = JSON.parse(files['manifest.json']);
  const old = { ...files, 'manifest.json': JSON.stringify({ ...man, parts: man.parts.filter((p) => p.table !== 'removed') }) };
  delete old['removed.json'];
  assert.equal(buildRestore(old).rows.removed, undefined);
});

test('README nevner alle tabellene i kopien (Codex F25: dokumentasjonen følger koden)', async () => {
  const { readFileSync } = await import('node:fs');
  const { BACKUP_TABLES } = await import('../../src/backup.js');
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  for (const t of BACKUP_TABLES) assert.ok(readme.includes('`' + t + '`'), `README mangler \`${t}\``);
});
