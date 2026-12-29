// Ikonene på forsiden og fagsidene i Kunnskap: strek-ikoner i samme stil som menyen (24×24, strek 2). Et fag velger
// ikon med navnet i icon (src/schema.js). Bygges med createElementNS, så ingen HTML fra tekst.
const NS = 'http://www.w3.org/2000/svg';

export const ICONS = {
  bok: ['M3 5.5C6 4.5 9 4.7 12 6.5c3-1.8 6-2 9-1v13c-3-1-6-.8-9 1-3-1.8-6-2-9-1z', 'M12 6.5v13'],
  vaeret: ['M4 9h10a3 3 0 1 0-3-3', 'M4 13h14a3 3 0 1 1-3 3', 'M4 17h7'],
  vinge: ['M2.5 9C6.5 4 17.5 4 21.5 9 17.5 7 6.5 7 2.5 9z', 'M4.5 9.4 11 17M19.5 9.4 13 17', 'M12 18.2v.01'],
  regler: ['M6 3h9l3 3v15H6z', 'M15 3v3h3', 'M9 11h6M9 15h6'],
  sikkerhet: ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z', 'M9 12l2 2 4-4'],
  utstyr: ['M8 4h8l1 5-2 11H9L7 9z', 'M7 9h10'],
  navigasjon: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M15.5 8.5 13 13l-4.5 2.5L11 11z'],
  forstehjelp: ['M5 7h14v12H5z', 'M9 7V5h6v2', 'M12 10v6M9 13h6'],
  tegning: ['M3 19h18', 'M5 19c2-6 4-9 7-9s5 3 7 9', 'M12 10V4', 'M9.5 6.5 12 4l2.5 2.5'],
  storskjerm: ['M3 5h18v11H3z', 'M8 20h8M12 16v4'],
  sporsmal: ['M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6', 'M12 17v.01', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
  ekte: ['M4 18l4-6 4 3 4-7 4 5', 'M4 4v16h16'],
  pil: ['M5 12h14', 'M13 6l6 6-6 6'],
};

/** Et ikon som SVG. Ukjent navn gir boka. */
export function ikon(name, cls = 'kn-ico') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name] || ICONS.bok) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/** Nivåmerket: én, to eller tre stolper fylt etter hvilket nivå det er (0, 1, 2 …). */
export function nivaMerke(i, of) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 18 18');
  svg.setAttribute('class', 'kn-bars');
  svg.setAttribute('aria-hidden', 'true');
  const n = Math.max(3, of);
  for (let k = 0; k < 3; k++) {
    const r = document.createElementNS(NS, 'rect');
    const h = 6 + k * 5;
    r.setAttribute('x', String(1 + k * 6)); r.setAttribute('y', String(17 - h)); r.setAttribute('width', '4'); r.setAttribute('height', String(h)); r.setAttribute('rx', '1');
    r.setAttribute('class', k <= Math.round((i * 2) / Math.max(1, n - 1)) ? 'on' : 'off');
    svg.append(r);
  }
  return svg;
}
