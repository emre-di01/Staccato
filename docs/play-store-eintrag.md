# Google-Play-Store-Eintrag

Texte für Play Console → Hauptseiten-Store-Eintrag. Grenzen: Name 30, Kurzbeschreibung 80, Beschreibung 4000 Zeichen.
Keine Funktionen versprechen, die die App noch nicht hat (z. B. Push in der Android-App).

## Texte

In `infra/android/store/texte/<de|en|tr>/`: `titel.txt`, `kurzbeschreibung.txt`, `beschreibung.txt` (zum Kopieren in die Play Console).

## Grafiken

In `infra/android/store/screenshots/` (neu erzeugen mit `infra/android/store/screenshots.sh`):
- `de-1-start.png` … `de-7-dunkel.png`: Telefon-Screenshots 1080 × 1920 aus der Demo-Schule auf Dev
- `app-symbol-512.png`: App-Symbol für Play (volle Fläche, Play rundet selbst) und `feature-1024x500.png`: Vorstellungsgrafik (beide `infra/android/store/screenshots.sh feature`)

## Weitere Angaben

| Feld | Wert |
|---|---|
| App-Kategorie | Bildung |
| Website | https://staccato-music.de |
| Datenschutzerklärung | https://app.staccato-music.de/datenschutz |
| Konto löschen (Datensicherheit) | https://app.staccato-music.de/konto-loeschen |
| App-Zugriff | `schueler@klangwerk.example`, Passwort `TESTZUGANG_PASSWORT` aus `.env.prod` |
| App-Symbol (512 × 512) | `infra/android/store/screenshots/app-symbol-512.png` (nicht `public/icon-512.png`, das hat eigene Ecken und Rand) |
