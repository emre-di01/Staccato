# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start dev server on port 5173 (all interfaces)
npm run build     # Production build → dist/
npm run preview   # Preview production build
```

```bash
npm test              # Unit + Integration tests (vitest run)
npm run test:watch    # Watch mode
npm run test:coverage # Coverage report
supabase test db      # pgTAP RLS-Tests (benötigt laufende lokale Instanz)
```

## Production URLs

| Service | URL |
|---------|-----|
| Landing Page | `https://staccato-music.de` |
| App (Prod) | `https://app.staccato-music.de` |
| App (Dev/Staging) | `https://dev.staccato-music.de` |
| Supabase API | `https://api.401dev.de` |
| Supabase Studio | `http://127.0.0.1:54323` (nur lokal) |

> Die alte Domain `401dev.de` bleibt weiterhin aktiv (parallel).

---

## Deploy & Release Workflow

### Branches und Environments

| Branch | URL | Supabase | Build-Output |
|--------|-----|----------|--------------|
| `main` | `https://app.staccato-music.de` | Lokal (self-hosted Docker) | `dist/` |
| `dev` | `https://dev.staccato-music.de` | Supabase Cloud | `dist-dev/` |

- **`main`** ist immer Production. Nginx serviert `dist/` direkt.
- **`dev`** ist Staging/Entwicklung. Nginx serviert `dist-dev/`. Datenbank ist die Supabase Cloud Instanz (kein lokaler Docker nötig).
- Entwicklung findet ausschließlich auf `dev` statt. Auf `main` wird nur gemerged wenn etwas release-ready ist.

### Environment-Dateien

| Datei | Zweck | Tracking |
|-------|-------|---------|
| `.env.prod` | Prod-Env: lokale Supabase URL + Anon-Key | gitignored |
| `.env.dev` | Dev-Env: Cloud-Supabase URL + Anon-Key + `SUPABASE_ACCESS_TOKEN` | gitignored |
| `.env` | Aktiv geladenes Env — wird von deploy.sh überschrieben | gitignored |

`.env.dev` muss zusätzlich enthalten:
```
SUPABASE_ACCESS_TOKEN=<token aus supabase.com/dashboard/account/tokens>
```
Dieser Token wird von `supabase db push` benötigt um Migrationen auf die Cloud-Instanz zu pushen.

### deploy.sh — Alle Befehle

```bash
./deploy.sh           # auto: erkennt Branch (main → prod, dev → dev)
./deploy.sh prod      # Explizit: Prod-Deploy
./deploy.sh dev       # Explizit: Dev-Deploy
./deploy.sh migrate   # Nur Migrationen (kein Frontend-Build)
./deploy.sh build     # Nur Frontend-Build mit aktuellem .env
./deploy.sh env prod  # Nur .env.prod → .env kopieren (kein Build, keine Migrationen)
./deploy.sh env dev   # Nur .env.dev → .env kopieren (kein Build, keine Migrationen)
./deploy.sh android   # Android-Release: AAB aus main, versionCode automatisch, Upload zu Play (docs/android.md)
infra/dev/demo-daten.sh  # Fiktive Demo-Schule „Musikschule Klangwerk“ in die Dev-Cloud (wiederholbar)
infra/dev/demo-daten.sh prod  # Dieselbe Schule auf Prod als Testzugang für den geschlossenen Play-Test (nur Schülerkonto, docs/android.md)
```

**Demo-Daten (Dev):** `infra/dev/demo-daten.sh` löscht und erzeugt die Demo-Schule neu (Termine relativ zu heute). Konten `admin@`, `lehrer@`, `schueler@`, `eltern@`, `vorstand@klangwerk.example` u. a., gemeinsames Passwort `DEMO_PASSWORT` in `.env.dev`. Das Dev-Testkonto ist zusätzlich Admin der Demo-Schule. Nur erfundene Daten und gemeinfreie Liedtexte.

### Was `./deploy.sh prod` tut (main-Branch)

1. Prüft ob `.env.prod` existiert
2. Kopiert `.env.prod` → `.env`
3. Führt ausstehende Migrationen direkt im lokalen Docker-Container `supabase_db_staccato` aus (via `psql`)
4. Baut das Frontend mit `npm run build` → Output nach `dist/`
5. Nginx serviert `dist/` sofort — kein Reload nötig

Migrationslogik (Prod): Liest bereits angewendete Versionen aus `supabase_migrations.schema_migrations`, vergleicht mit Dateien in `supabase/migrations/*.sql`, führt nur neue aus.

### Was `./deploy.sh dev` tut (dev-Branch)

1. Prüft ob `.env.dev` existiert und `SUPABASE_ACCESS_TOKEN` gesetzt ist
2. Kopiert `.env.dev` → `.env`
3. Führt `supabase db push` aus — pushed alle lokalen Migrationen auf die Cloud-Instanz
4. Baut das Frontend mit `npx vite build --outDir dist-dev` → Output nach `dist-dev/`
5. Nginx serviert `dist-dev/` sofort — kein Reload nötig

### Neue Migration erstellen

```bash
# Dateiname-Konvention: YYYYMMDDNNNNNN_beschreibung.sql
touch supabase/migrations/$(date +%Y%m%d)000000_mein_feature.sql
```

