# Android-App

Capacitor 8, Paket `de.staccato.app`, Ziel-SDK 36, ab Android 7 (SDK 24). Die Weboberfläche liegt in der App
(kein Nachladen vom Server); neue Versionen kommen über Google Play. Die App spricht mit der Prod-API.

## Bauen

```bash
infra/android/bauen.sh            # Test-APK  → infra/android/ausgabe/staccato-<version>-test.apk
APP_BUILD=1 infra/android/bauen.sh release   # AAB für Google Play
node infra/android/icons.mjs      # Symbole neu erzeugen (aus public/icon-512.png)
```

- Läuft im Docker-Image `staccato-android` (Node 22, JDK 21, Android SDK 36), auf 4 GB/3 Kerne begrenzt. Capacitor 8 braucht Node 22, der Server hat 20.
- Baut mit `.env.prod` nach `dist-app/`; `dist/` und `.env` bleiben unberührt.
- Version aus `package.json`: 2.9.18 → versionCode 2091800 + `APP_BUILD`. Jeder Upload zu Play braucht einen höheren versionCode.
- Release-Schlüssel außerhalb des Repos: `~/.staccato-android/upload.jks` und `schluessel.env` (`KEYSTORE_PASSWORD`, `KEY_ALIAS`, optional `KEY_PASSWORD`). Nie ins Repo (öffentlich). Das alte `android/app/staccato.jks` (Mai 2026) nicht verwenden.

## Release (automatisch)

```bash
./deploy.sh android                 # = infra/android/release.sh main internal
./deploy.sh android main alpha      # andere Spur: internal, alpha (geschlossener Test), beta, production
./deploy.sh android arbeitsordner   # aktuellen Arbeitsordner bauen (nur zum Testen)
```

1. Baut aus einem sauberen Worktree von `main` (wie Prod), nie aus halbfertiger Arbeit.
2. versionCode automatisch: Version aus `package.json`, `APP_BUILD` = nächste freie Nummer nach dem höchsten Code bei Play und in `ausgabe/`.
3. Signiertes AAB → `infra/android/ausgabe/staccato-<version>-<build>.aab`.
4. Mit Dienstkonto: Upload zu Play in die Spur, Versionshinweis (de/en/tr) = neuester Eintrag aus `src/changelog.js`. Solange die App bei Play nie veröffentlicht war, nimmt Play nur Entwürfe an – dann lädt das Skript als Entwurf hoch, und die Version muss in der Play Console einmal freigegeben werden. Ohne Dienstkonto bleibt es beim AAB.

Ablauf bei einem neuen Release: wie gewohnt `./deploy.sh prod` (Web), danach `./deploy.sh android`.

### Automatisch hochladen (Dienstkonto, einmalig)

1. Google Cloud Console → Projekt wählen/anlegen → „Google Play Android Developer API“ aktivieren.
2. IAM → Dienstkonten → neues Konto (ohne Rollen) → Schlüssel → JSON herunterladen.
3. Play Console → Nutzer und Berechtigungen → E-Mail des Dienstkontos einladen, nur für die App Staccato: „Releases verwalten“ (Test-Spuren reichen, Produktion nur wenn gewünscht).
4. JSON auf den Server: `~/.staccato-android/play-dienstkonto.json`, `chmod 600`. Nie ins Repo.
5. Prüfen: `node infra/android/play.mjs hoechster` gibt den höchsten versionCode bei Play aus, `node infra/android/play.mjs status` alle Spuren mit Status.

## Geschlossener Test (Testers Community)

Privates Play-Konto: 12 Tester müssen 14 Tage am Stück im geschlossenen Test (Spur `alpha`) sein. Die Tester kommen
von Testers Community (testerscommunity.com, 14 € je App für 15 Tester, Karte über Stripe, Geld zurück ohne
Produktionsfreigabe). Die 14 Tage laufen ab dem 12. Tester; fallen Tester weg, kann der Zähler zurückspringen.
TesterMob (nur USDT) wurde verworfen, der Tracker dafür bleibt im Code, ist aber aus (siehe unten).

