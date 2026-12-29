# AGENTS.md

Instruksjoner for kodeagenter og andre som jobber i repoet. Beskrivelsen av prosjektet står i [README.md](README.md).

## Prosjektet

Kunnskap (Worker `hofstadnet-knowledge`, D1): kurs og guider for piloter under `/kunnskap/` på den samlede siden.
Repoet har motoren. Innholdet står bare i databasen.

## Kommandoer

| Kommando | Når |
|---|---|
| `npm ci` | Etter kloning og etter endringer i `package-lock.json` |
| `npm run test:unit` | Etter endringer i `src/` eller `scripts/` |
| `npm run test:e2e` | Etter endringer i `public/` eller `src/`. Første gang: `npx playwright install chromium` |
| `npm run dev` | Lokalt på http://localhost:4346/ (testbruker i `.dev.vars`: `DEV_USER`, `OWNER_EMAIL`) |

## Regler

- Følg de felles retningslinjene i https://github.com/hofstadnet/guidelines.
- Alle endringer går via pull request med grønne sjekker. Ikke push til `main`.
- Oppdater dokumentasjonen i samme pull request som endringen.
- **Innholdet står i databasen, ikke i repoet** ([beslutning 0001](docs/decisions/0001-innholdet-i-databasen.md)):
  ingen leksjonstekst, spørsmål, tegninger eller eksempeldager i kode, tester, dokumentasjon, commits eller pull
  requests. Tester og eksempler bruker oppdiktet innhold (`tests/support/innhold.mjs`).
- Nye felt i innholdet legges i `src/schema.js`. Tegningene får bare taggene og attributtene i listene der: ingen
  lenker, bilder, skript eller hendelser.
- Ingen hemmeligheter, tokens, e-postadresser eller private opplysninger i repoet. Repoet er offentlig.
- Øvelsene henter værdata fra Været med brukerens innlogging. Kunnskap lagrer ingen værdata og ingenting om
  brukerne. Tall fra Flylogg vises bare for eieren til eieren sier noe annet. Eksempeldagene har spor eieren har
  valgt ut: andre piloter bare som «Pilot 2» osv., aldri navn, og sporene står bare i databasen
  ([beslutning 0002](docs/decisions/0002-eksempeldager-med-spor.md)).
- Siden har streng CSP og Trusted Types (`public/_headers`): ingen innebygd kode, ingen style-attributter og ingen
  HTML fra tekst. Bygg elementer med `textContent` og `createElementNS`.
- Bevegelse i tegningene er CSS og stopper med `prefers-reduced-motion`.
- Logger har aldri adresser, IP, nettleserinfo, spørrestrenger eller innhold fra forespørselen.
- Endringer i Cloudflare gjøres i `wrangler.jsonc`, `scripts/setup.ps1` eller arbeidsflyten, aldri i dashbordet.
- Personvernet står på den felles personvernsiden (`src/i18n/nb.ts` og `src/i18n/en.ts` i hofstadnet-web). Endres det
  som lagres eller tjenestene som brukes, lages en pull request der samtidig.
- Arbeidsflyter: actions låst til SHA med versjonen i en kommentar, minst mulig `permissions`, og tokenene bare i
  miljøet `production`.
- Innstillingene i GitHub (regelsett, påkrevde sjekker, miljøer, variabler) endres i `github.json` i
  [hofstadnet/operations](https://github.com/hofstadnet/operations), ikke i nettleseren.
- Valg som binder tjenesten for lengre tid, får et beslutningsnotat i [docs/decisions/](docs/decisions/).
