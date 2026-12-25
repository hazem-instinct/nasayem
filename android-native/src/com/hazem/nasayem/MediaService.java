package com.hazem.nasayem;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * كل صوت في التطبيق بيتشغّل من هنا: إذاعة القرآن، الاستماع للقرآن، قصص الأنبياء، الأذكار، المواعظ.
 *
 * ليه service وليس <audio> في الصفحة؟ عشان الصوت يفضل شغال لما المستخدم يخرج من التطبيق أو يقفل
 * الشاشة: الـWebView بيتوقف عن العمل في الخلفية، فالـservice هو اللي بيمسك الصوت، وبيحط إشعار
 * فيه زرار تشغيل/وقف وزرار قفل، وبيعرض نفسه على شاشة القفل وزراير السماعة عن طريق MediaSession.
 *
 * وقواعد ثابتة: صوت واحد بس في نفس الوقت (أي طلب جديد بيوقف اللي قبله)، ولو جت مكالمة
 * بنوقف ونرجع بعدها (AudioFocus).
 */
public class MediaService extends Service {
    static final String ACTION_PLAY = "com.hazem.nasayem.MEDIA_PLAY";
    static final String ACTION_TOGGLE = "com.hazem.nasayem.MEDIA_TOGGLE";
    static final String ACTION_STOP = "com.hazem.nasayem.MEDIA_STOP";
    /** بيتبعت للصفحة كل ما حالة التشغيل تتغير */
    static final String STATE_ACTION = "com.hazem.nasayem.MEDIA_STATE";
    static final String EXTRA_URL = "url";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_SUBTITLE = "subtitle";

    private static final String CHANNEL = "media_playing";
    private static final int NOTIFICATION_ID = 9;

    private static MediaService running;
    private static String currentTitle = "";
    private static String currentSubtitle = "";
    private static String currentUrl = "";
    private static boolean isPlaying = false;

    private MediaPlayer player;
    private MediaSession session;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private boolean pausedByFocusLoss = false;

    /** حالة التشغيل للصفحة: بتتنادى من الجسر */
    static String stateJson() {
        String title = currentTitle.replace("\\", "\\\\").replace("\"", "\\\"");
        String subtitle = currentSubtitle.replace("\\", "\\\\").replace("\"", "\\\"");
        return "{\"playing\":" + isPlaying + ",\"title\":\"" + title + "\",\"subtitle\":\"" + subtitle + "\",\"url\":\"" + currentUrl + "\"}";
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        session = new MediaSession(this, "nasayem");
        session.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                resume();
            }

            @Override
            public void onPause() {
                pause();
            }

            @Override
            public void onStop() {
                stopSelf();
            }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopPlayback();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_TOGGLE.equals(action)) {
            if (isPlaying) pause(); else resume();
            return START_NOT_STICKY;
        }
        if (ACTION_PLAY.equals(action) && intent != null) {
            String url = intent.getStringExtra(EXTRA_URL);
            String title = intent.getStringExtra(EXTRA_TITLE);
            String subtitle = intent.getStringExtra(EXTRA_SUBTITLE);
            play(url == null ? "" : url, title == null ? "" : title, subtitle == null ? "" : subtitle);
            return START_NOT_STICKY;
        }
        return START_NOT_STICKY;
    }

    /** صوت واحد بس: أي طلب جديد بيوقف اللي شغال الأول */
    private void play(String url, String title, String subtitle) {
        stopPlayback();
        currentUrl = url;
        currentTitle = title;
        currentSubtitle = subtitle;
        if (url.isEmpty()) {
            notifyState();
            return;
        }
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
            player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(url);
            player.setOnPreparedListener(mp -> {
                mp.start();
                isPlaying = true;
                startForeground(NOTIFICATION_ID, buildNotification());
                updateSession(true);
                notifyState();
            });
            player.setOnCompletionListener(mp -> {
                stopPlayback();
                stopSelf();
            });
            player.setOnErrorListener((mp, what, extra) -> {
                isPlaying = false;
                updateSession(false);
                notifyState();
                stopSelf();
                return true;
            });
            player.prepareAsync();
        } catch (Exception error) {
            isPlaying = false;
            notifyState();
        }
    }

    private void pause() {
        if (player != null && isPlaying) {
            player.pause();
            isPlaying = false;
            updateSession(false);
            updateNotification();
            notifyState();
        }
    }

    private void resume() {
        if (player != null && !isPlaying) {
            player.start();
            isPlaying = true;
            updateSession(true);
            updateNotification();
            notifyState();
        }
    }

    private void stopPlayback() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
                /* already stopped */
            }
            player.release();
            player = null;
        }
        isPlaying = false;
        abandonFocus();
        updateSession(false);
        notifyState();
    }

    /** لازم نمسك الـAudioFocus عشان المكالمة تقطع الصوت، ونرجع بعده */
    private boolean requestFocus() {
        if (audioManager == null) return true;
        AudioManager.OnAudioFocusChangeListener listener = change -> {
            if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                if (isPlaying) {
                    pausedByFocusLoss = true;
                    pause();
                }
            } else if (change == AudioManager.AUDIOFOCUS_GAIN && pausedByFocusLoss) {
                pausedByFocusLoss = false;
                resume();
            }
        };
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build())
                    .setOnAudioFocusChangeListener(listener)
                    .build();
            return audioManager.requestAudioFocus(focusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
        return audioManager.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
                == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private void abandonFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (focusRequest != null) audioManager.abandonAudioFocusRequest(focusRequest);
        }
    }

    private void updateSession(boolean playing) {
        if (session == null) return;
        MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, currentSubtitle);
        Bitmap icon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        if (icon != null) meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, icon);
        session.setMetadata(meta.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, 0L, 1f)
                .build());
    }

    private void notifyState() {
        sendBroadcast(new Intent(STATE_ACTION).setPackage(getPackageName()));
    }

    private Notification buildNotification() {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager != null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "الصوت", NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent openApp = PendingIntent.getActivity(this, 0, open,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        PendingIntent toggle = PendingIntent.getService(this, 1,
                new Intent(this, MediaService.class).setAction(ACTION_TOGGLE),
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent stop = PendingIntent.getService(this, 2,
                new Intent(this, MediaService.class).setAction(ACTION_STOP),
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL)
                : new Notification.Builder(this);
        builder.setContentTitle(currentTitle.isEmpty() ? "نسائم" : currentTitle)
                .setContentText(currentSubtitle)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(openApp)
                .setOngoing(isPlaying)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(new Notification.Action.Builder(null, isPlaying ? "إيقاف مؤقت" : "تشغيل", toggle).build())
                .addAction(new Notification.Action.Builder(null, "قفل", stop).build());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            builder.setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1));
        }
        return builder.build();
    }

    private void updateNotification() {
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null && isPlaying) manager.notify(NOTIFICATION_ID, buildNotification());
    }

    @Override
    public void onDestroy() {
        stopPlayback();
        if (session != null) {
            session.setActive(false);
            session.release();
            session = null;
        }
        running = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
