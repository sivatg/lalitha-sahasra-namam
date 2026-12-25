package com.sivatg.lalithasahasranamam;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

/**
 * The daily reminder. One inexact alarm at a time, so no exact-alarm permission is needed. It is set again after it
 * rings, after a restart or an update, and when the clock or time zone changes, so it follows the device's own time.
 */
public class ReminderReceiver extends BroadcastReceiver {
    static final String RING = "com.sivatg.lalithasahasranamam.REMIND";
    private static final String CHANNEL = "daily-chanting";
    private static final int ID = 1;

    static SharedPreferences saved(Context context) {
        return context.getSharedPreferences("reminder", Context.MODE_PRIVATE);
    }

    /** The next time the clock shows this hour and minute, strictly after now. */
    static long next(long now, int hour, int minute, TimeZone zone) {
        Calendar at = Calendar.getInstance(zone, Locale.ROOT);
        at.setTimeInMillis(now);
        at.set(Calendar.HOUR_OF_DAY, hour);
        at.set(Calendar.MINUTE, minute);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        if (at.getTimeInMillis() <= now) {
            // Set the time again, in case tomorrow is a day on which the clocks change.
            at.add(Calendar.DAY_OF_MONTH, 1);
            at.set(Calendar.HOUR_OF_DAY, hour);
            at.set(Calendar.MINUTE, minute);
        }
        return at.getTimeInMillis();
    }

    /** The same form as the log of days in practice.js: 2026-12-25. */
    static String day(long now, TimeZone zone) {
        Calendar at = Calendar.getInstance(zone, Locale.ROOT);
        at.setTimeInMillis(now);
        return String.format(Locale.ROOT, "%04d-%02d-%02d", at.get(Calendar.YEAR), at.get(Calendar.MONTH) + 1, at.get(Calendar.DAY_OF_MONTH));
    }

    static void schedule(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent ring = PendingIntent.getBroadcast(context, 0, new Intent(context, ReminderReceiver.class).setAction(RING),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        SharedPreferences saved = saved(context);
        if (!saved.getBoolean("on", false)) {
            alarms.cancel(ring);
            return;
        }
        long at = next(System.currentTimeMillis(), saved.getInt("hour", 18), saved.getInt("minute", 0), TimeZone.getDefault());
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, ring);
    }

    static void clear(Context context) {
        NotificationManagerCompat.from(context).cancel(ID);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences saved = saved(context);
        if (RING.equals(intent.getAction()) && saved.getBoolean("on", false) &&
            !day(System.currentTimeMillis(), TimeZone.getDefault()).equals(saved.getString("chanted", ""))) show(context);
        schedule(context);
    }

    private void show(Context context) {
        Uri bell = Uri.parse("android.resource://" + context.getPackageName() + "/" + R.raw.bell);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Daily reminder", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("A bell when it is time for the day’s chanting");
            channel.setSound(bell, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_lamp).setColor(0xFFB9673A)
            .setContentTitle("Time for today’s chanting").setContentText("Continue where you stopped.")
            .setCategory(NotificationCompat.CATEGORY_REMINDER).setSound(bell)
            .setContentIntent(open).setAutoCancel(true).build();
        try {
            NotificationManagerCompat.from(context).notify(ID, notification);
        } catch (SecurityException denied) {
            // Notifications were turned off after the reminder was set.
        }
    }
}
