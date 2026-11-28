#!/usr/bin/env bash
# Spielt die fiktive Demo-Schule „Musikschule Klangwerk“ in die Dev-Cloud ein (infra/dev/demo-daten.sql).
# Wiederholbar: vorhandene Demo-Daten werden gelöscht und frisch angelegt (Termine relativ zu heute).
#   infra/dev/demo-daten.sh
# Läuft nur gegen das Dev-Projekt aus .env.dev, nie gegen Prod.
# Das gemeinsame Passwort der Demo-Konten steht als DEMO_PASSWORT in .env.dev (gitignored, wird beim ersten Lauf erzeugt).
set -euo pipefail
cd "$(dirname "$0")/../.."

[ -f .env.dev ] || { echo ".env.dev fehlt"; exit 1; }
set -a; . ./.env.dev; set +a
[ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || { echo "SUPABASE_ACCESS_TOKEN fehlt in .env.dev"; exit 1; }

REF=$(node -p 'new URL(process.argv[1]).hostname.split(".")[0]' "$VITE_SUPABASE_URL")
case "$VITE_SUPABASE_URL" in
  https://*.supabase.co) ;;
  *) echo "Ziel $VITE_SUPABASE_URL ist nicht die Dev-Cloud – Abbruch"; exit 1 ;;
esac

if [ -z "${DEMO_PASSWORT:-}" ]; then
  DEMO_PASSWORT="Demo-$(node -e 'console.log(require("crypto").randomBytes(6).toString("base64url"))')"
  printf '\nDEMO_PASSWORT=%s\n' "$DEMO_PASSWORT" >> .env.dev
  echo "Neues Demo-Passwort in .env.dev gespeichert."
fi

REF="$REF" DEMO_PASSWORT="$DEMO_PASSWORT" node --input-type=module -e '
import { readFileSync } from "node:fs";
const pw = process.env.DEMO_PASSWORT;
if (/[\x27\\]/.test(pw)) throw new Error("DEMO_PASSWORT darf weder Hochkomma noch Backslash enthalten");
const sql = "BEGIN;\n" + readFileSync("infra/dev/demo-daten.sql", "utf8").replaceAll("__PASSWORT__", pw) + "\nCOMMIT;";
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
