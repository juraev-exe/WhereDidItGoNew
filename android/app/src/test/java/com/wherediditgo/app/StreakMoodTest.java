package com.wherediditgo.app;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class StreakMoodTest {

    @Test
    public void savedTodayIsHappyAtAnyHour() {
        assertEquals(StreakMood.HAPPY, StreakMood.of(12, true, 0));
        assertEquals(StreakMood.HAPPY, StreakMood.of(12, true, 23));
    }

    @Test
    public void savedTodayOnAMilestoneIsAParty() {
        for (int streak : new int[] {7, 30, 50, 100, 150, 365}) {
            assertEquals("streak " + streak, StreakMood.PARTY, StreakMood.of(streak, true, 9));
        }
    }

    @Test
    public void noStreakSleepsAtAnyHour() {
        for (int hour = 0; hour < 24; hour++) {
            assertEquals("hour " + hour, StreakMood.SLEEPING, StreakMood.of(0, false, hour));
        }
    }

    @Test
    public void notSavedYetFollowsTheClock() {
        int[] hours = {0, 4, 5, 11, 12, 17, 18, 19, 20, 22, 23};
        StreakMood[] moods = {
            StreakMood.READING, StreakMood.READING, StreakMood.MORNING, StreakMood.MORNING,
            StreakMood.READING, StreakMood.READING, StreakMood.SHOPPING, StreakMood.SHOPPING,
            StreakMood.ANGRY, StreakMood.ANGRY, StreakMood.PANIC
        };
        for (int i = 0; i < hours.length; i++) {
            assertEquals("hour " + hours[i], moods[i], StreakMood.of(12, false, hours[i]));
        }
    }

    @Test
    public void aMilestoneNotSavedTodayStillFollowsTheClock() {
        assertEquals(StreakMood.ANGRY, StreakMood.of(7, false, 21));
    }

    @Test
    public void theNextChangeIsTheFirstHourWithAnotherMoodOrMidnight() {
        for (int hour = 0; hour < 24; hour++) {
            StreakMood now = StreakMood.of(12, false, hour);
            int next = hour + 1;
            while (next < 24 && StreakMood.of(12, false, next) == now) {
                next++;
            }
            assertEquals("after " + hour, next, StreakMood.nextChangeHour(hour));
        }
    }
}
