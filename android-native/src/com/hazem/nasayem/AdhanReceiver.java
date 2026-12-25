package com.hazem.nasayem;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/** Fires when the exact alarm goes off, even with the app closed: a notification plus the adhan. */
public class AdhanReceiver extends BroadcastReceiver {
    static final String CHANNEL = "adhan";

    @Override
    public void onReceive(Context context, Intent intent) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "الأذان", NotificationManager.IMPORTANCE_HIGH);
            channel.setSound(null, null);
            manager.createNotificationChannel(channel);
            Notification.Builder builder = new Notification.Builder(context, CHANNEL)
                    .setContentTitle("نسائم")
                    .setContentText("حان وقت الصلاة")
                    .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                    .setAutoCancel(true);
            manager.notify(1, builder.build());
        }
        startAdhanService(context);
    }

    /** The sound and its stop controls live in a foreground service: a receiver cannot hear a key
     *  press and cannot be stopped once it returns. */
    private void startAdhanService(Context context) {
        try {
            Intent service = new Intent(context, AdhanService.class).setAction(AdhanService.ACTION_START);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(service);
            } else {
                context.startService(service);
            }
        } catch (Exception ignored) {
            // never let a missing service crash the alarm
        }
    }

}
