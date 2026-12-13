package com.wherediditgo.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ExampleInstrumentedTest {
    @Test
    public void launchMainActivityAndDeliverCompatInsets() {
        assertEquals("com.wherediditgo.app",
                InstrumentationRegistry.getInstrumentation().getTargetContext().getPackageName());

        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(activity -> {
                View root = activity.getWindow().getDecorView();
                assertNotNull(root);

                WebView webView = findWebView(root);
                assertNotNull("Capacitor WebView did not attach", webView);

                WindowInsetsCompat compatInsets = ViewCompat.getRootWindowInsets(root);
                assertNotNull("Compat system/window insets were not delivered", compatInsets);

                Insets systemBars = compatInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars()
                                | WindowInsetsCompat.Type.displayCutout());
                assertTrue("Compat system-bar or cutout inset delivery was incomplete",
                        systemBars.top >= 0
                                && systemBars.bottom >= 0
                                && systemBars.left >= 0
                                && systemBars.right >= 0);
            });
        }
    }

    private static WebView findWebView(View root) {
        if (root instanceof WebView) {
            return (WebView) root;
        }
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) root;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView match = findWebView(group.getChildAt(i));
                if (match != null) {
                    return match;
                }
            }
        }
        return null;
    }
}
