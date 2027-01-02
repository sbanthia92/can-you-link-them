package com.fiveasidelink.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatDelegate;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    static {
        // The game is always dark, so the status bar text is always white.
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                goBack();
            }
        });
    }

    /**
     * The phone's back button. The game closes its top pop-up or page (see src/back.ts);
     * on the front page the app goes to the background. The privacy page is a plain
     * page with no game on it, so there it is the browser's back.
     */
    private void goBack() {
        WebView web = getBridge().getWebView();
        web.evaluateJavascript("window.fslBack ? window.fslBack() : null", (done) -> {
            if ("true".equals(done)) return;
            if ("null".equals(done) && web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }
}
