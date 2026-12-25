package com.hazem.nasayem;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.ContentObserver;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * Plays the adhan and lets him silence it without unlocking: a double press on either volume key,
 * the screen going off, or the big «إيقاف» button on the notification.
 *
 * A plain BroadcastReceiver cannot do any of that: it has no window, so it never sees a key press,
 * and nothing survives to be stopped. The adhan therefore plays from this foreground service, which
 * stays alive while the sound runs and is the only place these three signals can be heard.
 */
public class AdhanService extends Service {
    static final String ACTION_START = "com.hazem.nasayem.ADHAN_START";
    static final String ACTION_STOP = "com.hazem.nasayem.ADHAN_STOP";
    private static final String CHANNEL = "adhan_playing";
    private static final int NOTIFICATION_ID = 7;
    /** two volume changes inside this window count as one double press */
    private static final long DOUBLE_PRESS_MS = 2000L;

    private MediaPlayer player;
    private AudioVolumeObserver volumeObserver;
    private BroadcastReceiver screenReceiver;
    private long lastVolumeChangeAt = 0L;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopAdhan();
            return START_NOT_STICKY;
        }
        startForeground(NOTIFICATION_ID, buildNotification());
        play();
        watchVolume();
        watchScreen();
        return START_NOT_STICKY;
    }

    /** The adhan file is the one the page ships, copied out of the APK once. */
    private void play() {
        if (player != null) return;
        try {
            File file = new File(getCacheDir(), "adhan.mp3");
            if (!file.exists() || file.length() == 0) {
                InputStream in = getAssets().open("www/assets/adhan/adhan-azeez.mp3");
                FileOutputStream out = new FileOutputStream(file);
                byte[] buffer = new byte[16384];
                int read;
                while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
                out.close();
                in.close();
            }
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
            player.setDataSource(file.getAbsolutePath());
            player.setOnCompletionListener(mp -> stopAdhan());
            player.prepare();
            player.start();
        } catch (Exception ignored) {
            // a missing sound must never leave a service running with nothing to stop
            stopAdhan();
        }
    }

    /** A volume change is the only trace a volume key leaves; two of them close together is the
     *  double press he asked for, and it works with the screen off. */
    private void watchVolume() {
        if (volumeObserver != null) return;
        volumeObserver = new AudioVolumeObserver(new Handler(Looper.getMainLooper()));
        /* only the streams a volume key moves: listening to the whole settings table would stop the
           adhan on any unrelated setting change */
        try {
            for (String name : new String[] {
                    "volume_music",
                    "volume_alarm",
                    "volume_notification",
                    "volume_ring" }) {
                getContentResolver().registerContentObserver(
                        Settings.System.getUriFor(name), false, volumeObserver);
            }
        } catch (Exception ignored) {
            volumeObserver = null;
        }
    }

    private void watchScreen() {
        if (screenReceiver != null) return;
        screenReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) stopAdhan();
            }
        };
        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(screenReceiver, filter);
        }
    }

    private final class AudioVolumeObserver extends ContentObserver {
        AudioVolumeObserver(Handler handler) {
            super(handler);
        }

        @Override
        public void onChange(boolean selfChange) {
            super.onChange(selfChange);
            long now = System.currentTimeMillis();
            if (now - lastVolumeChangeAt <= DOUBLE_PRESS_MS) {
                lastVolumeChangeAt = 0L;
                stopAdhan();
                return;
            }
            lastVolumeChangeAt = now;
        }
    }

    private Notification buildNotification() {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "الأذان شغال", NotificationManager.IMPORTANCE_LOW);
            channel.setSound(null, null);
            manager.createNotificationChannel(channel);
        }
        Intent stop = new Intent(this, AdhanService.class).setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(this, 8, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent openPending = PendingIntent.getActivity(this, 9, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        return builder
                .setContentTitle("نسائم · الأذان")
                .setContentText("دوسة مزدوجة على زرار الصوت أو قفل الشاشة توقفه")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setOngoing(true)
                .setContentIntent(openPending)
                .addAction(new Notification.Action.Builder(
                        android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_media_pause),
                        "إيقاف الأذان",
                        stopPending).build())
                .build();
    }

    private void stopAdhan() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
                // already stopped
            }
            player.release();
            player = null;
        }
        if (volumeObserver != null) {
            try {
                getContentResolver().unregisterContentObserver(volumeObserver);
            } catch (Exception ignored) {
                // already gone
            }
            volumeObserver = null;
        }
        if (screenReceiver != null) {
            try {
                unregisterReceiver(screenReceiver);
            } catch (Exception ignored) {
                // already gone
            }
            screenReceiver = null;
        }
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
                // already stopped
            }
            player.release();
            player = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
