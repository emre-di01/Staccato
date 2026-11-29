#!/usr/bin/env bash
# Android-Release in einem Schritt (siehe docs/android.md):
#   infra/android/release.sh [ref] [spur]       Standard: main, internal
#   infra/android/release.sh arbeitsordner      baut den aktuellen Arbeitsordner statt eines git-Stands
# 1. sauberer Worktree von <ref> (wie Prod: nie halbfertige Arbeit aus dem Arbeitsordner)
# 2. versionCode automatisch: Version aus package.json, APP_BUILD = nächste freie Nummer (Play + lokale AABs)
# 3. signiertes AAB bauen (bauen.sh release)
# 4. bei vorhandenem Dienstkonto zu Google Play hochladen, Versionshinweis = neuester Changelog-Eintrag
set -euo pipefail
WERKZEUG="$(cd "$(dirname "$0")" && pwd)"
PROJEKT="$(cd "$WERKZEUG/../.." && pwd)"
REF="${1:-main}"
SPUR="${2:-internal}"
cd "$PROJEKT"

if [ "$REF" = arbeitsordner ]; then
  QUELLE="$PROJEKT"
else
  QUELLE="$HOME/.cache/staccato-android/release"
  git worktree remove --force "$QUELLE" 2>/dev/null || rm -rf "$QUELLE"
  git worktree prune
  git worktree add --detach "$QUELLE" "$REF" >/dev/null
  trap 'git -C "$PROJEKT" worktree remove --force "$QUELLE" 2>/dev/null || true' EXIT
  cp .env.prod "$QUELLE/.env.prod"
  [ -d "$QUELLE/android" ] && [ -f "$QUELLE/src/lib/nativ.js" ] || { echo "Auf $REF fehlt die Android-App (android/, src/lib/nativ.js) – erst committen/mergen"; exit 1; }
  if cmp -s package-lock.json "$QUELLE/package-lock.json"; then
    # harte Links: schnell, Docker sieht echte Dateien (node_modules liegt teils im Repo, daher erst leeren)
    rm -rf "$QUELLE/node_modules" && cp -al node_modules "$QUELLE/node_modules"
  else
    (cd "$QUELLE" && npm ci --legacy-peer-deps --no-audit --no-fund)
  fi
fi

VERSION=$(node -p "require('$QUELLE/package.json').version")
IFS=. read -r MA MI PA <<< "$VERSION"
BASIS=$(( MA * 1000000 + MI * 10000 + PA * 100 ))

# Höchster bisher vergebener versionCode: Play (falls Dienstkonto da) und lokale AABs
HOECHSTER=0
HOCHLADEN=0
if PLAY=$(node "$WERKZEUG/play.mjs" hoechster); then HOECHSTER=$PLAY; HOCHLADEN=1
elif [ $? -ne 3 ]; then echo "Google Play nicht erreichbar (siehe Fehler oben) – Abbruch"; exit 1; fi
for f in "$WERKZEUG"/ausgabe/staccato-*.aab; do
  [ -e "$f" ] || continue
  n=$(basename "$f" .aab); v=${n#staccato-}; b=${v##*-}; v=${v%-*}
  IFS=. read -r a c d <<< "$v"; code=$(( a * 1000000 + c * 10000 + d * 100 + b ))
  if (( code > HOECHSTER )); then HOECHSTER=$code; fi
done
if (( HOECHSTER > BASIS + 99 )); then echo "Bei Play liegt schon ein höherer versionCode ($HOECHSTER) als $VERSION – Version erhöhen"; exit 1; fi
if (( HOECHSTER >= BASIS + 99 )); then echo "Für $VERSION sind alle 100 Builds vergeben – Version erhöhen"; exit 1; fi
if (( HOECHSTER >= BASIS )); then APP_BUILD=$(( HOECHSTER - BASIS + 1 )); else APP_BUILD=0; fi
# TesterMob (geschlossener Test, docs/android.md): nur in der Spur alpha und nur mit ~/.staccato-android/testermob.env
TESTERMOB_APP_ID=""
TM_DATEI="${STACCATO_ANDROID_SCHLUESSEL:-$HOME/.staccato-android}/testermob.env"
if [ "$SPUR" = alpha ] && [ -f "$TM_DATEI" ]; then
  TESTERMOB_APP_ID=$(grep -E '^TESTERMOB_APP_ID=' "$TM_DATEI" | cut -d= -f2- | tr -d '"[:space:]')
  [[ "$TESTERMOB_APP_ID" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "TESTERMOB_APP_ID in $TM_DATEI fehlt oder ungültig"; exit 1; }
fi
echo "Release $VERSION (versionCode $(( BASIS + APP_BUILD ))) aus $REF${TESTERMOB_APP_ID:+ – mit TesterMob}"

STACCATO_QUELLE="$QUELLE" APP_BUILD=$APP_BUILD TESTERMOB_APP_ID="$TESTERMOB_APP_ID" "$WERKZEUG/bauen.sh" release
AAB="$WERKZEUG/ausgabe/staccato-$VERSION-$APP_BUILD.aab"

if [ "$HOCHLADEN" = 1 ]; then
  STACCATO_QUELLE="$QUELLE" node "$WERKZEUG/play.mjs" hochladen "$AAB" "$SPUR"
else
  echo
  echo "Gebaut: $AAB"
  echo "Nicht hochgeladen: kein Play-Dienstkonto (~/.staccato-android/play-dienstkonto.json) – AAB in der Play Console hochladen."
fi
