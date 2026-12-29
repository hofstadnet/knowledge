# 0002 Eksempeldager med spor fra ekte turer

Dato: 2026-12-29. Status: vedtatt.

## Bakgrunn

Øvelsen på en ekte dag lot gruppa velge stasjon og dag selv. Eieren syntes en tilfeldig dag sjelden viste noe
spesielt, og at det var vanskelig å velge stasjon. Han ville heller ha dager som er analysert på forhånd, knyttet til
distanseturer, med hans egne spor og sporene til de andre som fløy samme dag.

## Valg

- Ny type innhold, `day` (eksempeldag), med øvelsen som forelder: dato, startsted, stasjonen i Været, sammendrag,
  fasit, spørsmål og sporene (`src/schema.js`). Den står i databasen som resten av innholdet (beslutning 0001).
- Sporene er forenklet til noen hundre punkter (bredde, lengde, høyde og tid). Eierens egne turer kan vises. De andre
  pilotene vises bare som «Pilot 2», «Pilot 3» og så videre, uten navn, klubb, vinge eller lenke. Navn kommer bare
  inn hvis piloten selv har sagt ja.
  Skjemaet (`src/schema.js`) håndhever det: et spor som ikke er `me`, og ikke heter «Pilot N», får navnet «Pilot N».
  Sier en pilot ja til navn, endres skjemaet i samme omgang.
- Varsel og målinger hentes fortsatt fra Været med brukerens innlogging. Kunnskap lagrer ingen værdata.
- Bare de som har tilgang til Kunnskap, ser dagene. Sporene og navnene står aldri i GitHub.

## Følger

- Kunnskap lagrer nå spor fra piloter som ikke er brukere. Det står på personvernsiden (avsnittet Kunnskap), med at
  en pilot kan be om å bli fjernet.
- En elev uten Været ser sporene, fasiten og spørsmålene, men ikke tabellene med varsel og målinger.
