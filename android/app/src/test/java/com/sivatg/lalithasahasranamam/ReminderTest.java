package com.sivatg.lalithasahasranamam;

import static org.junit.Assert.assertEquals;

import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.TimeZone;
import org.junit.Test;

public class ReminderTest {
    private static final TimeZone NEW_YORK = TimeZone.getTimeZone("America/New_York");
    private static final TimeZone CHENNAI = TimeZone.getTimeZone("Asia/Kolkata");

    private static SimpleDateFormat format(TimeZone zone) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT);
        format.setTimeZone(zone);
        return format;
    }

    private static String next(String now, int hour, int minute, TimeZone zone) throws Exception {
        return format(zone).format(ReminderReceiver.next(format(zone).parse(now).getTime(), hour, minute, zone));
    }

    @Test
    public void ringsTodayOrTomorrow() throws Exception {
        assertEquals("2026-12-25 18:00", next("2026-12-25 09:00", 18, 0, NEW_YORK));
        assertEquals("2026-12-26 18:00", next("2026-12-25 18:00", 18, 0, NEW_YORK));
        assertEquals("2027-01-01 06:15", next("2026-12-31 18:04", 6, 15, CHENNAI));
    }

    @Test
    public void keepsTheClockTimeWhenClocksChange() throws Exception {
        assertEquals("2026-03-08 18:00", next("2026-03-07 18:01", 18, 0, NEW_YORK));
        assertEquals("2026-11-01 18:00", next("2026-10-31 18:01", 18, 0, NEW_YORK));
    }

    @Test
    public void dayFollowsTheDeviceZone() throws Exception {
        long now = format(NEW_YORK).parse("2026-12-25 20:00").getTime();
        assertEquals("2026-12-25", ReminderReceiver.day(now, NEW_YORK));
        assertEquals("2026-12-26", ReminderReceiver.day(now, CHENNAI));
    }
}
