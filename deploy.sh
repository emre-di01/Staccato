#!/usr/bin/env bash
set -euo pipefail

BRANCH=$(git rev-parse --abbrev-ref HEAD)
MIGRATIONS_DIR="supabase/migrations"
DB_CONTAINER="supabase_db_staccato"
EDGE_CONTAINER="supabase_edge_runtime_staccato"
KONG_CONTAINER="supabase_kong_staccato"

# ─── Hilfsfunktionen ───────────────────────────────────────────────────────────

log() { echo "[deploy] $*"; }

get_applied_versions() {
  docker exec "$DB_CONTAINER" psql -U postgres -t -c \
    "SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;" \
    | tr -d ' \r'
}

migration_verbucht() {
  [ "$(docker exec "$DB_CONTAINER" psql -U postgres -tA -v ON_ERROR_STOP=1 -c \
      "SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '$1';")" != "0" ]
}

apply_migration() {
  local file="$1"
  local version name
  version=$(basename "$file" | cut -d_ -f1)
  name=$(basename "$file" .sql | cut -d_ -f2-)
  log "Migration $version ($name)..."
  # Migration + Verbuchung in EINER Transaktion, Abbruch beim ersten Fehler.
  # Früher liefen Fehler durch und die Migration wurde trotzdem verbucht → Prod-Drift (siehe 20261027000001).
  if ! { cat "$file"; printf "\nINSERT INTO supabase_migrations.schema_migrations (version, name) VALUES ('%s', '%s') ON CONFLICT DO NOTHING;\n" "$version" "$name"; } \
       | docker exec -i "$DB_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 --single-transaction -q postgres > /dev/null; then
    echo "FEHLER: Migration $version ($name) fehlgeschlagen — zurückgerollt, nicht verbucht. Deploy abgebrochen."
    exit 1
  fi
}

apply_pending_migrations() {
  log "Prüfe ausstehende Migrationen..."
  local applied
  applied=$(get_applied_versions)
  local count=0
  for f in "$MIGRATIONS_DIR"/*.sql; do
    local version
    version=$(basename "$f" | cut -d_ -f1)
    # Here-String statt Pipe (kein SIGPIPE/pipefail-Fehlalarm) + Gegenprobe direkt in der DB:
    # Fehlalarme haben bereits angewendete Migrationen erneut ausgeführt und Objekte auf alte Stände zurückgesetzt.
    if ! grep -qx "$version" <<< "$applied" && ! migration_verbucht "$version"; then
      apply_migration "$f"
      count=$((count + 1))
    fi
  done
  if [ "$count" -eq 0 ]; then
    log "Keine ausstehenden Migrationen."
  else
    log "$count Migration(en) angewendet."
  fi
}

# Der Edge-Container bekommt beim Neustart evtl. eine neue interne IP; Kong merkt sich die alte (→ 502, 2026-11-24).
# Deshalb warten, bis er antwortet, Gateway neu laden und prüfen.
edge_gateway_aktualisieren() {
  local ip i code
  for i in $(seq 1 30); do
    ip=$(docker inspect "$EDGE_CONTAINER" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}')
    if [ -n "$ip" ] && curl -sf -m 3 -o /dev/null "http://$ip:8081/_internal/health"; then break; fi
    sleep 1
  done
  docker exec "$KONG_CONTAINER" kong reload > /dev/null 2>&1 || true
  for i in $(seq 1 15); do
    sleep 2
    # 400/401 = Function erreicht (Anmeldung/Angaben fehlen), 5xx = Gateway findet sie nicht
    code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:54321/functions/v1/kalender -d '{}' || true)
    case "$code" in 2*|4*) log "Edge Functions erreichbar ($code)."; return 0 ;; esac
  done
  echo "WARNUNG: Edge Functions antworten nicht (zuletzt $code). Prüfen: docker logs $EDGE_CONTAINER"
}

# ─── Prod (main) ──────────────────────────────────────────────────────────────

deploy_prod() {
  log "=== PROD Deploy ==="

  if [ ! -f .env.prod ]; then
    echo "FEHLER: .env.prod nicht gefunden. Bitte aus .env kopieren: cp .env .env.prod"
    exit 1
  fi

  cp .env.prod .env
  apply_pending_migrations
  log "Edge Functions neu laden (Container-Restart)..."
  docker restart "$EDGE_CONTAINER"
  edge_gateway_aktualisieren
  log "Frontend bauen..."
  npm run build
  log "=== PROD fertig. ==="
}

# ─── Dev (dev branch → Supabase Cloud) ───────────────────────────────────────

deploy_dev() {
  log "=== DEV Deploy ==="

  if [ ! -f .env.dev ]; then
    echo "FEHLER: .env.dev nicht gefunden. Vorlage: .env.dev.example"
    exit 1
  fi

  # Env laden ohne zu exportieren — nur für dieses Script
  set -a; source .env.dev; set +a

  if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then
    echo "FEHLER: SUPABASE_ACCESS_TOKEN fehlt in .env.dev"
    exit 1
  fi

  cp .env.dev .env

  log "Migrationen auf Supabase Cloud pushen..."
  supabase db push

  log "Edge Functions auf Supabase Cloud deployen..."
  supabase functions deploy

  log "Frontend bauen (→ dist-dev/)..."
  npx vite build --outDir dist-dev
  log "=== DEV fertig. ==="
}

# ─── Env wechseln (ohne Deploy) ───────────────────────────────────────────────

switch_env() {
  case "$1" in
    prod)
      [ -f .env.prod ] && cp .env.prod .env && log "Env → PROD" || echo "FEHLER: .env.prod fehlt"
      ;;
    dev)
      [ -f .env.dev ] && cp .env.dev .env && log "Env → DEV" || echo "FEHLER: .env.dev fehlt"
      ;;
    *)
      echo "Usage: ./deploy.sh env [prod|dev]"
      exit 1
      ;;
  esac
}

# ─── Entry point ──────────────────────────────────────────────────────────────

case "${1:-auto}" in
  auto)
    case "$BRANCH" in
      main) deploy_prod ;;
      dev)  deploy_dev ;;
      *)    echo "Branch '$BRANCH' unbekannt. Nur 'main' und 'dev' unterstützt."; exit 1 ;;
    esac
    ;;
  prod)   deploy_prod ;;
  dev)    deploy_dev ;;
  env)    switch_env "${2:-}" ;;
  migrate)
    case "$BRANCH" in
      main) apply_pending_migrations ;;
      dev)
        set -a; source .env.dev; set +a
        supabase db push
        supabase functions deploy
        ;;
    esac
    ;;
  android)
    # Android-Release: sauberer Stand von main → AAB → Google Play (Spur internal), siehe docs/android.md
    infra/android/release.sh "${2:-main}" "${3:-internal}"
    ;;
  build)
    log "Frontend bauen..."
    npm run build
    ;;
  *)
    echo "Usage: ./deploy.sh [auto|prod|dev|env prod|env dev|migrate|build|android [ref] [spur]]"
    exit 1
    ;;
esac
