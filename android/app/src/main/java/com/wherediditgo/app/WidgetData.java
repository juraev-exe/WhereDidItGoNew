package com.wherediditgo.app;

import android.content.SharedPreferences;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** Shared reading of the figures the app leaves for its widgets. */
final class WidgetData {

    static final String MASKED = "\u2022\u2022\u2022\u2022";

    private WidgetData() {}

    /** The day {@code offset} days from today, as yyyy-MM-dd. */
    static String day(int offset) {
        Calendar calendar = Calendar.getInstance();
        calendar.add(Calendar.DAY_OF_MONTH, offset);
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(calendar.getTime());
    }

    /** True once the budgeting month the stored figures belong to is over. */
    static boolean monthIsOver(SharedPreferences prefs) {
        String end = prefs.getString("widget_cycle_end", null);
        return end != null && day(0).compareTo(end) > 0;
    }

    /** Days after today up to the end of the budgeting month, or null if unknown. */
    static Integer daysLeft(SharedPreferences prefs) {
        String end = prefs.getString("widget_cycle_end", null);
        if (end == null || monthIsOver(prefs)) {
            return null;
        }
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        try {
            Date last = format.parse(end);
            Date today = format.parse(day(0));
            return (int) ((last.getTime() - today.getTime()) / 86_400_000L);
        } catch (ParseException e) {
            return null;
        }
    }

    /** Puts the minus sign ahead of the currency: -$50, not $-50. */
    static String money(String symbol, String value) {
        return value.startsWith("-") ? "-" + symbol + value.substring(1) : symbol + value;
    }
}
