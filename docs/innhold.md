# Innholdet

Typene og feltene står i `src/schema.js`. Eksempel med oppdiktet innhold: `tests/support/innhold.mjs`.

- **subject** (fag): tittel, om, ikon.
- **level** (nivå i et fag): tittel og om. Rekkefølgen er `sort`.
- **lesson** (leksjon i et nivå): tittel, krav i pensum (`ref`), avsnitt, punkter, tegning (`fig`), «Prøv selv»-lenker
  (relative, f.eks. `../vaeret/termikk`) og spørsmål med svar.
- **fig** (tegning): tittel, beskrivelse (`alt`), `viewBox`, grunnlaget (`base`), scenarioene (`scenes`) og lagene.
  Hvert lag har navn, tekst og elementer. Et scenario (f.eks. flatmark og fjell) har eget grunnlag, og lag med `scene`
  vises bare der. `hide` på et lag skjuler andre lag mens det vises (f.eks. «Med vind» i stedet for søylen uten vind). Et element er `[tag, { attributter }, ...barn]`. Fargene og bevegelsen kommer fra klassene `k-*` i
  `public/style.css`, så de følger lys og mørk visning.
- **exercise** (øvelse på en ekte dag): tittel, om, spørsmål før og etter.
- **page** (fri side): tittel, avsnitt og lenker (bare https).

Innhold › Importer fra fil tar samme form som eksporten (`{ items: { lesson: [...], ... } }`) eller en liste
`{ items: [{ kind, id, parent, sort, published, body }] }`. Uendret innhold gir ingen ny versjon.
