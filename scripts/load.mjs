// Legger innhold fra en JSON-fil inn i Kunnskap, lokalt: node scripts/load.mjs innhold.json [http://localhost:4346]
// Fila har { items: [{ kind, id, parent, sort, published, body }] } (eksporten fra Innhold har samme form per type).
// Hver ting blir en ny versjon (uendret innhold gir ingen ny versjon). Det som er slettet, legges ikke inn igjen (409). I drift brukes «Importer fra fil» under Innhold.
// Innholdet selv ligger aldri i repoet (beslutning 0001).
import { readFileSync } from 'node:fs';

const [file, base = 'http://localhost:4346'] = process.argv.slice(2);
if (!file) { console.error('Bruk: node scripts/load.mjs innhold.json [adresse]'); process.exit(2); }
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) { console.error('Bare lokalt (localhost). I drift: Innhold › Importer fra fil.'); process.exit(2); }
const data = JSON.parse(readFileSync(file, 'utf8'));
const items = Array.isArray(data.items) ? data.items : Object.values(data.items || {}).flat();
let ok = 0, same = 0;
for (const x of items) {
  const { kind, id, parent = null, sort = 0, published = false } = x;
  const body = x.body ?? (({ kind: _k, id: _i, parent: _p, sort: _s, published: _u, version: _v, at: _a, ...b }) => b)(x);
  const r = await fetch(`${base}/api/admin/items/${kind}/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify({ parent, sort, published, body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error(`${kind}/${id}: ${r.status} ${j.error || ''}`); process.exitCode = 1; continue; }
  if (j.unchanged) same++; else ok++;
}
console.log(`${ok} lagret, ${same} uendret, av ${items.length}.`);
