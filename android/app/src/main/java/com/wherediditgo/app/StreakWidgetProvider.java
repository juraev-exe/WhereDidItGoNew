package com.wherediditgo.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.text.TextUtils;
import android.widget.RemoteViews;

import java.util.Calendar;

/**
 * Daily Streak Home Screen Widget: consecutive days, and a receipt character whose
 * mood follows the streak and the time of day.
 */
public class StreakWidgetProvider extends AppWidgetProvider {

    static final String PREFS_NAME = "CapacitorStorage";
    static final String KEY_STREAK_CURRENT = "widget_streak_current";
    static final String KEY_STREAK_ACTIVE_TODAY = "widget_streak_active_today";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    private void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        String currentStreakStr = readOrDefault(prefs, KEY_STREAK_CURRENT, "0");
        String activeTodayStr = readOrDefault(prefs, KEY_STREAK_ACTIVE_TODAY, "false");
        boolean activeToday = "true".equalsIgnoreCase(activeTodayStr);

        int streakNum = 0;
        try {
            streakNum = Integer.parseInt(currentStreakStr);
        } catch (NumberFormatException ignored) {}

        // Figures from an earlier day: today is not logged yet, and a skipped day ends the streak.
        String computed = prefs.getString("widget_computed_date", null);
        if (computed != null && !computed.equals(WidgetData.day(0))) {
            if (!(activeToday && computed.equals(WidgetData.day(-1)))) {
                streakNum = 0;
            }
            activeToday = false;
        }

        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_streak);
        show(context, views, StreakMood.of(streakNum, activeToday, hour), streakNum);

        // Tap opens app (or quick add if not logged today)
        Intent intent;
        if (!activeToday) {
            intent = new Intent(Intent.ACTION_VIEW, Uri.parse("wherediditgo://add"));
        } else {
            intent = new Intent(context, MainActivity.class);
        }
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            appWidgetId + 3000,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_streak_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    /** Puts the character, colours and words for one mood on the widget. */
    private static void show(Context context, RemoteViews views, StreakMood mood, int streak) {
        int background;
        int character;
        int message;
        String flame = "#FFB02E";
        switch (mood) {
            case HAPPY:
                background = R.drawable.widget_streak_bg_happy;
                character = R.drawable.widget_streak_chek_happy;
                message = R.string.widget_streak_happy;
                break;
            case PARTY:
                background = R.drawable.widget_streak_bg_party;
                character = R.drawable.widget_streak_chek_party;
                message = R.string.widget_streak_party;
                break;
            case MORNING:
                background = R.drawable.widget_streak_bg_morning;
                character = R.drawable.widget_streak_chek_morning;
                message = R.string.widget_streak_morning;
                break;
            case SHOPPING:
                background = R.drawable.widget_streak_bg_shopping;
                character = R.drawable.widget_streak_chek_shopping;
                message = R.string.widget_streak_shopping;
                break;
            case ANGRY:
                background = R.drawable.widget_streak_bg_angry;
                character = R.drawable.widget_streak_chek_angry;
                message = R.string.widget_streak_angry;
                flame = "#FFE27A";
                break;
            case PANIC:
                background = R.drawable.widget_streak_bg_panic;
                character = R.drawable.widget_streak_chek_panic;
                message = R.string.widget_streak_panic;
                flame = "#FFE27A";
                break;
            case SLEEPING:
                background = R.drawable.widget_streak_bg_sleeping;
                character = R.drawable.widget_streak_chek_sleeping;
                message = R.string.widget_streak_sleeping;
                flame = "#A9ABB0";
                break;
            default:
                background = R.drawable.widget_streak_bg_reading;
                character = R.drawable.widget_streak_chek_reading;
                message = R.string.widget_streak_reading;
                break;
        }

        views.setInt(R.id.widget_streak_root, "setBackgroundResource", background);
        views.setImageViewResource(R.id.widget_streak_character, character);
        views.setTextViewText(R.id.widget_streak_status, context.getString(message));
        views.setInt(R.id.widget_streak_flame, "setColorFilter", Color.parseColor(flame));
        views.setTextViewText(R.id.widget_streak_count, String.valueOf(streak));
        views.setTextColor(R.id.widget_streak_count,
            Color.parseColor(mood == StreakMood.SLEEPING ? "#D5D6DA" : "#FFFFFF"));
        views.setContentDescription(R.id.widget_streak_count,
            context.getResources().getQuantityString(R.plurals.widget_streak_days, streak, streak));
    }

    private static String readOrDefault(SharedPreferences prefs, String key, String fallback) {
        String value = prefs.getString(key, null);
        if (TextUtils.isEmpty(value)) {
            return fallback;
        }
        return value;
    }
}
