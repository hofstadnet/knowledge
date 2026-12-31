# 0001 Innholdet står i databasen, ikke i repoet

Dato: 2026-12-29. Status: vedtatt.

## Bakgrunn

Kunnskap skal ha kurs for piloter: tekst, spørsmål, tegninger, øvelser og kilder. Repoet er offentlig, og eieren vil
følge samme prinsipp som i de andre tjenestene: oppsett og innhold i databasen, bare koden i GitHub.

## Valg

- Alt innhold står i D1 (`items` og `versions`, med slettemerkene i `removed`). Repoet har motoren, skjemaet for hva
  innholdet kan være (`src/schema.js`) og oppdiktet prøveinnhold til testene.
- Hver lagring er en ny versjon som aldri skrives over. En gammel versjon hentes fram ved å lagre den på nytt.
- Bare eieren skriver, gjennom Innhold i siden. Det som ikke er publisert, ser bare eieren.
- Sikkerhetskopi hver natt til R2 (35 dager), og versjonene følger med. Git tar ikke vare på innholdet, så kopien er
  det som gjør.
- Tegningene er data (SVG-elementer fra en fast liste), ikke kode, så de kan stå i databasen uten å bli en vei inn for
  skript.

## Følger

- Endringer i innholdet går ikke gjennom pull requests og får ingen gjennomgang der. Versjonslista i Innhold viser hva
  som er endret og når.
- Kildeteksten til kurset holdes utenfor GitHub av eieren og lastes inn med «Importer fra fil».
