package in.rupantar.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.provider.OpenableColumns;

import androidx.core.app.NotificationCompat;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Uploads the creator's video straight to the transcription service, with a progress
 * notification, so it keeps going when the app is in the background or the screen is off.
 * When done, it tells Rupantar's server to start transcription.
 */
public class UploadService extends Service {
    static final String CHANNEL = "uploads";
    static final int NOTE_ID = 4101;

    /** Last known state, read by the plugin and the web page */
    static volatile String projectId = null;
    static volatile String state = "idle"; // idle | uploading | done | failed
    static volatile int percent = 0;
    static volatile String error = null;
    static volatile UploadsPlugin listener = null;

    private Thread worker;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || "uploading".equals(state)) return START_NOT_STICKY;
        final String uri = intent.getStringExtra("uri");
        final String url = intent.getStringExtra("url");
        final String contentType = intent.getStringExtra("contentType");
        final String startUrl = intent.getStringExtra("startUrl");
        final String title = intent.getStringExtra("title");
        projectId = intent.getStringExtra("projectId");
        state = "uploading";
        percent = 0;
        error = null;

        channel();
        Notification n = note(title, "Uploading… 0%", 0, true);
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(NOTE_ID, n);

        worker = new Thread(() -> {
            try {
                upload(Uri.parse(uri), url, contentType, title);
                startTranscription(startUrl);
                state = "done";
                percent = 100;
                publish();
                show(title, "Uploaded. Transcribing your video now.", false);
            } catch (Exception e) {
                state = "failed";
                error = e.getMessage();
                publish();
                show(title, "Upload failed. Open Rupantar to try again.", false);
            } finally {
                stopForeground(STOP_FOREGROUND_DETACH);
                stopSelf();
            }
        });
        worker.start();
        return START_NOT_STICKY;
    }

    private void upload(Uri uri, String url, String contentType, String title) throws Exception {
        long size = sizeOf(uri);
        if (size <= 0) throw new IllegalStateException("The video file can't be read.");
        Exception last = null;
        for (int attempt = 1; attempt <= 3; attempt++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestMethod("PUT");
                c.setDoOutput(true);
                c.setConnectTimeout(30000);
                c.setReadTimeout(120000);
                c.setFixedLengthStreamingMode(size);
                c.setRequestProperty("Content-Type", contentType);
                c.setRequestProperty("x-ms-blob-type", "BlockBlob");
                try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = c.getOutputStream()) {
                    if (in == null) throw new IllegalStateException("The video file can't be read.");
                    byte[] buf = new byte[1 << 16];
                    long sent = 0;
                    int n;
                    int shown = -1;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        sent += n;
                        int p = (int) (sent * 100 / size);
                        if (p != shown) {
                            shown = p;
                            percent = Math.min(99, p);
                            publish();
                            if (p % 2 == 0) show(title, "Uploading… " + p + "%", true);
                        }
                    }
                }
                int code = c.getResponseCode();
                if (code < 200 || code >= 300) throw new IllegalStateException("Upload refused (" + code + ")");
                return;
            } catch (Exception e) {
                last = e;
                Thread.sleep(3000L * attempt);
            } finally {
                if (c != null) c.disconnect();
            }
        }
        throw last;
    }

    private void startTranscription(String startUrl) throws Exception {
        for (int attempt = 1; attempt <= 3; attempt++) {
            HttpURLConnection c = (HttpURLConnection) new URL(startUrl).openConnection();
            try {
                c.setRequestMethod("POST");
                c.setConnectTimeout(30000);
                c.setReadTimeout(60000);
                c.setDoOutput(true);
                c.getOutputStream().close();
                int code = c.getResponseCode();
                if (code >= 200 && code < 300) return;
            } catch (Exception ignored) {
                // retry below
            } finally {
                c.disconnect();
            }
            Thread.sleep(3000L * attempt);
        }
        throw new IllegalStateException("Uploaded, but transcription didn't start.");
    }

    private long sizeOf(Uri uri) {
        try (Cursor cur = getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (cur != null && cur.moveToFirst() && !cur.isNull(0)) return cur.getLong(0);
        } catch (Exception ignored) { }
        return -1;
    }

    private void publish() {
        UploadsPlugin l = listener;
        if (l != null) l.publish();
    }

    private void channel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Uploads", NotificationManager.IMPORTANCE_LOW);
            getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    private Notification note(String title, String text, int progress, boolean ongoing) {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentTitle(title == null ? "Rupantar" : title)
            .setContentText(text)
            .setOnlyAlertOnce(true)
            .setOngoing(ongoing)
            .setContentIntent(pi);
        if (ongoing) b.setProgress(100, progress, false);
        else b.setSmallIcon(android.R.drawable.stat_sys_upload_done).setAutoCancel(true);
        return b.build();
    }

    private void show(String title, String text, boolean ongoing) {
        try {
            getSystemService(NotificationManager.class).notify(NOTE_ID, note(title, text, percent, ongoing));
        } catch (SecurityException ignored) {
            // Notifications are off; the upload carries on regardless
        }
    }
}
