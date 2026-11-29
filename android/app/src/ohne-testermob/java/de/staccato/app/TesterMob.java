package de.staccato.app;

import android.app.Activity;

/** Normale Builds (Produktion): kein TesterMob, nichts wird gesendet. Echte Variante: src/testermob/. */
public final class TesterMob {
    private TesterMob() {}
    public static void start(Activity activity) {}
    public static void resume() {}
    public static void onStart() {}
    public static void onStop() {}
}
