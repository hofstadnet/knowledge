# Kunnskap

Kurs og guider for piloter på den samlede siden (`/kunnskap/` på app.hofstad.net), bak innlogging. Første fag er
meteorologi i tre nivåer (Enkel, Middels, Avansert) bygd på kravene i utdanningsprogrammet for paragliding, med tema
på tvers av nivåene (samme tema i mer dybde for hvert nivå),
klikkbare tegninger lag for lag, spørsmål med svar som vises først når man trykker, storskjerm for teoritimer og øvelser
på ekte dager med varsel og målinger fra Været.

Repoet har bare motoren. Tekst, spørsmål, tegninger, øvelser og kilder står i databasen
([beslutning 0001](docs/decisions/0001-innholdet-i-databasen.md), [docs/innhold.md](docs/innhold.md)).

## Slik henger det sammen

- Worker `hofstadnet-knowledge` uten egen adresse. Den samlede siden (hofstadnet/app) viser den under `/kunnskap/` over
  service binding, og Access står foran `/kunnskap/api`.
- Innloggingen sjekkes av Workeren selv (`src/access.js`): JWT fra Access, og tilgangen fra Konto
  (`ACCOUNT.access(email, 'kunnskap')`). Eieren (`OWNER_EMAIL`) slipper alltid inn og er den eneste som kan skrive
  innhold. Alle andre trenger krysset for Kunnskap i Konto, så en elev kan få bare kurset. Svarer ikke Konto, får API-et 503 og siden viser
  «Får ikke sjekket innloggingen akkurat nå» med Prøv igjen, som de andre delene.
- D1 `hofstadnet-knowledge`: `items` (det som vises nå), `versions` (alle versjonene, skrives aldri over) og
  `removed` (slettemerket med siste versjon). Noe som er slettet, legges bare inn igjen når eieren ber om det
  ([docs/innhold.md](docs/innhold.md#versjoner-konflikter-og-sletting)). Sikkerhetskopi hver natt til R2 `knowledge-backup`, 35 dager (`src/backup.js`), gjenoppretting med
  `scripts/restore.mjs`.
- Øvelsene henter varsel og målinger fra Været i nettleseren (`../vaeret/api/v1/…`) med personens egen innlogging.
  Kunnskap kopierer ingen værdata. Eksempeldagene er dager eieren har valgt ut, med sporene fra dagen på kart og som
  høyde over tid (`public/dag.js`, [beslutning 0002](docs/decisions/0002-eksempeldager-med-spor.md)). Andre piloter
  vises bare som «Pilot 2» osv.
- Tegningene er SVG fra databasen, laget med `createElementNS` fra en liste med lovlige tagger og attributter
  (`src/schema.js`, `public/fig.js`). De kan kopieres eller lastes ned som bilde og GIF med tittel og forklaring
  (`public/snap.js`). Finishen er felles og kommer fra motoren: fargeforløp i himmel og bakke, skygge og glød, lag som
  glir inn, skyer som vokser og partikler langs strømlinjene. Bevegelsen stopper med «redusert bevegelse».
- Storskjerm (knappen på leksjonen eller tasten S) viser leksjonen som lysbilder som fyller skjermen uten å rulle
  (`public/storskjerm.js`): teksten, tegningen og ett bilde per spørsmål. Piltastene blar i lagene, så til neste bilde
  og neste leksjon. På et spørsmål viser første trykk svaret. Lang tekst deles i flere bilder og krymper til den får
  plass. Esc lukker.
- Bunnlinja har Kilder og forbehold og Personvern (avsnittet Kunnskap på hofstad.net/personvern). Ved siden av menyen
  på bred skjerm er den like bred som innholdet, så lenkene står midt under siden.

## Kom i gang

| Kommando | Når |
|---|---|
| `npm ci` | Etter kloning og etter endringer i `package-lock.json` |
| `npm run test:unit` | Etter endringer i `src/` eller `scripts/` |
| `npm run test:e2e` | Etter endringer i `public/` eller `src/`. Første gang: `npx playwright install chromium` |
| `npm run dev` | Lokalt på http://localhost:4346/ (testbruker i `.dev.vars`: `DEV_USER`, `OWNER_EMAIL`) |
| `npm run load -- fil.json` | Legger innhold inn lokalt (bare localhost) |

Lokalt er databasen tom. Legg inn prøveinnhold eller en eksport fra Innhold med `npm run load`.

## Oppsett første gang

1. Kjør `powershell -ExecutionPolicy Bypass -File scripts\setup.ps1` i mappen til repoet. Den lager miljøet
   `production`, databasen, bøtta og publiseringstokenet, og spør om eieren.
2. Den samlede siden får delen `kunnskap` (hofstadnet/app, «Ny del»). Sett så aud-en fra Access-appen der i
   repovariabelen: `gh variable set ACCESS_AUD --repo hofstadnet/knowledge --body <aud>`.
3. Konto får siden `kunnskap` (hofstadnet/account), så krysset vises i Konto › Admin.
4. Legg inn innholdet under Innhold › Importer fra fil.

## Publisering

[ci.yml](.github/workflows/ci.yml) tester hver pull request og publiserer fra `main` i miljøet `production`. Etter
publiseringen sjekker `scripts/smoke.sh` Kunnskap på den samlede siden (`/kunnskap/`, skriptet, og at Access stopper
API-et). Feiler den, går Workeren tilbake til versjonen fra før, og jobben feiler.

## Sikkerhet

Se [SECURITY.md](SECURITY.md).
