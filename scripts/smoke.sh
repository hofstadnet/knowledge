#!/usr/bin/env bash
# Røyktest etter publisering (jobben deploy i .github/workflows/ci.yml). Ingen hemmeligheter.
#   bash scripts/smoke.sh https://app.hofstad.net
# Kunnskap har ingen egen adresse, så den sjekkes på den samlede siden: /kunnskap/ svarer 200 med siden (Workeren står
# foran filene, run_worker_first), skriptet til siden svarer 200, og /kunnskap/api/ stoppes av Access uten innlogging.
# Hver sjekk prøves i opptil to minutter, fordi en ny versjon kan bruke litt tid på å nå ut. Skriver bare stier og statuser.
set -uo pipefail
base="${1:?Adressen til den samlede siden}"
fail=0

# check <sti> <ventede statuser, skilt med |> [tekst som skal finnes i svaret]
check() {
  local path="$1" want="$2" text="${3:-}" code body
  for _ in $(seq 1 12); do
    body=$(mktemp)
    code=$(curl -s -o "$body" -w '%{http_code}' --max-time 20 -H 'Cache-Control: no-cache' "$base$path") || code=000
    if [[ "|$want|" == *"|$code|"* ]] && { [ -z "$text" ] || grep -qF "$text" "$body"; }; then
      rm -f "$body"; echo "ok   $path ($code)"; return 0
    fi
    rm -f "$body"; sleep 10
  done
  echo "FEIL $path svarte $code (ventet $want${text:+ med «$text»})"
  fail=1
}

check /kunnskap/ 200 '<title>Kunnskap'
check /kunnskap/app.js 200
check /kunnskap/api/tree '302|401|403'
exit "$fail"
