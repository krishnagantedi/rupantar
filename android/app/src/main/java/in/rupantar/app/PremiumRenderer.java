package in.rupantar.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Locale;

/**
 * Premium videos rendered on the phone. The server writes the video as a HyperFrames composition (HTML + GSAP); this
 * plays it in a hidden WebView, moving its timeline one frame at a time and saving a picture of each frame. The
 * frames then go through the same encoder as every other AI video, with the voice (see {@link Frames}).
 */
@UnstableApi
final class PremiumRenderer {
    static final int FPS = 30;

    interface Progress { void at(int frame, int total); }
    interface Done { void done(int frames, String error); }

    // Shows the clips that cover time t (HyperFrames' runtime does this when it renders), then seeks the timeline
    private static final String SEEK =
        "window.__hfSeek=function(t){var c=document.querySelectorAll('[data-start]');" +
        "for(var i=0;i<c.length;i++){var e=c[i];if(e.id==='root'||e.tagName==='AUDIO')continue;" +
        "var s=parseFloat(e.getAttribute('data-start'))||0,d=parseFloat(e.getAttribute('data-duration'))||0;" +
        "e.style.visibility=(t>=s&&t<s+d)?'visible':'hidden';}" +
        "window.__timelines.main.seek(t,false);return 1;};" +
        "document.querySelectorAll('audio,video').forEach(function(m){m.muted=true;m.pause();});1";
    // Scales the 1080x1920 page to fill the WebView, and loads every font now (a font used only in a later scene
    // would otherwise start loading when that scene appears, and its first frames would use a fallback)
    private static final String FIT =
        // The view's real size in CSS px comes from Android (its pixels / devicePixelRatio): window.innerWidth can
        // report the page's own 1080 px width instead, which left the page unscaled and cropped
        "(function(){var dpr=window.devicePixelRatio||1,w=%d/dpr,h=%d/dpr,s=w/1080;if(!w||!h)return 0;" +
        "[document.documentElement,document.body].forEach(function(e){e.style.setProperty('width',w+'px','important');" +
        "e.style.setProperty('height',h+'px','important');e.style.setProperty('margin','0','important');e.style.setProperty('overflow','hidden','important');});" +
        "var r=document.getElementById('root');r.style.transformOrigin='0 0';r.style.transform='scale('+s+')';" +
        "window.__hfFonts=0;var f=[];document.fonts.forEach(function(x){f.push(x.load().catch(function(){}));});" +
        "Promise.all(f).then(function(){window.__hfFonts=1;});return 1;})()";
    // What the page looks like from inside, for finding out why a frame came out blank
    private static final String DIAG =
        "(function(){var r=document.getElementById('root'),v=0,n=0;document.querySelectorAll('#root *').forEach(function(e){n++;var b=e.getBoundingClientRect(),c=getComputedStyle(e);" +
        "if(b.width>2&&b.height>2&&c.visibility==='visible'&&parseFloat(c.opacity)>0.05&&c.display!=='none')v++;});" +
        "var cap=document.querySelector('.cap span');var cb=cap?cap.getBoundingClientRect():null;" +
        "return JSON.stringify({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,tr:r&&r.style.transform,rw:r&&Math.round(r.getBoundingClientRect().width),els:n,vis:v," +
        "cap:cb?[Math.round(cb.left),Math.round(cb.top),Math.round(cb.width),getComputedStyle(cap).opacity,getComputedStyle(cap.parentNode).visibility]:null," +
        "t:window.__timelines&&window.__timelines.main?window.__timelines.main.time():null,err:(window.__hfErrors||[]).slice(0,5),fonts:window.__hfFonts});})()";
    private static final String READY =
        "(window.gsap&&window.__timelines&&window.__timelines.main&&window.__hfFonts===1)?1:0";

    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private Bitmap frame;
    private boolean stopped;
    private long[][] ranges; // only these times are drawn (ms); null = all

    static boolean inside(long[][] ranges, double ms) {
        if (ranges == null) return true;
        for (long[] r : ranges) if (ms >= r[0] && ms < r[1]) return true;
        return false;
    }

    PremiumRenderer(Activity activity) { this.activity = activity; }

    void stop() { stopped = true; }

