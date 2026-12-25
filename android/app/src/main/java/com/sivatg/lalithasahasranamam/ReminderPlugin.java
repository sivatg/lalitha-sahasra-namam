package com.sivatg.lalithasahasranamam;

import android.Manifest;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Lets practice.js set the daily reminder that {@link ReminderReceiver} rings. */
@CapacitorPlugin(name = "Reminder", permissions = @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notify"))
public class ReminderPlugin extends Plugin {
    /** Asks to show notifications, only when the reader has just turned the reminder on. */
    @PluginMethod
    public void allow(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notify") != PermissionState.GRANTED) {
            requestPermissionForAlias("notify", call, "allowed");
        } else allowed(call);
    }

    @PermissionCallback
    private void allowed(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(result);
    }

    @PluginMethod
    public void set(PluginCall call) {
        String chanted = call.getString("chanted", "");
        ReminderReceiver.saved(getContext()).edit()
            .putBoolean("on", Boolean.TRUE.equals(call.getBoolean("on", false)))
            .putInt("hour", call.getInt("hour", 18)).putInt("minute", call.getInt("minute", 0))
            .putString("chanted", chanted).apply();
        ReminderReceiver.schedule(getContext());
        if (!chanted.isEmpty()) ReminderReceiver.clear(getContext());
        call.resolve();
    }
}
