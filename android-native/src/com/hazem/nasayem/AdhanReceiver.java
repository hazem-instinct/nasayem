package com.hazem.nasayem;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Fires when the exact alarm goes off, even with the app closed. The sound, its notification and
 *  every way of silencing it belong to AdhanService: a receiver has no window, so it cannot hear a
 *  key press, and it is gone the moment it returns, so nothing could stop what it started. */
public class AdhanReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        startAdhanService(context);
    }

    private void startAdhanService(Context context) {
        try {
            Intent service = new Intent(context, AdhanService.class).setAction(AdhanService.ACTION_START);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(service);
            } else {
                context.startService(service);
            }
        } catch (Exception ignored) {
            // a missing service must never crash the alarm
        }
    }
}
