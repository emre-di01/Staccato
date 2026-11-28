import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'de.staccato.app',
  appName: 'Staccato',
  webDir: 'dist-app', // nicht dist/: das liefert nginx als Prod-Seite aus
  server: {
    androidScheme: 'https',
    // Die mitgelieferten Dateien laufen unter der Web-Adresse: window.location.origin stimmt damit
    // in Einladungs-, Session- und Shop-Links, und Passwort-/Magic-Links führen auf erlaubte Adressen.
    hostname: 'app.staccato-music.de',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: { initialViewportFitValueHint: 'cover' },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config