**Testzugang** (die App braucht ein Konto): fiktive „Musikschule Klangwerk“ auf Prod, nur ein Schülerkonto.

```bash
infra/dev/demo-daten.sh prod     # legt die Demo-Schule auf Prod an (erneuter Lauf meldet alle Tester ab)
```

- Zugang: `schueler@klangwerk.example`, Passwort `TESTZUGANG_PASSWORT` in `.env.prod`. Alle anderen Demo-Konten
  haben ein unbekanntes Zufallspasswort. Dieselben Daten unter „App-Zugriff“ für die Google-Prüfung eintragen
  und dem Testerdienst für die Tester mitgeben.
- Das Konto steht in `geteilte_konten` (Migration `20261129000000`): Passwort/E-Mail ändern, Konto löschen,
  Name/Kontaktdaten/Foto und Bankdaten sind gesperrt, Einstellungen gehen. Keine Mails an die `.example`-Adressen.
- Termine der Demo-Schule reichen 8 Wochen ab dem Einspielen.
- Nach dem Test: Schule und Konten löschen (`demo_schule_loeschen`, vorher `geteilte_konten` leeren).

Ablauf:
1. Play Console: Store-Eintrag, Inhaltsbewertung, Datensicherheit, Zielgruppe, Datenschutzerklärung,
   App-Zugriff (Testzugang) ausfüllen.
2. Geschlossener Test (alpha) → Länder (alle, in denen die Tester sind) → Tester: Google Group von Testers Community.
3. `./deploy.sh android main alpha` (Entwurf), Version in der Play Console zur Prüfung senden; Opt-in-Link kopieren.
4. Testers Community: App eintragen, bezahlen, Opt-in-Link und Testzugang angeben.
5. 14 Tage laufen lassen, mindestens ein kleines Update mit `./deploy.sh android main alpha`.
6. Produktionszugriff beantragen.

**TesterMob-Tracker** (nur falls doch TesterMob): `TesterMob.java` in `android/app/src/testermob/` (Nachbau der
TesterMob-Bibliothek, keine fremde .aar), sonst ein leerer Platzhalter aus `src/ohne-testermob/`. Aktiv nur in der
Spur `alpha` und nur mit `~/.staccato-android/testermob.env` (`TESTERMOB_APP_ID=…`). Ohne diese Datei, und in allen
anderen Spuren, ist nichts davon in der App.

## Besonderheiten

- `server.hostname` = `app.staccato-music.de`: Die Dateien der App laufen unter der Web-Adresse, dadurch stimmen alle Links mit `window.location.origin`.
- `src/lib/nativ.js` ersetzt in der App `window.open` (Druckansicht/Datei), Downloads (`a.download`), `navigator.share` und die Zurück-Taste.
- App-Links (Einladung, Session, Anmelde-Link, Tickets) brauchen `public/.well-known/assetlinks.json` mit dem SHA-256 des Play-Signaturschlüssels (Play Console → App-Integrität). `/shop` bleibt im Browser.

## Offen

1. Interner Test, dann geschlossener Test über Testers Community (siehe oben)
2. ~~`assetlinks.json`~~ erledigt 2026-11-29 (`public/.well-known/assetlinks.json`, Play-Signatur- + Upload-Schlüssel; neuer Signaturschlüssel → Fingerabdruck über `generatedApks` der Play-API)
3. Push: Firebase-Dienstschlüssel, Kanal `staccato_default`, Token beim Abmelden löschen, mehrere Geräte je Konto (heute eindeutig je Nutzer+Plattform), `stunden-erinnerung` über FCM
4. Store-Eintrag: Screenshots, Datensicherheit, Testzugang für die Prüfung, Webseite zur Kontolöschung, Inhalte melden/blockieren (Nachrichten)
