# Innholdet

Typene og feltene står i `src/schema.js`. Eksempel med oppdiktet innhold: `tests/support/innhold.mjs`.

- **subject** (fag): tittel, om, ikon og `soon`. Ikonet er et navn fra `public/ikoner.js` (`vaeret`, `vinge`, `regler`,
  `sikkerhet`, `utstyr`, `navigasjon`, `forstehjelp`, ellers boka). Med `soon: true` står faget som «Kommer» på forsiden,
  uten lenke og uten punkt i menyen, så nye fag kan varsles før innholdet er klart. Forsiden lager ett kort per fag av
  seg selv: nivåene, antall leksjoner og tegninger, «Start første leksjon» og øvelsene. `topics` er temaene som går på
  tvers av nivåene (`{ id, label, about, skip }`), i rekkefølge. `skip` er nivåene (id) der temaet ikke passer: de vises
  ikke. Faget kan da vises «Etter tema», med leksjonene i hvert tema
  per nivå, og tomme nivåer som «Ingen leksjon på dette nivået».
- **level** (nivå i et fag): tittel og om. Rekkefølgen er `sort`.
- **lesson** (leksjon i et nivå): tittel, krav i pensum (`ref`), avsnitt, punkter, tegning (`fig`), «Prøv selv»-lenker
  (relative, f.eks. `../vaeret/termikk`), spørsmål med svar og tema (`topic`, en id fra faget). Leksjoner med tema får
  en rad med nivåene, så man kan gå til samme tema på et annet nivå. `review: true` merker leksjoner en instruktør bør
  lese gjennom: bare eieren ser merket («Til instruktøren»).
- **fig** (tegning): tittel, beskrivelse (`alt`), `viewBox`, grunnlaget (`base`), scenarioene (`scenes`) og lagene.
  Hvert lag har navn, tekst og elementer. Et scenario (f.eks. flatmark og fjell) har eget grunnlag, og lag med `scene`
  vises bare der. `hide` på et lag skjuler andre lag mens det vises (f.eks. «Med vind» i stedet for søylen uten vind). Et element er `[tag, { attributter }, ...barn]`. Fargene og bevegelsen kommer fra klassene `k-*` i
  `public/style.css`, så de følger lys og mørk visning. En `path` med `k-stream` får prikker som glir langs den:
  `k-flow` for vind, `k-up` for varm luft som stiger og `k-down` for kald luft som synker eller renner ned. Bevegelse
  stopper når nettleseren ber om ro.
- **exercise** (øvelse på en ekte dag): tittel, om, spørsmål før og etter.
- **day** (eksempeldag, forelder er øvelsen): tittel, dato, startsted med posisjon og høyde, stasjonen i Været (`null` for eldre dager uten lagret varsel og målinger: da vises bare sporene),
  om, sammendrag, fasit (story), egne spørsmål før og etter, og sporene. Et spor er en merkelapp («Pilot 2», aldri et
  navn), om det er eierens, og punktene `[bredde, lengde, høyde, sekund]`, der sekund er UTC fra midnatt. Høyst 12
  spor og 6 000 punkter. Siden viser dem på kart og som høyde over tid med varslet termikktopp og skybase
  (`public/dag.js`), med glidebryter og avspilling ([beslutning 0002](decisions/0002-eksempeldager-med-spor.md)).
- **page** (fri side): tittel, avsnitt og lenker (bare https).

Innhold › Importer fra fil tar samme form som eksporten (`{ items: { lesson: [...], ... } }`) eller en liste
`{ items: [{ kind, id, parent, sort, published, body }] }`. Uendret innhold gir ingen ny versjon.

Det som ikke er publisert, ser bare eieren. En leksjon er synlig for andre bare når den selv, nivået og faget er
publisert. Samme regel (`lessonVisible` i `src/api.js`) gjelder treet, leksjonen og søket, så et søketreff alltid kan
åpnes.
