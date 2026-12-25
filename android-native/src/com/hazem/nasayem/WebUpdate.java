package com.hazem.nasayem;

import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * Web-layer updates without a new APK.
 *
 * The app serves every request from assets/www inside the package, so a one-line fix in the page
 * used to cost a fresh 111 MB download. This class asks the live site for version.json (version +
 * a sha256 per shell file), downloads only the files whose hash changed — kilobytes, never the
 * bundled content — and stores them under filesDir/web/<version>/. MainActivity answers requests
 * from that folder first and falls back to the APK's assets.
 *
 * Rules the user set, and this code keeps:
 *  - nothing is downloaded on mobile data without asking first, in one line;
 *  - no connection means no request at all, and the app runs from the APK exactly as before;
 *  - a download that does not finish never replaces a working copy (it lands in a temp folder
 *    and is renamed only when complete);
 *  - a new copy that fails to boot twice is deleted automatically and the APK copy is used again.
 */
final class WebUpdate {
    /** where the live site lives; the shell files are read from here */
    static final String BASE = "https://hazem-instinct.github.io/nasayem/";

    private static final String PREFS = "nasayem";
    private static final String KEY_CURRENT = "webCurrent";
    private static final String KEY_PREVIOUS = "webPrevious";
    private static final String KEY_BOOT_FAILS = "webBootFails";
    private static final String KEY_ASKED_AT = "webAskedAt";

    private WebUpdate() {
    }

    /** the folder the WebView should read from first, or null to use the APK's own copy */
    static File currentRoot(Context context) {
        String version = prefs(context).getString(KEY_CURRENT, null);
        if (version == null) return null;
        File dir = new File(new File(context.getFilesDir(), "web"), version);
        return new File(dir, "index.html").isFile() ? dir : null;
    }

    static String currentVersion(Context context) {
        return prefs(context).getString(KEY_CURRENT, null);
    }

    /**
     * Called when the page has actually drawn. Anything the page reaches means the copy in use
     * works, so the failure counter for it goes back to zero.
     */
    static void markBooted(Context context) {
        prefs(context).edit().putInt(KEY_BOOT_FAILS, 0).apply();
    }

    /**
     * Called once at start, before the page is loaded. If a downloaded copy is in use and the page
     * has now failed to announce itself twice, that copy is deleted and the APK's own files are
     * used instead — without the user having to do anything.
     */
    static boolean dropBrokenCopy(Context context) {
        SharedPreferences prefs = prefs(context);
        String version = prefs.getString(KEY_CURRENT, null);
        if (version == null) return false;
        int fails = prefs.getInt(KEY_BOOT_FAILS, 0) + 1;
        if (fails < 2) {
            prefs.edit().putInt(KEY_BOOT_FAILS, fails).apply();
            return false;
        }
        deleteTree(new File(new File(context.getFilesDir(), "web"), version));
        prefs.edit().putString(KEY_CURRENT, null).putInt(KEY_BOOT_FAILS, 0).apply();
        return true;
    }

    /** asks the site for a newer shell; runs off the UI thread and reports back on it */
    static void check(final Context context, final Runnable onUpdated) {
        final ConnectivityManager manager = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkInfo active = manager == null ? null : manager.getActiveNetworkInfo();
        /* no connection at all: not one request is made */
        if (active == null || !active.isConnected()) return;
        final boolean wifi = active.getType() == ConnectivityManager.TYPE_WIFI
                || active.getType() == ConnectivityManager.TYPE_ETHERNET;
        final Handler ui = new Handler(Looper.getMainLooper());
        if (!wifi) {
            /* mobile data: ask in one line first, and never ask twice in the same day */
            long last = prefs(context).getLong(KEY_ASKED_AT, 0L);
            if (System.currentTimeMillis() - last < 24L * 60L * 60L * 1000L) return;
            prefs(context).edit().putLong(KEY_ASKED_AT, System.currentTimeMillis()).apply();
            ui.post(new Runnable() {
                @Override
                public void run() {
                    new AlertDialog.Builder(context)
                            .setMessage("فيه تحديث صغير للتطبيق (كيلوبايتات). أنزّله دلوقتي على بيانات الموبايل؟")
                            .setPositiveButton("نزّل", new DialogInterface.OnClickListener() {
                                @Override
                                public void onClick(DialogInterface dialog, int which) {
                                    run(context, onUpdated);
                                }
                            })
                            .setNegativeButton("بعدين", null)
                            .show();
                }
            });
            return;
        }
        run(context, onUpdated);
    }

