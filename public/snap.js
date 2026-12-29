// Tegningene som bilde (PNG) og GIF, til å kopiere, laste ned eller dele. Alt lages i nettleseren fra tegningen som
// vises: ingenting sendes til serveren. Bildet har tittelen over og laget med forklaringen under, så det kan stå alene
// i en presentasjon eller en chat.
//
// Tilpasset fra public/snap.js i Været (bilde og GIF av kartet og termikken). Siden har Trusted Types og streng CSP:
// SVG-en gjøres om til et bilde med utseendet som attributter (ikke style), og ingenting settes som HTML.

import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc/gifenc.js';

const SVGNS = 'http://www.w3.org/2000/svg';

// Egenskapene som avgjør hvordan tegningen ser ut. De leses fra stilarket og settes som attributter på kopien,
// fordi stilarket ikke følger med når SVG-en blir et bilde.
const SVG_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linejoin',
  'stroke-linecap', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'paint-order',
  'stop-color', 'stop-opacity', 'filter'];

// Synlighet per lag i bildet: laget forklaringen gjelder, lagene under det, og de som ikke er med.
const SHOWN = { cur: '1', on: '0.8', off: '0' };

const loadImg = (url) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error('bildet kunne ikke lages'));
  img.src = url;
});

// Skriftene som data i SVG-en, så teksten i bildet får samme skrift som siden. Fellespakken fra Konto har dem.
let fontCss = null;
export function fontFaces() {
  fontCss ??= (async () => {
    try {
      const href = new URL('konto/shell/v1/fonts/fonts.css', document.baseURI);
      const res = await fetch(href);
      if (!res.ok) return '';
      const css = await res.text();
      const out = [];
      for (const m of css.matchAll(/@font-face\{([^}]*)url\(\.\/([^)?]+)[^)]*\)([^}]*)\}/g)) {
        const buf = await (await fetch(new URL(m[2], href))).arrayBuffer();
        let bin = '';
        const b = new Uint8Array(buf);
        for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
        out.push(`@font-face{${m[1]}url(data:font/woff2;base64,${btoa(bin)})${m[3]}}`);
      }
      return out.join('');
    } catch { return ''; }
  })();
  return fontCss;
}

/**
 * Kopi av tegningen med utseendet som attributter. shown(i) gir 'cur', 'on' eller 'off' for lag i, så et bilde kan
 * vise et annet steg enn skjermen uten å vente på overgangene i stilarket.
 */
export function inlineSvg(svg, { width, shown = null } = {}) {
  const copy = svg.cloneNode(true);
  const src = [svg, ...svg.querySelectorAll('*')], dst = [copy, ...copy.querySelectorAll('*')];
  src.forEach((n, i) => {
    const cs = getComputedStyle(n), d = dst[i];
    // Det som beveger seg, tegnes uten sin øyeblikkelige synlighet, så bildet ikke fanger det midt i bevegelsen
    const moving = cs.animationName && cs.animationName !== 'none';
    for (const p of SVG_PROPS) {
      if (moving && (p === 'opacity' || p === 'fill-opacity')) continue;
      const v = cs.getPropertyValue(p);
      if (v && v !== 'normal' && !(p === 'stroke-dasharray' && v === 'none')) d.setAttribute(p, v);
    }
    d.removeAttribute('class');
  });
  // Bildet er stillestående: partiklene og bevegelsen er ikke med, og alt står der det ender
  for (const t of copy.querySelectorAll('title, [data-particle], animateMotion')) t.remove();
  if (shown) {
    [...copy.querySelectorAll('[data-layer]')].forEach((g, i) => g.setAttribute('opacity', SHOWN[shown(i)] ?? '0'));
  }
  const vb = svg.getAttribute('viewBox').split(/[ ,]+/).map(Number);
  copy.setAttribute('xmlns', SVGNS);
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(Math.round((width * vb[3]) / vb[2])));
  copy.removeAttribute('style');
  copy.removeAttribute('role');
  return copy;
}

/** Tegningen som lerret, width punkter bred, med bakgrunnen fra siden. */
export async function figCanvas(svg, { width, shown = null } = {}) {
  const copy = inlineSvg(svg, { width, shown });
  const fonts = await fontFaces();
  if (fonts) {
    const st = document.createElementNS(SVGNS, 'style');
    st.textContent = fonts;
    copy.prepend(st);
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const img = await loadImg(url);
    await img.decode?.().catch(() => {});
    const cv = document.createElement('canvas');
    cv.width = Number(copy.getAttribute('width'));
    cv.height = Number(copy.getAttribute('height'));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}

function palette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (k, d) => cs.getPropertyValue(k).trim() || d;
  const dark = document.documentElement.dataset.theme === 'dark';
  return { bg: v('--surface', dark ? '#14222C' : '#FFFFFF'), ink: v('--ink', dark ? '#EAF0F3' : '#10232F'), soft: v('--soft', '#8A99A3') };
}
const fontOf = (w, px, fam = 'body') => `${w} ${px}px ${getComputedStyle(document.documentElement).getPropertyValue(`--${fam}`).trim() || 'system-ui, sans-serif'}`;

