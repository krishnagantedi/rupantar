package in.rupantar.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Keeps clips and AI videos being made while the screen is off or another app is open:
 * a foreground service with a progress notification, and a CPU wake lock while it runs.
 * ClipsPlugin starts it when a video is requested and stops it when the queue is empty.
 */
public class VideoWorkService extends Service {
    static final String CHANNEL = "videos";
    static final String DONE_CHANNEL = "videos-done";
    static final int NOTE_ID = 4102;

    static volatile boolean running = false;
    private static long lastNote = 0;
    private PowerManager.WakeLock lock;

    /** Call while the app is open (a button tap), as Android only allows starting from the foreground */
    static void start(Context c) {
        try {
            ContextCompat.startForegroundService(c, new Intent(c, VideoWorkService.class));
        } catch (Exception ignored) {
            // Not allowed right now (app already in the background): the work still runs while the process lives
        }
    }

    static void stop(Context c) {
        if (running) c.stopService(new Intent(c, VideoWorkService.class));
    }

    /** Progress in the notification, at most once a second */
    static void progress(Context c, String title, String text, int percent) {
        if (!running) return;
        long now = System.currentTimeMillis();
        if (now - lastNote < 1000) return;
        lastNote = now;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.notify(NOTE_ID, note(c, title, text, percent));
    }

    /** A separate notification when a video is ready or fails, so it stays after the service ends */
    static void finished(Context c, String title, boolean ok, String error) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        channels(c);
        Notification n = new NotificationCompat.Builder(c, DONE_CHANNEL)
                .setSmallIcon(ok ? android.R.drawable.stat_sys_download_done : android.R.drawable.stat_notify_error)
                .setContentTitle(ok ? "Your video is ready" : "Your video didn't finish")
                .setContentText(ok ? title : (error == null ? title : error))
                .setContentIntent(openApp(c))
                .setAutoCancel(true)
                .build();
        nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), n);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        channels(this);
        Notification n = note(this, "Making your video", "Starting…", 0);
        if (Build.VERSION.SDK_INT >= 35) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING);
        else if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(NOTE_ID, n);
        running = true;
        if (lock == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rupantar:videos");
            lock.setReferenceCounted(false);
        }
        lock.acquire(45 * 60 * 1000L);
        return START_NOT_STICKY;
    }

    @Override
    public void onTimeout(int startId, int fgsType) {
        // Android's daily limit for background media work was reached
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (lock != null && lock.isHeld()) lock.release();
        super.onDestroy();
    }

    private static PendingIntent openApp(Context c) {
        Intent open = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("in.rupantar.app://videos"), c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 7, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification note(Context c, String title, String text, int percent) {
        return new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText(text)
                .setProgress(100, Math.max(0, Math.min(100, percent)), percent <= 0)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setContentIntent(openApp(c))
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .build();
    }

    private static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Making videos", NotificationManager.IMPORTANCE_LOW));
        nm.createNotificationChannel(new NotificationChannel(DONE_CHANNEL, "Videos ready", NotificationManager.IMPORTANCE_DEFAULT));
    }
}
