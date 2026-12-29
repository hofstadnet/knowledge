// Tegner en tegning fra databasen (src/schema.js) som SVG med createElementNS. Ingen HTML fra tekst (Trusted Types):
// bare taggene og attributtene i listene under, tekst med textContent.
//
// Tegningen har lag. Steg for steg viser lagene ett og ett oppå hverandre (forrige og neste, eller piltastene), og
// teksten til laget står under tegningen. Hvert lag kan også slås av og på for seg. Bevegelsen er CSS (style.css,
// klassene k-flow, k-rise …) og stopper når nettleseren ber om redusert bevegelse.
//
// Finishen er felles for alle tegningene og kommer fra motoren, ikke fra databasen: himmel og bakke med fargeforløp,
// myk skygge under skyene, glød rundt sola, lag som glir inn, skyer som vokser, og partikler som følger strømlinjene
// (k-stream) så man ser hvor lufta går. Partiklene er SMIL (animateMotion) og lages ikke når nettleseren ber om ro.
//
// Under tegningen kan den kopieres eller lastes ned som bilde (steget som vises, med tittel og forklaring) eller som
// GIF som bygger lagene ett og ett (snap.js). Delen lastes først når noen trykker.

const NS = 'http://www.w3.org/2000/svg';
const TAGS = new Set(['g', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan']);
const ATTRS = new Set(['d', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points',
  'class', 'transform', 'text-anchor', 'dx', 'dy']);

/** Ett element fra [tag, attributter, ...barn]. Ukjente tagger og attributter hoppes over. */
export function build(el) {
  if (typeof el === 'string') return document.createTextNode(el);
  if (!Array.isArray(el) || !TAGS.has(el[0])) return null;
  const [tag, attrs = {}, ...kids] = el;
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (ATTRS.has(k)) n.setAttribute(k, String(v));
  for (const k of kids) { const c = build(k); if (c) n.append(c); }
  return n;
}

const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

/**
 * Fargeforløp og filtre som klassene k-* i style.css viser til (fill: url(#k-g-…)). Fargene på stoppene kommer fra
 * stilarket, så de følger lys og mørk visning.
 */
function defs() {
  const d = svgEl('defs');
  const lin = (id, stops, vertical = true) => {
    const g = svgEl('linearGradient', { id, x1: 0, y1: 0, x2: vertical ? 0 : 1, y2: vertical ? 1 : 0 });
    for (const [off, cls] of stops) g.append(svgEl('stop', { offset: off, class: cls }));
    d.append(g);
  };
  lin('k-g-sky', [[0, 'k-s-sky-top'], [1, 'k-s-sky-low']]);
  lin('k-g-ground', [[0, 'k-s-ground-top'], [1, 'k-s-ground-low']]);
  lin('k-g-ground-2', [[0, 'k-s-ground2-top'], [1, 'k-s-ground2-low']]);
  lin('k-g-rock', [[0, 'k-s-rock-top'], [1, 'k-s-rock-low']]);
  lin('k-g-cloud', [[0, 'k-s-cloud-top'], [1, 'k-s-cloud-low']]);
  lin('k-g-sea', [[0, 'k-s-sea-top'], [1, 'k-s-sea-low']]);
  // Termikksøylen: varm nederst, kjøligere oppover
  lin('k-g-thermal', [[0, 'k-s-th-top'], [0.55, 'k-s-th-mid'], [1, 'k-s-th-low']]);
  const sun = svgEl('radialGradient', { id: 'k-g-sun', cx: 0.5, cy: 0.5, r: 0.5 });
  for (const [off, cls] of [[0, 'k-s-sun-in'], [0.55, 'k-s-sun-mid'], [1, 'k-s-sun-out']]) sun.append(svgEl('stop', { offset: off, class: cls }));
  d.append(sun);
  const soft = svgEl('filter', { id: 'k-f-soft', x: '-20%', y: '-20%', width: '140%', height: '160%' });
  soft.append(svgEl('feDropShadow', { dx: 0, dy: 4, stdDeviation: 4, 'flood-opacity': 0.22 }));
  d.append(soft);
  const glow = svgEl('filter', { id: 'k-f-glow', x: '-60%', y: '-60%', width: '220%', height: '220%' });
  glow.append(svgEl('feGaussianBlur', { stdDeviation: 6 }));
  d.append(glow);
  const blur = svgEl('filter', { id: 'k-f-blur', x: '-20%', y: '-10%', width: '140%', height: '120%' });
  blur.append(svgEl('feGaussianBlur', { stdDeviation: 5 }));
  d.append(blur);
  return d;
}

// Partikler per strømlinje og i alt, så telefonen ikke får for mye å gjøre
const DOTS_PER_LINE = 4, DOTS_MAX = 32;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Små prikker som glir langs hver strømlinje (path med klassen k-stream), i laget linja står i. k-up: varm luft som stiger, k-down: kald luft som synker eller renner ned. */
function particles(svg, figId) {
  if (calm()) return;
  let n = 0;
  svg.querySelectorAll('path.k-stream').forEach((p, i) => {
    if (n >= DOTS_MAX) return;
    const id = `kp-${figId}-${i}`.replace(/[^a-z0-9-]/gi, '');
    p.setAttribute('id', id);
    let len = 600;
    try { len = p.getTotalLength() || len; } catch { /* ikke målt før den vises */ }
    const dur = Math.max(3, Math.min(9, len / 110));
    for (let k = 0; k < DOTS_PER_LINE && n < DOTS_MAX; k++, n++) {
      const c = svgEl('circle', { r: 3, class: p.classList.contains('k-up') ? 'k-particle k-particle-up' : p.classList.contains('k-down') ? 'k-particle k-particle-down' : 'k-particle', 'data-particle': '' });
      const m = svgEl('animateMotion', { dur: `${dur.toFixed(2)}s`, repeatCount: 'indefinite', begin: `${(-k * dur / DOTS_PER_LINE).toFixed(2)}s`, rotate: 'auto' });
      m.append(svgEl('mpath', { href: `#${id}` }));
      c.append(m);
      p.after(c);
    }
  });
}

const btn = (text, cls, label) => {
  const b = document.createElement('button');
  b.type = 'button';
  if (cls) b.className = cls;
  b.textContent = text;
  if (label) b.setAttribute('aria-label', label);
  return b;
};

/**
 * Tegningen med lag og kontroller i box. Gir { step(n), count, at() } så storskjermen kan bla med tastene.
 * fig: { title, alt, viewBox, base[], scenes[{ id, label, base[] }], layers[{ id, label, text, scene?, hide?, els[] }] }
 * Har tegningen scenarioer, velges det første, og et bytte tegner den på nytt med lagene til det nye.
 */
export function renderFig(box, fig) {
  let inner = null;
  const show = (scene) => { inner = drawFig(box, fig, scene, show); };
  show(fig.scenes?.[0]?.id || null);
  return { step: (d) => inner.step(d), get count() { return inner.count; }, at: () => inner.at() };
}

function drawFig(box, fig, sceneId, onScene) {
  const scene = (fig.scenes || []).find((sc) => sc.id === sceneId) || null;
  const view = { ...fig, title: scene ? `${fig.title}: ${scene.label.toLowerCase()}` : fig.title, file: scene ? `${fig.id}-${scene.id}` : fig.id };
  box.replaceChildren();
  box.classList.add('fig');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', fig.viewBox);
  svg.setAttribute('role', 'img');
  svg.setAttribute('class', 'fig-svg');
  const title = document.createElementNS(NS, 'title');
  title.textContent = `${fig.title}. ${fig.alt}`;
  svg.append(title);
  svg.append(defs());
  const [, , vw, vh] = String(fig.viewBox).split(/\s+/).map(Number);
  svg.append(svgEl('rect', { x: 0, y: 0, width: vw, height: vh, class: 'k-sky' }));
  const base = document.createElementNS(NS, 'g');
  base.setAttribute('class', 'fig-base');
  for (const e of [...(fig.base || []), ...(scene?.base || [])]) { const n = build(e); if (n) base.append(n); }
  svg.append(base);
  const layers = (fig.layers || []).filter((l) => !l.scene || l.scene === sceneId).map((l) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'fig-layer');
    g.dataset.layer = l.id;
    for (const e of l.els || []) { const n = build(e); if (n) g.append(n); }
    svg.append(g);
    return { ...l, g };
  });

  const head = document.createElement('div');
  head.className = 'fig-head';
  const h = document.createElement('p');
  h.className = 'fig-title';
  h.textContent = fig.title;
  head.append(h);
  if ((fig.scenes || []).length > 1) {
    const sw = document.createElement('div');
    sw.className = 'fig-scenes';
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', 'Scenario');
    for (const sc of fig.scenes) {
      const b = btn(sc.label, 'fig-scene');
      b.setAttribute('aria-pressed', String(sc.id === sceneId));
      b.addEventListener('click', () => { if (sc.id !== sceneId) onScene(sc.id); });
      sw.append(b);
    }
    head.append(sw);
  }

  const chips = document.createElement('div');
  chips.className = 'fig-chips';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Lag i tegningen');

  const caption = document.createElement('div');
  caption.className = 'fig-caption';
  caption.setAttribute('aria-live', 'polite');
  const capNo = document.createElement('span');
  capNo.className = 'fig-no';
  const capLabel = document.createElement('strong');
  const capText = document.createElement('p');
  caption.append(capNo, capLabel, capText);

  const nav = document.createElement('div');
  nav.className = 'fig-nav';
  const prev = btn('‹ Forrige lag', 'hn-btn', 'Forrige lag');
  const next = btn('Neste lag ›', 'hn-btn primary', 'Neste lag');
  const all = btn('Vis alt', 'hn-btn', 'Vis alle lagene');
  nav.append(prev, next, all);

  // on: hvilke lag som vises. cur: laget teksten gjelder.
  let on = new Set(), cur = -1;
  // Lag som et annet synlig lag erstatter (hide), vises ikke selv om de er slått på
  const hiddenBy = (set) => new Set(layers.filter((_, i) => set.has(i)).flatMap((l) => l.hide || []));
  const paint = () => {
    const hid = hiddenBy(on);
    layers.forEach((l, i) => {
      l.g.classList.toggle('is-on', on.has(i) && !hid.has(l.id));
      l.g.classList.toggle('is-cur', i === cur);
      l.chip.setAttribute('aria-pressed', String(on.has(i)));
      l.chip.classList.toggle('is-cur', i === cur);
    });
    if (cur < 0) {
      capNo.textContent = '';
      capLabel.textContent = 'Trykk «Neste lag» for å bygge tegningen, eller velg et lag.';
      capText.textContent = '';
    } else {
      capNo.textContent = `${cur + 1}/${layers.length}`;
      capLabel.textContent = layers[cur].label;
      capText.textContent = layers[cur].text;
    }
    prev.disabled = cur <= 0;
    next.disabled = cur >= layers.length - 1;
  };
  const step = (n) => {
    cur = Math.max(-1, Math.min(layers.length - 1, n));
    on = new Set(layers.map((_, i) => i).filter((i) => i <= cur));
    paint();
  };
  layers.forEach((l, i) => {
    l.chip = btn(`${i + 1}. ${l.label}`, 'fig-chip');
    l.chip.addEventListener('click', () => {
      if (on.has(i) && cur === i) { on.delete(i); cur = Math.max(...[...on], -1); } else { on.add(i); cur = i; }
      paint();
    });
    chips.append(l.chip);
  });
  prev.addEventListener('click', () => step(cur - 1));
  next.addEventListener('click', () => step(cur + 1));
  all.addEventListener('click', () => { on = new Set(layers.map((_, i) => i)); cur = layers.length - 1; paint(); });

  particles(svg, view.file || 'fig');
  const wrap = document.createElement('div');
  wrap.className = 'fig-wrap';
  wrap.append(svg);
  const share = sharePanel({ svg, fig: view, layers, state: () => ({ on, cur }), hiddenBy });
  box.append(head, wrap, caption, layers.length ? nav : '', layers.length ? chips : '', share);
  step(layers.length ? 0 : -1);
  return { step: (d) => step(cur + d), count: layers.length, at: () => cur };
}

