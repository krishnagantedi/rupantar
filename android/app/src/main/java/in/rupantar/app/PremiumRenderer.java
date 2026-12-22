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
 *
 * The page is shown on a private second screen of exactly the video's size ({@link PageCamera}) and each picture is what
 * that screen really displayed. Asking a WebView to draw itself onto a bitmap (the old way, still here as a fallback)
 * skips the graphics chip: layers with effects came out squashed, stretched or missing.
 */
@UnstableApi
final class PremiumRenderer {
    // Every Rupantar video is 60 fps
    static final int FPS = 60;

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
    // Captions are drawn by the phone itself on each frame, not by the page: the WebView's frame grab drew page captions
    // in a separate layer that came out squashed into a thin line whenever a scene used GPU effects. This hides the page's
    // captions and reports the one showing at the current time (its words, which are highlighted, colours, opacity, font).
    private static final String CAPS =
        "(function(){var st=document.createElement('style');st.textContent='.cap{display:none!important}';document.head.appendChild(st);" +
        "var css=Array.prototype.map.call(document.querySelectorAll('style'),function(x){return x.textContent}).join(' ');" +
        "function file(n){var q=String.fromCharCode(34);var m=new RegExp('font-family:'+q+n+q+';src:url\\\\('+q+'assets/fonts/([^'+q+']+)').exec(css);return m?m[1]:''}" +
        "var fonts={d:file('Display'),i:file('Indic')};" +
        "window.__hfCap=function(){var c=document.querySelectorAll('.cap');for(var i=0;i<c.length;i++){var e=c[i];if(e.style.visibility!=='visible')continue;" +
        "var sp=e.querySelector('span');if(!sp)continue;var cs=getComputedStyle(sp);var o=parseFloat(cs.opacity);if(cs.visibility==='hidden'||!(o>0.01))continue;" +
        "var parts=[],acc='';sp.childNodes.forEach(function(n){var b=n.nodeType===1&&n.tagName==='B';if(b&&!acc)acc=getComputedStyle(n).color;parts.push([n.textContent,b?1:0]);});" +
        "return {o:o,ink:cs.color,acc:acc||cs.color,bg:getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),f:fonts,p:parts};}return null;};return 1;})()";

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

    private PageCamera camera;
    private boolean oldWay;
    /** For tests: how the frames were taken */
    String how() { return oldWay ? "drawn" : "filmed"; }

