package com.wherediditgo.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrivacyScreenPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onResume() {
        super.onResume();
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