    /** Renders the composition into dir/f00000.jpg … ; calls back on the main thread */
    @SuppressLint("SetJavaScriptEnabled")
    void render(String baseUrl, String html, long durationMs, File dir, long[][] ranges, Progress progress, Done done) {
        this.ranges = ranges;
        main.post(() -> {
            try {
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                web = new WebView(activity);
                WebSettings s = web.getSettings();
                s.setJavaScriptEnabled(true);
                // The page is laid out at its own 1080x1920 and scaled to the WebView (see FIT), so the
                // phone's screen density and zoom settings never change the frame
                s.setUseWideViewPort(false);
                s.setLoadWithOverviewMode(false);
                s.setTextZoom(100);
                s.setMediaPlaybackRequiresUserGesture(true);
                web.setVerticalScrollBarEnabled(false);
                web.setHorizontalScrollBarEnabled(false);
                web.setBackgroundColor(0xFF000000);
                // Laid out at the video's size, under the app's own screen so it's never seen
                ViewGroup root = activity.findViewById(android.R.id.content);
                root.addView(web, 0, new FrameLayout.LayoutParams(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H));
                web.setWebViewClient(new WebViewClient() {
                    boolean started;
                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (started) return;
                        started = true;
                        fit(System.currentTimeMillis(), () -> waitReady(System.currentTimeMillis(), () -> web.evaluateJavascript(SEEK, r -> capture(0, durationMs, dir, progress, done)), done), done);
                    }
                });
                web.loadDataWithBaseURL(baseUrl + "/", html, "text/html", "utf-8", null);
            } catch (Throwable e) {
                finish();
                done.done(0, "The premium video couldn't start: " + e.getMessage());
            }
        });
    }

    /** Scales the page once the WebView has its size (it can report 0 just after it's added, which scaled it to nothing) */
    private void fit(long since, Runnable go, Done done) {
        if (web == null) return;
        if (stopped) { finish(); done.done(0, "Cancelled"); return; }
        if (web.getWidth() == 0 || web.getHeight() == 0) {
            // The screen isn't being laid out (phone locked or another app in front): size the page ourselves,
            // since frames are drawn straight from it and don't need the screen
            if (System.currentTimeMillis() - since > 1_000) {
                web.measure(android.view.View.MeasureSpec.makeMeasureSpec(KeynoteRenderer.OUT_W, android.view.View.MeasureSpec.EXACTLY),
                    android.view.View.MeasureSpec.makeMeasureSpec(KeynoteRenderer.OUT_H, android.view.View.MeasureSpec.EXACTLY));
                web.layout(0, 0, KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H);
            }
            if (System.currentTimeMillis() - since > 15_000) { finish(); done.done(0, "The HyperFrames page had no size. Keep Rupantar open on screen while it draws, then try again."); }
            else main.postDelayed(() -> fit(since, go, done), 200);
            return;
        }
        final String size = web.getWidth() + "x" + web.getHeight();
        // Wrapped so a failure says why instead of just not answering 1
        web.evaluateJavascript("(function(){try{return " + String.format(Locale.US, FIT, web.getWidth(), web.getHeight()) + "}catch(e){return 'error: '+e.message}})()", r -> {
            if (web == null) return; // stopped meanwhile
            if ("1".equals(r)) go.run();
            else if (System.currentTimeMillis() - since > 15_000) { finish(); done.done(0, "The HyperFrames page couldn't be sized (view " + size + ", page said " + r + ")."); }
            else main.postDelayed(() -> fit(since, go, done), 200);
        });
    }

    private void waitReady(long since, Runnable go, Done done) {
        if (web == null) return;
        if (stopped) { finish(); done.done(0, "Cancelled"); return; }
        web.evaluateJavascript(READY, r -> {
            if (web == null) return;
            if ("1".equals(r)) go.run();
            else if (System.currentTimeMillis() - since > 45_000) { finish(); done.done(0, "The premium scenes didn't load. Check your internet connection and try again."); }
            else main.postDelayed(() -> waitReady(since, go, done), 250);
        });
    }

    private void capture(int i, long durationMs, File dir, Progress progress, Done done) {
        int total = (int) Math.ceil(durationMs / 1000.0 * FPS);
        if (web == null) return;
        if (stopped) { finish(); done.done(0, "Cancelled"); return; }
        if (i >= total) { finish(); done.done(total, null); return; }
        double t = i / (double) FPS;
        // Times Rupantar's scenes draw are skipped (nothing is shown from them)
        if (!inside(ranges, t * 1000)) {
            progress.at(i + 1, total);
            main.post(() -> capture(i + 1, durationMs, dir, progress, done));
            return;
        }
        web.evaluateJavascript(String.format(Locale.US, "window.__hfSeek(%.4f)", t), r ->
            // Waits until the page has drawn this frame before taking its picture
            web.postVisualStateCallback(i, new WebView.VisualStateCallback() {
                @Override
                public void onComplete(long id) {
                    try {
                        if (frame == null) frame = Bitmap.createBitmap(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, Bitmap.Config.ARGB_8888);
                        frame.eraseColor(0xFF000000);
                        web.draw(new Canvas(frame));
                        try (OutputStream os = new FileOutputStream(Frames.file(dir, i))) {
                            frame.compress(Bitmap.CompressFormat.JPEG, 90, os);
                        }
                        // 1.5 s in, the first scene and its caption are on screen: a frame of one flat colour means the
                        // page isn't being drawn, so stop (the video is made with Rupantar's scenes) and say what the page saw
                        if (i == Math.min(total - 1, (int) (1.5 * FPS)) && flat(frame)) {
                            String size = web.getWidth() + "x" + web.getHeight() + (web.isHardwareAccelerated() ? " hw" : " sw");
                            web.evaluateJavascript(DIAG, d -> { finish(); done.done(0, "HyperFrames drew a blank frame. view " + size + " page " + d); });
                            return;
                        }
                        progress.at(i + 1, total);
                        main.post(() -> capture(i + 1, durationMs, dir, progress, done));
                    } catch (Throwable e) {
                        finish();
                        done.done(0, "The premium video couldn't be drawn: " + e.getMessage());
                    }
                }
            }));
    }

    /** True when the frame is one colour (an 8x8 grid of samples all within a few levels of each other) */
    private static boolean flat(Bitmap b) {
        int first = b.getPixel(b.getWidth() / 16, b.getHeight() / 16);
        for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
            int c = b.getPixel(b.getWidth() * (2 * x + 1) / 16, b.getHeight() * (2 * y + 1) / 16);
            if (Math.abs(((c >> 16) & 255) - ((first >> 16) & 255)) > 6 || Math.abs(((c >> 8) & 255) - ((first >> 8) & 255)) > 6 || Math.abs((c & 255) - (first & 255)) > 6) return false;
        }
        return true;
    }

    private void finish() {
        if (web != null) {
            ViewGroup parent = (ViewGroup) web.getParent();
            if (parent != null) parent.removeView(web);
            web.setVisibility(View.GONE);
            web.destroy();
            web = null;
        }
        if (frame != null) { frame.recycle(); frame = null; }
    }

    /** The saved frames as the video's picture, one per 1/30 s */
    static final class Frames extends BitmapOverlay {
        private final File dir;
        private final int count;
        private final long[][] ranges;
        private int shown = -1;
        private Bitmap bitmap;
        private Bitmap clear;

        Frames(File dir, int count, long[][] ranges) {
            this.dir = dir;
            this.count = count;
            this.ranges = ranges;
        }

        static File file(File dir, int i) { return new File(dir, String.format(Locale.US, "f%05d.jpg", i)); }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            int i = (int) Math.max(0, Math.min(count - 1, Math.floor(presentationTimeUs * FPS / 1_000_000.0 + 0.001)));
            if (!inside(ranges, i * 1000.0 / FPS)) {
                // Rupantar's scene shows through
                if (clear == null) clear = Bitmap.createBitmap(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, Bitmap.Config.ARGB_8888);
                return clear;
            }
            if (i != shown || bitmap == null) {
                // A new bitmap per frame: the overlay uploads a picture only when it's a different object
                Bitmap b = BitmapFactory.decodeFile(file(dir, i).getAbsolutePath());
                if (b != null) { bitmap = b; shown = i; }
            }
            return bitmap;
        }
    }
}
