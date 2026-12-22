package in.rupantar.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Presentation;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import java.nio.ByteBuffer;
import java.util.Locale;

/**
 * A second, invisible screen of exactly 1080x1920 with a web page on it, and a camera pointed at it. The page is drawn by
 * the phone's graphics chip like any page you look at, so what is filmed is what a browser shows.
 *
 * Each picture is matched to the frame asked for by a thin strip under the page (below the video's edge, so it is never in
 * the video): the page writes the frame's number there as black and white blocks, and a picture only counts when its strip
 * shows that number. No frame can be a late or an early one.
 */
final class PageCamera {
    private static final int W = KeynoteRenderer.OUT_W, H = KeynoteRenderer.OUT_H, STRIP = 8, BITS = 16, CELL = W / (BITS + 2);
    private static final String MARK =
        "(function(){if(window.__mark)return 1;var b=document.createElement('div');b.style.cssText='position:fixed;left:0;top:" + H + "px;width:" + W + "px;height:" + STRIP + "px;z-index:2147483647;background:#000';" +
        "var c=[];for(var i=0;i<" + (BITS + 2) + ";i++){var d=document.createElement('div');d.style.cssText='position:absolute;top:0;height:" + STRIP + "px;width:" + CELL + "px;left:'+(i*" + CELL + ")+'px;background:#000';b.appendChild(d);c.push(d)}" +
        // Not inside <body>, whose size is the video's
        "document.documentElement.appendChild(b);c[0].style.background='#fff';" +
        "window.__mark=function(n){for(var i=0;i<" + BITS + ";i++)c[i+2].style.background=(n>>i)&1?'#fff':'#000'};return 1})();";

    interface Shot { void taken(Bitmap picture); }

    final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final HandlerThread thread = new HandlerThread("page-camera");
    private final ImageReader reader;
    private final VirtualDisplay display;
    private final Presentation window;
    private int wanted = -1;
    private Shot shot;
    private boolean closed;

    /** On the main thread. Throws when this phone can't have a second screen. */
    @SuppressLint("WrongConstant")
    PageCamera(Activity activity) {
        thread.start();
        reader = ImageReader.newInstance(W, H + STRIP, PixelFormat.RGBA_8888, 3);
        DisplayManager screens = (DisplayManager) activity.getSystemService(Context.DISPLAY_SERVICE);
        // 160 dpi: one page pixel is one video pixel
        display = screens.createVirtualDisplay("rupantar-studio", W, H + STRIP, 160, reader.getSurface(), 0);
        if (display == null || display.getDisplay() == null) {
            reader.close();
            thread.quitSafely();
            throw new IllegalStateException("no virtual display");
        }
        window = new Presentation(activity, display.getDisplay());
        Window w = window.getWindow();
        if (w != null) w.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        web = new WebView(window.getContext());
        window.setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        window.setCancelable(false);
        window.show();
        if (w != null) w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        reader.setOnImageAvailableListener(r -> look(), new Handler(thread.getLooper()));
    }

    /**
     * Moves the page with `move`, and hands over the picture that shows it (null if the screen didn't show it within
     * 8 seconds). `ask` is evaluated on the page at the same moment.
     */
    void shoot(int number, String move, String ask, ValueCallback<String> answer, Shot done) {
        if (closed) return;
        synchronized (this) { wanted = -1; shot = done; }
        web.evaluateJavascript(MARK + "(function(){" + move + ";var a=" + ask + ";window.__mark(" + (number & 0xFFFF) + ");return a})()", r -> {
            answer.onReceiveValue(r);
            // Only now: the strip showing this number was changed in the same step as the page
            synchronized (this) { wanted = number & 0xFFFF; }
            main.post(this::lookAgain);
        });
        watch(number, 0);
    }

    /** The picture can arrive before the page's answer does: look at what's already there */
    private void lookAgain() { if (!closed) new Handler(thread.getLooper()).post(this::look); }

    private void watch(int number, long since) {
        final long start = since == 0 ? System.currentTimeMillis() : since;
        main.postDelayed(() -> {
            Shot late = null;
            synchronized (this) {
                if (closed || shot == null || (wanted != -1 && wanted != (number & 0xFFFF)) || lastTaken == number) return;
                if (System.currentTimeMillis() - start > 8_000) { late = shot; shot = null; }
            }
            if (late != null) { late.taken(null); return; }
            // Nothing new on screen: nudge the page so it is drawn again
            web.evaluateJavascript(String.format(Locale.US, "window.__mark&&(window.__mark(%d),requestAnimationFrame(function(){window.__mark(%d)}))", 0xFFFF ^ (number & 0xFFFF), number & 0xFFFF), null);
            web.invalidate();
            watch(number, start);
        }, 700);
    }

    private volatile int lastTaken = -1;
    private Bitmap kept;      // the newest picture, in case its frame hadn't been announced yet
    private int keptNumber = -1;

    private void look() {
        Image image = null;
        try {
            image = reader.acquireLatestImage();
        } catch (IllegalStateException ignored) { }
        if (image != null) {
            try {
                Image.Plane p = image.getPlanes()[0];
                ByteBuffer px = p.getBuffer();
                int stride = p.getRowStride();
                int n = number(px, stride, p.getPixelStride());
                if (n >= 0) {
                    Bitmap b = Bitmap.createBitmap(stride / p.getPixelStride(), H + STRIP, Bitmap.Config.ARGB_8888);
                    px.rewind();
                    b.copyPixelsFromBuffer(px);
                    if (kept != null) kept.recycle();
                    kept = b;
                    keptNumber = n;
                }
            } catch (Throwable e) {
                android.util.Log.w("Rupantar", "camera: " + e);
            } finally {
                image.close();
            }
        }
        Shot to = null;
        Bitmap b = null;
        synchronized (this) {
            if (shot != null && kept != null && wanted == keptNumber) {
                to = shot;
                shot = null;
                lastTaken = wanted;
                b = kept;
                kept = null;
                keptNumber = -1;
            }
        }
        if (to != null) {
            final Shot t = to;
            final Bitmap picture = b;
            main.post(() -> t.taken(picture));
        }
    }

    /** The number in the strip, or -1 when this picture has no strip yet */
    private static int number(ByteBuffer px, int stride, int pixel) {
        int row = (H + STRIP / 2) * stride;
        if ((px.get(row + (CELL / 2) * pixel) & 255) < 128 || (px.get(row + (CELL + CELL / 2) * pixel) & 255) > 128) return -1;
        int n = 0;
        for (int i = 0; i < BITS; i++) if ((px.get(row + ((i + 2) * CELL + CELL / 2) * pixel) & 255) > 128) n |= 1 << i;
        return n;
    }

    /** On the main thread */
    void close() {
        if (closed) return;
        closed = true;
        synchronized (this) { shot = null; }
        try { web.stopLoading(); } catch (Throwable ignored) { }
        try { window.dismiss(); } catch (Throwable ignored) { }
        try { web.destroy(); } catch (Throwable ignored) { }
        try { display.release(); } catch (Throwable ignored) { }
        new Handler(thread.getLooper()).post(() -> {
            try { reader.close(); } catch (Throwable ignored) { }
            if (kept != null) { kept.recycle(); kept = null; }
            thread.quitSafely();
        });
    }
}
