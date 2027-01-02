package com.wherediditgo.app;

/** What the streak widget's character is doing. Plain Java, so it can be unit tested. */
enum StreakMood {
    HAPPY, PARTY, MORNING, READING, SHOPPING, ANGRY, PANIC, SLEEPING;

    /**
     * @param streak consecutive days logged
     * @param savedToday whether something is already logged today
     * @param hour hour of the day, 0..23
     */
    static StreakMood of(int streak, boolean savedToday, int hour) {
        if (savedToday) {
            return isMilestone(streak) ? PARTY : HAPPY;
        }
        if (streak <= 0) {
            return SLEEPING;
        }
        if (hour >= 23) {
            return PANIC;
        }
        if (hour >= 20) {
            return ANGRY;
        }
        if (hour >= 18) {
            return SHOPPING;
        }
        if (hour >= 5 && hour < 12) {
            return MORNING;
        }
        return READING;
    }

    /** The hour at which a streak not yet saved today next changes mood; 24 is midnight. */
    static int nextChangeHour(int hour) {
        for (int change : new int[] {5, 12, 18, 20, 23}) {
            if (hour < change) {
                return change;
            }
        }
        return 24;
    }

    private static boolean isMilestone(int streak) {
        return streak == 7 || streak == 30 || (streak > 0 && streak % 50 == 0) || streak == 365;
    }
}
