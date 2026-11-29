package de.staccato.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.text.InputType;
import android.util.Log;
import android.util.Patterns;
import android.widget.EditText;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Nutzungsmeldung an TesterMob – NUR in Builds für den geschlossenen Test (TESTERMOB_APP_ID gesetzt,
 * siehe docs/android.md). Nachbau von github.com/testermob/Android-Library (UserActivityTracker,
 * Stand 6315e8f) ohne Retrofit/Gson und ohne fremde .aar: gleiche Felder, gleicher Endpunkt.
 * Gesendet werden nur die vom Tester selbst eingegebene E-Mail, Nutzungszeiten, Android-Version und
 * versionCode – nichts aus der App (keine Staccato-Konten, keine Inhalte).
 */
public final class TesterMob {
    private static final String TAG = "TesterMob";
    private static final String ENDPUNKT = "https://dashboard.testermob.com/api/android";
    private static SharedPreferences prefs;
    private static Context ctx;

    private TesterMob() {}

    public static void start(Activity activity) {
        ctx = activity.getApplicationContext();
        prefs = ctx.getSharedPreferences("user_prefs_" + ctx.getPackageName(), Context.MODE_PRIVATE);
        if (gmail().isEmpty()) {
            emailDialog(activity);
        } else {
            begruessen();
        }
        senden();
        klick();
    }

    public static void resume() { if (prefs != null) senden(); }

    public static void onStart() {
        if (prefs == null) return;
        String heute = datum();
        if (!heute.equals(prefs.getString("saved_date", heute))) prefs.edit().putLong("total_time", 0L).apply();
        prefs.edit().putLong("start_time", System.currentTimeMillis()).putString("saved_date", heute).apply();
    }

    public static void onStop() {
        if (prefs == null) return;
        long jetzt = System.currentTimeMillis();
        long dauer = jetzt - prefs.getLong("start_time", jetzt);
        prefs.edit().putLong("total_time", prefs.getLong("total_time", 0L) + dauer).apply();
    }

    private static void emailDialog(Activity activity) {
        final EditText eingabe = new EditText(activity);
        eingabe.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        final AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("Welcome as a Tester")
            .setMessage("Please enter the email you used to sign up on the website, which is also registered with the Android operating system on your mobile device.")
            .setView(eingabe)
            .setPositiveButton("Confirm", null)
            .setCancelable(false)
            .create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String email = eingabe.getText().toString().trim();
            if (Patterns.EMAIL_ADDRESS.matcher(email).matches()) {
                prefs.edit().putString("user_gmail", email).apply();
                senden();
                begruessen();
                dialog.dismiss();
            } else {
                eingabe.setError("Please enter a valid email.");
            }
        });
    }

    private static void begruessen() {
        boolean erstes = prefs.getBoolean("has_shown_toast", true);
        Toast.makeText(ctx, erstes ? "Congratulations! Work as tester for 15 days and earn dollars."
                                   : "You're work as a tester started", erstes ? Toast.LENGTH_LONG : Toast.LENGTH_SHORT).show();
        if (erstes) prefs.edit().putBoolean("has_shown_toast", false).apply();
    }

    private static void senden() {
        final JSONObject j = new JSONObject();
        try {
            j.put("pakage_name", ctx.getPackageName());
            j.put("gmail", gmail());
            j.put("days", new SimpleDateFormat("EEEE", Locale.getDefault()).format(new Date()));
            j.put("hours", stunden());
            j.put("minutes", gesamtzeit());
            j.put("seconds", sekunden());
            j.put("installed", true);
            j.put("activities", aktivitaeten());
            j.put("clicks", String.valueOf(prefs.getInt("total_clicks", 0)));
            j.put("os_version", Build.VERSION.RELEASE);
            j.put("os_name", "android");
            j.put("app_id", BuildConfig.TESTERMOB_APP_ID);
            j.put("app_version", String.valueOf(BuildConfig.VERSION_CODE));
        } catch (Exception e) {
            return;
        }
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(ENDPUNKT).openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = c.getOutputStream()) { o.write(j.toString().getBytes(StandardCharsets.UTF_8)); }
                Log.i(TAG, "gesendet: " + c.getResponseCode());
            } catch (Exception e) {
                Log.w(TAG, "nicht gesendet: " + e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    private static void klick() {
        prefs.edit().putInt("total_clicks", prefs.getInt("total_clicks", 0) + 1).apply();
    }

    private static String gmail() { return prefs.getString("user_gmail", ""); }

    private static String datum() { return new SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(new Date()); }

    private static String stunden() {
        long jetzt = System.currentTimeMillis();
        long gesamt = prefs.getLong("total_hours", 0) + Math.max(0, jetzt - prefs.getLong("last_open_time", jetzt)) / 3600000L;
        prefs.edit().putLong("last_open_time", jetzt).putLong("total_hours", gesamt).apply();
        return String.valueOf(gesamt);
    }

    private static String gesamtzeit() {
        long s = prefs.getLong("total_time", 0L) / 1000L;
        return String.format(Locale.US, "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60);
    }

    private static String sekunden() {
        long jetzt = System.currentTimeMillis();
        return String.valueOf((jetzt - prefs.getLong("start_time", jetzt)) / 1000);
    }

    private static String aktivitaeten() {
        String heute = datum();
        if (!gmail().equals(prefs.getString("last_gmail", null)) || !heute.equals(prefs.getString("last_date", null))) {
            prefs.edit().putInt("main_activity_count", 0).putString("last_gmail", gmail()).putString("last_date", heute).apply();
        }
        int n = prefs.getInt("main_activity_count", 0) + 1;
        prefs.edit().putInt("main_activity_count", n).apply();
        return "MainActivity: " + n;
    }
}
