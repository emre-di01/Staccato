#!/usr/bin/env bash
# Grafiken für den Play-Store-Eintrag → infra/android/store/screenshots/
#   infra/android/store/screenshots.sh            Telefon-Screenshots (1080 × 1920) aus der Demo-Schule auf Dev
#   NUR=4 infra/android/store/screenshots.sh      nur Seiten, deren Name mit 4 beginnt
#   infra/android/store/screenshots.sh feature    App-Symbol (512 × 512, play_icon.py) und Vorstellungsgrafik (1024 × 500, feature.html)
# Braucht DEMO_PASSWORT in .env.dev (infra/dev/demo-daten.sh). Nur fiktive Daten.
set -euo pipefail
HIER="$(cd "$(dirname "$0")" && pwd)"
cd "$HIER/../../.."
docker image inspect staccato-screenshots >/dev/null 2>&1 || docker build -t staccato-screenshots "$HIER"
mkdir -p "$HIER/screenshots"

if [ "${1:-}" = feature ]; then
  ARBEIT=$(mktemp -d)
  trap 'rm -r -- "$ARBEIT"' EXIT
  cp "$HIER/feature.html" "$ARBEIT/"
  cp node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2 "$ARBEIT/inter.woff2"
  cp public/icon-512.png "$ARBEIT/icon.png"
  docker run --rm -u "$(id -u):$(id -g)" -v "$ARBEIT:/arbeit" -v "$HIER/screenshots:/aus" \
    -v "$HIER/play_icon.py:/p.py:ro" staccato-screenshots python3 -I /p.py
  cp "$HIER/screenshots/app-symbol-512.png" "$ARBEIT/icon.png"
  cp "$HIER/screenshots/de-1-start.png" "$ARBEIT/bild1.png"
  cp "$HIER/screenshots/de-4-kurs.png" "$ARBEIT/bild2.png"
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ARBEIT:/arbeit" -v "$HIER/screenshots:/aus" \
    -v "$HIER/feature.py:/f.py:ro" staccato-screenshots python3 -I /f.py
  exit 0
fi

DEMO_PASSWORT=$(grep -E '^DEMO_PASSWORT=' .env.dev | cut -d= -f2-)
VERSION=$(node -p "require('./package.json').version")
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e DEMO_PASSWORT="$DEMO_PASSWORT" -e VERSION="$VERSION" \
  -e NUR="${NUR:-}" -e SPRACHEN="${SPRACHEN:-de}" \
  -v "$HIER/screenshots:/aus" -v "$HIER/screenshots.py:/skript.py:ro" \
  staccato-screenshots python3 -I /skript.py
