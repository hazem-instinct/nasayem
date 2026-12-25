package com.hazem.nasayem;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.MediaRecorder;
import android.util.Base64;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Nasayem inside the app, with no listening socket: the page is loaded with a fixed virtual origin
 * and every request for it is answered straight from the APK's assets, so ES modules and
 * localStorage work on that origin and nothing ever touches the network.
 */
public class MainActivity extends Activity {
    private static final String ORIGIN = "https://nasayem.local/";
    /** مجلد التحديث اللي اتنزّل من الموقع، أو null لو بنقرأ من الحزمة نفسها */
    private File webRoot;
    private static final int MIC_REQUEST = 11;
    private WebView web;
    /** حالة الصوت من MediaService بترجع للصفحة عشان الأزرار تعرف تعرض إيه */
    private final BroadcastReceiver mediaState = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (web == null) return;
            final String json = MediaService.stateJson();
            web.post(new Runnable() {
                @Override
                public void run() {
                    web.evaluateJavascript("window.__nasayemAudio && window.__nasayemAudio(" + json + ")", null);
                }
            });
        }
    };
    /** the page's own request for the microphone, answered once Android grants the permission */
    private PermissionRequest pendingMicRequest;
    private MediaRecorder recorder;
    private File recordingFile;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (!url.startsWith(ORIGIN)) return null;
                String path = url.substring(ORIGIN.length());
                int q = path.indexOf('?');
                if (q >= 0) path = path.substring(0, q);
                if (path.isEmpty()) path = "index.html";
                /* a downloaded update lives in the app's own storage and wins over the copy in
                   the APK; anything it does not carry still comes from the package */
                File overlay = webRoot;
                if (overlay != null) {
                    File file = new File(overlay, path);
                    if (file.isFile()) {
                        try {
                            return new WebResourceResponse(mime(path), null, new FileInputStream(file));
                        } catch (IOException ignored) {
                            /* fall through to the packaged copy */
                        }
                    }
                }
                try {
                    InputStream in = getAssets().open("www/" + path);
                    return new WebResourceResponse(mime(path), null, in);
                } catch (IOException missing) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                            new HashMap<String, String>(), null);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                boolean wantsAudio = false;
                for (String resource : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) wantsAudio = true;
                }
                if (!wantsAudio) {
                    request.deny();
                    return;
                }
                /* below Android 6 there is no runtime permission: the manifest one is enough */
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                    return;
                }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                    return;
                }
                /* Android must grant it first: without this the page only ever sees a denial,
                   which is why the app fell back to the browser's microphone */
                pendingMicRequest = request;
                requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MIC_REQUEST);
            }
        });
        web.addJavascriptInterface(new Bridge(), "NasayemAndroid");
        web.addJavascriptInterface(new Recorder(), "NasayemRecorder");
        registerReceiver(mediaState, new IntentFilter(MediaService.STATE_ACTION));
        setContentView(web);
        /* a copy that failed to draw twice is dropped here, before it can fail a third time */
        WebUpdate.dropBrokenCopy(this);
        webRoot = WebUpdate.currentRoot(this);
        loadShell();
        /* after the first screen: ask the site whether a newer shell exists. Wi-Fi only unless the
           user says yes to one question on mobile data; no connection means no request at all */
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                WebUpdate.check(MainActivity.this, new Runnable() {
                    @Override
                    public void run() {
                        webRoot = WebUpdate.currentRoot(MainActivity.this);
                        loadShell();
                    }
                });
            }
        }, 4000);
        /* Android 13 hides notifications until this is granted, and the adhan's own stop button
           lives on one: ask once, the first time the app opens */
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 12);
        }
    }

    /** Exact alarms: the only way the adhan can sound with the app closed. */
    private void scheduleAdhan(int seconds) {
        AlarmManager manager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
        Intent intent = new Intent(this, AdhanReceiver.class);
        PendingIntent pending = PendingIntent.getBroadcast(this, 42, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long at = System.currentTimeMillis() + seconds * 1000L;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !manager.canScheduleExactAlarms()) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        } else {
            manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        }
        getSharedPreferences("nasayem", MODE_PRIVATE).edit().putLong("lastAlarmAt", at).apply();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != MIC_REQUEST || pendingMicRequest == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            pendingMicRequest.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        } else {
            pendingMicRequest.deny();
        }
        pendingMicRequest = null;
    }

    /**
     * The app's own recorder, so a breath never ends the take the way the browser's voice input
     * does. The page asks it to start, then reads the finished clip back as base64.
     */
    private final class Recorder {
        @JavascriptInterface
        public synchronized boolean start() {
            try {
                stopQuietly();
                recordingFile = File.createTempFile("tasmee", ".m4a", getCacheDir());
                recorder = new MediaRecorder();
                recorder.setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION);
                recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
                recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                recorder.setAudioChannels(1);
                recorder.setAudioSamplingRate(16000);
                recorder.setAudioEncodingBitRate(32000);
                recorder.setOutputFile(recordingFile.getAbsolutePath());
                recorder.prepare();
                recorder.start();
                return true;
            } catch (Exception failed) {
                stopQuietly();
                return false;
            }
        }

        @JavascriptInterface
        public synchronized String stop() {
            if (recorder == null || recordingFile == null) return "";
            try {
                recorder.stop();
            } catch (Exception failed) {
                stopQuietly();
                return "";
            }
            try {
                recorder.release();
            } catch (Exception ignored) {
                // nothing to release
            }
            recorder = null;
            try {
                java.io.FileInputStream in = new java.io.FileInputStream(recordingFile);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[16384];
                int read;
                while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
                in.close();
                byte[] bytes = out.toByteArray();
                recordingFile.delete();
                recordingFile = null;
                return Base64.encodeToString(bytes, Base64.NO_WRAP);
            } catch (Exception failed) {
                return "";
            }
        }

        private void stopQuietly() {
            if (recorder != null) {
                try {
                    recorder.stop();
                } catch (Exception ignored) {
                    // already stopped
                }
                try {
                    recorder.release();
                } catch (Exception ignored) {
                    // already released
                }
                recorder = null;
            }
            if (recordingFile != null) {
                recordingFile.delete();
                recordingFile = null;
            }
        }
    }

    private final class Bridge {
        /** الصفحة رسمت فعلاً: النسخة الحالية سليمة، فعدّاد الفشل يرجع صفر */
        @JavascriptInterface
        public void ready() {
            WebUpdate.markBooted(MainActivity.this);
        }

        @JavascriptInterface
        public void scheduleTestAlarm(int seconds) {
            scheduleAdhan(seconds);
        }

        @JavascriptInterface
        public String lastAlarm() {
            long at = getSharedPreferences("nasayem", MODE_PRIVATE).getLong("lastAlarmAt", 0L);
            return at == 0L ? "" : String.valueOf(at);
        }

        /* كل صوت في التطبيق بيتشغّل من الـservice عشان يفضل شغال في الخلفية */
        @JavascriptInterface
        public void audioPlay(String url, String title, String subtitle) {
            Intent intent = new Intent(MainActivity.this, MediaService.class)
                    .setAction(MediaService.ACTION_PLAY)
                    .putExtra(MediaService.EXTRA_URL, url)
                    .putExtra(MediaService.EXTRA_TITLE, title)
                    .putExtra(MediaService.EXTRA_SUBTITLE, subtitle);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
            else startService(intent);
        }

        @JavascriptInterface
        public void audioToggle() {
            Intent intent = new Intent(MainActivity.this, MediaService.class).setAction(MediaService.ACTION_TOGGLE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
            else startService(intent);
        }

        @JavascriptInterface
        public void audioStop() {
            Intent intent = new Intent(MainActivity.this, MediaService.class).setAction(MediaService.ACTION_STOP);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
            else startService(intent);
        }

        @JavascriptInterface
        public String audioState() {
            return MediaService.stateJson();
        }

        @JavascriptInterface
        public boolean exactAlarmAllowed() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager manager = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                return manager.canScheduleExactAlarms();
            }
            return true;
        }
    }

    /** يعيد تحميل الواجهة من النسخة الحالية (الحزمة أو التحديث المنزّل) */
    private void loadShell() {
        String html = null;
        if (webRoot != null) {
            File index = new File(webRoot, "index.html");
            if (index.isFile()) {
                try {
                    html = readFile(index);
                } catch (IOException ignored) {
                    html = null;
                }
            }
        }
        if (html == null) html = readAsset("www/index.html");
        web.loadDataWithBaseURL(ORIGIN, html, "text/html", "utf-8", null);
    }

    private String readFile(File file) throws IOException {
        InputStream in = new FileInputStream(file);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] chunk = new byte[16384];
        int read;
        while ((read = in.read(chunk)) != -1) out.write(chunk, 0, read);
        in.close();
        return out.toString("UTF-8");
    }

    private String readAsset(String path) {
        try {
            InputStream in = getAssets().open(path);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int read;
            while ((read = in.read(chunk)) != -1) out.write(chunk, 0, read);
            return out.toString("UTF-8");
        } catch (IOException e) {
            return "<html><body>missing</body></html>";
        }
    }

    private static String mime(String path) {
        Map<String, String> types = new HashMap<>();
        types.put("html", "text/html");
        types.put("js", "text/javascript");
        types.put("css", "text/css");
        types.put("json", "application/json");
        types.put("webmanifest", "application/manifest+json");
        types.put("woff2", "font/woff2");
        types.put("mp3", "audio/mpeg");
        types.put("png", "image/png");
        types.put("svg", "image/svg+xml");
        int dot = path.lastIndexOf('.');
        String ext = dot >= 0 ? path.substring(dot + 1).toLowerCase() : "";
        return types.containsKey(ext) ? types.get(ext) : "application/octet-stream";
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(mediaState);
        } catch (IllegalArgumentException ignored) {
            /* already gone */
        }
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
