package de.staccato.app;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(StaccatoPlugin.class);
        super.onCreate(savedInstanceState);
        TesterMob.start(this);  // nur in Builds für den geschlossenen Test aktiv (docs/android.md)
    }

    @Override
    public void onStart() {
        super.onStart();
        TesterMob.onStart();
    }

    @Override
    public void onResume() {
        super.onResume();
        TesterMob.resume();
    }

    @Override
    public void onStop() {
        super.onStop();
        TesterMob.onStop();
    }
}