// Bredden på bildene: skarpt på storskjerm og i presentasjoner, men ikke større enn at GIF-en kan sendes i en chat.
const PNG_W = 1600, GIF_W = 900;

/**
 * Valgene under tegningen: Bilde av det som vises, og GIF av alle lagene. Når bildet er laget, kommer Kopier, Del og
 * Last ned. De er egne trykk fordi nettleserne krever et trykk for utklippstavlen og deling.
 */
function sharePanel({ svg, fig, layers, state, hiddenBy }) {
  const box = document.createElement('div');
  box.className = 'fig-share';
  const make = document.createElement('div');
  make.className = 'fig-share-make';
  const acts = document.createElement('div');
  acts.className = 'fig-share-acts';
  const status = document.createElement('p');
  status.className = 'fig-share-status quiet';
  status.setAttribute('aria-live', 'polite');
  let busy = false;
  const go = (f) => async (ev) => {
    if (busy) return;
    busy = true;
    try { await f(ev.currentTarget); } catch (e) {
      if (e?.name !== 'AbortError') status.textContent = `Det gikk ikke: ${e?.message || 'ukjent feil'}.`;
    } finally { busy = false; }
  };
  const b = (text, f, cls = 'hn-btn') => { const x = btn(text, cls); x.addEventListener('click', go(f)); return x; };

  const shownAt = (on, cur) => { const hid = hiddenBy(on); return (i) => (hid.has(layers[i].id) ? 'off' : i === cur ? 'cur' : on.has(i) ? 'on' : 'off'); };
  const frame = async (snap, width, scale, on, cur, minText = 0) => {
    const cv = await snap.figCanvas(svg, { width, shown: shownAt(on, cur) });
    const l = layers[cur];
    return snap.framed(cv, {
      title: fig.title,
      label: l ? `${cur + 1}/${layers.length} ${l.label}` : '',
      text: l ? l.text : fig.alt,
      foot: 'Tegning fra Kunnskap. Erstatter ikke kurs og instruktør.',
      scale, minText,
    });
  };
  const offer = async (snap, blob, name) => {
    const out = [];
    if (blob.type === 'image/png' && snap.canCopy()) {
      out.push(b('Kopier', async (x) => { await snap.copyImage(blob); x.textContent = 'Kopiert ✓'; status.textContent = 'Bildet er kopiert. Lim det inn der du vil.'; }));
    }
    if (snap.canShareFile(blob, name)) out.push(b('Del …', () => snap.shareFile(blob, name, fig.title)));
    out.push(b(blob.type === 'image/gif' ? 'Last ned GIF' : 'Last ned bilde', () => snap.download(blob, name)));
    acts.replaceChildren(...out);
  };

  make.append(
    b('Bilde av dette', async () => {
      acts.replaceChildren();
      status.textContent = 'Lager bilde …';
      const snap = await import('./snap.js');
      const { on, cur } = state();
      const { canvas } = await frame(snap, PNG_W, PNG_W / 800, on, cur);
      const blob = await snap.pngBlob(canvas);
      status.textContent = 'Bildet er klart, med tittel og forklaring.';
      await offer(snap, blob, snap.fileName(fig.file, 'png', cur >= 0 ? cur + 1 : null));
    }),
  );
  if (layers.length > 1) {
    make.append(b('GIF av alle lagene', async () => {
      acts.replaceChildren();
      const snap = await import('./snap.js');
      const scale = GIF_W / 800;
      // Første runde måler teksten, så alle bildene får like mye plass til den og tegningen står stille.
      let minText = 0;
      for (let i = 0; i < layers.length; i++) {
        status.textContent = `Lager GIF: lag ${i + 1} av ${layers.length} …`;
        const on = new Set(layers.map((_, j) => j).filter((j) => j <= i));
        minText = Math.max(minText, (await frame(snap, GIF_W, scale, on, i)).textH);
      }
      const frames = [];
      for (let i = 0; i < layers.length; i++) {
        const on = new Set(layers.map((_, j) => j).filter((j) => j <= i));
        frames.push((await frame(snap, GIF_W, scale, on, i, minText)).canvas);
      }
      status.textContent = 'Setter sammen GIF-en …';
      await new Promise((r) => setTimeout(r, 0));
      const blob = snap.gifBlob(frames);
      const kb = Math.round(blob.size / 1024);
      status.textContent = `GIF-en er klar (${kb > 1024 ? `${(kb / 1024).toFixed(1).replace('.', ',')} MB` : `${kb} kB`}), ett lag om gangen.`;
      await offer(snap, blob, snap.fileName(fig.file, 'gif'));
    }));
  }
  box.append(make, acts, status);
  return box;
}
