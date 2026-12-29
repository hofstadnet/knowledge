// Kunnskap: kurs og guider for piloter, vist under /kunnskap/ på den samlede siden (hofstadnet/app). Rutene står i
// src/routes.js, innholdet i D1 (src/store.js, beslutning 0001).
// - scheduled: sikkerhetskopien hver natt (src/backup.js).

import { handleApi } from './routes.js';
import { isKontoPath, konto } from './konto.js';
import { backup } from './backup.js';

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (isKontoPath(path)) return konto(req, env);
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    const t = Date.now();
    const res = await handleApi(req, env);
    // Bare stien som fast navn og status, aldri spørrestrengen, brukeren eller innholdet
    if (res.status >= 500) console.log(JSON.stringify({ job: 'api', path: path.replace(/\/[a-z0-9-]{1,60}$/, '/:id'), status: res.status, ms: Date.now() - t }));
    return res;
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(backup(env, event.scheduledTime).then((r) => console.log(JSON.stringify({ job: 'backup', ok: !!r.ok, skipped: r.skipped || null })))
      .catch(() => console.log(JSON.stringify({ job: 'backup', ok: false }))));
  },
};
