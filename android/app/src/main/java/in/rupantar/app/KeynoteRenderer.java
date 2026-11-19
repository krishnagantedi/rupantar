package in.rupantar.app;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;

import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Keynote-style motion graphics for AI videos (720x1280, drawn frame by frame).
 * Each spoken line has a scene from a fixed library (statement, big number, gauge, steps,
 * checklist, rules, journey, calendar, bucket, dots, bars, tiles, quote, CTA), timed exactly
 * to the voice, with karaoke captions at the bottom.
 */
@UnstableApi
final class KeynoteRenderer extends BitmapOverlay {
    // Scenes are laid out on a 720x1280 grid and drawn at 1080x1920 (9:16, Shorts and Reels)
    static final int W = 720, H = 1280;
    static final int OUT_W = 1080, OUT_H = 1920;
    private static final float SCALE = OUT_W / (float) W;
    private static final float M = 60; // side margin

    /* ---------- data ---------- */

    static final class Item {
        String icon, label, number;
    }

    static final class Line {
        String say, template, kicker, main, sub, number, label, notify, icon;
        float value;
        boolean good;
        int count;
        List<Item> items = new ArrayList<>();
        long startUs, endUs, sceneEndUs;
    }

    static List<Line> parse(JSONArray arr) throws Exception {
        List<Line> out = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i);
            JSONObject s = o.optJSONObject("scene");
            if (s == null) s = new JSONObject();
            Line l = new Line();
            l.say = o.optString("say", "");
            l.startUs = o.optLong("startMs") * 1000;
            l.endUs = o.optLong("endMs") * 1000;
            l.template = s.optString("template", "quote");
            l.kicker = s.optString("kicker", "");
            l.main = s.optString("main", "");
            l.sub = s.optString("sub", "");
            l.number = s.optString("number", "");
            l.label = s.optString("label", "");
            l.notify = s.optString("notify", "");
            l.icon = s.optString("icon", "");
            l.value = (float) Math.max(0, Math.min(1, s.optDouble("value", 0.5)));
            l.good = s.optBoolean("good", true);
            l.count = s.optInt("count", 0);
            JSONArray items = s.optJSONArray("items");
            if (items != null)
                for (int j = 0; j < items.length() && j < 8; j++) {
                    JSONObject it = items.optJSONObject(j);
                    if (it == null) continue;
                    Item x = new Item();
                    x.icon = it.optString("icon", "sparkle");
                    x.label = it.optString("label", "");
                    x.number = it.optString("number", "");
                    if (!x.label.isEmpty() || !x.number.isEmpty()) l.items.add(x);
                }
            out.add(l);
        }
        // A scene lasts until the next line starts (it holds through the pause)
        for (int i = 0; i < out.size(); i++) out.get(i).sceneEndUs = i + 1 < out.size() ? out.get(i + 1).startUs : Long.MAX_VALUE;
        return out;
    }

    /* ---------- look ---------- */

    private final boolean dark;
    private final int bg, ink, soft, faint, card, cardEdge;
    private static final int GREEN = 0xFF2BB673, GREEN_DEEP = 0xFF16765A, LIME = 0xFF9BE15D, CORAL = 0xFFF0806A;

    private final Typeface bold, black, medium, serif;
    private final int accent, accent2;
    private final List<Line> lines;
    private final long totalUs;
    private final Bitmap[] frames = new Bitmap[2];
    private int flip;
    private long baseUs = -1;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final RectF r = new RectF();
    private final Path path = new Path();

    KeynoteRenderer(AssetManager assets, List<Line> lines, long totalUs, boolean dark) {
        this.lines = lines;
        this.totalUs = totalUs;
        this.dark = dark;
        bg = dark ? 0xFF040605 : 0xFFEDECE6;
        ink = dark ? 0xFFF7F8F7 : 0xFF0C1310;
        soft = dark ? 0xFFA3ADA8 : 0xFF4D5652;
        faint = dark ? 0x22FFFFFF : 0x1A0C1310;
        card = dark ? 0xFF0F1513 : 0xFFF8F7F3;
        cardEdge = dark ? 0x33FFFFFF : 0x1F0C1310;
        bold = font(assets, 700);
        black = font(assets, 800);
        medium = font(assets, 500);
        Typeface sf;
        try {
            sf = Typeface.createFromAsset(assets, "fonts/InstrumentSerif-Italic.ttf");
        } catch (Exception e) {
            sf = Typeface.create(Typeface.SERIF, Typeface.ITALIC);
        }
        serif = sf;
        accent = dark ? 0xFFB6F36B : 0xFF128A62;
        accent2 = dark ? 0xFF6FE3B8 : 0xFFE0694F;
        frames[0] = Bitmap.createBitmap(OUT_W, OUT_H, Bitmap.Config.ARGB_8888);
        frames[1] = Bitmap.createBitmap(OUT_W, OUT_H, Bitmap.Config.ARGB_8888);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
    }

    private static Typeface font(AssetManager a, int weight) {
        try {
            if (Build.VERSION.SDK_INT >= 26)
                return new Typeface.Builder(a, "fonts/InterTight.ttf").setFontVariationSettings("'wght' " + weight).build();
            return Typeface.create(Typeface.createFromAsset(a, "fonts/InterTight.ttf"), weight >= 700 ? Typeface.BOLD : Typeface.NORMAL);
        } catch (Exception e) {
            return Typeface.create(Typeface.SANS_SERIF, weight >= 700 ? Typeface.BOLD : Typeface.NORMAL);
        }
    }

    @Override
    public Bitmap getBitmap(long presentationTimeUs) {
        if (baseUs < 0) baseUs = presentationTimeUs;
        long tUs = presentationTimeUs - baseUs;
        flip ^= 1;
        Bitmap bmp = frames[flip];
        Canvas c = new Canvas(bmp);
        c.scale(SCALE, SCALE);
        float t = tUs / 1e6f;

        int li = lineAt(tUs);
        Line l = lines.get(li);
        float local = (tUs - l.startUs) / 1e6f;
        float sceneLen = (Math.min(l.sceneEndUs, totalUs) - l.startUs) / 1e6f;
        float exit = sceneLen - local; // seconds until the next scene

        drawBackground(c, t, li);
        int save = c.save();
        // Gentle push-in through each scene, quick fade between scenes
        float zoom = 1f + 0.025f * clamp(local / Math.max(1f, sceneLen));
        c.scale(zoom, zoom, W / 2f, H * 0.42f);
        float fade = clamp(exit / 0.15f) * clamp(local / 0.08f + 0.2f);
        int layer = fade < 1 ? c.saveLayerAlpha(0, 0, W, H, (int) (255 * fade)) : -1;
        try {
            scene(c, l, local, t);
        } catch (Throwable ignored) {
            // A bad scene shouldn't break the video; the caption still shows
        }
        if (layer >= 0) c.restoreToCount(layer);
        c.restoreToCount(save);

        return bmp;
    }

    private void scene(Canvas c, Line l, float s, float t) {
        switch (l.template) {
            case "statement": statement(c, l, s); break;
            case "big_number": bigNumber(c, l, s, t); break;
            case "gauge": gauge(c, l, s); break;
            case "steps": steps(c, l, s); break;
            case "checklist": checklist(c, l, s); break;
            case "rules": rules(c, l, s); break;
            case "journey": journey(c, l, s, t); break;
            case "calendar": calendar(c, l, s); break;
            case "bucket": bucket(c, l, s, t); break;
            case "dots": dots(c, l, s, t); break;
            case "bars": bars(c, l, s); break;
            case "tiles": tiles(c, l, s); break;
            case "cta": cta(c, l, s, t); break;
            default: quote(c, l, s);
        }
    }

    /* ---------- background ---------- */

    private void drawBackground(Canvas c, float t, int li) {
        c.drawColor(bg);
        if (dark) {
            // Two slow aurora glows that drift and swap sides between scenes
            float side = li % 2 == 0 ? 1 : -1;
            glow(c, W * (0.5f + 0.28f * side) + 60 * (float) Math.sin(t * 0.35), H * 0.3f + 50 * (float) Math.cos(t * 0.3), 560, 0x4418A06E);
            glow(c, W * (0.5f - 0.3f * side) + 50 * (float) Math.cos(t * 0.28), H * 0.74f + 40 * (float) Math.sin(t * 0.4), 520, 0x2E2E8FA6);
            // Fine dot grid fading towards the edges
            p.setColor(0x0FFFFFFF);
            for (float y = 24; y < H; y += 32) for (float x = 24; x < W; x += 32) c.drawCircle(x, y, 1.3f, p);
            // Vignette
            p.setShader(new RadialGradient(W / 2f, H * 0.48f, H * 0.75f, 0x00000000, 0xCC000000, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
            p.setShader(null);
        } else {
            glow(c, W * 0.8f + 40 * (float) Math.sin(t * 0.3), H * 0.2f, 520, 0x332BB673);
            glow(c, W * 0.15f, H * 0.82f + 40 * (float) Math.cos(t * 0.3), 480, 0x26F0806A);
            p.setColor(0x1C16765A);
            for (float y = 18; y < H; y += 18)
                for (float x = 18; x < W; x += 18) {
                    float edge = Math.min(Math.min(x, W - x), Math.min(y, H - y));
                    if (edge < 60) c.drawCircle(x, y, 1.5f, p);
                }
        }
    }

    private void glow(Canvas c, float x, float y, float rad, int color) {
        p.setShader(new RadialGradient(x, y, rad, color, color & 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawCircle(x, y, rad, p);
        p.setShader(null);
    }

    /* ---------- layout: pieces stacked and centred vertically ---------- */

    interface Piece {
        void draw(Canvas c, float y);
    }

    private final class Stack {
        final List<Float> heights = new ArrayList<>();
        final List<Piece> pieces = new ArrayList<>();
        final List<Float> gaps = new ArrayList<>();

        Stack add(float h, float gapBefore, Piece piece) {
            heights.add(h);
            gaps.add(heights.size() == 1 ? 0f : gapBefore);
            pieces.add(piece);
            return this;
        }

        /** A wrapped text block; *stars* mark words to highlight */
        Stack text(String s, float size, Typeface tf, int color, Layout.Alignment align, int maxLines, float a, float gap) {
            if (s == null || s.trim().isEmpty()) return this;
            float fitted = size > 60 ? fitBlock(s, tf, size, maxLines) : size;
            StaticLayout lay = layout(rich(s, fitted), fitted, tf, W - 2 * M, align, maxLines, fitted > 70 ? -0.04f : -0.015f, color);
            return add(lay.getHeight(), gap, (c, y) -> KeynoteRenderer.this.draw(c, lay, M, y + (1 - a) * 28, a));
        }

        /** A small rounded tag above a title */
        Stack tag(String s, float a, Layout.Alignment align) {
            if (s == null || s.trim().isEmpty()) return this;
            String plain = s.replace("*", "");
            return add(56, 0, (c, y) -> {
                if (a <= 0) return;
                tp.setTypeface(medium);
                tp.setTextSize(28);
                tp.setLetterSpacing(0.01f);
                float w = Math.min(W - 2 * M, tp.measureText(plain) + 70);
                float x = align == Layout.Alignment.ALIGN_CENTER ? (W - w) / 2f : M;
                float yy = y + (1 - a) * 20;
                p.setColor(withAlpha(dark ? 0x1AFFFFFF : 0x140C1310, a));
                r.set(x, yy, x + w, yy + 52);
                c.drawRoundRect(r, 26, 26, p);
                stroke.setStrokeWidth(1.5f);
                stroke.setColor(withAlpha(dark ? 0x33FFFFFF : 0x220C1310, a));
                c.drawRoundRect(r, 26, 26, stroke);
                p.setColor(withAlpha(accent, a));
                c.drawCircle(x + 28, yy + 26, 6, p);
                tp.setColor(withAlpha(ink, a));
                c.drawText(TextUtils.ellipsize(plain, tp, w - 60, TextUtils.TruncateAt.END).toString(), x + 46, yy + 36, tp);
            });
        }

        float total() {
            float t = 0;
            for (int i = 0; i < heights.size(); i++) t += heights.get(i) + gaps.get(i);
            return t;
        }

        void draw(Canvas c) {
            float y = Math.max(110, H * 0.47f - total() / 2f);
            for (int i = 0; i < pieces.size(); i++) {
                y += gaps.get(i);
                pieces.get(i).draw(c, y);
                y += heights.get(i);
            }
        }
    }

    /** Turns *word* into the accent colour in the italic serif, slightly larger */
    private CharSequence rich(String s, float size) {
        SpannableStringBuilder sb = new SpannableStringBuilder();
        boolean on = false;
        int n = 0;
        int start = 0;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '*') {
                if (on) {
                    sb.setSpan(new AccentSpan(serif, n % 2 == 0 ? accent : accent2, 1.12f), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    n++;
                } else start = sb.length();
                on = !on;
            } else sb.append(ch);
        }
        return sb;
    }

    private static final class AccentSpan extends android.text.style.MetricAffectingSpan {
        private final Typeface tf;
        private final int color;
        private final float scale;
        AccentSpan(Typeface tf, int color, float scale) {
            this.tf = tf;
            this.color = color;
            this.scale = scale;
        }
        private void apply(TextPaint t) {
            t.setTypeface(tf);
            t.setTextSize(t.getTextSize() * scale);
            t.setLetterSpacing(0f);
        }
        @Override public void updateMeasureState(TextPaint t) { apply(t); }
        @Override public void updateDrawState(TextPaint t) {
            apply(t);
            t.setColor(color);
        }
    }

    /* ---------- scenes ---------- */

    private void statement(Canvas c, Line l, float s) {
        String main = l.main.isEmpty() ? l.say : l.main;
        Stack st = new Stack().add(500, 0, (cc, y) -> orbit(cc, l, s, y, 500));
        st.tag(l.kicker, rise(s, 0.1f), Layout.Alignment.ALIGN_NORMAL);
        float size = fitBlock(main, black, 112, 2);
        StaticLayout lay = layout(rich(main, size), size, black, W - 2 * M, Layout.Alignment.ALIGN_NORMAL, 2, -0.045f, ink);
        float a = rise(s, 0.2f);
        st.add(lay.getHeight(), 30, (cc, y) -> {
            draw(cc, lay, M, y + (1 - a) * 36, a);
            p.setColor(accent);
            float w = Math.min(W - 2 * M, lay.getLineWidth(lay.getLineCount() - 1));
            r.set(M, y + lay.getHeight() + 10, M + w * ease(clamp((s - 0.4f) / 0.45f)), y + lay.getHeight() + 18);
            cc.drawRoundRect(r, 4, 4, p);
        });
        st.text(l.sub, 44, bold, soft, Layout.Alignment.ALIGN_NORMAL, 3, rise(s, 0.45f), 46).draw(c);
    }

    /**
     * Illustration for word-led scenes: a glowing icon tile at the centre, two rings turning
     * around it, and small related icons travelling on the rings.
     */
    private void orbit(Canvas c, Line l, float s, float top, float h) {
        float cx = W / 2f, cy = top + h / 2f;
        float a = rise(s, 0);
        float t = s;
        glow(c, cx, cy, 260, dark ? 0x5522C55E : 0x3316765A);
        // Rings
        stroke.setStrokeWidth(2);
        stroke.setPathEffect(new android.graphics.DashPathEffect(new float[]{6, 10}, t * 20));
        stroke.setColor(withAlpha(dark ? 0x55FFFFFF : 0x440C1310, a));
        float outer = Math.min(215, h / 2f - 44), inner = outer * 0.7f;
        c.drawCircle(cx, cy, inner * (0.8f + 0.2f * a), stroke);
        stroke.setPathEffect(null);
        stroke.setColor(withAlpha(dark ? 0x26FFFFFF : 0x1F0C1310, a));
        c.drawCircle(cx, cy, outer * (0.8f + 0.2f * a), stroke);
        // Satellites: the scene's item icons, or icons picked from the main icon
        String[] sats = new String[3];
        for (int i = 0; i < 3; i++) sats[i] = i < l.items.size() ? l.items.get(i).icon : SAT[(Math.abs((l.icon + l.main).hashCode()) + i) % SAT.length];
        for (int i = 0; i < 3; i++) {
            float k = rise(s, 0.25f + i * 0.12f);
            double ang = t * (i % 2 == 0 ? 0.45 : -0.35) + i * 2.1;
            float rad = i == 1 ? outer : inner;
            float x = cx + (float) Math.cos(ang) * rad, y = cy + (float) Math.sin(ang) * rad * 0.92f;
            p.setShadowLayer(12, 0, 6, withAlpha(0x55000000, k));
            p.setColor(withAlpha(dark ? 0xFF15201C : 0xFFFFFFFF, k));
            c.drawCircle(x, y, 38, p);
            p.clearShadowLayer();
            icon(c, sats[i], x - 20, y - 20, 40, withAlpha(i == 1 ? accent2 : accent, k));
        }
        // Sparks drifting up
        p.setColor(withAlpha(dark ? 0x99B6F36B : 0x8816765A, a));
        for (int i = 0; i < 8; i++) {
            float ph = (t * 0.25f + i * 0.13f) % 1f;
            c.drawCircle(cx - 200 + i * 57, cy + 150 - ph * 300, 3 * (1 - ph) + 1, p);
        }
        // Centre tile pops in
        float k = easeBack(clamp((s - 0.05f) / 0.4f));
        float size = Math.min(150, inner * 1.05f) * k;
        if (size > 1) {
            float bob = 6 * (float) Math.sin(t * 2);
            tileColored(c, cx - size / 2, cy - size / 2 + bob, size, l.icon.isEmpty() ? "sparkle" : l.icon, clamp(k), 0xFF46C994, 0xFF11684F);
        }
    }

    private static final String[] SAT = {"sparkle", "chart", "bulb", "target", "rocket", "users", "star", "heart"};

    private void quote(Canvas c, Line l, float s) {
        String main = l.main.isEmpty() ? l.say : l.main;
        // Words appear one after another
        String plain = main;
        int words = plain.split("\\s+").length;
        int shown = Math.min(words, 1 + (int) (s / 0.12f));
        CharSequence styled = rich(main, 80);
        SpannableStringBuilder sb = new SpannableStringBuilder(styled);
        int count = 0;
        for (int i = 0; i < sb.length(); i++) {
            if (i == 0 || (sb.charAt(i - 1) == ' ' && sb.charAt(i) != ' ')) count++;
            if (count > shown) {
                sb.setSpan(new ForegroundColorSpan(withAlpha(ink, 0.1f)), i, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                break;
            }
        }
        float size = fitBlock(plain, black, plain.length() > 42 ? 64 : 80, 4);
        StaticLayout lay = layout(sb, size, black, W - 2 * M, Layout.Alignment.ALIGN_CENTER, 4, -0.035f, ink);
        new Stack().add(440, 0, (cc, y) -> orbit(cc, l, s, y, 440))
            .tag(l.kicker, rise(s, 0.1f), Layout.Alignment.ALIGN_CENTER)
            .add(lay.getHeight(), 30, (cc, y) -> draw(cc, lay, M, y, 1))
            .text(l.sub, 40, medium, soft, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.5f), 36)
            .draw(c);
    }

    private void bigNumber(Canvas c, Line l, float s, float t) {
        String num = l.number.isEmpty() ? l.main.replace("*", "") : l.number;
        float size = fit(num, black, 210, W - 2 * M);
        float k = ease(clamp((s - 0.05f) / 0.7f));
        Stack st = new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL);
        st.add(size * 0.95f, 24, (cc, y) -> {
            glow(cc, M + 220, y + size * 0.45f, 300, dark ? 0x4422C55E : 0x2216765A);
            // The number in a soft vertical gradient
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.05f);
            tp.setShader(new LinearGradient(0, y, 0, y + size, ink, dark ? 0xFFB9F3C9 : 0xFF2E5C4C, Shader.TileMode.CLAMP));
            tp.setAlpha((int) (255 * rise(s, 0)));
            cc.drawText(countUp(num, k), M, y + size * 0.78f, tp);
            tp.setShader(null);
            tp.setAlpha(255);
        });
        st.text(l.label.isEmpty() ? "" : "*" + l.label.replace("*", "") + "*", 54, medium, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.3f), 6);
        if (!l.notify.isEmpty()) st.add(470, 60, (cc, y) -> phoneMock(cc, l, s, y));
        else st.add(420, 60, (cc, y) -> growth(cc, l, s, y, 420));
        st.draw(c);
    }

    /** A rising chart in a glass card: bars grow, a line draws across them, the last point pulses */
    private void growth(Canvas c, Line l, float s, float top, float h) {
        float a = rise(s, 0.15f);
        float x0 = M, x1 = W - M, y0 = top, y1 = top + h;
        p.setColor(withAlpha(dark ? 0x12FFFFFF : 0xB3FFFFFF, a));
        r.set(x0, y0, x1, y1);
        c.drawRoundRect(r, 36, 36, p);
        stroke.setStrokeWidth(1.5f);
        stroke.setColor(withAlpha(cardEdge, a));
        c.drawRoundRect(r, 36, 36, stroke);
        // Grid lines
        stroke.setColor(withAlpha(faint, a));
        for (int i = 1; i <= 3; i++) c.drawLine(x0 + 30, y0 + h * i / 4f, x1 - 30, y0 + h * i / 4f, stroke);
        int n = 6;
        float bw = (x1 - x0 - 60 - (n - 1) * 18) / n;
        float base = y1 - 40;
        float[] hs = {0.22f, 0.3f, 0.38f, 0.52f, 0.68f, 0.9f};
        path.reset();
        float k = ease(clamp((s - 0.3f) / 0.9f));
        for (int i = 0; i < n; i++) {
            float bh = (h - 90) * hs[i] * ease(clamp((s - 0.25f - i * 0.08f) / 0.5f));
            float bx = x0 + 30 + i * (bw + 18);
            p.setShader(new LinearGradient(0, base - bh, 0, base, withAlpha(i == n - 1 ? LIME : 0xFF4FBF8A, a), withAlpha(GREEN_DEEP, a * 0.6f), Shader.TileMode.CLAMP));
            r.set(bx, base - bh, bx + bw, base);
            c.drawRoundRect(r, 14, 14, p);
            p.setShader(null);
            float px = bx + bw / 2, py = base - (h - 90) * hs[i] - 26;
            if (i == 0) path.moveTo(px, py);
            else path.lineTo(px, py);
        }
        PathMeasure pm = new PathMeasure(path, false);
        Path seg = new Path();
        pm.getSegment(0, pm.getLength() * k, seg, true);
        stroke.setStrokeWidth(5);
        stroke.setColor(withAlpha(ink, a));
        c.drawPath(seg, stroke);
        if (k >= 1) {
            float px = x0 + 30 + (n - 1) * (bw + 18) + bw / 2, py = base - (h - 90) * hs[n - 1] - 26;
            float pulse = 1 + 0.25f * (float) Math.abs(Math.sin(s * 4));
            glow(c, px, py, 40 * pulse, 0x88B6F36B);
            p.setColor(LIME);
            c.drawCircle(px, py, 10, p);
        }
        icon(c, l.icon.isEmpty() ? "chart" : l.icon, x0 + 34, y0 + 30, 40, withAlpha(accent, a));
    }

    /** Phone with a notification sliding in */
    private void phoneMock(Canvas c, Line l, float s, float top) {
        float a = rise(s, 0.25f);
        float w = 330, h = 470, x = (W - w) / 2f, y = top + (1 - a) * 60;
        p.setShadowLayer(40, 0, 20, withAlpha(0x88000000, a));
        p.setColor(withAlpha(0xFF0B1210, a));
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, 54, 54, p);
        p.clearShadowLayer();
        stroke.setStrokeWidth(4);
        stroke.setColor(withAlpha(0xFFC9D1CD, a));
        c.drawRoundRect(r, 54, 54, stroke);
        p.setShader(new LinearGradient(x, y, x, y + h, withAlpha(0xFF246B53, a), withAlpha(0xFF08110E, a), Shader.TileMode.CLAMP));
        r.set(x + 12, y + 12, x + w - 12, y + h - 12);
        c.drawRoundRect(r, 44, 44, p);
        p.setShader(null);
        p.setColor(withAlpha(0xFF000000, a));
        r.set(x + w / 2 - 48, y + 26, x + w / 2 + 48, y + 52);
        c.drawRoundRect(r, 13, 13, p);
        text(c, "9:41", x + w / 2, y + 160, 88, bold, withAlpha(0xFFFFFFFF, a), 1, Paint.Align.CENTER, w);
        float k = ease(clamp((s - 0.55f) / 0.35f));
        if (k > 0) {
            float ny = y + 215 - (1 - k) * 50;
            p.setColor(withAlpha(0xD9EEF3F0, k));
            r.set(x + 24, ny, x + w - 24, ny + 104);
            c.drawRoundRect(r, 26, 26, p);
            tile(c, x + 42, ny + 22, 60, "card", k * a);
            StaticLayout n = layout(l.notify, 24, bold, w - 150, Layout.Alignment.ALIGN_NORMAL, 3, -0.01f, 0xFF0C1310);
            draw(c, n, x + 116, ny + 52 - n.getHeight() / 2f, k);
        }
    }

    private void gauge(Canvas c, Line l, float s) {
        String num = l.number.isEmpty() ? l.main.replace("*", "") : l.number;
        float size = fit(num, black, 180, W - 2 * M);
        Stack st = new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL);
        if (!num.isEmpty()) st.add(size * 0.9f, 20, (cc, y) -> text(cc, countUp(num, ease(clamp(s / 0.7f))), M, y + size * 0.76f, size, black, ink, rise(s, 0), Paint.Align.LEFT, W));
        st.text(l.label, 52, bold, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.15f), 8);
        st.add(330, 60, (cc, y) -> {
            float cx = W / 2f, cy = y + 300, rad = 250;
            r.set(cx - rad, cy - rad, cx + rad, cy + rad);
            stroke.setStrokeWidth(38);
            stroke.setColor(faint);
            cc.drawArc(r, 180, 180, false, stroke);
            float v = l.value * ease(clamp((s - 0.25f) / 0.8f));
            stroke.setShader(new LinearGradient(cx - rad, cy, cx + rad, cy, GREEN_DEEP, LIME, Shader.TileMode.CLAMP));
            cc.drawArc(r, 180, 180 * Math.max(0.01f, v), false, stroke);
            stroke.setShader(null);
            p.setColor(soft);
            for (int i = 0; i <= 12; i++) {
                double a = Math.PI + Math.PI * i / 12;
                cc.drawCircle(cx + (float) Math.cos(a) * (rad - 58), cy + (float) Math.sin(a) * (rad - 58), 3.5f, p);
            }
            double a = Math.PI + Math.PI * v;
            stroke.setStrokeWidth(9);
            stroke.setColor(ink);
            cc.drawLine(cx, cy, cx + (float) Math.cos(a) * (rad - 78), cy + (float) Math.sin(a) * (rad - 78), stroke);
            p.setColor(ink);
            cc.drawCircle(cx, cy, 22, p);
            p.setColor(LIME);
            cc.drawCircle(cx, cy, 10, p);
            int n = Math.min(2, l.items.size());
            for (int i = 0; i < n; i++) {
                float tx = cx - (n == 1 ? 45 : 115) + i * 140, ty = cy - 190;
                float k = rise(s, 0.5f + i * 0.12f);
                tile(cc, tx, ty - (1 - k) * 24, 90, l.items.get(i).icon, k);
                text(cc, l.items.get(i).label, tx + 45, ty + 126, 28, medium, ink, k, Paint.Align.CENTER, 150);
            }
        });
        st.draw(c);
    }

    /** Rows of icon tile + label inside a glass card; used by steps and checklists */
    private Piece rows(Line l, float s, float start, float step, boolean progress, float[] outH) {
        int n = Math.max(1, Math.min(5, l.items.size()));
        float rowH = 116;
        outH[0] = n * rowH + 40;
        return (c, y) -> {
            float a = rise(s, start - 0.1f);
            p.setColor(withAlpha(dark ? 0x14FFFFFF : 0x99FFFFFF, a));
            r.set(M - 10, y, W - M + 10, y + outH[0]);
            c.drawRoundRect(r, 40, 40, p);
            stroke.setStrokeWidth(1.5f);
            stroke.setColor(withAlpha(cardEdge, a));
            c.drawRoundRect(r, 40, 40, stroke);
            float filled = clamp((s - start) / Math.max(0.9f, n * step)) * n;
            if (progress && n > 1) {
                p.setColor(faint);
                r.set(M + 54, y + 20 + rowH / 2, M + 62, y + 20 + rowH * (n - 0.5f));
                c.drawRoundRect(r, 4, 4, p);
                p.setShader(new LinearGradient(0, y, 0, y + outH[0], LIME, GREEN, Shader.TileMode.CLAMP));
                r.set(M + 54, y + 20 + rowH / 2, M + 62, y + 20 + rowH / 2 + rowH * Math.max(0, Math.min(n - 1, filled - 0.6f)));
                c.drawRoundRect(r, 4, 4, p);
                p.setShader(null);
            }
            for (int i = 0; i < n && i < l.items.size(); i++) {
                float k = progress ? 0.3f + 0.7f * clamp(filled - i) : rise(s, start + i * step);
                float ry = y + 20 + i * rowH;
                float slide = progress ? 0 : (1 - k) * 50;
                tile(c, M + 12 - slide, ry + 12, 92, l.items.get(i).icon, k);
                StaticLayout lab = layout(rich(l.items.get(i).label, 44), 44, bold, W - 2 * M - 150, Layout.Alignment.ALIGN_NORMAL, 2, -0.02f, ink);
                draw(c, lab, M + 132 - slide, ry + 58 - lab.getHeight() / 2f, k);
                if (!progress && k >= 1) icon(c, "check", W - M - 52, ry + 40, 32, accent);
            }
        };
    }

    private void steps(Canvas c, Line l, float s) {
        float[] h = new float[1];
        Piece rp = rows(l, s, 0.3f, 0.4f, true, h);
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 72, black, ink, Layout.Alignment.ALIGN_NORMAL, 3, rise(s, 0.05f), 24)
            .add(h[0], 44, rp)
            .text(l.sub, 38, medium, soft, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 1.0f), 32)
            .draw(c);
    }

    private void checklist(Canvas c, Line l, float s) {
        float[] h = new float[1];
        Piece rp = rows(l, s, 0.3f, 0.28f, false, h);
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 80, black, ink, Layout.Alignment.ALIGN_NORMAL, 3, rise(s, 0.05f), 24)
            .add(h[0], 44, rp)
            .text(l.sub, 38, medium, soft, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 1.0f), 32)
            .draw(c);
    }

    private void rules(Canvas c, Line l, float s) {
        int n = Math.min(4, l.items.size());
        float cw = (W - 2 * M - 24) / 2f, ch = 250;
        int rowsN = (n + 1) / 2;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .text(l.main, 76, black, ink, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.08f), 24)
            .add(rowsN * ch + (rowsN - 1) * 24, 50, (cc, top) -> {
                for (int i = 0; i < n; i++) {
                    float x = M + (i % 2) * (cw + 24), y2 = top + (i / 2) * (ch + 24);
                    float k = rise(s, 0.25f + i * 0.15f);
                    p.setColor(withAlpha(card, k));
                    r.set(x, y2 + (1 - k) * 30, x + cw, y2 + ch + (1 - k) * 30);
                    cc.drawRoundRect(r, 36, 36, p);
                    stroke.setStrokeWidth(1.5f);
                    stroke.setColor(withAlpha(cardEdge, k));
                    cc.drawRoundRect(r, 36, 36, stroke);
                    icon(cc, l.items.get(i).icon, x + cw / 2 - 38, y2 + 44, 76, withAlpha(ink, k));
                    StaticLayout lab = layout(rich(l.items.get(i).label, 34), 34, bold, cw - 32, Layout.Alignment.ALIGN_CENTER, 2, -0.02f, ink);
                    draw(cc, lab, x + 16, y2 + 150, k);
                    float strike = ease(clamp((s - 0.6f - i * 0.2f) / 0.3f));
                    if (strike > 0) {
                        stroke.setStrokeWidth(7);
                        stroke.setColor(CORAL);
                        cc.drawLine(x + cw * 0.2f, y2 + 138, x + cw * 0.2f + cw * 0.6f * strike, y2 + 138 - 104 * strike, stroke);
                    }
                }
            })
            .draw(c);
    }

    private void journey(Canvas c, Line l, float s, float t) {
        int n = Math.max(2, Math.min(6, l.items.size()));
        float gap = Math.min(140, 640f / n);
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .text(l.main.isEmpty() ? "the *journey*" : l.main, 70, black, ink, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.05f), 24)
            .add(gap * (n - 1) + 100, 50, (cc, top) -> {
                path.reset();
                float[][] pts = new float[n][2];
                for (int i = 0; i < n; i++) {
                    pts[i][0] = i % 2 == 0 ? W * 0.24f : W * 0.6f;
                    pts[i][1] = top + i * gap;
                    if (i == 0) path.moveTo(pts[i][0] + 46, pts[i][1] + 46);
                    else path.cubicTo(pts[i - 1][0] + 46, pts[i - 1][1] + 46 + gap * 0.55f, pts[i][0] + 46, pts[i][1] + 46 - gap * 0.55f, pts[i][0] + 46, pts[i][1] + 46);
                }
                float prog = clamp((s - 0.25f) / Math.max(1.1f, n * 0.32f));
                PathMeasure pm = new PathMeasure(path, false);
                Path seg = new Path();
                pm.getSegment(0, pm.getLength() * prog, seg, true);
                stroke.setStrokeWidth(4);
                stroke.setColor(dark ? 0xAAB9D8CC : 0xAA16765A);
                cc.drawPath(seg, stroke);
                int active = Math.min(n - 1, (int) (prog * (n - 1) + 0.001f));
                for (int i = 0; i < n && i < l.items.size(); i++) {
                    float k = clamp(prog * (n - 1) - i + 1);
                    boolean on = i == active;
                    float x = pts[i][0], y = pts[i][1];
                    if (on) glow(cc, x + 46, y + 46, 130, 0x5579D65A);
                    tileColored(cc, x, y, 92, l.items.get(i).icon, 0.3f + 0.7f * k, on ? LIME : 0xFF1F6B55, on ? 0xFF6FBF3F : 0xFF0D4636);
                    if (on) {
                        p.setColor(LIME);
                        float b = 6 + 2 * (float) Math.sin(t * 6);
                        for (int q = 0; q < 4; q++) {
                            float qx = x - b + (q % 2) * (92 + 2 * b), qy = y - b + (q / 2) * (92 + 2 * b);
                            cc.drawRect(qx - 5, qy - 5, qx + 5, qy + 5, p);
                        }
                    }
                    boolean right = i % 2 == 0;
                    text(cc, l.items.get(i).label.replace("*", ""), right ? x + 118 : x - 26, y + 58, on ? 38 : 34, on ? bold : medium, withAlpha(on ? ink : soft, 0.3f + 0.7f * k), 1, right ? Paint.Align.LEFT : Paint.Align.RIGHT, right ? W - x - 140 : x - 40);
                }
            })
            .draw(c);
    }

    private void calendar(Canvas c, Line l, float s) {
        int cols = 7, rowsN = 4;
        float size = (W - 2 * M - 6 * 14) / 7f;
        int lit = Math.max(1, Math.round(l.value * cols * rowsN));
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 70, black, ink, Layout.Alignment.ALIGN_NORMAL, 3, rise(s, 0.05f), 24)
            .text(l.label, 44, bold, soft, Layout.Alignment.ALIGN_NORMAL, 1, rise(s, 0.2f), 40)
            .add(rowsN * (size + 14) + 90, 24, (cc, top) -> {
                float prog = clamp((s - 0.35f) / 1.1f);
                for (int i = 0; i < cols * rowsN; i++) {
                    float x = M + (i % cols) * (size + 14), y = top + (i / cols) * (size + 14);
                    boolean isLit = lit >= cols * rowsN || (i * 997 % (cols * rowsN)) < lit;
                    float k = isLit ? clamp(prog * 1.6f - (i % 7) * 0.08f) : 0;
                    p.setColor(faint);
                    r.set(x, y, x + size, y + size);
                    cc.drawRoundRect(r, 18, 18, p);
                    if (k > 0) {
                        p.setShadowLayer(14, 0, 6, withAlpha(0x6622C55E, k));
                        p.setShader(new LinearGradient(x, y, x, y + size, withAlpha(LIME, k), withAlpha(GREEN, k), Shader.TileMode.CLAMP));
                        cc.drawRoundRect(r, 18, 18, p);
                        p.setShader(null);
                        p.clearShadowLayer();
                    }
                }
                float m = easeBack(clamp((s - 1.5f) / 0.3f));
                if (m > 0) {
                    float cx = M + 36, cy = top + rowsN * (size + 14) + 48;
                    int col = l.good ? GREEN : CORAL;
                    stroke.setStrokeWidth(5);
                    stroke.setColor(col);
                    cc.drawCircle(cx, cy, 32 * m, stroke);
                    icon(cc, l.good ? "check" : "cross", cx - 20, cy - 20, 40, col);
                }
            })
            .draw(c);
    }

    private void bucket(Canvas c, Line l, float s, float t) {
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 120, black, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.05f), 20)
            .text(l.sub, 44, medium, soft, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.2f), 12)
            .add(470, 60, (cc, top) -> {
                float bx = W / 2f, bw = 420, bh = 340;
                path.reset();
                path.moveTo(bx - bw / 2, top);
                path.lineTo(bx + bw / 2, top);
                path.lineTo(bx + bw * 0.38f, top + bh);
                path.lineTo(bx - bw * 0.38f, top + bh);
                path.close();
                float level = 0.8f - 0.36f * ease(clamp((s - 0.3f) / 2.5f));
                cc.save();
                cc.clipPath(path);
                p.setShader(new LinearGradient(0, top, 0, top + bh, dark ? 0xFF2D6B54 : 0x8822C55E, dark ? 0xFF153A2D : 0x5516765A, Shader.TileMode.CLAMP));
                cc.drawRect(bx - bw, top + bh * (1 - level) + 5 * (float) Math.sin(t * 3), bx + bw, top + bh, p);
                p.setShader(null);
                cc.restore();
                stroke.setStrokeWidth(5);
                stroke.setColor(dark ? 0xFFC3CCC8 : 0xFF4D5652);
                cc.drawPath(path, stroke);
                p.setColor(dark ? 0xFF9FE0C3 : GREEN_DEEP);
                for (int i = 0; i < 6; i++) {
                    float ph = (t * 0.9f + i * 0.37f) % 1f;
                    cc.drawCircle(bx + (i % 3) * 22 - 12, top + bh + 16 + ph * 110, 7 * (1 - ph) + 2, p);
                }
            })
            .draw(c);
    }

    private void dots(Canvas c, Line l, float s, float t) {
        String num = l.number.isEmpty() ? l.main.replace("*", "") : l.number;
        float size = fit(num, black, 180, W - 2 * M);
        float gap = 17;
        int cols = (int) ((W - 2 * M) / gap), rowsN = 22;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .add(size * 0.9f, 20, (cc, y) -> text(cc, countUp(num, ease(clamp(s / 0.8f))), M, y + size * 0.76f, size, black, ink, rise(s, 0.05f), Paint.Align.LEFT, W))
            .text(l.label.isEmpty() ? "" : "*" + l.label.replace("*", "") + "*", 50, medium, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.25f), 6)
            .add(rowsN * gap, 50, (cc, top) -> {
                float prog = clamp((s - 0.25f) / 1.3f);
                glow(cc, W / 2f, top + rowsN * gap / 2f, 360, dark ? 0x3322C55E : 0x2216765A);
                for (int yy = 0; yy < rowsN; yy++)
                    for (int xx = 0; xx < cols; xx++) {
                        int idx = yy * cols + xx;
                        boolean on = (idx * 7919 % (rowsN * cols)) / (float) (rowsN * cols) < prog;
                        p.setColor(on ? (dark ? 0xFF9BE77A : GREEN_DEEP) : faint);
                        cc.drawCircle(M + xx * gap + gap / 2, top + yy * gap, on ? 3.3f : 2.2f, p);
                    }
            })
            .draw(c);
    }

    private void bars(Canvas c, Line l, float s) {
        int n = Math.max(1, Math.min(4, l.items.size()));
        double[] v = new double[n];
        double max = 0;
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            v[i] = numberOf(it.number.isEmpty() ? it.label : it.number);
            max = Math.max(max, v[i]);
        }
        final double mx = max;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 70, black, ink, Layout.Alignment.ALIGN_NORMAL, 3, rise(s, 0.05f), 24)
            .add(560, 50, (cc, top) -> {
                float base = top + 500, maxH = 420, bw = (W - 2 * M - (n - 1) * 28) / n;
                for (int i = 0; i < n; i++) {
                    float k = ease(clamp((s - 0.25f - i * 0.18f) / 0.55f));
                    float h = (float) (mx > 0 ? Math.max(0.08, v[i] / mx) : 0.5) * maxH * k;
                    float x = M + i * (bw + 28);
                    p.setShadowLayer(20, 0, 10, 0x4422C55E);
                    p.setShader(new LinearGradient(0, base - h, 0, base, i == n - 1 ? LIME : 0xFF5FC68F, GREEN_DEEP, Shader.TileMode.CLAMP));
                    r.set(x, base - h, x + bw, base);
                    cc.drawRoundRect(r, 22, 22, p);
                    p.setShader(null);
                    p.clearShadowLayer();
                    Item it = l.items.get(i);
                    if (!it.number.isEmpty()) text(cc, countUp(it.number, k), x + bw / 2, base - h - 20, Math.min(52, bw * 0.32f), black, ink, k, Paint.Align.CENTER, bw + 28);
                    text(cc, it.label.replace("*", ""), x + bw / 2, base + 50, 30, medium, soft, k, Paint.Align.CENTER, bw + 20);
                }
            })
            .draw(c);
    }

    private void tiles(Canvas c, Line l, float s) {
        String main = l.main.isEmpty() ? l.say : l.main;
        int n = Math.max(2, Math.min(21, l.count > 0 ? l.count : 7));
        int cols = Math.min(7, n);
        int rowsN = (n + cols - 1) / cols;
        float tw = (W - 2 * M - (cols - 1) * 12) / cols, th = tw * 0.66f;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .text(main, 120, black, ink, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.08f), 24)
            .add(rowsN * (th + 14), 60, (cc, top) -> {
                for (int i = 0; i < n; i++) {
                    float k = easeBack(clamp((s - 0.35f - i * 0.05f) / 0.3f));
                    if (k <= 0) continue;
                    float x = M + (i % cols) * (tw + 12), y = top + (i / cols) * (th + 14);
                    cc.save();
                    cc.scale(1, Math.max(0.01f, k), x + tw / 2, y + th / 2);
                    p.setShadowLayer(16, 0, 8, dark ? 0x55FFFFFF : 0x33000000);
                    p.setColor(dark ? 0xFFF1F3F2 : 0xFF0C1310);
                    r.set(x, y, x + tw, y + th);
                    cc.drawRoundRect(r, 14, 14, p);
                    p.clearShadowLayer();
                    text(cc, String.valueOf(i + 1), x + tw / 2, y + th * 0.66f, th * 0.42f, bold, dark ? 0xFF0C1310 : 0xFFF1F3F2, 1, Paint.Align.CENTER, tw);
                    cc.restore();
                }
            })
            .draw(c);
    }

    private void cta(Canvas c, Line l, float s, float t) {
        String main = l.main.isEmpty() ? l.say : l.main;
        float ctaSize = fitBlock(main, black, 58, 3) * 0.92f;
        StaticLayout lay = layout(main.replace("*", ""), ctaSize, black, W - 2 * M - 80, Layout.Alignment.ALIGN_CENTER, 3, -0.02f, Color.WHITE);
        float h = lay.getHeight() + 84;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .add(h, 30, (cc, y) -> {
                float a = rise(s, 0.05f);
                float pulse = 1f + 0.025f * (float) Math.sin(t * 5);
                cc.save();
                cc.scale(pulse, pulse, W / 2f, y + h / 2);
                p.setShadowLayer(40, 0, 16, withAlpha(0x7722C55E, a));
                p.setShader(new LinearGradient(M, y, W - M, y + h, withAlpha(0xFF34C784, a), withAlpha(GREEN_DEEP, a), Shader.TileMode.CLAMP));
                r.set(M, y + (1 - a) * 30, W - M, y + h + (1 - a) * 30);
                cc.drawRoundRect(r, h / 2, h / 2, p);
                p.setShader(null);
                p.clearShadowLayer();
                draw(cc, lay, M + 40, y + 42 + (1 - a) * 30, a);
                cc.restore();
            })
            .text(l.sub, 40, medium, soft, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.35f), 40)
            .add(80, 40, (cc, y) -> {
                float b = 14 * (float) Math.abs(Math.sin(t * 4));
                stroke.setStrokeWidth(9);
                stroke.setColor(accent);
                cc.drawLine(W / 2f - 32, y + b, W / 2f, y + 30 + b, stroke);
                cc.drawLine(W / 2f, y + 30 + b, W / 2f + 32, y + b, stroke);
            })
            .draw(c);
    }

    /* ---------- drawing helpers ---------- */

    private void tile(Canvas c, float x, float y, float size, String icon, float a) {
        tileColored(c, x, y, size, icon, a, 0xFF3FB98C, 0xFF136B52);
    }

    private void tileColored(Canvas c, float x, float y, float size, String icon, float a, int top, int bottom) {
        if (a <= 0) return;
        p.setShadowLayer(18, 0, 10, withAlpha(0x66000000, a));
        p.setShader(new LinearGradient(x, y, x + size * 0.4f, y + size, withAlpha(top, a), withAlpha(bottom, a), Shader.TileMode.CLAMP));
        r.set(x, y, x + size, y + size);
        c.drawRoundRect(r, size * 0.26f, size * 0.26f, p);
        p.setShader(null);
        p.clearShadowLayer();
        icon(c, icon, x + size * 0.25f, y + size * 0.25f, size * 0.5f, withAlpha(0xFFFFFFFF, a));
    }

    /** Simple line icons drawn on a size x size box */
    private void icon(Canvas c, String name, float x, float y, float s, int color) {
        stroke.setColor(color);
        stroke.setStrokeWidth(Math.max(2.5f, s * 0.08f));
        p.setColor(color);
        float u = s / 24f;
        c.save();
        c.translate(x, y);
        c.scale(u, u);
        stroke.setStrokeWidth(Math.max(1.6f, 2f));
        switch (name == null ? "" : name) {
            case "card": rr(c, 2, 5, 22, 19, 2.5f); c.drawLine(2, 10, 22, 10, stroke); c.drawLine(6, 15, 10, 15, stroke); break;
            case "chat": path.reset(); path.moveTo(4, 4); path.lineTo(20, 4); path.lineTo(20, 16); path.lineTo(9, 16); path.lineTo(4, 20); path.close(); c.drawPath(path, stroke); break;
            case "search": c.drawCircle(10, 10, 6.5f, stroke); c.drawLine(15, 15, 21, 21, stroke); break;
            case "key": c.drawCircle(16, 8, 5, stroke); c.drawLine(12.5f, 11.5f, 3, 21, stroke); c.drawLine(6, 18, 8.5f, 20.5f, stroke); break;
            case "sparkle": star4(c, 11, 11, 8); c.drawLine(19, 17, 19, 23, stroke); c.drawLine(16, 20, 22, 20, stroke); break;
            case "download": c.drawLine(12, 3, 12, 15, stroke); c.drawLine(7, 10, 12, 15, stroke); c.drawLine(17, 10, 12, 15, stroke); c.drawLine(5, 20, 19, 20, stroke); break;
            case "upload": c.drawLine(12, 15, 12, 3, stroke); c.drawLine(7, 8, 12, 3, stroke); c.drawLine(17, 8, 12, 3, stroke); c.drawLine(5, 20, 19, 20, stroke); break;
            case "coffee": rr(c, 4, 9, 16, 20, 2); c.drawArc(new RectF(14, 11, 20, 17), -90, 180, false, stroke); c.drawLine(8, 3, 8, 6, stroke); c.drawLine(12, 3, 12, 6, stroke); break;
            case "food": c.drawLine(7, 3, 7, 21, stroke); c.drawLine(4, 3, 4, 8, stroke); c.drawLine(10, 3, 10, 8, stroke); c.drawArc(new RectF(4, 4, 10, 11), 0, 180, false, stroke); c.drawLine(17, 3, 17, 21, stroke); c.drawArc(new RectF(14, 3, 20, 13), 180, 180, false, stroke); break;
            case "users": c.drawCircle(9, 8, 3.5f, stroke); c.drawArc(new RectF(3, 14, 15, 26), 180, 180, false, stroke); c.drawCircle(17, 9, 3, stroke); c.drawArc(new RectF(14, 15, 22, 25), 200, 140, false, stroke); break;
            case "phone": rr(c, 6, 2, 18, 22, 3); c.drawLine(10, 19, 14, 19, stroke); break;
            case "rupee": c.drawLine(6, 4, 18, 4, stroke); c.drawLine(6, 9, 18, 9, stroke); c.drawArc(new RectF(2, 4, 14, 14), -90, 180, false, stroke); c.drawLine(8, 14, 16, 21, stroke); break;
            case "dollar": c.drawLine(12, 2, 12, 22, stroke); path.reset(); path.moveTo(17, 7); path.cubicTo(15, 4, 7, 4, 7, 8.5f); path.cubicTo(7, 13, 17, 11, 17, 15.5f); path.cubicTo(17, 20, 9, 20, 7, 17); c.drawPath(path, stroke); break;
            case "chart": c.drawLine(4, 20, 20, 20, stroke); c.drawLine(7, 20, 7, 13, stroke); c.drawLine(12, 20, 12, 8, stroke); c.drawLine(17, 20, 17, 4, stroke); break;
            case "check": c.drawLine(4, 12.5f, 9.5f, 18, stroke); c.drawLine(9.5f, 18, 20, 6, stroke); break;
            case "cross": c.drawLine(5, 5, 19, 19, stroke); c.drawLine(19, 5, 5, 19, stroke); break;
            case "calendar": rr(c, 3, 5, 21, 21, 2.5f); c.drawLine(3, 10, 21, 10, stroke); c.drawLine(8, 3, 8, 7, stroke); c.drawLine(16, 3, 16, 7, stroke); break;
            case "link": rr(c, 2, 9, 13, 16, 3.5f); rr(c, 11, 8, 22, 15, 3.5f); break;
            case "plus": c.drawLine(12, 4, 12, 20, stroke); c.drawLine(4, 12, 20, 12, stroke); break;
            case "grid": rr(c, 3, 3, 10.5f, 10.5f, 1.5f); rr(c, 13.5f, 3, 21, 10.5f, 1.5f); rr(c, 3, 13.5f, 10.5f, 21, 1.5f); rr(c, 13.5f, 13.5f, 21, 21, 1.5f); break;
            case "doc": rr(c, 5, 2, 19, 22, 2); c.drawLine(9, 9, 15, 9, stroke); c.drawLine(9, 13, 15, 13, stroke); c.drawLine(9, 17, 13, 17, stroke); break;
            case "copy": rr(c, 8, 8, 21, 21, 2); path.reset(); path.moveTo(4, 16); path.lineTo(4, 4); path.lineTo(16, 4); c.drawPath(path, stroke); break;
            case "clock": c.drawCircle(12, 12, 9, stroke); c.drawLine(12, 7, 12, 12, stroke); c.drawLine(12, 12, 16, 14, stroke); break;
            case "rocket": path.reset(); path.moveTo(12, 2); path.cubicTo(17, 6, 17, 13, 15, 17); path.lineTo(9, 17); path.cubicTo(7, 13, 7, 6, 12, 2); c.drawPath(path, stroke); c.drawCircle(12, 9, 2, stroke); c.drawLine(10, 20, 10, 22, stroke); c.drawLine(14, 20, 14, 22, stroke); break;
            case "globe": c.drawCircle(12, 12, 9, stroke); c.drawLine(3, 12, 21, 12, stroke); c.drawOval(new RectF(8, 3, 16, 21), stroke); break;
            case "lock": rr(c, 5, 10, 19, 21, 2); c.drawArc(new RectF(8, 3, 16, 13), 180, 180, false, stroke); break;
            case "mic": rr(c, 9, 2, 15, 14, 3); c.drawArc(new RectF(5, 7, 19, 17), 0, 180, false, stroke); c.drawLine(12, 17, 12, 21, stroke); break;
            case "video": rr(c, 2, 6, 16, 18, 2); path.reset(); path.moveTo(16, 10); path.lineTo(22, 7); path.lineTo(22, 17); path.lineTo(16, 14); c.drawPath(path, stroke); break;
            case "bulb": c.drawCircle(12, 9, 6, stroke); c.drawLine(9, 17, 15, 17, stroke); c.drawLine(10, 20, 14, 20, stroke); break;
            case "target": c.drawCircle(12, 12, 9, stroke); c.drawCircle(12, 12, 5, stroke); c.drawCircle(12, 12, 1.5f, p); break;
            case "heart": path.reset(); path.moveTo(12, 20); path.cubicTo(2, 13, 4, 4, 12, 8); path.cubicTo(20, 4, 22, 13, 12, 20); c.drawPath(path, stroke); break;
            case "star": star4(c, 12, 12, 9); break;
            case "bell": path.reset(); path.moveTo(5, 17); path.cubicTo(7, 14, 6, 5, 12, 5); path.cubicTo(18, 5, 17, 14, 19, 17); path.close(); c.drawPath(path, stroke); c.drawLine(10, 20, 14, 20, stroke); break;
            case "code": c.drawLine(8, 7, 3, 12, stroke); c.drawLine(3, 12, 8, 17, stroke); c.drawLine(16, 7, 21, 12, stroke); c.drawLine(21, 12, 16, 17, stroke); break;
            case "gift": rr(c, 3, 9, 21, 21, 2); c.drawLine(12, 9, 12, 21, stroke); c.drawLine(3, 13, 21, 13, stroke); c.drawCircle(9.5f, 6.5f, 2.5f, stroke); c.drawCircle(14.5f, 6.5f, 2.5f, stroke); break;
            case "home": path.reset(); path.moveTo(3, 11); path.lineTo(12, 3); path.lineTo(21, 11); c.drawPath(path, stroke); rr(c, 6, 10, 18, 21, 1); break;
            default: star4(c, 12, 12, 8);
        }
        c.restore();
    }

    private void rr(Canvas c, float l, float t, float rgt, float b, float rad) {
        r.set(l, t, rgt, b);
        c.drawRoundRect(r, rad, rad, stroke);
    }

    private void star4(Canvas c, float cx, float cy, float s) {
        path.reset();
        path.moveTo(cx, cy - s);
        path.quadTo(cx, cy, cx + s, cy);
        path.quadTo(cx, cy, cx, cy + s);
        path.quadTo(cx, cy, cx - s, cy);
        path.quadTo(cx, cy, cx, cy - s);
        c.drawPath(path, stroke);
    }

    private void text(Canvas c, String s, float x, float y, float size, Typeface tf, int color, float a, Paint.Align align, float maxW) {
        if (s == null || s.isEmpty() || a <= 0) return;
        tp.setTypeface(tf);
        tp.setTextSize(size);
        tp.setLetterSpacing(size > 70 ? -0.045f : -0.02f);
        tp.setColor(withAlpha(color, a));
        tp.setTextAlign(align);
        String shown = TextUtils.ellipsize(s, tp, maxW, TextUtils.TruncateAt.END).toString();
        c.drawText(shown, x, y + (1 - a) * 24, tp);
        tp.setTextAlign(Paint.Align.LEFT);
    }

    private void wrap(Canvas c, String s, float x, float y, float size, Typeface tf, int color, float a, Layout.Alignment align, float w, int maxLines) {
        if (s == null || s.isEmpty() || a <= 0) return;
        tp.setColor(color);
        draw(c, layout(s, size, tf, w, align, maxLines, size > 70 ? -0.04f : -0.015f, color), x, y + (1 - a) * 24, a);
    }

    private StaticLayout layout(CharSequence s, float size, Typeface tf, float w, Layout.Alignment align, int maxLines, float spacing) {
        return layout(s, size, tf, w, align, maxLines, spacing, ink);
    }

    private StaticLayout layout(CharSequence s, float size, Typeface tf, float w, Layout.Alignment align, int maxLines, float spacing, int color) {
        TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        t.setTypeface(tf);
        t.setTextSize(size);
        t.setLetterSpacing(spacing);
        t.setColor(color);
        return StaticLayout.Builder.obtain(s, 0, s.length(), t, (int) Math.max(10, w))
            .setAlignment(align).setLineSpacing(0, 0.98f).setMaxLines(maxLines).setEllipsize(TextUtils.TruncateAt.END).build();
    }

    private void draw(Canvas c, StaticLayout l, float x, float y, float a) {
        if (a <= 0) return;
        int save = a < 1 ? c.saveLayerAlpha(0, 0, W, H, (int) (255 * a)) : c.save();
        c.translate(x, y);
        l.draw(c);
        c.restoreToCount(save);
    }

    private float fit(String s, Typeface tf, float size, float maxW) {
        tp.setTypeface(tf);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        float w = tp.measureText(s == null ? "" : s.replace("*", ""));
        return w > maxW ? Math.max(40, size * maxW / w) : size;
    }

    /** Largest size (up to max) at which no word is split and the text fits in maxLines */
    private float fitBlock(String s, Typeface tf, float max, int maxLines) {
        String plain = s == null ? "" : s.replace("*", "");
        float size = max;
        while (size > 34) {
            tp.setTypeface(tf);
            tp.setTextSize(size);
            tp.setLetterSpacing(size > 70 ? -0.04f : -0.015f);
            float widest = 0;
            for (String w : plain.split("\\s+")) widest = Math.max(widest, tp.measureText(w) * 1.12f);
            if (widest <= W - 2 * M) {
                StaticLayout l = StaticLayout.Builder.obtain(plain, 0, plain.length(), new TextPaint(tp), (int) (W - 2 * M)).build();
                if (l.getLineCount() <= maxLines) return size;
            }
            size -= 6;
        }
        return size;
    }

    private float measure(String s, Typeface tf, float size) {
        tp.setTypeface(tf);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        return tp.measureText(s);
    }

    private int lineAt(long tUs) {
        for (int i = 0; i < lines.size(); i++) if (tUs < lines.get(i).sceneEndUs) return i;
        return lines.size() - 1;
    }

    private static final Pattern NUM = Pattern.compile("([^\\d]*)(\\d[\\d,]*(?:\\.\\d+)?)(.*)");

    static String countUp(String s, float k) {
        if (s == null) return "";
        Matcher m = NUM.matcher(s);
        if (!m.matches()) return s;
        String d = m.group(2);
        boolean commas = d.contains(",");
        int dec = d.contains(".") ? d.length() - d.indexOf('.') - 1 : 0;
        try {
            double v = Double.parseDouble(d.replace(",", "")) * k;
            return m.group(1) + String.format(Locale.US, commas ? "%,." + dec + "f" : "%." + dec + "f", v) + m.group(3);
        } catch (NumberFormatException e) {
            return s;
        }
    }

    private static double numberOf(String s) {
        Matcher m = NUM.matcher(s == null ? "" : s);
        if (!m.matches()) return 0;
        try {
            return Double.parseDouble(m.group(2).replace(",", ""));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static float rise(float s, float delay) {
        return ease(clamp((s - delay * 0.7f) / 0.3f));
    }

    private static float clamp(float v) {
        return Math.max(0f, Math.min(1f, v));
    }

    private static float ease(float x) {
        return 1 - (1 - x) * (1 - x) * (1 - x);
    }

    private static float easeBack(float x) {
        float c1 = 1.5f, c3 = c1 + 1;
        return x <= 0 ? 0 : x >= 1 ? 1 : 1 + c3 * (float) Math.pow(x - 1, 3) + c1 * (float) Math.pow(x - 1, 2);
    }

    private static int withAlpha(int color, float a) {
        int base = (color >>> 24) & 0xFF;
        return ((int) (base * clamp(a)) << 24) | (color & 0x00FFFFFF);
    }
}
