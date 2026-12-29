// Storskjerm: leksjonen som lysbilder som alltid fyller skjermen, uten å rulle. Teksten, tegningen og hvert spørsmål
// får hvert sitt bilde. Piltastene (og knappene nederst) blar: først lagene i tegningen, så neste bilde, så neste
// leksjon. Mellomrom eller Enter viser svaret på et spørsmål. Teksten krymper til den får plass (fit).

/** Krymper skriften i el til innholdet får plass i høyden, ned til min av startstørrelsen. */
function fit(el, min = 0.55) {
  el.style.removeProperty('--fit');
  let k = 1;
  while (el.scrollHeight > el.clientHeight + 1 && k > min) { k -= 0.04; el.style.setProperty('--fit', String(k)); }
}

/** Deler avsnittene i bilder med høyst så mange tegn, så teksten blir stor nok til å leses fra bakerste rad. */
function chunks(paras, max = 900) {
  const out = [];
  let cur = [], n = 0;
  for (const p of paras) {
    if (cur.length && n + p.length > max) { out.push(cur); cur = []; n = 0; }
    cur.push(p); n += p.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

export function deck(root, l, { el, renderFig, next, prev, close }) {
  const slides = [];
  const textParts = chunks(l.text);
  textParts.forEach((ps, i) => slides.push({ kind: 'text', ps, points: i === textParts.length - 1 ? l.points : [], no: textParts.length > 1 ? i + 1 : 0 }));
  if (l.fig) slides.push({ kind: 'fig' });
  l.quiz.forEach((q, i) => slides.push({ kind: 'quiz', q, i }));

  let at = 0, figCtl = null, shown = false;
  const stage = el('div', 'kn-deck-stage');
  const bar = el('div', 'kn-bar');
  const count = el('span', 'kn-bar-no');
  const bPrev = el('button', 'hn-btn', '‹');
  const bNext = el('button', 'hn-btn primary', '›');
  const bClose = el('button', 'hn-btn', 'Lukk storskjerm');
  bPrev.setAttribute('aria-label', 'Tilbake');
  bNext.setAttribute('aria-label', 'Videre');
  for (const b of [bPrev, bNext, bClose]) b.type = 'button';
  const dots = el('span', 'kn-dots');
  bar.append(el('span', 'kn-bar-title', l.title), dots, count, bPrev, bNext, bClose);
  root.replaceChildren(el('div', 'kn-deck', null, stage, bar));

  const draw = () => {
    const s = slides[at];
    shown = false;
    figCtl = null;
    let box;
    if (s.kind === 'text') {
      box = el('section', 'kn-slide kn-slide-text', null,
        el('h1', 'kn-slide-title', s.no > 1 ? `${l.title} (forts.)` : l.title),
        el('div', 'kn-slide-body', null, ...s.ps.map((p) => el('p', null, p)),
          s.points.length ? el('ul', 'kn-points', null, ...s.points.map((p) => el('li', null, p))) : null));
    } else if (s.kind === 'fig') {
      const f = el('figure', 'kn-slide-fig');
      box = el('section', 'kn-slide kn-slide-figure', null, f);
      stage.replaceChildren(box);
      figCtl = renderFig(f, l.fig);
    } else {
      const ans = el('p', 'kn-answer', s.q.a);
      ans.hidden = true;
      const show = el('button', 'hn-btn', 'Vis svaret');
      show.type = 'button';
      show.addEventListener('click', () => reveal());
      box = el('section', 'kn-slide kn-slide-quiz', null,
        el('p', 'kn-slide-kicker', `Spørsmål ${s.i + 1} av ${l.quiz.length}`),
        el('div', 'kn-slide-body', null, el('p', 'kn-question', s.q.q), ans, show));
    }
    if (s.kind !== 'fig') stage.replaceChildren(box);
    dots.replaceChildren(...slides.map((_, i) => el('i', i === at ? 'on' : null)));
    count.textContent = `${at + 1}/${slides.length}`;
    bPrev.disabled = at === 0 && !prev;
    requestAnimationFrame(() => box.querySelectorAll('.kn-slide-body, .fig-caption').forEach((b) => fit(b)));
  };
  const reveal = () => {
    const a = stage.querySelector('.kn-answer');
    if (!a || !a.hidden) return false;
    a.hidden = false; shown = true;
    stage.querySelector('.kn-slide-quiz .hn-btn')?.remove();
    fit(stage.querySelector('.kn-slide-body'));
    return true;
  };
  const go = (fwd) => {
    if (figCtl) { const c = figCtl.at(); if (fwd ? c < figCtl.count - 1 : c > 0) { figCtl.step(fwd ? 1 : -1); requestAnimationFrame(() => stage.querySelectorAll('.fig-caption').forEach((b) => fit(b))); return; } }
    if (fwd && slides[at].kind === 'quiz' && !shown && reveal()) return;
    const n = at + (fwd ? 1 : -1);
    if (n < 0) { if (prev) prev(); return; }
    if (n >= slides.length) { if (next) next(); return; }
    at = n; draw();
  };
  bPrev.addEventListener('click', () => go(false));
  bNext.addEventListener('click', () => go(true));
  bClose.addEventListener('click', close);
  const onResize = () => stage.querySelectorAll('.kn-slide-body, .fig-caption').forEach((b) => fit(b));
  window.addEventListener('resize', onResize);
  draw();
  return {
    key(e) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { go(true); return true; }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(false); return true; }
      if ((e.key === ' ' || e.key === 'Enter') && slides[at].kind === 'quiz') { if (!reveal()) go(true); return true; }
      return false;
    },
    stop() { window.removeEventListener('resize', onResize); },
  };
}
