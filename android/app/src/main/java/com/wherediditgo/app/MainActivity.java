package com.wherediditgo.app;

import android.app.ActionBar;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.view.Window;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrivacyScreenPlugin.class);
        // EdgeToEdge.enable() builds the window while the launch theme is still active. On
        // Android 12+ that theme (Theme.SplashScreen) comes from Theme.DeviceDefault.DayNight,
        // which has Android's own title bar. That bar showed the app name and covered the top
        // of the page, hiding the theme, accounts and settings buttons. Ask for no title bar
        // before the window is built, so it never appears whatever the theme says.
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        hideSystemTitleBar();
    }

    /** Safety net: if a title bar was still created, hide it so it can't cover the page. */
    private void hideSystemTitleBar() {
        ActionBar frameworkBar = getActionBar();
        if (frameworkBar != null) {
            frameworkBar.hide();
        }
        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        refreshAllWidgets();
    }

    // The figures change while the app is in use, so redraw on the way out as well.
    @Override
    public void onPause() {
        super.onPause();
        refreshAllWidgets();
    }

    /**
     * Nudges any placed widgets to redraw immediately, reflecting fresh balances
     * and streaks as soon as the user interacts with the app.
     */
    private void refreshAllWidgets() {
        refreshProvider(BalanceWidgetProvider.class);
        refreshProvider(StreakWidgetProvider.class);
        refreshProvider(BudgetWidgetProvider.class);
    }

    private void refreshProvider(Class<?> providerClass) {
        AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(this);
        ComponentName provider = new ComponentName(this, providerClass);
        int[] appWidgetIds = appWidgetManager.getAppWidgetIds(provider);
        if (appWidgetIds == null || appWidgetIds.length == 0) {
            return;
        }

        Intent updateIntent = new Intent(this, providerClass);
        updateIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, appWidgetIds);
        sendBroadcast(updateIntent);
    }
}
