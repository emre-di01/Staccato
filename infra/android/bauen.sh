#!/usr/bin/env bash
# Baut die Android-App gegen die Prod-API (.env.prod), ohne dist/ oder .env anzufassen.
#   infra/android/bauen.sh            Test-APK (Debug)
#   infra/android/bauen.sh release    signiertes AAB für Google Play (Schlüssel: siehe docs/android.md)
# STACCATO_QUELLE=<ordner> baut einen anderen Stand (z. B. sauberen main-Worktree, siehe release.sh).
set -euo pipefail
WERKZEUG="$(cd "$(dirname "$0")" && pwd)"
AUSGABE="$WERKZEUG/ausgabe"
cd "${STACCATO_QUELLE:-$WERKZEUG/../..}"
ART="${1:-debug}"
BILD=staccato-android
docker image inspect $BILD >/dev/null 2>&1 || docker build -t $BILD "$WERKZEUG"

npx vite build --mode prod --outDir dist-app --emptyOutDir
mkdir -p "$AUSGABE" "$HOME/.cache/staccato-android"

EXTRA=()
if [ "$ART" = release ]; then
  SCHLUESSEL="${STACCATO_ANDROID_SCHLUESSEL:-$HOME/.staccato-android}"
  [ -f "$SCHLUESSEL/upload.jks" ] && [ -f "$SCHLUESSEL/schluessel.env" ] || { echo "Upload-Schlüssel fehlt in $SCHLUESSEL"; exit 1; }
  EXTRA=(--env-file "$SCHLUESSEL/schluessel.env" -e KEYSTORE_PATH=/schluessel/upload.jks -v "$SCHLUESSEL:/schluessel:ro")
  AUFGABE=:app:bundleRelease
else
  AUFGABE=:app:assembleDebug
fi
# Begrenzt, damit Prod auf demselben Server nicht leidet
docker run --rm --memory=4g --cpus=3 -u "$(id -u):$(id -g)" -e HOME=/cache -e GRADLE_USER_HOME=/cache/gradle \
  -v /etc/passwd:/etc/passwd:ro -e APP_BUILD="${APP_BUILD:-0}" -e TESTERMOB_APP_ID="${TESTERMOB_APP_ID:-}" "${EXTRA[@]}" \
  -v "$PWD":/app -v "$HOME/.cache/staccato-android":/cache -w /app $BILD \
  bash -c "npx cap sync android && cd android && ./gradlew $AUFGABE --no-daemon --console=plain"

VERSION=$(node -p "require('./package.json').version")
if [ "$ART" = release ]; then
  cp android/app/build/outputs/bundle/release/app-release.aab "$AUSGABE/staccato-$VERSION-${APP_BUILD:-0}.aab"
else
  cp android/app/build/outputs/apk/debug/app-debug.apk "$AUSGABE/staccato-$VERSION-test.apk"
fi
ls -lh "$AUSGABE"