    /** Renders the composition into dir/f00000.jpg … ; calls back on the main thread */
    @SuppressLint("SetJavaScriptEnabled")
    void render(String baseUrl, String html, long durationMs, File dir, long[][] ranges, Progress progress, Done done) {
        this.ranges = ranges;
        main.post(() -> {
            try {
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                if (!oldWay) {
                    try {
                        camera = new PageCamera(activity);
                        web = camera.web;
                    } catch (Throwable e) {
                        android.util.Log.w("Rupantar", "no second screen, drawing the page instead: " + e);
                        if (camera != null) camera.close();
                        camera = null;
                        oldWay = true;
                    }
                }
                if (oldWay) web = new WebView(activity);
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
                if (oldWay) {
                    // Laid out at the video's size, under the app's own screen so it's never seen
                    ViewGroup root = activity.findViewById(android.R.id.content);
                    root.addView(web, 0, new FrameLayout.LayoutParams(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H));
                }
                web.setWebViewClient(new WebViewClient() {
                    boolean started;
                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (started) return;
                        started = true;
                        fit(System.currentTimeMillis(), () -> waitReady(System.currentTimeMillis(), () -> web.evaluateJavascript(SEEK, r -> web.evaluateJavascript(CAPS, r2 -> {
                            if (web == null) return;
                            if (camera == null) { capture(0, durationMs, dir, progress, done); return; }
                            film(durationMs, dir, progress, (count, error) -> {
                                // The second screen never showed a frame on this phone: start again the old way
                                if ("no picture".equals(error)) { finish(); oldWay = true; render(baseUrl, html, durationMs, dir, ranges, progress, done); return; }
                                finish();
                                done.done(count, error);
                            });
                        })), done), done);
                    }
                });
                web.loadDataWithBaseURL(baseUrl + "/", html, "text/html", "utf-8", null);
            } catch (Throwable e) {
                finish();
                done.done(0, "The premium video couldn't start: " + e.getMessage());
            }
        });
    }

    private android.graphics.Typeface capFont, capIndic;
    private boolean fontsTried;

    /** Draws the caption the page reported (centred at y 1650, at most two lines, highlighted words in the accent colour) */
    private void drawCaption(Canvas c, String json) {
        if (json == null || json.equals("null") || json.isEmpty()) return;
        try {
            org.json.JSONObject j = new org.json.JSONObject(json);
            org.json.JSONArray parts = j.getJSONArray("p");
            if (!fontsTried) {
                fontsTried = true;
                org.json.JSONObject f = j.optJSONObject("f");
                capFont = font(f == null ? "" : f.optString("d"));
                capIndic = font(f == null ? "" : f.optString("i"));
            }
            android.text.SpannableStringBuilder text = new android.text.SpannableStringBuilder();
            int ink = color(j.optString("ink"), 0xFF111111), acc = color(j.optString("acc"), ink), bg = color(j.optString("bg"), 0xFFFFFFFF);
            boolean indic = false;
            for (int k = 0; k < parts.length(); k++) {
                org.json.JSONArray p = parts.getJSONArray(k);
                String w = p.getString(0);
                int a = text.length();
                text.append(w);
                if (p.optInt(1) == 1) text.setSpan(new android.text.style.ForegroundColorSpan(acc), a, text.length(), android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                for (int q = 0; q < w.length(); q++) if (w.charAt(q) >= 0x0900 && w.charAt(q) <= 0x0DFF) indic = true;
            }
            String plain = text.toString().trim();
            if (plain.isEmpty()) return;
            android.text.TextPaint fill = new android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            android.graphics.Typeface tf = indic && capIndic != null ? capIndic : capFont;
            android.graphics.Typeface base = tf != null ? tf : android.graphics.Typeface.SANS_SERIF;
            fill.setTypeface(android.os.Build.VERSION.SDK_INT >= 28 ? android.graphics.Typeface.create(base, 800, false) : android.graphics.Typeface.create(base, android.graphics.Typeface.BOLD));
            fill.setColor(ink);
            int width = 940;
            float size = 92;
            android.text.StaticLayout lay;
            while (true) {
                fill.setTextSize(size);
                lay = android.text.StaticLayout.Builder.obtain(text, 0, text.length(), fill, width)
                    .setAlignment(android.text.Layout.Alignment.ALIGN_CENTER).setLineSpacing(0, 1.08f).setIncludePad(false).build();
                if (lay.getLineCount() <= 2 || size <= 60) break;
                size -= 4;
            }
            // A soft halo in the background colour so the words read over any scene
            android.text.TextPaint halo = new android.text.TextPaint(fill);
            halo.setStyle(android.graphics.Paint.Style.STROKE);
            halo.setStrokeWidth(size * 0.16f);
            halo.setStrokeJoin(android.graphics.Paint.Join.ROUND);
            halo.setColor(bg);
            android.text.StaticLayout haloLay = android.text.StaticLayout.Builder.obtain(text.toString(), 0, text.length(), halo, width)
                .setAlignment(android.text.Layout.Alignment.ALIGN_CENTER).setLineSpacing(0, 1.08f).setIncludePad(false).build();
            float o = (float) Math.max(0, Math.min(1, j.optDouble("o", 1)));
            int save = c.saveLayerAlpha(0, 0, c.getWidth(), c.getHeight(), Math.round(o * 255));
            c.translate((c.getWidth() - width) / 2f, 1650 - lay.getHeight() / 2f);
            haloLay.draw(c);
            lay.draw(c);
            c.restoreToCount(save);
        } catch (Throwable e) {
            android.util.Log.w("Rupantar", "caption not drawn: " + e.getMessage());
        }
    }

    private android.graphics.Typeface font(String file) {
        if (file == null || file.isEmpty()) return null;
        try {
            return android.graphics.Typeface.createFromAsset(activity.getAssets(), "fonts/" + file);
        } catch (Throwable e) {
            return null;
        }
    }

    /** "rgb(r, g, b)", "rgba(...)" or "#rrggbb" */
    private static int color(String v, int fallback) {
        try {
            v = v.trim();
            if (v.startsWith("#")) return android.graphics.Color.parseColor(v.length() == 4 ? "#" + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2) + v.charAt(3) + v.charAt(3) : v);
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("rgba?\\(([\\d.]+)[ ,]+([\\d.]+)[ ,]+([\\d.]+)").matcher(v);
            if (m.find()) return 0xFF000000 | (Math.round(Float.parseFloat(m.group(1))) << 16) | (Math.round(Float.parseFloat(m.group(2))) << 8) | Math.round(Float.parseFloat(m.group(3)));
        } catch (Throwable ignored) { }
        return fallback;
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

    /** Films the page frame by frame on the second screen. Pictures are saved by two helpers while the next frame is drawn. */
    private void film(long durationMs, File dir, Progress progress, Done done) {
        final int total = (int) Math.ceil(durationMs / 1000.0 * FPS);
        final java.util.concurrent.ExecutorService savers = java.util.concurrent.Executors.newFixedThreadPool(2);
        final java.util.concurrent.atomic.AtomicInteger waiting = new java.util.concurrent.atomic.AtomicInteger();
        final String[] failed = {null};
        final int check = Math.min(total - 1, (int) (1.5 * FPS));
        new Object() {
            void next(int from) {
                int i = from;
                while (i < total && !inside(ranges, i * 1000.0 / FPS)) i++;
                final int at = i;
                if (camera == null) return;
                if (stopped || failed[0] != null || at >= total) {
                    savers.shutdown();
                    new Thread(() -> {
                        try { savers.awaitTermination(60, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
                        main.post(() -> done.done(failed[0] == null && !stopped ? total : 0, stopped ? "Cancelled" : failed[0]));
                    }).start();
                    return;
                }
                // Never more than four pictures in memory
                if (waiting.get() >= 4) { main.postDelayed(() -> next(at), 6); return; }
                final String[] cap = {null};
                camera.shoot(at, String.format(Locale.US, "window.__hfSeek(%.4f)", at / (double) FPS), "window.__hfCap?window.__hfCap():null", r -> cap[0] = r, picture -> {
                    if (picture == null) {
                        if (failed[0] == null) failed[0] = at == 0 ? "no picture" : "The phone stopped drawing at " + (at / FPS) + " s. Keep Rupantar open on screen, then try again.";
                        next(at);
                        return;
                    }
                    waiting.incrementAndGet();
                    savers.execute(() -> {
                        try {
                            Bitmap shot = Bitmap.createBitmap(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, Bitmap.Config.ARGB_8888);
                            Canvas c = new Canvas(shot);
                            c.drawBitmap(picture, 0, 0, null);
                            picture.recycle();
                            synchronized (PremiumRenderer.this) { drawCaption(c, cap[0]); }
                            if (at == check && flat(shot)) failed[0] = "The scenes came out blank.";
                            try (OutputStream os = new FileOutputStream(Frames.file(dir, at))) {
                                shot.compress(Bitmap.CompressFormat.JPEG, 92, os);
                            }
                            shot.recycle();
                        } catch (Throwable e) {
                            failed[0] = "The scenes couldn't be saved: " + e.getMessage();
                        } finally {
                            waiting.decrementAndGet();
                        }
                    });
                    progress.at(at + 1, total);
                    next(at + 1);
                });
            }
        }.next(0);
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
        web.evaluateJavascript(String.format(Locale.US, "(function(){window.__hfSeek(%.4f);return window.__hfCap?window.__hfCap():null})()", t), cap ->
            // Waits until the page has drawn this frame before taking its picture
            web.postVisualStateCallback(i, new WebView.VisualStateCallback() {
                @Override
                public void onComplete(long id) {
                    try {
                        if (frame == null) frame = Bitmap.createBitmap(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, Bitmap.Config.ARGB_8888);
                        frame.eraseColor(0xFF000000);
                        Canvas fc = new Canvas(frame);
                        web.draw(fc);
                        drawCaption(fc, cap);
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
        // A fine grid (48 x 80): a calm first scene with small text, now that captions are drawn by the phone and the
        // page has none, slipped between the old 8 x 8 points and was taken for a blank page
        int first = b.getPixel(b.getWidth() / 96, b.getHeight() / 160);
        for (int y = 0; y < 80; y++) for (int x = 0; x < 48; x++) {
            int c = b.getPixel(b.getWidth() * (2 * x + 1) / 96, b.getHeight() * (2 * y + 1) / 160);
            if (Math.abs(((c >> 16) & 255) - ((first >> 16) & 255)) > 6 || Math.abs(((c >> 8) & 255) - ((first >> 8) & 255)) > 6 || Math.abs((c & 255) - (first & 255)) > 6) return false;
        }
        return true;
    }

    private void finish() {
        if (camera != null) {
            web = null;
            camera.close();
            camera = null;
        }
        if (web != null) {
            ViewGroup parent = (ViewGroup) web.getParent();
            if (parent != null) parent.removeView(web);
            web.setVisibility(View.GONE);
            web.destroy();
            web = null;
        }
        if (frame != null) { frame.recycle(); frame = null; }
    }

    /** The saved frames as the video's picture, one per 1/60 s */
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
