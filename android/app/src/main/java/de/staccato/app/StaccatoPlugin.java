package de.staccato.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/** Drucken und Herunterladen: beides kann die WebView nicht selbst. */
@CapacitorPlugin(name = "Staccato")
public class StaccatoPlugin extends Plugin {

    // Muss bis zum Ende des Druckauftrags erreichbar bleiben
    private WebView druckAnsicht;

    @PluginMethod
    public void drucken(PluginCall call) {
        String html = call.getString("html");
        String titel = call.getString("titel", "Staccato");
        if (html == null) {
            call.reject("html fehlt");
            return;
        }
        getActivity().runOnUiThread(() -> {
            WebView ansicht = new WebView(getActivity());
            druckAnsicht = ansicht;
            ansicht.getSettings().setJavaScriptEnabled(false);
            ansicht.getSettings().setAllowFileAccess(false);
            ansicht.getSettings().setAllowContentAccess(false);
            ansicht.setWebViewClient(
                new WebViewClient() {
                    private boolean gestartet = false;

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest anfrage) {
                        return true;
                    }

                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (gestartet) return;
                        gestartet = true;
                        PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                        PrintAttributes a4 = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                        manager.print(titel, v.createPrintDocumentAdapter(titel), a4);
                        call.resolve();
                    }
                }
            );
            ansicht.loadDataWithBaseURL("https://app.staccato-music.de/", html, "text/html", "UTF-8", null);
        });
    }

    /** Legt die Datei unter „Downloads“ ab; vor Android 10 über den Teilen-Dialog (sonst wäre eine Speicherberechtigung nötig). */
    @PluginMethod
    public void speichern(PluginCall call) {
        String name = call.getString("name");
        String typ = call.getString("typ", "application/octet-stream");
        String daten = call.getString("daten");
        if (name == null || daten == null) {
            call.reject("name oder daten fehlt");
            return;
        }
        try {
            byte[] inhalt = Base64.decode(daten, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                inDownloads(name, typ, inhalt);
                zeige(call.getString("meldung"));
            } else {
                teilen(name, typ, inhalt);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage(), e);
        }
    }

    @PluginMethod
    public void meldung(PluginCall call) {
        zeige(call.getString("text"));
        call.resolve();
    }

    private void zeige(String text) {
        if (text == null || text.isEmpty()) return;
        getActivity().runOnUiThread(() -> Toast.makeText(getContext(), text, Toast.LENGTH_LONG).show());
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.Q)
    private void inDownloads(String name, String typ, byte[] inhalt) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues werte = new ContentValues();
        werte.put(MediaStore.Downloads.DISPLAY_NAME, name);
        werte.put(MediaStore.Downloads.MIME_TYPE, typ);
        werte.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        werte.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri ziel = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, werte);
        if (ziel == null) throw new IOException("Downloads nicht verfügbar");
        try (OutputStream aus = resolver.openOutputStream(ziel)) {
            if (aus == null) throw new IOException("Downloads nicht verfügbar");
            aus.write(inhalt);
        } catch (IOException e) {
            resolver.delete(ziel, null, null);
            throw e;
        }
        werte.clear();
        werte.put(MediaStore.Downloads.IS_PENDING, 0);
        resolver.update(ziel, werte, null, null);
    }

    private void teilen(String name, String typ, byte[] inhalt) throws IOException {
        File ordner = new File(getContext().getCacheDir(), "teilen");
        if (!ordner.isDirectory() && !ordner.mkdirs()) throw new IOException("Ordner nicht anlegbar");
        File datei = new File(ordner, new File(name).getName());
        try (FileOutputStream aus = new FileOutputStream(datei)) {
            aus.write(inhalt);
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", datei);
        Intent senden = new Intent(Intent.ACTION_SEND)
            .setType(typ)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getActivity().startActivity(Intent.createChooser(senden, name));
    }
}
