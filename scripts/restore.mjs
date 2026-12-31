#!/usr/bin/env node
// Gjenoppretting av innholdet fra en sikkerhetskopi (src/backup.js). Leser en mappe med manifest.json, items.json,
// versions.json og removed.json (slettemerkene, med fra 1.1.2027; eldre kopier har dem ikke) hentet fra R2,
// kontrollerer hver del mot manifestet (antall rader og SHA-256), og skriver SQL.
// Skriver aldri innholdet til skjermen, bare antall.
//
//   node scripts/restore.mjs <mappe> restore.sql
//   npx wrangler d1 execute hofstadnet-knowledge --remote --file restore.sql
//
// Versjonene skrives aldri over: de fra kopien legges til der de mangler (INSERT OR IGNORE), så det som er lagret etter
// kopien, blir stående. items (det som vises nå) og slettemerkene settes tilbake til kopien. Uten removed i kopien blir
// slettemerkene stående som de er.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const TABLES = ['items', 'versions', 'removed'];
const REQUIRED = ['items', 'versions'];
const COL = /^[a-z_]+$/;
const lit = (v) => (v == null ? 'NULL' : typeof v === 'number' ? (Number.isFinite(v) ? String(v) : 'NULL') : `'${String(v).replace(/'/g, "''")}'`);

/** Gir { sql, rows } eller kaster med en kort grunn. files: navn → tekst. */
export function buildRestore(files) {
  const man = JSON.parse(files['manifest.json'] ?? (() => { throw new Error('manifest.json mangler'); })());
  if (!Array.isArray(man.parts)) throw new Error('manifestet har ingen deler');
  for (const t of TABLES) {
    const n = man.parts.filter((p) => p?.table === t).length;
    if (n > 1 || (!n && REQUIRED.includes(t))) throw new Error(n ? `${t} står ${n} ganger i manifestet` : `${t} mangler i manifestet`);
  }
  const out = [];
  const rows = {};
  for (const p of man.parts) {
    if (!TABLES.includes(p.table)) throw new Error(`ukjent tabell ${p.table}`);
    const text = files[basename(p.key)];
    if (text == null) throw new Error(`${p.table}.json mangler`);
    if (createHash('sha256').update(text).digest('hex') !== p.sha256) throw new Error(`${p.table}.json stemmer ikke med manifestet`);
    const list = JSON.parse(text);
    if (!Array.isArray(list) || list.length !== p.rows) throw new Error(`${p.table}.json har feil antall rader`);
    // Tabellene lages når de mangler, så kopien også kan leses inn i en tom database (øvelsen i et eget miljø)
    if (p.table === 'items') out.push('CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, parent TEXT, sort INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (kind, id));');
    if (p.table === 'versions') out.push('CREATE TABLE IF NOT EXISTS versions (kind TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, parent TEXT, sort INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, PRIMARY KEY (kind, id, version));');
    if (p.table === 'removed') out.push('CREATE TABLE IF NOT EXISTS removed (kind TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (kind, id));');
    if (p.table === 'items' || p.table === 'removed') out.push(`DELETE FROM ${p.table};`);
    for (const r of list) {
      const cols = Object.keys(r);
      if (!cols.every((c) => COL.test(c))) throw new Error(`ugyldig kolonne i ${p.table}`);
      out.push(`INSERT${p.table === 'versions' ? ' OR IGNORE' : ''} INTO ${p.table} (${cols.join(', ')}) VALUES (${cols.map((c) => lit(r[c])).join(', ')});`);
    }
    rows[p.table] = list.length;
  }
  return { sql: out.join('\n') + '\n', rows };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [dir, target] = process.argv.slice(2);
  if (!dir || !target) { console.error('Bruk: node scripts/restore.mjs <mappe> restore.sql'); process.exit(1); }
  const files = {};
  for (const n of ['manifest.json', ...TABLES.map((t) => `${t}.json`)]) { try { files[n] = readFileSync(join(dir, n), 'utf8'); } catch { /* sjekkes mot manifestet */ } }
  try {
    const { sql, rows } = buildRestore(files);
    writeFileSync(target, sql);
    console.log('Klar:', Object.entries(rows).map(([t, n]) => `${t} ${n}`).join(', '));
  } catch (e) { console.error('Stopper:', e.message); process.exit(1); }
}