Wichtige Regeln für Migrationen:
- Neue PostgreSQL Enum-Werte **immer in einer separaten Datei** — PostgreSQL erlaubt keine Nutzung eines neuen Enum-Werts in der gleichen Transaktion wo er hinzugefügt wurde
- Migrationen sind idempotent schreiben wo möglich (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`, `DO $$ BEGIN ... EXCEPTION WHEN duplicate_object THEN NULL; END $$`)
- Niemals eine bereits angewendete Migration nachträglich ändern — neue Datei anlegen

### Release-Flow: dev → main → Production

```
1. Feature entwickeln auf dev-Branch
2. ./deploy.sh dev          # auf dev.staccato-music.de testen
3. Testen unter https://dev.staccato-music.de
4. git checkout main
5. git merge dev
6. ./deploy.sh prod         # baut dist/ und wendet Migrationen an
```

Bei Datenbankänderungen: Die Migrationen liegen in `supabase/migrations/` und werden sowohl bei `supabase db push` (Cloud/Dev) als auch bei `apply_pending_migrations` (Prod) aus denselben Dateien angewendet — eine einzige Quelle der Wahrheit.

### Nginx-Konfiguration

Config-Datei: `/etc/nginx/sites-available/staccato-music`

| Domain | Root | Hinweis |
|--------|------|---------|
| `staccato-music.de` + `www` | `staccato-landing/dist/` | Landing Page |
| `app.staccato-music.de` | `staccato/dist/` | Prod App |
| `dev.staccato-music.de` | `staccato/dist-dev/` | Dev/Staging App |

Nginx nach Config-Änderungen:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

`dist/` und `dist-dev/` werden von Nginx direkt ausgeliefert (statisch). Nach jedem Deploy sind die Änderungen sofort live — kein Nginx-Reload nötig.

Caching-Strategie (beide App-Domains):
- `index.html` + Service Worker (`sw.js`, `registerSW.js`): `no-cache` — Browser lädt immer neu
- JS/CSS/Fonts/Images mit Content-Hash im Dateinamen: 1 Jahr Cache — sicher weil Hash sich bei Änderung ändert

### TLS-Zertifikate (Let's Encrypt / Certbot)

Aktuelles Zertifikat deckt ab: `staccato-music.de`, `www.staccato-music.de`, `app.staccato-music.de`, `dev.staccato-music.de`

Zertifikat erweitern (neue Domain hinzufügen):
```bash
sudo certbot --nginx --domains staccato-music.de,www.staccato-music.de,app.staccato-music.de,dev.staccato-music.de
```

Zertifikat manuell erneuern:
```bash
sudo certbot renew
```

Auto-Renewal läuft via systemd-Timer (`certbot.timer`) — normalerweise kein manueller Eingriff nötig.

Wichtig: Vor `certbot` muss der DNS-A-Record für die neue Domain auf die Server-IP zeigen und propagiert sein, sonst schlägt die ACME-Challenge fehl.

### Firewall: Supabase-Ports nicht öffentlich

Docker umgeht ufw und veröffentlicht die Supabase-Ports auf `0.0.0.0`. Die Ports 54320–54349 (Postgres, Studio, Kong, Inbucket von staccato + mosque-signage) werden deshalb von `infra/firewall/supabase-firewall.sh` auf `venet0` gesperrt (systemd-Unit `supabase-firewall.service`, läuft beim Boot und bei Docker-Neustart). nginx und `deploy.sh` nutzen localhost und sind nicht betroffen. Studio und DB von außen nur per SSH-Tunnel. Hintergrund: `docs/security-incident-2026-10-27.md`.

### Supabase lokal starten (für Prod-Migrations-Tests)

```bash
set -a && source supabase/.env && set +a && supabase start --ignore-health-check
```

Die `.env`-Datei muss vor `supabase start` gesourced werden, damit Edge Functions die SMTP-Credentials aus dem Container-Environment lesen können (`[edge_runtime.secrets]` in `config.toml`). **Außerdem enthält sie `STACCATO_JWT_SECRET`** (`jwt_secret = "env(STACCATO_JWT_SECRET)"` in `config.toml`). Ohne gesourcte `.env` starten die Dienste mit falschem Secret, und alle Clients bekommen 401.

`--ignore-health-check` ist nötig: Das CLI prüft beim Start `https://api.401dev.de/rest-admin/v1/ready`, nginx blockt diesen Pfad mit 403, und das CLI stoppt danach alle Container wieder.

**API- und Signaturschlüssel sind eigene** (`STACCATO_*` in `supabase/.env`, `supabase/signing_keys.json`, beide gitignored). Ohne sie nimmt die CLI öffentlich bekannte Standardschlüssel = Vollzugriff für jeden; `signing_keys_path` und die `*_key`-Zeilen in `config.toml` nie entfernen. Neu erzeugen: `infra/schluessel/erzeugen.mjs`. Das Docker-Netz `supabase_network_staccato` ist mit `host_binding_ipv4=127.0.0.1` angelegt, dadurch lauschen die Supabase-Ports nur lokal; beim Neuanlegen diese Option mitgeben und `lyrica` wieder verbinden. Integrationstests nie auf dem Server gegen `127.0.0.1:54321` (= Prod) laufen lassen.

Nach einem Wechsel des JWT-Secrets ändert sich der anon-Key (`supabase status -o env`). Dann `.env.prod` und das GitHub-Secret `VITE_SUPABASE_ANON_KEY` anpassen und `./deploy.sh prod` ausführen.

**NIEMALS** `supabase db reset` auf einer laufenden Instanz mit Daten ausführen — löscht alle Daten unwiderruflich.  
**NIEMALS** `supabase stop --no-backup` — löscht das Volume-Backup, führt zu komplettem Datenverlust beim nächsten Start.

## Environment Setup

### Frontend
`.env` (gitignored) — aktuell auf dem Server:
```
VITE_SUPABASE_URL=https://api.401dev.de
VITE_SUPABASE_ANON_KEY=<anon-key aus supabase start>
VITE_VAPID_PUBLIC_KEY=<VAPID public key für Web Push>
```

The app throws immediately at startup if `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` are missing (`src/lib/supabase.js`). `VITE_VAPID_PUBLIC_KEY` is optional — Push Notifications silently disable themselves if missing.

Nach jeder Änderung an `.env` neu bauen: `npm run build` — `dist/` wird von Nginx direkt ausgeliefert.

### Supabase / Edge Functions
`supabase/.env` (gitignored) holds SMTP credentials and app URL — these are injected into the edge runtime container via `[edge_runtime.secrets]` in `config.toml`:
```
SMTP_HOST=smtp.1blu.de
SMTP_PORT=465
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=staccato@401dev.de
APP_URL=https://app.staccato-music.de
```

Start Supabase so the `.env` is exported to the container environment:
```bash
set -a && source supabase/.env && set +a && supabase start
```

`config.toml` already has `[edge_runtime.secrets]` wired to read these via `env()` substitution.

### Nginx (Reverse Proxy)

Zwei Configs:
- `/etc/nginx/sites-available/staccato` — `401dev.de` + `api.401dev.de` (Bestandsconfig)
- `/etc/nginx/sites-available/staccato-music` — `staccato-music.de` (Landing) + `app.staccato-music.de` (App)

Routing:
- `staccato-music.de` + `www.staccato-music.de` → `staccato-landing/dist/` (Landing Page, statisch)
- `app.staccato-music.de` → `staccato/dist/` (App, statisch)
- `api.401dev.de` → `localhost:54321` (Supabase Kong), inkl. WebSocket-Headers für Realtime
- HTTP → HTTPS Redirect für alle Domains

TLS-Zertifikate via **Certbot / Let's Encrypt**:
- `/etc/letsencrypt/live/401dev.de/` (für 401dev.de + api.401dev.de)
- `/etc/letsencrypt/live/staccato-music.de/` (für staccato-music.de + www + app)

Nginx nach Config-Änderungen neu laden:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

## Architecture

**Staccato** is a music school management SPA built with React 18 + Vite + Supabase (auth, database, realtime, storage). No CSS framework — all styling is done via inline styles using CSS custom properties. Current version: **2.9.31** (see `package.json` and `src/changelog.js`).

### Role-based routing

Six roles: `superadmin`, `admin`, `lehrer` (teacher), `schueler` (student), `eltern` (parent), `vorstand` (board member). Each role has its own route subtree. After login, users are redirected to their role's home page via `startseiteNach(rolle)` in `src/components/ProtectedRoute.jsx`. `superadmin` shares the `/admin` subtree with `admin`. `vorstand` is an extended student: same course/schedule/events access as `schueler`, plus access to the Vorstandsmodul.

**Full route tree** (defined in `src/App.jsx`):

| Path | Component | Roles |
|------|-----------|-------|
| `/admin` | `AdminDashboard` | admin, superadmin |
| `/admin/mitglieder` | `Mitgliederverwaltung` | admin, superadmin |
| `/admin/kurse` | `Kursverwaltung` | admin, superadmin |
| `/admin/kurse/:id` | `KursDetail` | admin, superadmin |
| `/admin/kurse/:id/repertoire` | `KursRepertoire` | admin, superadmin |
| `/admin/kurse/:kursId/repertoire/:stueckId` | `StueckDetail` | admin, superadmin |
| `/admin/raeume` | `Raumverwaltung` | admin, superadmin |
| `/admin/stundenplan` | `Stundenplan` | admin, superadmin |
| `/admin/profil` | `ProfilSeite` | admin, superadmin |
| `/admin/repertoire` | `Repertoire` | admin, superadmin |
| `/admin/repertoire/:stueckId` | `StueckDetail` | admin, superadmin |
| `/admin/events` | `AdminEvents` | admin, superadmin |
| `/admin/events/:id/repertoire` | `EventRepertoire` | admin, superadmin |
| `/admin/events/:kursId/repertoire/:stueckId` | `StueckDetail` | admin, superadmin |
| `/admin/instrumente` | `Instrumente` | admin, superadmin |
| `/admin/inventar` | `Inventar` | admin, superadmin |
| `/admin/interessenten` | `Interessenten` | admin, superadmin |
| `/admin/nachrichten` | `Nachrichten` | admin, superadmin |
| `/lehrer` | `LehrerDashboard` | lehrer, admin, superadmin |
| `/lehrer/kurse` | `LehrerKurse` | lehrer, admin, superadmin |
| `/lehrer/kurse/:id` | `KursDetail` | lehrer, admin, superadmin |
| `/lehrer/kurse/:id/repertoire` | `KursRepertoire` | lehrer, admin, superadmin |
| `/lehrer/kurse/:kursId/repertoire/:stueckId` | `StueckDetail` | lehrer, admin, superadmin |
| `/lehrer/kurse/:id/unterrichtsmodus` | `Unterrichtsmodus` | lehrer, admin, superadmin |
| `/lehrer/schueler` | `LehrerSchueler` | lehrer, admin, superadmin |
| `/lehrer/anwesenheit` | `Stundenplan` | lehrer, admin, superadmin |
| `/lehrer/repertoire` | `Repertoire` | lehrer, admin, superadmin |
| `/lehrer/repertoire/:stueckId` | `StueckDetail` | lehrer, admin, superadmin |
| `/lehrer/events` | `LehrerEvents` | lehrer, admin, superadmin |
| `/lehrer/events/:id/repertoire` | `EventRepertoire` | lehrer, admin, superadmin |
| `/lehrer/events/:kursId/repertoire/:stueckId` | `StueckDetail` | lehrer, admin, superadmin |
| `/lehrer/nachrichten` | `Nachrichten` | lehrer, admin, superadmin |
| `/lehrer/profil` | `ProfilSeite` | lehrer, admin, superadmin |
| `/schueler` | `SchuelerDashboard` | schueler |
| `/schueler/stundenplan` | `Stundenplan` | schueler |
| `/schueler/kurse` | `SchuelerKurse` | schueler |
| `/schueler/kurse/:id` | `SchuelerKursDetail` | schueler |
| `/schueler/kurse/:id/anwesenheit` | `SchuelerAnwesenheit` | schueler |
| `/schueler/dateien` | `SchuelerDateien` | schueler |
| `/schueler/events` | `SchuelerEvents` | schueler |
| `/schueler/events/:id/repertoire` | `EventRepertoire` | schueler |
| `/schueler/events/:kursId/repertoire/:stueckId` | `StueckDetail` | schueler |
| `/schueler/repertoire` | `Repertoire` | schueler |
| `/schueler/repertoire/:stueckId` | `StueckDetail` | schueler |
| `/schueler/nachrichten` | `Nachrichten` | schueler |
| `/schueler/faq` | `SchuelerFAQ` | schueler |
| `/schueler/profil` | `ProfilSeite` | schueler |
| `/vorstand` | `VorstandDashboard` | vorstand, admin, superadmin |
| `/vorstand/ziele` | `VorstandZiele` | vorstand, admin, superadmin |
| `/vorstand/protokolle` | `VorstandProtokolle` | vorstand, admin, superadmin |
| `/vorstand/stundenplan` | `Stundenplan` | vorstand, admin, superadmin |
| `/vorstand/inventar` | `Inventar` | vorstand, admin, superadmin |
| `/vorstand/kurse` | `SchuelerKurse` | vorstand, admin, superadmin |
| `/vorstand/kurse/:id` | `SchuelerKursDetail` | vorstand, admin, superadmin |
| `/vorstand/events` | `SchuelerEvents` | vorstand, admin, superadmin |
| `/vorstand/events/:id/repertoire` | `EventRepertoire` | vorstand, admin, superadmin |
| `/vorstand/events/:kursId/repertoire/:stueckId` | `StueckDetail` | vorstand, admin, superadmin |
| `/vorstand/repertoire` | `Repertoire` | vorstand, admin, superadmin |
| `/vorstand/repertoire/:stueckId` | `StueckDetail` | vorstand, admin, superadmin |
| `/vorstand/faq` | `VorstandFAQ` | vorstand, admin, superadmin |
| `/vorstand/profil` | `ProfilSeite` | vorstand, admin, superadmin |
| `/eltern` | *Platzhalter* | eltern |
| `/eltern/stundenplan` | `Stundenplan` | eltern |
| `/eltern/dateien` | *Platzhalter* | eltern |
| `/eltern/events` | *Platzhalter* | eltern |
| `/eltern/nachrichten` | `Nachrichten` | eltern |
| `/eltern/profil` | `ProfilSeite` | eltern |
| `/profil` | `ProfilSeite` | all authenticated |
| `/einstellungen` | `Einstellungen` | all authenticated |
| `/session/:code` | `SchuelerSession` | public (no auth) |
| `/beamer` | `NeuBeamer` (`src/neu/seiten/Beamer.jsx`) | public (no auth) |
| `/tickets` | `NeuTickets` (nur neues Design) | all authenticated |
| `/einlass` | `Einlass` (nur neues Design) | Admins und für die Veranstaltung freigegebene Personen (Server prüft) |
| `/kasse` | `Kasse` (nur neues Design) | Admins und Personen mit Freigabe „Kasse“ (Server prüft) |
| `/shop/:slug` | `Shop` (`src/neu/shop/`) | public (no auth), Ticketshop einer Schule |
| `/shop/bestellung` | `Rueckkehr` | public (neutrale Rückkehr von der Bezahlseite, Bestellung nur aus sessionStorage) |
| `/shop/bestellung/:zugang` | `Bestellung` | public (persönlicher Link des Käufers) |
| `/admin/ticketshop` | `AdminTicketshop` (nur neues Design) | admin, superadmin |
| `/admin/ticketshop/sumup` | `TicketshopSumup` (Rückkehr der SumUp-Anmeldung) | admin, superadmin |
| `/impressum` | `Impressum` | public |
| `/datenschutz` | `Datenschutz` | public |
| `/lizenzen` | `Lizenzen` | public |

**Placeholder routes**: only in the classic design (`altes_design`) do `eltern` Dashboard, Dateien and Veranstaltungen render a `P(label, icon)` placeholder; the new design (`src/neu/eltern/`) implements them.

**V2 Multi-Tenant routes:**

| Path | Component | Roles |
|------|-----------|-------|
| `/superadmin` | `SuperadminDashboard` | superadmin only |
| `/schulen` | `SchulWaehler` | all authenticated |
| `/einladung/:token` | `Einladung` | public |

`superadmin` has a dedicated nav with "Alle Schulen" → `/superadmin` at the top, then the same admin routes for the currently active school.

### Navigation menu items per role

Defined in `src/components/layout/navConfig.js` (`getNavConfig`). Navigation is **grouped** (not flat):

- **superadmin**: "Alle Schulen" at top, then same as admin
- **admin / superadmin** (grouped):
  - *Unterricht*: Kurse, Stundenplan, Repertoire
  - *Verwaltung*: Mitglieder, Events, Räume, Instrumente, Inventar, Interessenten, Nachrichten
  - *Vorstand*: Ziele, Protokolle
- **lehrer**: Dashboard, Meine Kurse, Stundenplan, Meine Schüler, Repertoire, Events, Nachrichten
- **schueler**: Dashboard, Stundenplan, Meine Kurse, Dateien, Repertoire, Events, Nachrichten, FAQ
- **vorstand** (grouped):
  - *Top*: Dashboard
  - *Schüler-Bereich*: Stundenplan, Kurse, Repertoire, Events
  - *Vorstand*: Ziele, Protokolle, Inventar, FAQ
- **eltern**: Dashboard, Stundenplan, Dateien, Veranstaltungen, Nachrichten

### Global state — `useApp()`

All pages consume `AppContext` via the `useApp()` hook (`src/context/AppContext.jsx`). It provides:
- `session`, `profil`, `rolle`, `laden` — auth state
- `schule`, `setSchule` — current school object (`id`, `name`, `logo_url`, `website`, `email`, `telefon`, `adresse`, `zeitzone`); loaded on login alongside `profil`; `setSchule` can be called to update in-memory state without a re-fetch
- `schulenListe` — array of all schools the user belongs to (from `schul_mitgliedschaften`)
- `schuleWechseln(schule_id)` — switches active school, updates `letzte_schule_id` in DB
- `T(key)` — translation function (see i18n below)
- `theme`, `darkMode`, `changeTheme()`, `toggleDark()` — theme state
- `großeSchrift`, `toggleGrosseSchrift()` — accessibility large-font mode (1.15× zoom); persists in `localStorage` key `staccato_grosse_schrift`
- `lang`, `setLang()`, `zeitzone` — locale and school timezone
- `abmelden()`, `ladeProfil()` — auth actions
- `toast(message, type, duration)`, `toasts`, `removeToast(id)` — global toast notification system
- `confirm(message, options)`, `confirmState`, `resolveConfirm(result)` — global confirm dialog

### AppLayout (`src/components/layout/AppLayout.jsx`)

Wraps all authenticated pages. Contains:
- **Desktop sidebar**: sticky, 240px, logo, grouped nav links, "Session beitreten" button (schueler + vorstand), settings link (`/einstellungen`), reload, logout, version badge
- **Mobile header**: hamburger → full-width overlay sidebar; bottom nav (first 5 items); ↻ Reload button
- **JoinSessionModal**: input for 6-char session code → navigates to `/session/:code`
- **Changelog modal**: scrollable version history from `CHANGELOG` in `src/changelog.js`
- **OfflineBanner** (`src/components/layout/OfflineBanner.jsx`): shows a banner when the browser loses network connectivity

### Versioning / "Was ist neu?"

Version is stored in three places (must be kept in sync):
1. `package.json` → `"version"` — read by AppLayout for the sidebar badge (`v{version}`)
2. `src/changelog.js` → `CURRENT_VERSION` — compared to `localStorage.staccato_seen_version`
3. `src/changelog.js` → `CHANGELOG` array — newest entry first; each entry has `version`, `date`, `features: [{icon, de, en, tr}]`

`WhatsNewModal` (`src/components/WhatsNewModal.jsx`) shows after login whenever `CURRENT_VERSION` differs from localStorage. It displays `CHANGELOG[0]` (newest entry). Users dismiss it, which writes the version to localStorage.

**When bumping a version**: update all three locations and add a new entry to the top of `CHANGELOG`.

### Supabase integration

- `src/lib/supabase.js` exports a single `supabase` client used everywhere
- Auth: email/password + Magic Link (`signInWithOtp`) via `supabase.auth`; password-reset flow redirects to `/passwort-zuruecksetzen`; Magic Link uses `shouldCreateUser: false` (no self-registration)
- Database: direct table queries from each page component — no abstraction layer
- Realtime: Supabase channels are used in the live teaching session (`Unterrichtsmodus`/`SchuelerSession`) for participant joins and emoji reactions
- Storage: bucket `stueck-dateien` holds PDFs and audio for repertoire pieces; signed URLs (1h expiry) are created per request

### What the app does — feature overview

Staccato is a full music school management platform. Features by area:

- **Admin Dashboard** (`src/pages/admin/Dashboard.jsx`): Two tabs.
  - *Übersicht*: KPI cards (students, teachers, active courses, lessons today, attendance rate, monthly revenue, open prospects) via `dashboard_stats` RPC + Vorstandsmodul KPIs. Also shows upcoming events and teacher's own course list.
  - *Einstellungen*: `SchulEinstellungen` component — edit school name, logo URL (with live preview), website, email, phone, address, Kündigungsfrist. Saves to `schulen` table and updates the global `schule` context via `setSchule`.

- **Member management** (`Mitgliederverwaltung`): Create/edit/delete members of all roles. Admin can set passwords directly for members (via `supabase.auth.admin`), upload typed documents (Aufnahmeformular, Vertrag, SEPA, Einverständnis) stored in the `mitglied-dateien` bucket, view current course assignments. Also manages payment data per member: IBAN, BIC, Kontoinhaber, Zahlungsweise (sepa/ueberweisung/bar), Zahlungsrhythmus (monatlich/quartalsweise/halbjaehrlich/jaehrlich), Mitgliedsbeitrag, and Erziehungsberechtigter (name, phone, email for minors).

- **Course management** (`Kursverwaltung`): Create/edit courses (`unterricht`) with type (einzel/gruppe/chor/ensemble), weekly schedule, room, instrument, billing model (einzeln/paket/pauschale), and teacher assignment. The detail view (`KursDetail`) has four tabs: Stunden (individual lessons with notes + homework), Anwesenheit (attendance matrix), Schüler (student list), and Repertoire (pieces linked to this course). Individual lessons can be deleted (cascades to `anwesenheit` and `stunden_lehrer`). Admin also has access to KursDetail at `/admin/kurse/:id`.

- **Room management** (`Raumverwaltung`): CRUD for rooms with capacity and equipment. Rooms are referenced in courses, lessons, events, and the Interessenten pipeline.

- **Instrument management** (`Instrumente`): CRUD for instruments with emoji, multilingual name (de/en/tr), and active/inactive status. Per-school — only shows instruments of the current school in course creation.

- **Schedule** (`Stundenplan`): Shared by admin, teacher, parent, schueler, vorstand (each via their own route, all render the same component). Two views: week grid (7–22 Uhr, 60px/h, timezone-aware) and list view. Colour-coded by course type. Events also appear inline. Teachers can mark lessons done/cancelled directly from the schedule.

- **Repertoire**: Global piece library (`Repertoire.jsx`) plus per-course and per-event repertoire (`KursRepertoire`, `EventRepertoire`). Pieces have: title, composer, key, tempo, YouTube link, lyrics (**Markdown** format, rendered via `marked`), chords (ChordPro format), and files (`stueck_dateien` with types `noten`/`liedtext`/`audio` and optional `stimme` voice part: soprano/alto/tenor/bass). Piece status: `aktuell`, `geplant`, `abgeschlossen`, `archiviert`.

- **Piece detail** (`StueckDetail`, `src/pages/lehrer/StueckDetail.jsx`):
  - ChordPro chords with live transposition (±semitone, SHARP/FLAT arrays)
  - PDFs inline via signed URL iframe; audio playback; YouTube embed
  - Per-voice file filtering (stimme: sopran/alt/tenor/bass)
  - **MD/Plain-Toggle**: Pill-Button (MD | Plain) in der Liedtext-Toolbar, im Vollbild und in Unterrichtsmodus/SchuelerSession. Wahl pro Stück wird in `stuecke.liedtext_md` (DB-Spalte) gespeichert (Default: `true` = Markdown). MD → `dangerouslySetInnerHTML + marked.parse`; Plain → `<pre whiteSpace:pre-wrap>`.
  - Editor hat **Vorschau-Toggle** (Bearbeiten ↔ Vorschau) und einen `MarkdownTooltip`-Cheatsheet (## Refrain, ### Strophe, **fett**, *kursiv*, ---, > blockquote)
  - **PDF export**: öffnet Bestätigungs-Modal mit Logo-Vorschau; Logo aus `schule.logo_url` wird ins Drucklayout eingebettet. PDF exportiert immer als Markdown (unabhängig vom Toggle).
  - **ZertifikatModal** (`src/components/ZertifikatModal.jsx`): generates a certificate PDF for a student's course completion.

- **Events** (`Events`): Types: konzert, vorspiel, pruefung, veranstaltung, vorstandssitzung, sonstiges. Admin creates events, manages participant list (invites by profile), participants RSVP (yes/no). Events have optional end time, location, room, and public flag. Each event has its own repertoire (`EventRepertoire`). Vorstand users see all events of their school.

- **Vorstandsmodul** (`src/pages/vorstand/`): Board-member module accessible to `vorstand`, `admin`, `superadmin`.
  - `Dashboard.jsx` — KPIs (open tasks, goals, protocols, next session) + student tiles (courses, upcoming lessons).
  - `Ziele.jsx` — Annual/quarterly goals with collapsible tasks. Status cycles offen → in_bearbeitung → erledigt. Responsible person dropdown shows all vorstand/admin/superadmin of the same school.
  - `Protokolle.jsx` — Meeting protocols with attendee chips, decisions field, file attachments (bucket `vorstand-dateien`), and optional link to a `vorstandssitzung` event.
  - `FAQ.jsx` — FAQ page for vorstand role.
  - Admin dashboard also shows Vorstandsmodul KPIs (open/in-progress/done tasks, goal progress, protocol count).

- **Prospects** (`Interessenten`): Pipeline for new sign-ups with statuses `interessent` → `probe`. Stores desired instrument, preferred teacher, trial-lesson date/room, and notes.

- **Attendance**: Teachers mark per-lesson attendance (anwesend/abwesend/entschuldigt/zu_spaet) for each student. Attendance can be re-edited after recording (lessons with status `stattgefunden` show an edit button). Students see their own attendance history with rate. Auto-recorded when a live session ends. Students can self-report excused absences (`INSERT`/`DELETE` own `anwesenheit` rows with `status = 'entschuldigt'`).

- **Profile** (`ProfilSeite`): Any user can edit their name, phone, address, birthday, change password. Members see/download their documents (uploaded by admin). Accessible via role-specific `/[role]/profil` routes or the shared `/profil`.

- **Einstellungen** (`src/pages/Einstellungen.jsx`): Dedicated settings page for all authenticated users at `/einstellungen`. Sections: Sprache & Erscheinungsbild (theme, dark mode, large-font accessibility mode, language), E-Mail-Benachrichtigungen (per-event toggles), Push-Benachrichtigungen (Web Push subscribe/unsubscribe with per-type toggles, requires `VITE_VAPID_PUBLIC_KEY`), iCal-Kalender (copy/regenerate token), DSGVO (Daten exportieren via `meine_daten_exportieren()` → JSON download, Konto löschen via `mein_konto_loeschen()`), Onboarding-Tour zurücksetzen.

- **Schüler-Dateien** (`src/pages/schueler/Dateien.jsx`): Students view and download documents uploaded for them by admin (from `mitglied-dateien` bucket). Types: Aufnahmeformular, Vertrag, SEPA, Einverständnis, Sonstiges.

- **FAQ** (`src/pages/schueler/FAQ.jsx`, `src/pages/vorstand/FAQ.jsx`): Role-specific FAQ pages for schueler and vorstand roles.

- **Beamer** (`src/neu/seiten/Beamer.jsx`): Public fullscreen display at `/beamer` (new design, always dark). Shows a 4-char code + QR; the teacher connects from the live lesson and pushes piece + view (liedtext MD/Plain, ChordPro, Noten, YouTube). Font size via −/+ or from the teacher; fullscreen button.

- **Nachrichten** (`src/pages/Nachrichten.jsx`): Messaging for all roles. Three message types: `direkt` (direct 1:1), `broadcast` (school-wide), `kurs` (course group). The same component serves admin, lehrer, schueler, and eltern routes. Features: unread badge in the sidebar nav, compose modal (select type → recipient/course → subject + body), message list with sender avatar/role chip, read-receipt tracking via `nachricht_gelesen`, soft-delete per user (`nachricht_geloescht`). Mobile-optimised: stack navigation (list → detail → compose), bottom-sheet compose. Desktop: persistent popup (bottom-right, hover). Admins and teachers can send all types; students and parents receive only.

- **Impressum / Datenschutz / Lizenzen**: Public static pages, no auth required.

- **Not yet implemented** (placeholder routes): Eltern Dashboard, Dateien (eltern), Veranstaltungen (eltern).

### Shared components

- `src/components/Modal.jsx` — shared modal wrapper used across the app
- `src/components/AufnahmeantragModal.jsx` — Aufnahmeantrag PDF generation modal
- `src/components/KursantragModal.jsx` — Kursanmeldung PDF generation modal
- `src/components/ZertifikatModal.jsx` — certificate PDF generation modal
- `src/components/OnboardingModal.jsx` — welcome tour modal shown on first login (can be reset via Einstellungen)
- `src/components/OrtAutocomplete.jsx` — address autocomplete using OpenStreetMap Nominatim API
- `src/components/WhatsNewModal.jsx` — "What's new" modal shown after version bump
- `src/components/layout/OfflineBanner.jsx` — offline status indicator banner

### Supabase tables

**Core:**
- `profiles` — all users; columns: `id`, `voller_name`, `rolle`, `schule_id`, `sprache`, `telefon`, `adresse`, `geburtsdatum`, `aktiv`, `notizen`, `avatar_url`, `email_benachrichtigungen` (jsonb), `kalender_token` (uuid, unique), `kann_kurse_anlegen` (boolean, default false), `thema` (text, default `'klassik'`), `dark_mode` (boolean, default false), `letzte_schule_id` (uuid), `iban`, `bic`, `kontoinhaber`, `zahlungsweise` (text, CHECK: sepa/ueberweisung/bar), `zahlungsrhythmus` (text, CHECK: monatlich/quartalsweise/halbjaehrlich/jaehrlich), `mitgliedsbeitrag` (numeric 8,2), `erziehungsberechtigter_name`, `erziehungsberechtigter_telefon`, `erziehungsberechtigter_email`, `erstellt_am`, `aktualisiert_am`
- `schulen` — one row per school; columns: `id`, `name`, `adresse`, `telefon`, `email`, `website`, `logo_url`, `logo_url_dark` (dark-mode Logo), `farbe`, `sprachen[]`, `aktiv`, `erstellt_am`, `zeitzone` (default `'Europe/Berlin'`), `inventar_prefix` (default `'INV'`), `kuendigungsfrist` (text), `steuernummer`, `ustid`, `rechtsform` (CHECK: einzelperson/gbr/ev/ggmbh/gmbh/ug/sonstiges), `vereinsreg_nr`, `vereinsreg_gericht`, `ist_gemeinnuetzig` (boolean), `finanzamt`, `freistellungsbescheid_datum` (date), `hat_ki_extraktion` (boolean, Feature-Gate KI-Rechnungserkennung), `anthropic_api_key` (text, schulspezifischer Anthropic Key für KI-Extraktion), `rechnungen_prefix`, `rechnungen_zaehler`
  - RLS: SELECT open to all authenticated; UPDATE via `schulen: sadmin` (superadmin, all ops) + `schulen: admin update` (admin/superadmin for own school)
- `eltern_schueler` — parent↔student join (`eltern_id`, `schueler_id`)

**Multi-Tenancy:**
- `schul_mitgliedschaften` — user↔school membership with role (`user_id`, `schule_id`, `rolle`)
- `schul_einladungen` — invitation tokens (`token`, `schule_id`, `rolle`, `email`, `erstellt_von`, `eingeladen_am`, `eingeloest_am`)

**Courses & Lessons:**
- `unterricht` — courses; `typ` enum: `einzel/gruppe/chor/ensemble`; `abrechnungs_typ`: `einzeln/paket/pauschale`; has `wochentag`, `uhrzeit_von/bis` (time without timezone — stored as local school time), `raum_id`, `instrument_id`, `farbe`
- `unterricht_lehrer` — teacher↔course join (`lehrer_id`, `unterricht_id`, `rolle`)
- `unterricht_schueler` — student↔course join (`schueler_id`, `unterricht_id`, `status`)
- `stunden` — individual lessons; `beginn`/`ende` as `timestamptz` (UTC); `status` enum `termin_status`: `geplant/stattgefunden/abgesagt/verschoben`; `notizen`, `hausaufgaben`, `raum_id` (optional override)
- `stunden_lehrer` — lesson↔teacher join (for co-teachers)
- `anwesenheit` — per-student attendance; `status`: `anwesend/abwesend/entschuldigt/zu_spaet`
- `instrumente` — per-school instruments with emoji and multilingual names (`name_de`, `name_en`, `name_tr`)
- `lehrer_instrumente` — teacher↔instrument join
- `pakete` — lesson packages per student/course

**Repertoire:**
- `stuecke` — pieces; `titel`, `komponist`, `tonart`, `tempo`, `youtube_url`, `spotify_url`, `liedtext` (Markdown), `notizen` (ChordPro akkorde), `liedtext_md` (boolean, default true — per-piece MD/Plain toggle state), `takt`, `anmerkungen`, `erstellt_von`
- `unterricht_stuecke` — course↔piece join (`status`, `reihenfolge`)
- `event_stuecke` — event↔piece join
- `stueck_dateien` — files per piece; `typ`: `noten/liedtext/audio`; `stimme`: `sopran/alt/tenor/bass` (nullable)

**Events:**
- `events` — `typ` enum `event_typ`: `konzert/vorspiel/pruefung/veranstaltung/vorstandssitzung/sonstiges`; `oeffentlich` bool; `beginn`/`ende` as `timestamptz`; `erstellt_von` (FK → profiles) — Lehrer-RLS: nur eigene Events editierbar
- `event_teilnehmer` — RSVP; column `zusage` of type `zusage_status` enum: `offen/zugesagt/abgesagt`
- `unterricht_sessions` / `session_teilnehmer` / `session_reaktionen` — live teaching session data; sessions can be `oeffentlich` (guest participants with `gast_name`)

**Misc:**
- `raeume` — rooms with capacity and equipment
- `interessenten` — prospect pipeline
- `mitglied_dateien` — per-member documents (Aufnahmeformular, Vertrag, SEPA, Einverständnis)
- `dateien` — generic file attachments (schueler_id, typ, bucket_pfad)
- `nachrichten` — messages; `typ` (`nachricht_typ` enum): `direkt/broadcast/kurs`; `kurs_id` uuid (nullable, FK → `unterricht`); `gesendet_von`, `empfaenger_id` (nullable for broadcast/kurs), `betreff`, `inhalt`, `schule_id`
- `nachricht_gelesen` — read receipts (`nachricht_id`, `user_id`, `gelesen_am`)
- `nachricht_geloescht` — soft-delete per user (`nachricht_id`, `user_id`, `geloescht_am`)
- `rechnungen` — invoices; `rechnungsnummer` (auto via Trigger), `ausgestellt_am`, `faellig_am`, `bezahlt_am`, `betrag`, `steuersatz` (numeric 4,2, default 0), `typ` (mitgliedsbeitrag/freitext), `positionen` (jsonb), `zahlungsweg` (ueberweisung/sepa/bar/sonstiges), `schueler_id` (nullable, FK → profiles ON DELETE SET NULL), `debitor_id` (FK → debitoren), `empfaenger_name`/`empfaenger_adresse` (Freitext-Fallback), `empfaenger_snapshot`/`schule_snapshot`/`steuer_hinweis_snapshot` (GoBD-Snapshots bei INSERT), `storniert_am`/`storniert_von`. **GoBD §239**: kein DELETE erlaubt; `rechnung_unveraenderlich_trigger` blockiert nachträgliche Änderungen an Rechnungsfeldern (nur `bezahlt_am`, `zahlungsweg`, `storniert_*` änderbar)
- `ausgaben` — eingehende Rechnungen/Kosten; `empfaenger`, `betrag`, `kategorie` (gehalt/miete/material/versicherung/sonstiges), `belegnummer`, `faellig_am`, `bezahlt_am`, `zahlungsweg`, `kreditor_id` (FK → kreditoren), `lieferanten_rechnung_nr`, `rechnungsdatum`, `beleg_pfad` (Storage-Pfad in `ausgaben-dateien`), GoBD-Stornierung; RLS: admin/superadmin; kein DELETE
- `debitoren` — Kundenstamm für ausgehende Rechnungen (Mitglieder, externe Firmen, Veranstalter); `name`, `adresse`, `email`, `telefon`, `ustid`, `iban`, `bic`, `notizen`, `profil_id` (FK → profiles); RLS: admin/superadmin
- `kreditoren` — Lieferantenstamm für eingehende Rechnungen (Vermieter, Lehrer/Honorar); `name`, `adresse`, `email`, `telefon`, `ustid`, `iban`, `bic`, `kategorie` (gehalt/miete/material/versicherung/sonstiges); RLS: admin/superadmin
- `push_subscriptions` — Web Push subscription endpoints per user
- `kalender_tokens` — legacy token table (token management now via `kalender_token` column in `profiles`)

**Vorstand:**
- `vorstand_ziele` — annual/quarterly goals; `status`: `offen/in_bearbeitung/erledigt`
- `vorstand_aufgaben` — tasks linked to goals; `status`: `offen/in_bearbeitung/erledigt`
- `vorstand_protokolle` — meeting protocols with `teilnehmer_ids[]`, `beschluesse`, `inhalt`, optional `event_id`
- `vorstand_protokoll_dateien` — file attachments for protocols

**Inventar:**
- `inventar_kategorien` — per-school categories with `icon` and `name`; RLS: admin/superadmin/vorstand
- `inventar` — inventory items; `zustand` enum `inventar_zustand`: `neu/gut/gebraucht/defekt`; `inventarnummer` auto-generated via trigger (`inventar_prefix` from `schulen` + zero-padded `laufnummer`)

**View:**
- `mitglieder_mit_email` — joins `profiles` with `auth.users` to expose `email` + all payment/guardian fields; used by `Mitgliederverwaltung`; defined in `seed.sql` (not in migrations — must stay in seed); `security_invoker = false` so `auth.users` is readable; updated by migration `20260512000004` to include Zahlungsdaten columns

**Storage buckets:**
| Bucket | Public | Zweck |
|--------|--------|-------|
| `avatare` | ✓ | Profile pictures |
| `stueck-dateien` | ✗ | Piece PDFs and audio |
| `kurs-dateien` | ✗ | Course files |
| `schueler-dateien` | ✗ | Student files |
| `mitglied-dateien` | ✗ | Member documents (Aufnahmeformular etc.) |
| `vorstand-dateien` | ✗ | Board meeting protocol attachments |
| `ausgaben-dateien` | ✗ | Belege/Rechnungen für Ausgaben (Invoice Capture) |
| `event-bilder` | ✗ | Titelbilder (Plakat/Flyer) für Veranstaltungen |

**Enum types:**
| Enum | Values |
|------|--------|
| `user_rolle` | `superadmin, admin, lehrer, schueler, eltern, vorstand` |
| `unterricht_typ` | `einzel, gruppe, chor, ensemble` |
| `abrechnungs_typ` | `einzeln, paket, pauschale` |
| `termin_status` | `geplant, stattgefunden, abgesagt, verschoben` |
| `event_typ` | `konzert, vorspiel, pruefung, veranstaltung, sonstiges, vorstandssitzung` |
| `zusage_status` | `offen, zugesagt, abgesagt` |
| `sprache` | `de, en, tr` |
| `nachricht_typ` | `direkt, broadcast, kurs` |
| `inventar_zustand` | `neu, gut, gebraucht, defekt` |
| `datei_typ` | `noten, liedtext, audio, musicxml` |

Note: `zahlungsweise` and `zahlungsrhythmus` are plain `text` columns with CHECK constraints, not PostgreSQL enums.

**Database functions (all SECURITY DEFINER unless noted):**
| Function | Returns | Purpose |
|----------|---------|---------|
| `meine_rolle()` | `user_rolle` | Calling user's role — used in RLS to avoid recursion |
| `meine_schule_id()` | `uuid` | Calling user's active school (`letzte_schule_id`) — used in RLS policies |
| `meine_schule()` | `uuid` | Alias for `meine_schule_id()` — older policies |
| `create_user(email, passwort, name, rolle, schule_id)` | `uuid` | Creates auth.users row + profile in one transaction |
| `delete_auth_user(user_id)` | `void` | Deletes from auth.users (cascades to profile) |
| `admin_set_password(user_id, passwort)` | `void` | Sets password without confirmation email |
| `admin_set_email(user_id, email)` | `void` | Sets email without confirmation email |
| `dashboard_stats(schule_id)` | `jsonb` | All admin KPI values in one call |
| `stunden_generieren(unterricht_id, von, bis)` | `integer` | Generates weekly lesson rows for a course; uses school `zeitzone` via `AT TIME ZONE` so times are stored correctly as UTC |
| `create_unterricht(...)` | `uuid` | Creates course + generates initial lessons |
| `anwesenheit_erfassen(schueler[], stunde_id)` | `void` | Bulk-records attendance |
| `mein_stundenplan(von, bis)` | `TABLE` | Personal schedule RPC |
| `raum_belegung(raum_id, von, bis)` | `TABLE` | Room occupancy check |
| `ist_lehrer_von_schueler(schueler_id)` | `boolean` | RLS helper |
| `ist_lehrer_von_unterricht(unterricht_id)` | `boolean` | RLS helper |
| `ist_elternteil_von(schueler_id)` | `boolean` | RLS helper |
| `paket_stunde_verbrauchen(schueler_id, unterricht_id)` | `boolean` | Deducts one from package |
| `get_or_create_kalender_token(user_id)` | `text` | Gets or generates iCal token |
| `session_starten(unterricht_id, stunde_id)` | `TABLE` | Starts live teaching session |
| `session_beitreten(join_code)` | `uuid` | Student/guest joins session by code |
| `session_beenden(session_id)` | `void` | Ends session, auto-records attendance |
| `session_praesentation_wechseln(session_id, ...)` | `void` | Changes active view in session |
| `session_bereinigen()` | `void` | Cleans up old sessions (called by pg_cron daily 03:00 UTC) |
| `handle_new_user()` | `trigger fn` | Creates `profiles` row on `auth.users` INSERT — bound via `on_auth_user_created` trigger |
| `nutzer_schulen(user_id)` | `TABLE` | Superadmin: list/manage school memberships for any user |
| `mein_konto_loeschen()` | `void` | DSGVO Art. 17 — self-service account deletion; deletes own `auth.users` row (cascades to profile) |
| `meine_daten_exportieren()` | `jsonb` | DSGVO Art. 15 — exports user's personal data (profil, courses, attendance, messages, event RSVPs) as JSON |

**pg_cron jobs:**
| Job name | Schedule | Purpose |
|----------|----------|---------|
| `session-cleanup` | `0 3 * * *` (03:00 UTC) | Deletes ended sessions >30 days old, orphaned active sessions >24h |
| `stunden-erinnerung-taeglich` | `0 17 * * *` (17:00 UTC = 18/19 Uhr DE) | Triggers `stunden-erinnerung` Edge Function to send lesson reminders |

### Migrations

Migration files in `supabase/migrations/` — applied in filename order by `supabase db reset`:

| File | Inhalt |
|------|--------|
| `20240101000000_schema.sql` | Complete initial schema |
| `20260428000000_email_benachrichtigungen.sql` | `email_benachrichtigungen` column on profiles |
| `20260428000001_admin_set_email.sql` | `admin_set_email()` function |
| `20260428000002_fix_stunden_colehrer_rls.sql` | Fix stunden RLS for co-teachers |
| `20260428000003_vorstand_enums.sql` | Adds `vorstand` to `user_rolle`, `vorstandssitzung` to `event_typ` — **separate file** because PostgreSQL cannot use a new enum value in the same transaction it was added |
| `20260428000004_vorstand_schema.sql` | Vorstand tables, `meine_schule_id()`, RLS policies, storage policies |
| `20260503000000_schulen_admin_update_und_zeitzone.sql` | `zeitzone` column on schulen, `schulen: admin update` policy |
| `20260503000001_ical_kalender.sql` | `kalender_token` column on profiles, RLS policies for public event RSVPs |
| `20260504000000_fix_stunden_generieren_zeitzone.sql` | Fixes `stunden_generieren` to use school timezone via `AT TIME ZONE` — previously stored times as UTC causing a 2h display offset |
| `20260505000000_nachrichten_kurs_enum.sql` | Adds `kurs` to `nachricht_typ` enum — **separate file** because PostgreSQL cannot use a new enum value in the same transaction it was added |
| `20260505000001_nachrichten_kurs_schema.sql` | Adds `kurs_id` column + index to `nachrichten`; updates RLS read policy to include course participants (via `unterricht_schueler` + `unterricht_lehrer`) |
| `20260505000002_inventar_prefix.sql` | Adds `inventar_prefix` column to `schulen` (default `'INV'`) |
| `20260505000003_inventar_schema.sql` | Inventar-Modul: `inventar_zustand` enum, `inventar_kategorien` table, `inventar` table with auto-numbering trigger (`inventar_nummer_vergeben`), RLS policies |
| `20260505000004_storage_policies.sql` | Storage-Policies für alle Buckets (avatare, stueck-dateien, kurs-dateien, schueler-dateien, mitglied-dateien) — idempotent via `DO $$ BEGIN … EXCEPTION WHEN duplicate_object THEN NULL; END $$` |
| `20260505000005_lehrer_kurse_anlegen.sql` | `kann_kurse_anlegen` boolean column on `profiles` (default false) — controls whether a teacher can create courses |
| `20260505000006_session_cleanup.sql` | `session_bereinigen()` function + `pg_cron` job (daily 03:00 UTC) — deletes ended sessions after 30 days, orphaned active sessions after 24h |
| `20260505000007_anwesenheit_schueler_absagen.sql` | RLS policies allowing students to self-report excused absences (`INSERT`/`DELETE` own `anwesenheit` rows with `status = 'entschuldigt'`) |
| `20260506000000_performance_indexes.sql` | Composite and single-column indexes on `nachrichten`, `nachricht_gelesen`, `stueck_dateien`, `unterricht_stuecke`, `stunden`, `mitglied_dateien`, `instrumente` |
| `20260506000001_public_sessions.sql` | Public/guest teaching sessions: `oeffentlich` flag on `unterricht_sessions`, nullable `profil_id` + `gast_name` on `session_teilnehmer`, updated `session_starten` and `session_beitreten` RPCs, anon RLS policies |
| `20260506000002_fix_anon_stuecke_policy.sql` | Fixes anon `stuecke` read policy — checks `unterricht_sessions.aktuelles_stueck` directly instead of via `unterricht_stuecke` (which has no anon policy) |
| `20260508000000_profil_einstellungen.sql` | `thema` (text, default `'klassik'`) and `dark_mode` (boolean, default false) columns on `profiles` — persists UI settings across devices |
| `20260508000001_fix_vorstand_events_rls.sql` | Fixes RLS so `vorstand` can read all events of their own school and manage their RSVP; also fixes `event_teilnehmer` read policy |
| `20260508000002_nachricht_geloescht.sql` | `nachricht_geloescht` table — soft-delete per user for messages (`nachricht_id`, `user_id`, `geloescht_am`); RLS: only own rows |
| `20260509000000_v2_multi_tenant.sql` | V2 Multi-Tenancy: `schul_mitgliedschaften` table (user↔school membership with role), `schul_einladungen` table (invitation tokens), `letzte_schule_id` column on `profiles`, public route `/einladung/:token`, `SchulWaehler` screen, `meine_schule_id()` now reads `letzte_schule_id` |
| `20260509000001_fix_school_rls.sql` | RLS fix: admin/superadmin see only data of their active school (uses updated `meine_schule_id()`) |
| `20260509000002_fix_remaining_rls.sql` | RLS fix: `raeume`, `instrumente`, `interessenten`, `events` tables constrained to school boundary |
| `20260510000000_fix_cross_school_data_isolation.sql` | RLS fix: `stunden`, `mitglieder_mit_email` view, and `stunden_lehrer` were leaking data across schools for admin/superadmin |
| `20260510000001_superadmin_membership_mgmt.sql` | `nutzer_schulen(user_id)` RPC — superadmin can list/manage school memberships for any user |
| `20260510000002_fix_student_school_isolation.sql` | RLS fix: students/parents no longer see courses/events from other schools after school-switch (`unterricht_schueler`, `eltern_schueler`, `event_teilnehmer` policies now check school boundary) |
| `20260510000003_fix_us_rls_recursion.sql` | RLS fix: `unterricht_schueler` policies removed circular reference back into `unterricht` (caused RLS recursion → courses invisible) |
| `20260510000004_fix_lehrer_schule_filter.sql` | RLS fix: `unt: lesen` teacher path lacked school filter — teacher in school A as lehrer could still see school A courses after switching to school B as schueler |
| `20260512000000_konto_loeschen.sql` | `mein_konto_loeschen()` RPC — DSGVO Art. 17 self-service account deletion |
| `20260512000001_daten_exportieren.sql` | `meine_daten_exportieren()` RPC — DSGVO Art. 15 data export as JSON (profil, courses, attendance, messages, events) |
| `20260512000002_stunden_erinnerung_cron.sql` | `pg_cron` job `stunden-erinnerung-taeglich` (daily 17:00 UTC) — calls `stunden-erinnerung` Edge Function |
| `20260512000003_zahlungsdaten.sql` | 9 new columns on `profiles`: `iban`, `bic`, `kontoinhaber`, `zahlungsweise`, `zahlungsrhythmus`, `mitgliedsbeitrag`, `erziehungsberechtigter_name/telefon/email` |
| `20260512000004_mitglieder_view_zahlungsdaten.sql` | Updates `mitglieder_mit_email` view to include the new Zahlungsdaten columns |
| `20260514000000_stuecke_liedtext_md.sql` | `liedtext_md` boolean column on `stuecke` (default `true`) — persists per-piece MD/Plain toggle state in DB instead of localStorage |
| `20260514000001_fix_handle_new_user_trigger.sql` | **Critical bugfix**: binds `on_auth_user_created` trigger on `auth.users` — the `handle_new_user()` function existed but the trigger was never created, so no `profiles` row was inserted for users created via `auth.admin.createUser()` (e.g. `accept-invitation` Edge Function) |
| `20260514000002_schulen_kuendigungsfrist.sql` | `kuendigungsfrist` text column on `schulen` |
| `20260515000000` … `20260515000006` | Abo-Pläne: `abo_plan` enum + Limits-Spalten auf `schulen`, Feature-Gates `hat_vorstand`/`hat_inventar`, User-Limit-Check-Funktion, Stats-Plan |
| `20260516000000_stuecke_takt_anmerkungen.sql` | `takt` (text) und `anmerkungen` (text) Spalten auf `stuecke` |
| `20260516000001_interessenten_pipeline_enum.sql` | Neue Enum-Werte `kontaktiert`, `angebot`, `verloren` für `schueler_status` — **separate Datei** wegen PostgreSQL Enum-Einschränkung |
| `20260516000002_interessenten_verlauf.sql` | `interessenten_verlauf` Tabelle für CRM-Aktivitäts-Timeline (Trigger: Statuswechsel, Probe-Termine, Daten-Edits werden automatisch geloggt); RLS: lehrer darf lesen, admin/superadmin darf schreiben |
| `20260516000003_rechnungen_rechtlich.sql` | §14 UStG Rechnungsnummer (atomarer Trigger), GoBD `storniert_am/von`, §4 Nr. 21 UStG `steuer_hinweis`; `rechnungen_prefix`/`rechnungen_zaehler` auf `schulen` |
| `20260516000004_rechnungen_freitext.sql` | `typ` (mitgliedsbeitrag/freitext) und `positionen` (jsonb) auf `rechnungen` |
| `20260516000005_ausgaben.sql` | `ausgaben` Tabelle (Kreditoren): Empfänger, Betrag, Kategorie (gehalt/miete/material/versicherung/sonstiges), Belegnummer, Fälligkeit, GoBD-Stornierung; RLS: admin/superadmin |
| `20260516000006_datei_typ_musicxml.sql` | Neuer Enum-Wert `musicxml` für `datei_typ` — **separate Datei** wegen PostgreSQL Enum-Einschränkung |
| `20260516000010_schulen_logo_dark.sql` | `logo_url_dark` Spalte auf `schulen` — alternatives Logo für Dark Mode |
| `20260517000000_rechnungen_gobdfix.sql` | GoBD §239 + §14 UStG: `steuernummer`/`ustid` auf `schulen`; `ausgestellt_am`, `schule_snapshot`, `empfaenger_snapshot`, `zahlungsweg` auf `rechnungen`; Trigger `rechnungsnummer_vergeben` erstellt Snapshots bei INSERT; granulare RLS ohne DELETE für `rechnungen` und `ausgaben` |
| `20260517000001_schulen_rechtsform.sql` | Rechtliche Stammdaten auf `schulen`: `rechtsform`, `vereinsreg_nr`, `vereinsreg_gericht`, `ist_gemeinnuetzig`, `finanzamt`, `freistellungsbescheid_datum`; Trigger-Update für erweiterten Schul-Snapshot |
| `20260517000002_debitoren_table.sql` | `debitoren` Tabelle — Kundenstamm für ausgehende Rechnungen; RLS: admin/superadmin |
| `20260517000003_kreditoren_table.sql` | `kreditoren` Tabelle — Lieferantenstamm für eingehende Rechnungen; RLS: admin/superadmin |
| `20260517000004_rechnungen_debitor_fk.sql` | `debitor_id` FK auf `rechnungen`; `schueler_id` nullable; Trigger-Update: Empfänger-Snapshot aus Debitor ODER Profil ODER Freitext; RLS-Anpassung für nullable `schueler_id` |
| `20260517000005_ausgaben_kreditor_fk.sql` | `kreditor_id` FK auf `ausgaben`; `lieferanten_rechnung_nr`, `rechnungsdatum` Spalten |
| `20260517000006_ausgaben_beleg.sql` | `beleg_pfad` auf `ausgaben`; neuer privater Storage-Bucket `ausgaben-dateien` inkl. RLS-Policies |
| `20260517000007_schulen_ki_extraktion.sql` | `hat_ki_extraktion` boolean Feature-Gate auf `schulen` (default false) |
| `20260517000008_schulen_anthropic_key.sql` | `anthropic_api_key` auf `schulen` — schulspezifischer Key für KI-Rechnungserkennung |
| `20260517000009_rechnungen_simplifiziert.sql` | `empfaenger_name`/`empfaenger_adresse` Freitext-Fallback + `steuersatz` auf `rechnungen`; Trigger-Update: `logo_url` im Schul-Snapshot |
| `20260517000010_rechnungen_fk_set_null.sql` | DSGVO Art. 17: FK `rechnungen.schueler_id` von ON DELETE CASCADE auf ON DELETE SET NULL — Rechnungen bleiben bei Kontolöschung erhalten |
| `20260517000011_rechnung_unveraenderlich.sql` | GoBD §239 Trigger `rechnung_unveraenderlich_trigger` — blockiert nachträgliche Änderung von Rechnungsfeldern (Betrag, Positionen, Empfänger etc.); nur `bezahlt_am`, `zahlungsweg`, `storniert_*` änderbar |
| `20260517000012_fix_lehrer_events_rls.sql` | RLS-Fix Events: Lehrer sehen nur öffentliche Events, selbst erstellte Events oder Events wo sie Teilnehmer sind; `vorstandssitzung` grundsätzlich ausgeblendet für Lehrer |
| `20260517000013_stuecke_spotify_url.sql` | `spotify_url` Spalte auf `stuecke` |
| `20261027000000_security_haertung.sql` | Sicherheits-Härtung: `handle_new_user` ignoriert `rolle` aus user_metadata, Trigger `profil_schutz` (keine Selbst-Eskalation von rolle/schule), Rollen-/Schulprüfung in Admin-RPCs, Helfer `ist_intern()`/`ist_admin_von_schule()`/`darf_nutzer_verwalten()`. **Kein `REVOKE EXECUTE` auf Funktionen** — Postgres-Image segfaultet bei "permission denied for function"; Zugriff immer per `RAISE` in der Funktion prüfen |
| `20261027000001_fix_prod_drift.sql` | Prod-Drift: entfernt Angreifer-Funktion `escalate_priv()`, stunden-Policies mit Schulfilter (wie dev). `deploy.sh` wendet Migrationen seitdem transaktional mit `ON_ERROR_STOP` an |
| `20261028000003_profil_neues_design.sql` | `neues_design` auf `profiles` (Opt-in v2.5.0, seit v2.6.0 nicht mehr gelesen) |
| `20261028000004_profil_altes_design.sql` | `altes_design` auf `profiles` (default false) — seit v2.6.0 ist das neue Design (`src/neu/`) Standard für Schüler und Lehrer (`NEU_ROLLEN` in `src/neu/neuRollen.js`); `altes_design = true` schaltet das klassische Design ein |
| `20261106000000_anwesenheit_lesen_kurslehrer.sql` | RLS-Fix `anw: lesen`: Kurslehrer lesen Anwesenheit auch ohne `stunden_lehrer`-Eintrag (z.B. vergangene Stunden nach Lehrerwechsel) |
| `20261106000001_session_kurslehrer.sql` | `session_beenden` und `session_praesentation_wechseln`: auch Kurslehrer und Schul-Admins, nicht nur der Starter; `session_beenden` meldet fehlende Berechtigung jetzt als Fehler |
| `20261118000000_mitglieder_view_zugriff.sql` | **Datenschutz-Fix**: `mitglieder_mit_email` (security_invoker=false) filterte nur nach Schule — alle Nutzer konnten IBAN/E-Mail/Geburtsdatum aller Mitglieder lesen. Jetzt: eigene Zeile, Admin der Schule, Lehrer eigener Schüler (wie `profiles: lesen`) |
| `20261118000001_daten_export_vollstaendig.sql` | `meine_daten_exportieren()` um E-Mail, Notizen, Zahlungsdaten, Erziehungsberechtigte, Dokumente, Rechnungen ergänzt |
| `20261118000002_mitglied_angaben_selbst.sql` | `profil_schutz`: Mitglieder dürfen `mitgliedsbeitrag`/`zahlungsrhythmus`/`notizen` nicht selbst ändern (Mitglieder tragen Bankdaten seit v2.9.7 selbst ein); legte außerdem `sepa_mandat_am` an |
| `20261118000003_sepa_mandat_entfernen.sql` | Entfernt `sepa_mandat_am` wieder — SEPA-Mandat wird nicht in Staccato erteilt, den Einzug macht die Schule |
| `20261118000004_lehrer_einladen_dokumente.sql` | `schul_einladungen.unterricht_id`; `einladung_versenden(email, rolle, unterricht_id DEFAULT NULL)` — Lehrer dürfen Schüler in eigene Kurse einladen, bekannte Schulmitglieder werden direkt aufgenommen; `einladung_annehmen`/`accept-invitation` nehmen in den Kurs auf; `mitglied_dateien` + Bucket `mitglied-dateien` schulgebunden via `ist_admin_von_mitglied()`, Lehrer dürfen für eigene Schüler ablegen (`ist_lehrer_von_mitglied()`); `seed.sql` mit denselben Storage-Policies |
| `20261118000005_storage_schulgrenzen.sql` | Buckets schulgebunden (vorher: jeder Angemeldete durfte in `stueck-/kurs-/schueler-dateien` alles inkl. Löschen; `vorstand-`/`ausgaben-dateien` schulübergreifend). Erster Ordner = `stueck_id` / `unterricht_id` / `schueler_id` / `schule_id`; Helfer `stueck_schule()`, `kurs_schule()`, `darf_kursdatei()`, `darf_schuelerdatei()`, `darf_vorstandsdatei()`; Tabelle `stueck_dateien` ebenfalls schulgebunden |
| `20261118000006_qr_einchecken.sql` | QR-Einchecken: `anwesenheit.eingecheckt_am`; Tabellen `raum_checkin` (fester Code pro Raum) und `stunde_checkin_codes` (wechselnde Codes aus Live/Beamer, 90 s gültig), beide RLS ohne Policies — Zugriff nur über `raum_checkin_token(raum_id, neu)` (Admin), `checkin_code_erzeugen(stunde_id)` (Lehrkraft/Admin) und `einchecken(art, token)` (Zeitfenster 15 min vor bis 20 min nach Beginn beim Raum-Code, ab 10 min nach Beginn `zu_spaet`; Einträge der Lehrkraft bleiben unangetastet) |
| `20261120000000_event_titelbild.sql` | `events.bild_pfad` + privater Bucket `event-bilder` (Pfad `<schule_id>/<event_id>/…`); Lesen: aktive Schule; Hochladen/Löschen via `darf_eventbild()` (Admin der Schule oder Lehrkraft, die das Event angelegt hat) |
| `20261124000000_tickets_schema.sql` | Ticketverkauf (Konzept als Claude-Docs-Artifact), Datenmodell und Rechte: `ticket_einstellungen`, `ticket_freigaben` (je Veranstaltung „Scannen“/„Kasse“, keine eigene Rolle) direkt durch Admins schreibbar; `ticket_bestellungen`, `tickets`, `ticket_zahlungen`, `ticket_erstattungen`, `ticket_scans` ohne Schreib-Policies (nur über SECURITY-DEFINER-Funktionen). `tickets.code` entsteht erst mit Geldeingang. Events mit Bestellungen sind nicht löschbar — vor dem Löschen `event_hat_tickets()` prüfen; `demo_schule_loeschen` räumt Bestellungen mit ab. Tests: `supabase/tests/tickets.test.sql` |
| `20261124000001_tickets_preis_abendkasse.sql` | `ticket_einstellungen.preis_abendkasse` (null = Normalpreis, nie darunter); an der Abendkasse keine vergünstigten Tickets |
| `20261124000002_tickets_reservieren.sql` | `ticket_info(event)`, `tickets_reservieren(event, anzahl, betrag)` (sperrt `ticket_einstellungen`-Zeile, Server rechnet, abweichender Betrag → `preis_geaendert`; Summe 0 € sofort gültig), `tickets_bereinigen()` + pg_cron `tickets-verfall` (alle 15 min); `sieht_event()` bildet die events-Policies für SECURITY-DEFINER-Funktionen nach — bei Policy-Änderungen mitziehen; `meine_daten_exportieren()` um Ticketbestellungen ergänzt |
| `20261124000003_tickets_kasse.sql` | `ticket_zahlung_bestaetigen` (Admin oder Freigabe „Kasse“ via `darf_kassieren()`; erzeugt die QR-Codes), `tickets_stornieren` und `ticket_erstattung_erfassen` (nur Admin), `ticket_erstattbar`; Zahlungen/Erstattungen werden nur angelegt, nie geändert; Sperrreihenfolge immer zuerst `ticket_einstellungen` |
| `20261124000004_meine_tickets.sql` | `meine_tickets()`: eigene Tickets mit Veranstaltungsdaten und QR-Codes, unabhängig von der aktuellen Sichtbarkeit der Veranstaltung (Seite `/tickets`, QR-Inhalt `staccato:ticket:<code>`) |
| `20261124000005_tickets_frist_tagesende.sql` | `ticket_info()`: Zahlungsfrist endet um 23:59 Schulzeit am letzten Tag (höchstens Verkaufsende/Beginn) |
| `20261124000006_tickets_scannen.sql` | Einlass: `ticket_scannen(event, code, scan_id)` (Admin oder Freigabe „Scannen“ via `darf_scannen()`; gleiche scan_id = gleiches Ergebnis; nur 12 h vor Beginn bis 6 h nach Ende), `meine_scan_events()`; Seite `/einlass`, Freigaben unter Admin → Events → Helfer |
| `20261124000007_tickets_abendkasse.sql` | Abendkasse (3 h vor Beginn bis Ende; Admin oder Freigabe „Kasse“): `abendkasse_verkaufen` (p_vorgang = Bestell-ID, wiederholbar), `abendkasse_kassieren`, `abendkasse_reservierungen`, `meine_kassen_events`; `tickets.an_kasse` = an der Kasse direkt eingelassen, nur diese eingelösten Tickets sind stornierbar; Seite `/kasse` |
| `20261124000008_tickets_einlass_per_name.sql` | `abendkasse_einlassen(bestellung, ticket_ids)`: bezahlte Tickets ohne Handy/Ausdruck per Namen einlassen (nur bei offener Abendkasse); `abendkasse_reservierungen` liefert auch bezahlte, noch nicht eingelöste Tickets (nie Codes) |
| `20261124000009_ticketshop.sql` | Öffentlicher Ticketshop (Unterbau): `ticket_shops` (Adresse, Pflichttexte), `schul_zahlungskonten` (Stripe-Schlüssel je Schule verschlüsselt, RLS ohne Policies — Schlüssel NIE in `schulen`, die ist für alle lesbar), `shop_*`-Funktionen nur intern (`ist_intern()`); Edge Functions `shop` (Gäste), `stripe-webhook` (Signatur, je Schule `?schule=`), `zahlungskonto` (Admin). Benötigt `ZAHLUNG_SCHLUESSEL` (32 Byte base64), `OEFFENTLICHE_API_URL` (Prod), für Live-Schlüssel `STRIPE_LIVE_ERLAUBT=true`. Gesamttest: `supabase/tests/shop-e2e/` |
| `20261124000010_shop_nicht_bar.sql` | Shop-Bestellungen sind nicht bar kassierbar (`ticket_zahlung_bestaetigen` → `nicht_offen`) und stehen während des Bezahlens nicht in `abendkasse_reservierungen` |
| `20261124000011_shop_nachbetreuung.sql` | Shop: `ticket_online_erstattungen` (Auftrag je Vorgang, offen bis Stripe bestätigt), `ticket_bestellungen.auto_erstatten`, `shop_storno_beginnen`/`shop_erstattung_info`/`_fertig`/`_abgelehnt`, `shop_email_aendern` (neuer Link + neue QR-Codes), `shop_nochmal`; Edge Function `shop-verwaltung` (Admins: mail, stornieren, wiederholen). Online bezahlte Tickets nur darüber stornieren |
| `20261124000012_shop_demo.sql` | Shop als Demo mit Stripe-Testschlüssel (auch Prod): `ticket_bestellungen.demo`, Ticketstatus `demo` (zählt nirgends mit, Einlass meldet `demo`), `shop_demo_loeschen(schule)` räumt nur Demo-Bestellungen weg |
| `20261124000013_session_codes_demo_drossel.sql` | Laufende Live-Stunden samt Beitrittscode nur noch für Teilnehmer (`ist_session_teilnehmer()`) und Kurslehrer lesbar (vorher auch ohne Anmeldung); `demo_anfragen` nur noch über die Function, `ip_hash` für die Drossel |
| `20261124000014_stunden_erinnerung_reparieren.sql` | Cron-Auftrag der Stunden-Erinnerung über `http://kong:8000`; Adresse und Kennwort aus dem Vault (`functions_basis`, `internal_secret` – bei neuem `INTERNAL_SECRET` mit ändern, auf dev nicht gesetzt). Prüfen ohne Versand: Header `x-nur-pruefen` |
| `20261125000002_datenschutz.sql` | Bankdaten in `profil_bankdaten` (lesen: eigene; Admins über `mitglieder_mit_email`; schreiben nur `bankdaten_setzen`), Kalender-Schlüssel in `profil_kalender` (nur `mein_kalender_token`). Die alten Spalten in `profiles` sind leer, Trigger leiten Schreibzugriffe alter App-Versionen um. `schulen` nur noch eigene, `raum_belegung` schulgebunden. Tests: `supabase/tests/datenschutz.test.sql` |
| `20261125000001_sumup.sql` | SumUp neben Stripe: `schul_zahlungskonten` mit PK (schule_id, anbieter), `aktiv` = im Shop verwendet (`zahlungskonto_waehlen`), `art` schluessel/oauth; `ticket_bestellungen.anbieter` (Erstattungen immer über den Anbieter der Bestellung); `zahlung_sperren()` gegen doppelte Erstattung/Token-Erneuerung; `sumup_abgleich_liste()` + Cron `sumup-abgleich` (alle 10 min) fängt verlorene Meldungen auf. Functions: `_shared/sumup.ts`, `sumup-webhook`. Tests: `supabase/tests/shop-e2e/sumup.py` |
| `20261125000000_event_loeschen.sql` | `event_loeschen(event, nur_pruefen)`: Admins löschen vergangene Veranstaltungen mit Ticketbestellungen — ohne angenommenes Geld endgültig, sonst `events.geloescht_am` (RESTRICTIVE-Policy blendet überall aus, Zahlungen bleiben als Beleg). SECURITY-DEFINER-Funktionen über `events` müssen `geloescht_am IS NULL` selbst prüfen |
| `20261124000015_konto_dateien_loeschen.sql` | Dateien gelöschter Konten: Trigger auf `auth.users` merkt die Konto-ID in `geloeschte_konten` vor; Cron `konto-dateien-loeschen` (alle 10 min) ruft `stunden-erinnerung` mit `{"aufgabe":"dateien"}` auf, entfernt den Kontoordner in `avatare`, `mitglied-dateien`, `schueler-dateien`, `eigene-dateien`. Neuer Bucket mit Konto-ID als erstem Ordner → in beiden Funktionen ergänzen |
| `20261126000000_ticket_pruefen.sql` | Prüfmodus am Einlass: `ticket_pruefen(event, code)` (Rechte wie `ticket_scannen`, ohne Zeitfenster, entwertet und protokolliert nichts); `meine_scan_events()` liefert `helfer` (Freigabe „Scannen“ → Startseitenkarte „Prüfen und üben“ schon vor dem Einlass). Probe-QR `staccato:probe` wird nur im Browser erkannt |
| `20261128000000_ticket_admin_push.sql` | Trigger `ticket_bestellung_melden`: neue Reservierung/Gratis-Tickets eines Mitglieds und bezahlter Online-Kauf → `send-push` (intern, `x-internal-secret`, Adresse/Kennwort aus dem Vault wie die Stunden-Erinnerung) an die Admins der Schule; Push-Schalter `tickets`. Abendkasse/Kasse melden nichts. Tests: `supabase/tests/benachrichtigungen-e2e/` |
| `20261128000001_ticket_admin_push_weg.sql` | Trigger meldet über `stunden-erinnerung` (Auftrag `ticket_admin`, `ticketMeldung.ts`) statt `send-push` – `send-push` verlangt ein JWT (verify_jwt), interne Aufrufe ohne JWT nur an Functions mit `verify_jwt = false` |
| `20261128000002_demo_schule_loeschen_reparieren.sql` | `demo_schule_loeschen` löscht Konten selbst statt über `delete_auth_user` (das lehnt interne Aufrufe ab → Cron `demo-bereinigen` scheiterte bei Demo-Schulen mit Konten); Interessenten vor Räumen, auch Vorstand/Inventar/Ticket-Einstellungen; Konten mit weiteren Schulen werden umgehängt |
| `20261129000000_geteilte_testkonten.sql` | `geteilte_konten` (RLS ohne Policies): Konten, die viele teilen (Testzugang `schueler@klangwerk.example` für den Play-Test). Trigger auf `auth.users` (Passwort/E-Mail ändern, Löschen), `profiles` (Name, Kontakt, Foto, Erziehungsberechtigte) und `profil_bankdaten` lehnen Änderungen durch das Konto selbst ab. Vor dem Löschen solcher Konten Eintrag entfernen |
| `20261201000000_ticket_zahlart.sql` | Zahlart bei Reservierungen und Abendkasse: `ticket_zahlungen.methode` auch `karte`/`ueberweisung` (ohne `externe_id`, Erstattung nur erfasst wie bar). `ticket_zahlung_bestaetigen`, `abendkasse_kassieren`, `abendkasse_verkaufen` mit `p_methode DEFAULT 'bar'` (alte Signaturen gelöscht); `meine_kassen_events` liefert `kassiert_bar`. Über einen Anbieter erstattet wird nur `stripe`/`sumup` |
| `20261201000001_ticket_zahlart_aendern.sql` | `ticket_zahlart_aendern(bestellung, methode)`: Admins korrigieren die Zahlart einer Zahlung nachträglich (nur zwischen `bar`/`karte`/`ueberweisung`, Betrag bleibt); `ticket_zahlungen.methode_urspruenglich`/`methode_geaendert_am`/`methode_geaendert_von` halten die Änderung fest |
| `20261204000000_personen_namen.sql` | `personen_namen(ids)`: nur Name und Foto für Personen, mit denen man zu tun hat (Absender lesbarer Nachrichten, Empfänger eigener Nachrichten, Lehrkräfte eigener Kurse bzw. der Kurse der Kinder) — `profiles: lesen` gibt Schülern/Eltern nur das eigene Profil, Frontend ergänzt fehlende Namen über `personenNamen()` (`src/neu/daten.js`). Tests: `supabase/tests/personen_namen.test.sql` |
| `20261204000001_papiertickets.sql` | Papiertickets (Vorverkauf von Hand): `ticket_papier` (Nummer je Veranstaltung, Zufallscode, Preise beim Drucken, `frei`/`verkauft`/`gesperrt`; lesen nur Admins, schreiben nur über Funktionen). `papiertickets_anlegen` und `papierticket_sperren` (Admin), `papier_finden` und `papier_verkaufen` (Kasse, `darf_kassieren`, jederzeit bis Ende; `p_vorgang` = Bestell-ID, wiederholbar) → Bestellung `herkunft = 'papier'`, Tickets `gueltig` mit dem aufgedruckten Code. Gedruckt belegt kein Kontingent. `ticket_scannen`/`ticket_pruefen` melden `nicht_verkauft`/`gesperrt` und liefern `papier_nr`/`verguenstigt`; `meine_kassen_events` liefert `papier`. Tests: `supabase/tests/papiertickets.test.sql` |
| `20261204000002_papiertickets_kategorie.sql` | Papiertickets: Kategorie beim Drucken (`papiertickets_anlegen(event, anzahl, p_verguenstigt)`), `ticket_papier.preis` + `verguenstigt` statt beider Preise; `papier_finden` liefert `preis`/`verguenstigt`, `papier_verkaufen` nimmt nur `[{id}]`. Druck: `src/neu/papierDesign.js` (DIN lang 210 × 99 mm mit Titelbild `events.bild_pfad`, drei pro A4 hochkant) |
| `20261204000003_papiertickets_loeschen.sql` | `papiertickets_loeschen(event, ids[])` (Admin, nur `frei`/`gesperrt`) setzt Status `geloescht`: aus Übersicht und Zählung raus, Nummer und Code bleiben belegt (nie neu vergeben); Kasse meldet `geloescht`, Einlass `gesperrt` |

> **Ticketshop:** `VITE_TICKETSHOP` = leer (Admins sehen nichts), `test` (dev) oder `live` (Prod). Functions: `STRIPE_LIVE_ERLAUBT=true` (Prod) erlaubt echte Schlüssel (`rk_live_`); Testschlüssel gehen überall und machen den Shop zur Demo. `ZAHLUNG_SCHLUESSEL`, `OEFFENTLICHE_API_URL`, `STRIPE_LIVE_ERLAUBT` stehen in `config.toml`/`supabase/.env`. Neue Functions und geänderte Secrets kennt der Edge-Container erst nach Neuanlage (`docker restart` reicht nicht). SumUp per OAuth braucht `SUMUP_CLIENT_ID`/`SUMUP_CLIENT_SECRET` (sonst nur API-Schlüssel), Rückadresse `APP_URL/admin/ticketshop/sumup`; `STRIPE_LIVE_ERLAUBT` gilt auch für SumUp. **`supabase secrets set` nie im Projektordner ausführen** – lädt alle Prod-Werte aus `[edge_runtime.secrets]` mit hoch.

**Important — `seed.sql`:** The view `mitglieder_mit_email` is defined in `seed.sql`, not in any migration. It must stay there because views that join `auth.users` cannot use the standard migration flow reliably. `seed.sql` is idempotent (all storage policies use `DO $$ BEGIN...EXCEPTION WHEN duplicate_object THEN NULL; END $$`). Note: migration `20260512000004` also updates this view — both must be kept in sync.

### Android-App

Capacitor 8, Paket `de.staccato.app`, siehe `docs/android.md`. Bauen nur mit `infra/android/bauen.sh` (Docker; Ausgabe `dist-app/`, nie `dist/` = Prod). `window.open`/`a.download`/`navigator.share` ersetzt in der App `src/lib/nativ.js` (neue Seiten brauchen nichts Besonderes); Drucken und Downloads macht `StaccatoPlugin.java`.

### Live Teaching Session

Teacher opens `Unterrichtsmodus` (`/lehrer/kurse/:id/unterrichtsmodus`), which generates a 6-character uppercase code and QR code. Students join at `/session/:code` (`SchuelerSession.jsx`). Communication is bidirectional via Supabase realtime channels: teacher pushes the active piece/view (liedtext, akkorde, noten, audio, youtube), students send emoji reactions (👍👎✋❤️😕). Attendance is auto-recorded when the teacher ends the session. Liedtext is rendered as Markdown (`marked.parse`) in both the teacher view and the student session. Sessions can be `oeffentlich` (guest participants without an account use `gast_name`). The `/beamer` route provides a public fullscreen projector display that can connect to a session by code.

### Theming

`src/themes/themes.js` defines 5 themes (`klassik`, `modern`, `bold`, `kreativ`, `fresh`), each with light and dark variants. `applyTheme()` writes CSS custom properties (`--bg`, `--primary`, `--surface`, `--border`, `--text`, `--text-2`, `--text-3`, `--accent`, `--danger`, `--success`, `--radius`, `--radius-lg`, `--shadow-lg`, etc.) directly onto `document.documentElement`. All components style themselves using these variables. Theme and dark mode persist in `localStorage` and are also saved to `profiles.thema` / `profiles.dark_mode` for cross-device sync.

### i18n

`src/i18n/translations.js` contains flat key→string maps for `de`, `en`, `tr`. The `t(lang, key)` function falls back to `de` then to the raw key. In components, use `const { T } = useApp()` and call `T('key')`. When adding UI text, add all three languages to `translations.js`.

### Page structure pattern

Pages are self-contained: they fetch their own data on mount, manage local state, and render inline-styled JSX. There is no shared data-fetching layer or component library. Reusable UI logic (ChordPro renderer, PdfInline viewer, transposition logic, MarkdownTooltip) is co-located in the files that need it — not extracted into shared utilities.