/** Bryter teksten i linjer som får plass i bredden w. */
export function wrapText(g, text, w) {
  const out = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > w) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/**
 * Bildet som deles: tittel over, tegningen, og under den laget (nummer og navn) med forklaringen, og hvor tegningen
 * kommer fra. minText gir plass til like mange linjer i alle bildene i en GIF, så tegningen står stille.
 */
export function framed(content, { title = '', label = '', text = '', foot = '', scale = 1, minText = 0 } = {}) {
  const p = palette();
  const W = content.width, pad = 18 * scale, inner = W - 2 * pad;
  const probe = document.createElement('canvas').getContext('2d');
  const block = (t, font, color, lh) => {
    probe.font = font;
    return wrapText(probe, t, inner).map((s) => ({ t: s, font, color, h: lh }));
  };
  const head = block(title, fontOf(700, 22 * scale, 'display'), p.ink, 22 * scale * 1.3);
  const lab = label ? block(label, fontOf(700, 17 * scale, 'display'), p.ink, 17 * scale * 1.35) : [];
  const body = block(text, fontOf(500, 15 * scale), p.ink, 15 * scale * 1.45);
  const textH = Math.max(minText, lab.reduce((a, l) => a + l.h, 0) + body.reduce((a, l) => a + l.h, 0));
  const headH = pad + head.reduce((a, l) => a + l.h, 0) + pad * 0.6;
  const footH = pad + textH + pad * 0.8 + 14 * scale + pad * 0.7;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Math.round(headH + content.height + footH);
  const g = cv.getContext('2d');
  g.fillStyle = p.bg; g.fillRect(0, 0, cv.width, cv.height);
  g.textBaseline = 'middle';
  let y = pad;
  for (const l of head) { g.font = l.font; g.fillStyle = l.color; g.fillText(l.t, pad, y + l.h / 2); y += l.h; }
  g.drawImage(content, 0, headH);
  y = headH + content.height + pad;
  for (const l of [...lab, ...body]) { g.font = l.font; g.fillStyle = l.color; g.fillText(l.t, pad, y + l.h / 2); y += l.h; }
  y = headH + content.height + pad + textH + pad * 0.8;
  g.font = fontOf(500, 12 * scale); g.fillStyle = p.soft;
  g.fillText(foot, pad, y + 7 * scale);
  g.font = fontOf(700, 12 * scale, 'display'); g.textAlign = 'right';
  g.fillText(`${location.host}/kunnskap`, W - pad, y + 7 * scale);
  return { canvas: cv, textH: lab.reduce((a, l) => a + l.h, 0) + body.reduce((a, l) => a + l.h, 0) };
}

export const pngBlob = (cv) => new Promise((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error('bildet kunne ikke lages'))), 'image/png'));

/** GIF fra lerretene, like store, med delay ms per bilde og lengre på det siste. */
export function gifBlob(frames, { delay = 2600, last = 5000 } = {}) {
  const gif = GIFEncoder();
  const { width: w, height: h } = frames[0];
  frames.forEach((cv, i) => {
    const data = cv.getContext('2d').getImageData(0, 0, w, h).data;
    const pal = quantize(data, 256);
    gif.writeFrame(applyPalette(data, pal), w, h, { palette: pal, delay: i === frames.length - 1 ? last : delay, repeat: 0 });
  });
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/** Filnavn som «kunnskap-termikk-3.png»: tegningen og laget. */
export const fileName = (id, ext, step = null) => `kunnskap-${id}${step == null ? '' : `-${step}`}.${ext}`;

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30e3);
}

export const canCopy = () => typeof ClipboardItem === 'function' && !!navigator.clipboard?.write;
export async function copyImage(blob) {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}
export function canShareFile(blob, name) {
  try { return !!navigator.canShare?.({ files: [new File([blob], name, { type: blob.type })] }); } catch { return false; }
}
export async function shareFile(blob, name, title) {
  await navigator.share({ files: [new File([blob], name, { type: blob.type })], title });
}
