// Det felles toppfeltet og menyen fra fellespakken i Konto (hofstadnet/account, public/shell/v1/), lastet som
// konto/shell/v1/shell.js over bindingen (src/konto.js), som i Været og Status. Menypunktene er de samme som
// api/produkt/v1/meny gir (src/index.js). Uten innlogging er menyen tom, og fellespakken viser sin egen «Logg inn».
// Svarer ikke Konto, står det enkle toppfeltet i index.html igjen.

async function getJson(url, ms = 1500) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { credentials: 'same-origin', redirect: 'manual', signal: ctl.signal, headers: { Accept: 'application/json' } });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}

async function start() {
  const top = document.querySelector('[data-hn-top]');
  if (!top) return;
  const menu = await getJson('api/produkt/v1/meny');
  const items = Array.isArray(menu?.items) ? menu.items : [];
  let mod;
  try { mod = await import('./konto/shell/v1/shell.js'); } catch { return; }
  if (typeof mod.mountShell !== 'function') return;
  top.classList.remove('top');
  try { await mod.mountShell({ part: 'kunnskap', items }); } catch { /* sjekkes under */ }
  if (!document.body.classList.contains('hn-shell')) top.classList.add('top');
}

start();
