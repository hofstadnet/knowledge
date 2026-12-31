// Innhold (bare eieren): se alt som ligger i databasen, rette en ting som JSON og lagre den som ny versjon, se de gamle
// versjonene og hente en tilbake, og laste ned alt. Serveren sjekker alt før det lagres (src/schema.js).

const KINDS = [['subject', 'Fag'], ['level', 'Nivåer'], ['lesson', 'Leksjoner'], ['fig', 'Tegninger'], ['exercise', 'Øvelser'], ['day', 'Eksempeldager'], ['page', 'Sider']];

async function send(method, path, body) {
  const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body == null ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status, body: j });
  return j;
}

export async function editor(box, { get, el }) {
  const all = (await get('api/admin/export')).items;
  const kindSel = el('select');
  for (const [k, t] of KINDS) { const o = el('option', null, `${t} (${all[k].length})`); o.value = k; kindSel.append(o); }
  const list = el('ul', 'kn-items');
  const idIn = el('input'); idIn.placeholder = 'id, f.eks. termikk'; idIn.pattern = '[a-z0-9][a-z0-9-]{0,59}';
  const parentIn = el('input'); parentIn.placeholder = 'forelder (nivå for leksjoner, fag for nivåer)';
  const sortIn = el('input'); sortIn.type = 'number'; sortIn.value = '0';
  const pubIn = el('input'); pubIn.type = 'checkbox';
  const text = el('textarea', 'kn-json'); text.rows = 22; text.spellcheck = false;
  const save = el('button', 'hn-btn primary', 'Lagre som ny versjon'); save.type = 'button';
  const msg = el('p', 'quiet'); msg.setAttribute('aria-live', 'polite');
  const vers = el('ul', 'kn-versions');
  const exp = el('button', 'hn-btn', 'Last ned alt som JSON'); exp.type = 'button';
  const imp = el('input'); imp.type = 'file'; imp.accept = 'application/json,.json';
  const impLab = el('label', 'hn-btn', 'Importer fra fil'); impLab.append(imp); imp.className = 'visually-hidden';
  let base = null;

  const lab = (t, i) => el('label', null, null, el('span', null, t), i);
  const showList = () => {
    list.replaceChildren();
    for (const x of all[kindSel.value]) {
      const b = el('button', 'kn-item', `${x.id} · ${x.title || ''} · v${x.version}${x.published ? '' : ' · utkast'}`);
      b.type = 'button';
      b.addEventListener('click', () => load(kindSel.value, x));
      list.append(el('li', null, null, b));
    }
  };
  const bodyOf = (x) => { const { kind, id, parent, sort, published, version, at, by, ...b } = x; return b; };
  async function load(kind, x) {
    idIn.value = x.id; parentIn.value = x.parent || ''; sortIn.value = String(x.sort || 0); pubIn.checked = !!x.published;
    text.value = JSON.stringify(bodyOf(x), null, 2);
    base = x.version ?? null;
    msg.textContent = `Versjon ${x.version}.`;
    vers.replaceChildren();
    for (const v of await get(`api/admin/items/${kind}/${x.id}/versions`)) {
      const b = el('button', 'hn-btn', 'Hent'); b.type = 'button';
      b.addEventListener('click', async () => {
        const old = await get(`api/admin/items/${kind}/${x.id}/versions/${v.version}`);
        text.value = JSON.stringify(bodyOf(old), null, 2);
        msg.textContent = `Versjon ${v.version} er hentet inn. Lagre for å gjøre den gjeldende.`;
      });
      vers.append(el('li', null, `v${v.version} · ${new Date(v.at * 1000).toLocaleString('nb-NO')}${v.published ? '' : ' · utkast'} `, b));
    }
  }
  // Lagrer. Er tingen slettet siden, gis en konflikt (deleted), og den legges bare inn igjen når eieren ber om det.
  async function store(restore = false) {
    let body;
    try { body = JSON.parse(text.value); } catch { msg.textContent = 'Teksten er ikke gyldig JSON.'; return; }
    try {
      const r = await send('PUT', `api/admin/items/${kindSel.value}/${idIn.value.trim()}`, { body, parent: parentIn.value.trim() || null, sort: Number(sortIn.value) || 0, published: pubIn.checked, base, ...(restore ? { restore: true } : {}) });
      base = r.version;
      msg.textContent = r.unchanged ? 'Ingen endring.' : r.restored ? `Lagt inn igjen som versjon ${r.version}.` : `Lagret som versjon ${r.version}.`;
      const fresh = (await get('api/admin/export')).items;
      Object.assign(all, fresh);
      showList();
    } catch (e) {
      if (e.status === 409 && e.body?.deleted) {
        const again = el('button', 'hn-btn', 'Legg inn igjen'); again.type = 'button';
        again.addEventListener('click', () => store(true));
        msg.replaceChildren(`Dette er slettet (siste versjon ${e.body.version ?? '–'}). Det lagres ikke uten at du ber om det. `, again);
        return;
      }
      msg.textContent = e.status === 409 ? `Noen har lagret en nyere versjon (${e.body?.version ?? '–'}). Hent den før du lagrer.` : `Ikke lagret: ${e.message}`;
    }
  }
  save.addEventListener('click', () => store());
  exp.addEventListener('click', async () => {
    const data = await get('api/admin/export');
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `kunnskap-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  // Importen lagrer hver ting som ny versjon, i rekkefølgen i fila (fag før nivåer før leksjoner)
  imp.addEventListener('change', async () => {
    const file = imp.files?.[0];
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { msg.textContent = 'Fila er ikke gyldig JSON.'; return; }
    const items = Array.isArray(data.items) ? data.items : Object.values(data.items || {}).flat();
    // Det som er slettet, legges ikke inn igjen av importen: det telles og må legges inn igjen for seg
    let ok = 0, same = 0, bad = 0, gone = 0;
    for (const x of items) {
      const body = x.body ?? bodyOf(x);
      try {
        const r = await send('PUT', `api/admin/items/${x.kind}/${x.id}`, { body, parent: x.parent ?? null, sort: x.sort ?? 0, published: !!x.published });
        if (r.unchanged) same++; else ok++;
      } catch (e) { if (e.status === 409 && e.body?.deleted) gone++; else bad++; }
      msg.textContent = `Importerer … ${ok + same + bad + gone} av ${items.length}`;
    }
    msg.textContent = `Importert: ${ok} lagret, ${same} uendret${gone ? `, ${gone} slettet fra før (ikke lagt inn)` : ''}${bad ? `, ${bad} med feil` : ''}.`;
    Object.assign(all, (await get('api/admin/export')).items);
    showList();
    imp.value = '';
  });
  kindSel.addEventListener('change', () => { base = null; showList(); });
  showList();
  box.replaceChildren(el('h1', 'page-title', 'Innhold'),
    el('p', 'quiet', 'Alt innholdet ligger i databasen. Hver lagring blir en ny versjon, og de gamle kan hentes tilbake.'),
    el('div', 'kn-editor', null,
      el('div', null, null, lab('Type', kindSel), list, el('div', 'kn-try', null, exp, impLab)),
      el('div', null, null, el('div', 'kn-fields', null, lab('Id', idIn), lab('Forelder', parentIn), lab('Rekkefølge', sortIn), lab('Publisert', pubIn)), text, save, msg, el('h2', null, 'Versjoner'), vers)));
}