    private static void run(final Context context, final Runnable onUpdated) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean changed = false;
                try {
                    changed = download(context);
                } catch (Exception ignored) {
                    /* a failed update is not an error the user has to see: the old copy still works */
                }
                if (changed && onUpdated != null) {
                    new Handler(Looper.getMainLooper()).post(onUpdated);
                }
            }
        }, "nasayem-web-update").start();
    }

    /** @return true when a newer shell is ready to be used */
    private static boolean download(Context context) throws Exception {
        JSONObject manifest = new JSONObject(read(BASE + "version.json"));
        String version = manifest.optString("v", "");
        JSONObject files = manifest.optJSONObject("files");
        if (version.isEmpty() || files == null) return false;
        if (version.equals(currentVersion(context))) return false;

        File root = new File(context.getFilesDir(), "web");
        File target = new File(root, version);
        File temp = new File(root, version + ".part");
        deleteTree(temp);
        if (!temp.mkdirs()) return false;

        List<String> names = new ArrayList<>();
        for (Iterator<String> it = files.keys(); it.hasNext(); ) names.add(it.next());

        for (String name : names) {
            String want = files.optString(name, "");
            File existing = new File(target, name);
            if (existing.isFile() && want.equalsIgnoreCase(sha256(existing))) continue;
            File landing = new File(temp, name);
            File parent = landing.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) return false;
            if (!fetch(BASE + name, landing)) return false;
            if (!want.isEmpty() && !want.equalsIgnoreCase(sha256(landing))) return false;
        }

        /* everything arrived: swap the finished folder in, and keep the old one for one rollback */
        deleteTree(target);
        if (!temp.renameTo(target)) return false;
        SharedPreferences prefs = prefs(context);
        String previous = prefs.getString(KEY_CURRENT, null);
        prefs.edit()
                .putString(KEY_PREVIOUS, previous)
                .putString(KEY_CURRENT, version)
                .putInt(KEY_BOOT_FAILS, 0)
                .apply();
        /* older copies are dead weight: the app only ever reads the current one */
        File[] all = root.listFiles();
        if (all != null) {
            for (File dir : all) {
                String name = dir.getName();
                if (dir.isDirectory() && !name.equals(version) && !name.equals(previous)) deleteTree(dir);
            }
        }
        return true;
    }

    private static boolean fetch(String from, File to) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(from).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("User-Agent", "NasayemApp");
        try {
            if (connection.getResponseCode() != 200) return false;
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) > 0) out.write(buffer, 0, read);
            }
            return to.isFile() && to.length() > 0;
        } finally {
            connection.disconnect();
        }
    }

    private static String read(String from) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(from).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("User-Agent", "NasayemApp");
        try {
            if (connection.getResponseCode() != 200) return "";
            try (InputStream in = connection.getInputStream()) {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                byte[] buffer = new byte[16 * 1024];
                int got;
                while ((got = in.read(buffer)) > 0) out.write(buffer, 0, got);
                return out.toString("UTF-8");
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String sha256(File file) throws Exception {
        java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
        try (InputStream in = new java.io.FileInputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) > 0) digest.update(buffer, 0, read);
        }
        StringBuilder out = new StringBuilder();
        for (byte b : digest.digest()) out.append(String.format("%02x", b & 0xff));
        return out.toString();
    }

    private static void deleteTree(File file) {
        if (file == null || !file.exists()) return;
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) deleteTree(child);
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
