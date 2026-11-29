#!/usr/bin/env bash
# Spielt die fiktive Demo-Schule „Musikschule Klangwerk“ ein (infra/dev/demo-daten.sql).
# Wiederholbar: vorhandene Demo-Daten werden gelöscht und frisch angelegt (Termine relativ zu heute).
#   infra/dev/demo-daten.sh          Dev-Cloud (.env.dev), alle Konten mit DEMO_PASSWORT aus .env.dev
#   infra/dev/demo-daten.sh prod     Prod als Testzugang für den geschlossenen Play-Test (docs/android.md):
#                                    nur schueler@klangwerk.example bekommt TESTZUGANG_PASSWORT aus .env.prod,
#                                    alle anderen Konten ein unbekanntes Zufallspasswort; das Schülerkonto ist
#                                    ein geteiltes Konto (Passwort/E-Mail/Angaben/Löschen gesperrt).
# Achtung Prod: ein erneuter Lauf meldet alle Tester ab (Konten werden neu angelegt).
set -euo pipefail
cd "$(dirname "$0")/../.."

pw_neu() { node -e 'console.log(process.argv[1] + "-" + require("crypto").randomBytes(6).toString("base64url").replace(/[-_]/g, "x"))' "$1"; }
sql_bauen() {  # $1 Passwort, $2 true/false (nur Testkonto)
  PW="$1" NUR="$2" node -e '
    const pw = process.env.PW;
    if (/[\x27\\]/.test(pw)) throw new Error("Passwort darf weder Hochkomma noch Backslash enthalten");
    process.stdout.write(require("fs").readFileSync("infra/dev/demo-daten.sql", "utf8")
      .replaceAll("__PASSWORT__", pw).replaceAll("__NUR_TESTKONTO__", process.env.NUR));'
}

if [ "${1:-}" = prod ]; then
  [ -f .env.prod ] || { echo ".env.prod fehlt"; exit 1; }
  TESTZUGANG_PASSWORT=$(grep -E '^TESTZUGANG_PASSWORT=' .env.prod | cut -d= -f2- || true)
  if [ -z "$TESTZUGANG_PASSWORT" ]; then
    TESTZUGANG_PASSWORT=$(pw_neu Klangwerk)
    printf '\nTESTZUGANG_PASSWORT=%s\n' "$TESTZUGANG_PASSWORT" >> .env.prod
    echo "Neues Testzugang-Passwort in .env.prod gespeichert."
  fi
  docker exec supabase_db_staccato psql -U postgres -tA -v ON_ERROR_STOP=1 -c "SELECT 1 FROM public.geteilte_konten LIMIT 0" >/dev/null 2>&1 \
    || { echo "Migration geteilte_konten fehlt auf Prod – erst ./deploy.sh prod"; exit 1; }
  sql_bauen "$TESTZUGANG_PASSWORT" true \
    | docker exec -i supabase_db_staccato psql -U postgres -v ON_ERROR_STOP=1 --single-transaction -q postgres >/dev/null
  cat <<EOF

Testzugang (fiktive „Musikschule Klangwerk“) auf Prod eingespielt.
  E-Mail:   schueler@klangwerk.example
  Passwort: $TESTZUGANG_PASSWORT   (TESTZUGANG_PASSWORT in .env.prod)
Alle anderen Demo-Konten haben ein unbekanntes Passwort.
EOF
  exit 0
fi

[ -f .env.dev ] || { echo ".env.dev fehlt"; exit 1; }
set -a; . ./.env.dev; set +a
[ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || { echo "SUPABASE_ACCESS_TOKEN fehlt in .env.dev"; exit 1; }

REF=$(node -p 'new URL(process.argv[1]).hostname.split(".")[0]' "$VITE_SUPABASE_URL")
case "$VITE_SUPABASE_URL" in
  https://*.supabase.co) ;;
  *) echo "Ziel $VITE_SUPABASE_URL ist nicht die Dev-Cloud – Abbruch"; exit 1 ;;
esac

if [ -z "${DEMO_PASSWORT:-}" ]; then
  DEMO_PASSWORT="$(pw_neu Demo)"
  printf '\nDEMO_PASSWORT=%s\n' "$DEMO_PASSWORT" >> .env.dev
  echo "Neues Demo-Passwort in .env.dev gespeichert."
fi

SQL="$(sql_bauen "$DEMO_PASSWORT" false)" REF="$REF" node --input-type=module -e '
const sql = "BEGIN;\n" + process.env.SQL + "\nCOMMIT;";
const r = await fetch(`https://api.supabase.com/v1/projects/${process.env.REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const t = await r.text();
if (!r.ok) { console.error("Fehler:", t); process.exit(1); }
console.log(t);
'

cat <<EOF

Demo-Schule „Musikschule Klangwerk“ auf $VITE_SUPABASE_URL eingespielt.
Anmelden unter https://dev.staccato-music.de, Passwort für alle: DEMO_PASSWORT aus .env.dev
  admin@klangwerk.example     Admin (Clara Weber)
  lehrer@klangwerk.example    Lehrer (Jonas Hoffmann, Klavier)
  schueler@klangwerk.example  Schülerin (Mia Fischer)
  eltern@klangwerk.example    Elternteil (Sabine Fischer, Mutter von Mia)
  vorstand@klangwerk.example  Vorstand (Petra König)
Weitere: leyla@, markus@ (Lehrkräfte), thomas@ (Vorstand), ben@, emma@, noah@ … (Schüler) – alle @klangwerk.example
Das Dev-Testkonto admin@staccato-test.example ist zusätzlich Admin der Demo-Schule (Schulwechsler).
EOF
