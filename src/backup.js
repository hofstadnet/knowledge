// Sikkerhetskopien av innholdet: hver natt skrives tabellene som JSON til R2 (binding BACKUP, bøtta knowledge-backup),
// under backup/<dag>/<tabell>.json, og til slutt backup/<dag>/manifest.json med antall rader og SHA-256 for hver del.
// Manifestet skrives sist, så en kopi uten manifest er ikke hel. Kopier eldre enn KEEP_DAYS slettes. Jobben i
// hofstadnet/operations (offsite.json, kind «complete») kopierer de hele kopiene kryptert ut av Cloudflare.
// Git har ikke innholdet (beslutning 0001), så dette og versjonene i D1 er det som tar vare på det. Bare tekst og tegninger:
// ingen personer, adresser eller tokener.
import { ensureSchema } from './store.js';

// removed er slettemerkene (src/store.js): uten dem kunne slettet innhold komme tilbake etter en gjenoppretting
export const BACKUP_TABLES = ['items', 'versions', 'removed'];
export const KEEP_DAYS = 35;
const DAY = 86400000;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);

async function setState(db, key, value) {
  await db.prepare('INSERT INTO app_kv (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = excluded.v').bind(key, JSON.stringify(value)).run();
}
export async function getState(db, key) {
  await ensureSchema(db);
  const r = await db.prepare('SELECT v FROM app_kv WHERE k = ?1').bind(key).first();
  try { return r ? JSON.parse(r.v) : null; } catch { return null; }
}

/** Lager dagens kopi hvis den ikke finnes. Gir { ok, date, rows } eller { skipped }. */
export async function backup(env, now = Date.now()) {
  if (!env.BACKUP) return { skipped: 'ingen bøtte' };
  const db = env.DB;
  await ensureSchema(db);
  const date = dayOf(now);
  const base = `backup/${date}/`;
  try {
    if (!(await env.BACKUP.head(base + 'manifest.json'))) {
      const parts = [];
      const rows = {};
      for (const t of BACKUP_TABLES) {
        const { results } = await db.prepare(`SELECT * FROM ${t}`).all();
        const body = JSON.stringify(results);
        const key = `${base}${t}.json`;
        await env.BACKUP.put(key, body, { httpMetadata: { contentType: 'application/json' } });
        parts.push({ key, table: t, rows: results.length, bytes: new TextEncoder().encode(body).length, sha256: await sha256(body) });
        rows[t] = results.length;
      }
      await env.BACKUP.put(base + 'manifest.json', JSON.stringify({ date, at: new Date(now).toISOString(), tables: BACKUP_TABLES, rows, parts }),
        { httpMetadata: { contentType: 'application/json' } });
    }
    await prune(env.BACKUP, now);
    await setState(db, 'backup', { at: now, ok: true, date });
    return { ok: true, date };
  } catch (e) {
    await setState(db, 'backup', { at: now, ok: false, date }).catch(() => {});
    throw e;
  }
}

/** Sletter kopier eldre enn KEEP_DAYS. */
export async function prune(bucket, now = Date.now()) {
  const oldest = dayOf(now - KEEP_DAYS * DAY);
  let cursor;
  do {
    const page = await bucket.list({ prefix: 'backup/', cursor });
    const old = page.objects.map((o) => o.key).filter((k) => (k.split('/')[1] || '') < oldest);
    if (old.length) await bucket.delete(old);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

/** Den nyeste hele kopien (med manifest), som dag, eller null. */
export async function latestBackup(bucket) {
  let cursor, best = null;
  do {
    const page = await bucket.list({ prefix: 'backup/', cursor });
    for (const o of page.objects) {
      const m = /^backup\/(\d{4}-\d{2}-\d{2})\/manifest\.json$/.exec(o.key);
      if (m && (!best || m[1] > best)) best = m[1];
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return best;
}
