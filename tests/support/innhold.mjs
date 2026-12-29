// Oppdiktet prøveinnhold til testene og den lokale siden. Det ekte kursinnholdet står bare i databasen (beslutning 0001).

/** Et oppdiktet spor: opp i termikk ved start, så glid nordøstover. Ingen ekte piloter eller turer. */
function prove(n, len) {
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const f = i / 60;
    pts.push([60 + f * len + Math.sin(i) * 0.002, 10 + f * len * 2 + Math.cos(i) * 0.004, Math.round(500 + 900 * Math.sin(Math.PI * f)), 36000 + n * 300 + i * 120]);
  }
  return { label: `Pilot ${n}`, me: n === 1, pts };
}
export const ITEMS = [
  { kind: 'subject', id: 'prove-fag', sort: 1, published: true, body: { title: 'Prøvefag', about: 'Et fag til testene.', topics: [{ id: 'prove-tema', label: 'Prøvetema', about: 'Et tema på tvers.' }, { id: 'tomt-tema', label: 'Tomt tema', skip: ['prove-niva'] }] } },
  { kind: 'subject', id: 'neste-fag', sort: 2, published: true, body: { title: 'Neste fag', about: 'Et planlagt fag.', icon: 'vinge', soon: true } },
  { kind: 'level', id: 'prove-niva', parent: 'prove-fag', sort: 1, published: true, body: { title: 'Første nivå', about: 'Det første.' } },
  { kind: 'level', id: 'prove-niva-2', parent: 'prove-fag', sort: 2, published: true, body: { title: 'Andre nivå', about: 'Det andre.' } },
  {
    kind: 'fig', id: 'prove-tegning', published: true, body: {
      title: 'Prøvetegning', alt: 'En boks og en sirkel.', viewBox: '0 0 200 100',
      base: [['rect', { x: 0, y: 80, width: 200, height: 20, class: 'k-ground' }]],
      scenes: [{ id: 'flat', label: 'Flatt' }, { id: 'bakke', label: 'Bakke', base: [['path', { d: 'M0 80 L200 40 L200 100 L0 100 Z', class: 'k-ground' }]] }],
      layers: [
        { id: 'boks', label: 'Boksen', text: 'Først kommer boksen.', els: [['rect', { x: 10, y: 10, width: 40, height: 40, class: 'k-heat' }]] },
        { id: 'sirkel', label: 'Sirkelen', text: 'Så kommer sirkelen.', els: [['circle', { cx: 120, cy: 40, r: 20, class: 'k-cloud' }], ['text', { x: 120, y: 75, 'text-anchor': 'middle' }, 'Sirkel']] },
        { id: 'trekant', scene: 'bakke', label: 'Trekanten', text: 'Bare i bakken.', hide: ['boks'], els: [['polygon', { points: '10,10 50,10 30,40', class: 'k-warm' }]] },
      ],
    },
  },
  {
    kind: 'lesson', id: 'prove-a', parent: 'prove-niva', sort: 1, published: true, body: { topic: 'prove-tema', review: true,
      title: 'Leksjon A', ref: 'Prøvekrav 1', text: ['Første avsnitt om bobler.'], points: ['Et poeng'], fig: 'prove-tegning',
      try: [{ label: 'Se Været', href: '../vaeret/' }], quiz: [{ q: 'Hva kommer først?', a: 'Boksen.' }],
    },
  },
  { kind: 'lesson', id: 'prove-b', parent: 'prove-niva-2', sort: 1, published: true, body: { title: 'Leksjon B', text: ['Om skyer.'], topic: 'prove-tema' } },
  { kind: 'lesson', id: 'prove-utkast', parent: 'prove-niva-2', sort: 2, published: false, body: { title: 'Utkast', text: ['Ikke ferdig.'], topic: 'prove-tema' } },
  { kind: 'exercise', id: 'prove-dag', parent: 'prove-fag', published: true, body: { title: 'Prøvedag', about: 'Øv på en dag.', before: ['Hva tror du?'], after: ['Stemte det?'] } },
  { kind: 'day', id: 'prove-eksempeldag', parent: 'prove-dag', sort: 1, published: true, body: {
    title: 'Prøvetur langs dalen', date: '2025-06-15', place: 'Prøvestart', lat: 60, lon: 10, elev: 500, station: 'prove-stasjon',
    about: 'En oppdiktet dag.', summary: ['Oppdiktet sammendrag.'], story: ['Pilotene fløy langs dalen.'],
    tracks: [prove(1, 0.2), prove(2, 0.1)],
  } },
  { kind: 'day', id: 'prove-gammel-dag', parent: 'prove-dag', sort: 2, published: true, body: {
    title: 'Gammel prøvedag', date: '2019-06-15', place: 'Prøvestart', lat: 60, lon: 10, elev: 500, station: null,
    about: 'En oppdiktet dag uten varsel.', summary: [], story: ['Bare sporene.'], tracks: [prove(1, 0.2)],
  } },
  { kind: 'page', id: 'prove-kilder', published: true, body: { title: 'Kilder', text: ['Prøvekilder.'], links: [{ label: 'Eksempel', url: 'https://example.invalid/kilde' }] } },
];
