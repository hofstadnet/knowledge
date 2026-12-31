// Innholdet i Kunnskap, i D1 (binding DB). Repoet har bare motoren: tekst, spørsmål, eksempeldager, kilder og dataene
// til tegningene står i databasen (beslutning 0001), og hver endring blir en ny versjon som aldri skrives over.
//
// - items: siste versjon av hver ting, for lesing. kind er subject (fag), level (nivå i et fag), lesson (leksjon),
//   fig (tegning) eller page (en fri side, f.eks. kildene). sort gir rekkefølgen innen forelderen (parent).
//   published = 0 betyr utkast: bare eieren ser det.
// - versions: alle versjonene, med tid og hvem (bare «owner» eller en intern id, aldri e-post). Gjenoppretting er å
//   lagre en gammel versjon på nytt.
// - removed: slettemerket. Det som er tatt bort, med siste versjon. Lagring av noe som er slettet gir konflikt, også
//   fra en gammel redigering, til den som lagrer ber om å legge det inn igjen (restore).
// - app_kv: når jobbene sist gikk.
//
// Kroppen (body) er JSON og sjekkes av src/schema.js før den lagres.

import { checkBody, KINDS } from './schema.js';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS items (
    kind TEXT NOT NULL, id TEXT NOT NULL, parent TEXT, sort INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (kind, id))`,
  'CREATE INDEX IF NOT EXISTS items_parent ON items (kind, parent, sort)',
  `CREATE TABLE IF NOT EXISTS versions (
    kind TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL,
    parent TEXT, sort INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL,
    PRIMARY KEY (kind, id, version))`,
  'CREATE TABLE IF NOT EXISTS removed (kind TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id))',
  'CREATE TABLE IF NOT EXISTS app_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
];

const ready = new WeakSet();
export async function ensureSchema(db) {
  if (ready.has(db)) return;
  await db.batch(TABLES.map((s) => db.prepare(s)));
  ready.add(db);
}

export const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

const row = (r) => ({ kind: r.kind, id: r.id, parent: r.parent ?? null, sort: r.sort, published: !!r.published, version: r.version, at: r.at, ...JSON.parse(r.body) });

/** Alt av en type, sortert. Uten owner bare det som er publisert. */
export async function list(db, kind, { owner = false, parent } = {}) {
  await ensureSchema(db);
  let sql = 'SELECT * FROM items WHERE kind = ?1';
  const args = [kind];
  if (parent !== undefined) { sql += ' AND parent IS ?2'; args.push(parent); }
  if (!owner) sql += ' AND published = 1';
  const { results } = await db.prepare(sql + ' ORDER BY sort, id').bind(...args).all();
  return results.map(row);
}

/** Én ting, eller null. Et utkast finnes bare for eieren. */
export async function get(db, kind, id, { owner = false } = {}) {
  await ensureSchema(db);
  const r = await db.prepare('SELECT * FROM items WHERE kind = ?1 AND id = ?2').bind(kind, id).first();
  if (!r || (!owner && !r.published)) return null;
  return row(r);
}

/**
 * Lagrer en ny versjon. { kind, id, parent, sort, published, body }. Gir { version }. Feil i kroppen gir RangeError
 * med en kort forklaring. base: versjonen den som skriver, så på; er den ikke lenger den siste, gis en konflikt.
 * Noe som er slettet, legges bare inn igjen med restore: true. Ellers gis en konflikt med deleted: true, også uten
 * base, så verken en gammel redigering eller en import vekker det til live. Sjekken og skrivingen er én operasjon:
 * skrives det samtidig, eller slettes det mellom sjekken og skrivingen, lagres ingenting og det gis en konflikt.
 */
export async function put(db, { kind, id, parent = null, sort = 0, published = false, body, base = null, restore = false }, { by = 'owner', now = Date.now() } = {}) {
  await ensureSchema(db);
  if (!KINDS.includes(kind)) throw new RangeError('ukjent type');
  if (!ID.test(String(id))) throw new RangeError('ugyldig id');
  if (parent != null && !ID.test(String(parent))) throw new RangeError('ugyldig forelder');
  if (!Number.isInteger(sort) || Math.abs(sort) > 1e6) throw new RangeError('ugyldig sort');
  const clean = checkBody(kind, body);
  const text = JSON.stringify(clean);
  if (text.length > 200_000) throw new RangeError('for stor');
  const conflict = (version, deleted = false) => { const e = new RangeError(deleted ? 'slettet' : 'konflikt'); e.conflict = version; e.deleted = deleted; return e; };
  const cur = await db.prepare('SELECT version, body, parent, sort, published FROM items WHERE kind = ?1 AND id = ?2').bind(kind, id).first();
  const gone = cur ? null : await db.prepare('SELECT version FROM removed WHERE kind = ?1 AND id = ?2').bind(kind, id).first();
  if (gone && !restore) throw conflict(gone.version, true);
  if (base != null && (cur?.version ?? null) !== base && !(gone && restore)) throw conflict(cur?.version ?? gone?.version ?? null, !cur);
  // Ingen ny versjon når ingenting er endret
  if (cur && cur.body === text && (cur.parent ?? null) === parent && cur.sort === sort && !!cur.published === !!published) return { version: cur.version, unchanged: true };
  // Neste nummer etter den høyeste versjonen som finnes, også når tingen er tatt bort eller satt tilbake fra en kopi
  const top = await db.prepare('SELECT MAX(version) AS v FROM versions WHERE kind = ?1 AND id = ?2').bind(kind, id).first();
  const version = Math.max(cur?.version || 0, top?.v || 0) + 1, at = Math.floor(now / 1000), pub = published ? 1 : 0;
  const seen = cur?.version ?? null;
  // Versjonen skrives bare når det som står i items, fortsatt er det vi så (og ikke er slettet siden, med mindre det
  // skal legges inn igjen). Samme nummer to ganger stoppes av nøkkelen i versions. items og removed følger versjonen.
  let r;
  try {
    r = await db.batch([
      db.prepare(`INSERT INTO versions (kind, id, version, at, by, parent, sort, published, body)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
        WHERE (SELECT version FROM items WHERE kind = ?1 AND id = ?2) IS ?10
          AND (?11 = 1 OR NOT EXISTS (SELECT 1 FROM removed WHERE kind = ?1 AND id = ?2))`)
        .bind(kind, id, version, at, by, parent, sort, pub, text, seen, restore ? 1 : 0),
      db.prepare(`INSERT INTO items (kind, id, parent, sort, published, version, at, body)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE EXISTS (SELECT 1 FROM versions WHERE kind = ?1 AND id = ?2 AND version = ?6 AND at = ?7 AND body = ?8)
        ON CONFLICT(kind, id) DO UPDATE SET parent = ?3, sort = ?4, published = ?5, version = ?6, at = ?7, body = ?8`)
        .bind(kind, id, parent, sort, pub, version, at, text),
      db.prepare('DELETE FROM removed WHERE kind = ?1 AND id = ?2 AND EXISTS (SELECT 1 FROM items WHERE kind = ?1 AND id = ?2 AND version = ?3)')
        .bind(kind, id, version),
    ]);
  } catch (e) {
    if (/UNIQUE|PRIMARY KEY|constraint/i.test(String(e?.message))) throw conflict(null);
    throw e;
  }
  const changes = r?.[0]?.meta?.changes ?? r?.[0]?.changes ?? 1;
  if (!changes) {
    const now2 = await db.prepare('SELECT version FROM items WHERE kind = ?1 AND id = ?2').bind(kind, id).first();
    throw conflict(now2?.version ?? null, !now2);
  }
  return { version, ...(gone ? { restored: true } : {}) };
}

/** Versjonene av én ting, nyeste først, uten kroppen. */
export async function versions(db, kind, id) {
  await ensureSchema(db);
  const { results } = await db.prepare('SELECT version, at, by, published FROM versions WHERE kind = ?1 AND id = ?2 ORDER BY version DESC LIMIT 200').bind(kind, id).all();
  return results.map((r) => ({ ...r, published: !!r.published }));
}

/** Én gammel versjon med kroppen, eller null. */
export async function version(db, kind, id, v) {
  await ensureSchema(db);
  const r = await db.prepare('SELECT * FROM versions WHERE kind = ?1 AND id = ?2 AND version = ?3').bind(kind, id, v).first();
  return r ? { ...row(r), by: r.by } : null;
}

/**
 * Tar bort en ting fra lesingen. Versjonene blir stående, og slettemerket (removed) husker siste versjon, så den bare
 * kan legges inn igjen med restore. base: versjonen den som sletter, så på; er den ikke lenger den siste, gis en
 * konflikt.
 */
export async function remove(db, kind, id, { base = null, now = Date.now() } = {}) {
  await ensureSchema(db);
  const cur = await db.prepare('SELECT version FROM items WHERE kind = ?1 AND id = ?2').bind(kind, id).first();
  if (!cur) return { removed: false };
  if (base != null && cur.version !== base) { const e = new RangeError('konflikt'); e.conflict = cur.version; e.deleted = false; throw e; }
  const r = await db.batch([
    db.prepare(`INSERT INTO removed (kind, id, version, at) SELECT kind, id, version, ?3 FROM items WHERE kind = ?1 AND id = ?2 AND version = ?4
      ON CONFLICT(kind, id) DO UPDATE SET version = excluded.version, at = excluded.at`).bind(kind, id, Math.floor(now / 1000), cur.version),
    db.prepare('DELETE FROM items WHERE kind = ?1 AND id = ?2 AND version = ?3').bind(kind, id, cur.version),
  ]);
  const n = r?.[1]?.meta?.changes ?? r?.[1]?.changes ?? 0;
  return { removed: n > 0, ...(n > 0 ? { version: cur.version } : {}) };
}

/** Det som er slettet, med siste versjon. Til Innhold, så eieren ser hva som kan legges inn igjen. */
export async function removedList(db) {
  await ensureSchema(db);
  const { results } = await db.prepare('SELECT kind, id, version, at FROM removed ORDER BY at DESC LIMIT 500').all();
  return results.map((r) => ({ kind: r.kind, id: r.id, version: r.version, at: r.at }));
}
