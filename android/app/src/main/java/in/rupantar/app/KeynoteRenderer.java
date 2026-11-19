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
        String say, template, kicker, main, sub, number, label, notify;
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

    private final Typeface bold, black, medium;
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
        float fade = clamp(exit / 0.22f) * clamp(local / 0.12f + 0.2f);
        int layer = fade < 1 ? c.saveLayerAlpha(0, 0, W, H, (int) (255 * fade)) : -1;
        try {
            scene(c, l, local, t);
        } catch (Throwable ignored) {
            // A bad scene shouldn't break the video; the caption still shows
        }
        if (layer >= 0) c.restoreToCount(layer);
        c.restoreToCount(save);

        drawProgress(c, tUs);
        drawCaption(c, l, tUs);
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
            float gx = W * 0.5f + 120 * (float) Math.sin(t * 0.25 + li), gy = H * 0.45f + 90 * (float) Math.cos(t * 0.2);
            p.setShader(new RadialGradient(gx, gy, 620, 0x5514583F, 0x0014583F, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
            p.setShader(null);
        } else {
            p.setShader(new RadialGradient(W * 0.5f, H * 0.4f, 760, 0xFFF7F6F2, 0x00F7F6F2, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
            p.setShader(null);
            // Dot texture at the edges, like printed paper
            p.setColor(0x2216765A);
            for (float y = 18; y < H; y += 18)
                for (float x = 18; x < W; x += 18) {
                    float edge = Math.min(Math.min(x, W - x), Math.min(y, H - y));
                    if (edge < 70) c.drawCircle(x, y, 1.6f, p);
                }
        }
        // Soft floor shadow line for depth
        p.setShader(new LinearGradient(0, H * 0.62f, 0, H * 0.66f, dark ? 0x10FFFFFF : 0x0A000000, 0x00000000, Shader.TileMode.CLAMP));
        c.drawRect(0, H * 0.62f, W, H * 0.66f, p);
        p.setShader(null);
    }

    private void drawProgress(Canvas c, long tUs) {
        p.setColor(faint);
        r.set(M, 46, W - M, 51);
        c.drawRoundRect(r, 3, 3, p);
        p.setColor(GREEN);
        r.set(M, 46, M + (W - 2 * M) * clamp(tUs / (float) Math.max(1, totalUs)), 51);
        c.drawRoundRect(r, 3, 3, p);
    }

    /* ---------- scenes ---------- */

    private void statement(Canvas c, Line l, float s) {
        float y = 330;
        if (!l.kicker.isEmpty()) {
            text(c, l.kicker, M, y, 44, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
            y += 40;
        }
        String main = l.main.isEmpty() ? l.say : l.main;
        float size = fit(main, black, 168, W - 2 * M);
        float a = rise(s, 0.12f);
        y += size * 0.95f;
        text(c, main, M, y + (1 - a) * 40, size, black, ink, a, Paint.Align.LEFT, W - 2 * M);
        // Green underline sweeps under the key word
        float w = Math.min(W - 2 * M, measure(main, black, size));
        p.setColor(GREEN);
        r.set(M, y + 26, M + w * ease(clamp((s - 0.35f) / 0.5f)), y + 34);
        c.drawRoundRect(r, 4, 4, p);
        if (!l.sub.isEmpty()) wrap(c, l.sub, M, y + 70, 46, bold, ink, rise(s, 0.4f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 3);
    }

    private void quote(Canvas c, Line l, float s) {
        String main = l.main.isEmpty() ? l.say : l.main;
        String[] words = main.split("\\s+");
        int shown = Math.min(words.length, 1 + (int) (s / 0.16f));
        SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int i = 0; i < words.length; i++) {
            int st = sb.length();
            sb.append(words[i]).append(i < words.length - 1 ? " " : "");
            sb.setSpan(new ForegroundColorSpan(i < shown ? (i == shown - 1 && s < words.length * 0.16f ? GREEN : ink) : withAlpha(ink, 0.12f)), st, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        float size = main.length() > 40 ? 70 : 88;
        StaticLayout lay = layout(sb, size, black, W - 2 * M, Layout.Alignment.ALIGN_CENTER, 5, -0.035f);
        float y = H * 0.4f - lay.getHeight() / 2f;
        draw(c, lay, M, y, 1);
        if (!l.sub.isEmpty()) wrap(c, l.sub, M, y + lay.getHeight() + 40, 40, medium, soft, rise(s, 0.6f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
    }

    private void bigNumber(Canvas c, Line l, float s, float t) {
        boolean phone = !l.notify.isEmpty();
        float y = phone ? 250 : 420;
        if (!l.kicker.isEmpty()) {
            text(c, l.kicker, M, y, 44, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
            y += 30;
        }
        String shown = countUp(l.number.isEmpty() ? l.main : l.number, ease(clamp((s - 0.1f) / 1.0f)));
        float size = fit(l.number.isEmpty() ? l.main : l.number, black, 200, W - 2 * M);
        y += size * 0.9f;
        // Soft green glow behind the number
        p.setShader(new RadialGradient(M + 200, y - size * 0.35f, 300, dark ? 0x3322C55E : 0x2216765A, 0, Shader.TileMode.CLAMP));
        c.drawCircle(M + 200, y - size * 0.35f, 300, p);
        p.setShader(null);
        text(c, shown, M, y, size, black, ink, rise(s, 0.05f), Paint.Align.LEFT, W);
        if (!l.label.isEmpty()) text(c, l.label, M + 4, y + 70, 52, medium, ink, rise(s, 0.5f), Paint.Align.LEFT, W - 2 * M);
        if (phone) phoneMock(c, l, s, y + 140);
    }

    /** Phone with a notification sliding in */
    private void phoneMock(Canvas c, Line l, float s, float top) {
        float a = rise(s, 0.3f);
        float w = 360, h = 560, x = (W - w) / 2f, y = top + (1 - a) * 80;
        if (y > H - 300) return;
        p.setColor(withAlpha(dark ? 0xFF0B1210 : 0xFF151A18, a));
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, 56, 56, p);
        stroke.setStrokeWidth(4);
        stroke.setColor(withAlpha(0xFFBFC7C3, a));
        c.drawRoundRect(r, 56, 56, stroke);
        p.setShader(new LinearGradient(x, y, x, y + h, withAlpha(0xFF1D5C48, a), withAlpha(0xFF0B1512, a), Shader.TileMode.CLAMP));
        r.set(x + 12, y + 12, x + w - 12, y + h - 12);
        c.drawRoundRect(r, 46, 46, p);
        p.setShader(null);
        p.setColor(withAlpha(0xFF000000, a));
        r.set(x + w / 2 - 50, y + 26, x + w / 2 + 50, y + 54);
        c.drawRoundRect(r, 14, 14, p);
        text(c, "9:41", x + w / 2, y + 160, 92, bold, withAlpha(0xFFFFFFFF, a), 1, Paint.Align.CENTER, w);
        // Notification card
        float k = ease(clamp((s - 0.7f) / 0.45f));
        if (k > 0) {
            float ny = y + 230 - (1 - k) * 60;
            p.setColor(withAlpha(0xCCE9EFEC, k));
            r.set(x + 26, ny, x + w - 26, ny + 110);
            c.drawRoundRect(r, 26, 26, p);
            tile(c, x + 46, ny + 25, 60, "card", k * a);
            wrap(c, l.notify, x + 122, ny + 22, 24, bold, withAlpha(0xFF0C1310, k), 1, Layout.Alignment.ALIGN_NORMAL, w - 160, 3);
        }
    }

    private void gauge(Canvas c, Line l, float s) {
        float y = 300;
        String num = l.number.isEmpty() ? l.main : l.number;
        if (!num.isEmpty()) {
            float size = fit(num, black, 170, W - 2 * M);
            text(c, countUp(num, ease(clamp(s / 0.9f))), M, y + size * 0.8f, size, black, ink, rise(s, 0), Paint.Align.LEFT, W);
            y += size * 0.8f + 20;
        }
        if (!l.label.isEmpty()) wrap(c, l.label, M, y + 10, 52, bold, ink, rise(s, 0.2f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
        float cx = W / 2f, cy = 1000, rad = 250;
        r.set(cx - rad, cy - rad, cx + rad, cy + rad);
        stroke.setStrokeWidth(40);
        stroke.setColor(faint);
        c.drawArc(r, 180, 180, false, stroke);
        float v = l.value * ease(clamp((s - 0.3f) / 1.0f));
        stroke.setShader(new LinearGradient(cx - rad, cy, cx + rad, cy, GREEN_DEEP, LIME, Shader.TileMode.CLAMP));
        c.drawArc(r, 180, 180 * Math.max(0.01f, v), false, stroke);
        stroke.setShader(null);
        p.setColor(soft);
        for (int i = 0; i <= 12; i++) {
            double a = Math.PI + Math.PI * i / 12;
            c.drawCircle(cx + (float) Math.cos(a) * (rad - 60), cy + (float) Math.sin(a) * (rad - 60), 4, p);
        }
        double a = Math.PI + Math.PI * v;
        stroke.setStrokeWidth(10);
        stroke.setColor(ink);
        c.drawLine(cx, cy, cx + (float) Math.cos(a) * (rad - 80), cy + (float) Math.sin(a) * (rad - 80), stroke);
        p.setColor(ink);
        c.drawCircle(cx, cy, 24, p);
        p.setColor(LIME);
        c.drawCircle(cx, cy, 11, p);
        for (int i = 0; i < Math.min(2, l.items.size()); i++) {
            float tx = cx - 120 + i * 140, ty = cy - 170;
            float k = rise(s, 0.6f + i * 0.15f);
            tile(c, tx, ty - (1 - k) * 30, 100, l.items.get(i).icon, k);
            text(c, l.items.get(i).label, tx + 50, ty + 135, 30, medium, ink, k, Paint.Align.CENTER, 160);
        }
    }

    private void steps(Canvas c, Line l, float s) {
        wrap(c, l.main, M, 170, 64, black, ink, rise(s, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        int n = Math.max(1, Math.min(5, l.items.size()));
        float top = 380, gap = Math.min(150, 620f / n);
        float filled = clamp((s - 0.3f) / Math.max(1.2f, n * 0.45f)) * n;
        // Vertical track
        p.setColor(faint);
        r.set(M + 52, top + 40, M + 64, top + 40 + gap * (n - 1));
        c.drawRoundRect(r, 6, 6, p);
        p.setShader(new LinearGradient(0, top, 0, top + gap * n, GREEN_DEEP, LIME, Shader.TileMode.CLAMP));
        r.set(M + 52, top + 40, M + 64, top + 40 + gap * Math.max(0, Math.min(n - 1, filled - 0.5f)));
        c.drawRoundRect(r, 6, 6, p);
        p.setShader(null);
        for (int i = 0; i < n && i < l.items.size(); i++) {
            float k = clamp(filled - i);
            float y = top + i * gap;
            tile(c, M + 12, y, 92, l.items.get(i).icon, 0.35f + 0.65f * k);
            text(c, l.items.get(i).label, M + 140, y + 62, 46, bold, withAlpha(ink, 0.3f + 0.7f * k), 1, Paint.Align.LEFT, W - M - 160);
        }
        if (!l.sub.isEmpty()) wrap(c, l.sub, M, top + gap * n + 30, 40, medium, soft, rise(s, 1.2f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
    }

    private void checklist(Canvas c, Line l, float s) {
        float y = 230;
        wrap(c, l.main, M, y, 84, black, ink, rise(s, 0), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
        y += 120;
        if (!l.kicker.isEmpty()) {
            text(c, l.kicker, M, y + 40, 44, medium, soft, rise(s, 0.15f), Paint.Align.LEFT, W - 2 * M);
            y += 70;
        }
        y += 40;
        for (int i = 0; i < l.items.size() && i < 4; i++) {
            float k = rise(s, 0.35f + i * 0.3f);
            float x = M - (1 - k) * 60;
            tile(c, x, y, 92, l.items.get(i).icon, k);
            wrap(c, l.items.get(i).label, x + 124, y + 14, 42, bold, withAlpha(ink, k), 1, Layout.Alignment.ALIGN_NORMAL, W - x - 160, 2);
            y += 140;
        }
    }

    private void rules(Canvas c, Line l, float s) {
        float y = 200;
        if (!l.kicker.isEmpty()) text(c, l.kicker, W / 2f, y, 42, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        wrap(c, l.main, M, y + 20, 76, black, ink, rise(s, 0.1f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        int n = Math.min(4, l.items.size());
        float cw = (W - 2 * M - 24) / 2f, ch = 270, top = 420;
        for (int i = 0; i < n; i++) {
            float x = M + (i % 2) * (cw + 24), y2 = top + (i / 2) * (ch + 24);
            float k = rise(s, 0.3f + i * 0.2f);
            p.setColor(withAlpha(card, k));
            r.set(x, y2, x + cw, y2 + ch);
            c.drawRoundRect(r, 36, 36, p);
            stroke.setStrokeWidth(2);
            stroke.setColor(withAlpha(cardEdge, k));
            c.drawRoundRect(r, 36, 36, stroke);
            icon(c, l.items.get(i).icon, x + cw / 2 - 40, y2 + 50, 80, withAlpha(ink, k));
            wrap(c, l.items.get(i).label, x + 16, y2 + 160, 34, bold, withAlpha(ink, k), 1, Layout.Alignment.ALIGN_CENTER, cw - 32, 2);
            float strike = ease(clamp((s - 0.7f - i * 0.25f) / 0.35f));
            if (strike > 0) {
                stroke.setStrokeWidth(8);
                stroke.setColor(CORAL);
                c.drawLine(x + cw * 0.18f, y2 + 150, x + cw * 0.18f + cw * 0.64f * strike, y2 + 150 - 110 * strike, stroke);
            }
        }
    }

    private void journey(Canvas c, Line l, float s, float t) {
        wrap(c, l.main.isEmpty() ? "the journey" : l.main, M, 170, 66, black, ink, rise(s, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        int n = Math.max(2, Math.min(6, l.items.size()));
        float top = 380, gap = Math.min(150, 700f / n);
        path.reset();
        float[][] pts = new float[n][2];
        for (int i = 0; i < n; i++) {
            pts[i][0] = i % 2 == 0 ? W * 0.3f : W * 0.62f;
            pts[i][1] = top + i * gap;
            if (i == 0) path.moveTo(pts[i][0] + 46, pts[i][1] + 46);
            else path.cubicTo(pts[i - 1][0] + 46, pts[i - 1][1] + 46 + gap * 0.5f, pts[i][0] + 46, pts[i][1] + 46 - gap * 0.5f, pts[i][0] + 46, pts[i][1] + 46);
        }
        float prog = clamp((s - 0.3f) / Math.max(1.4f, n * 0.4f));
        PathMeasure pm = new PathMeasure(path, false);
        Path seg = new Path();
        pm.getSegment(0, pm.getLength() * prog, seg, true);
        stroke.setStrokeWidth(4);
        stroke.setColor(dark ? 0x99B9D8CC : 0x9916765A);
        c.drawPath(seg, stroke);
        int active = Math.min(n - 1, (int) (prog * (n - 1) + 0.001f));
        for (int i = 0; i < n && i < l.items.size(); i++) {
            float k = clamp(prog * (n - 1) - i + 1);
            boolean on = i == active;
            float x = pts[i][0], y = pts[i][1];
            if (on) {
                p.setShader(new RadialGradient(x + 46, y + 46, 120, 0x5579D65A, 0, Shader.TileMode.CLAMP));
                c.drawCircle(x + 46, y + 46, 120, p);
                p.setShader(null);
            }
            tileColored(c, x, y, 92, l.items.get(i).icon, 0.3f + 0.7f * k, on ? LIME : GREEN_DEEP, on ? 0xFF7CC94A : 0xFF0D4636);
            if (on) {
                p.setColor(LIME);
                float b = 6 + 2 * (float) Math.sin(t * 6);
                for (int q = 0; q < 4; q++) c.drawRect(x - b + (q % 2) * (92 + 2 * b) - 5, y - b + (q / 2) * (92 + 2 * b) - 5, x - b + (q % 2) * (92 + 2 * b) + 5, y - b + (q / 2) * (92 + 2 * b) + 5, p);
            }
            boolean right = i % 2 == 0;
            text(c, l.items.get(i).label, right ? x + 116 : x - 24, y + 58, 36, medium, withAlpha(ink, 0.3f + 0.7f * k), 1, right ? Paint.Align.LEFT : Paint.Align.RIGHT, 300);
        }
    }

    private void calendar(Canvas c, Line l, float s) {
        wrap(c, l.main, M, 170, 64, black, ink, rise(s, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 3);
        if (!l.label.isEmpty()) text(c, l.label, M, 470, 46, bold, ink, rise(s, 0.2f), Paint.Align.LEFT, W - 2 * M);
        int cols = 7, rows = 4;
        float size = (W - 2 * M - 6 * 14) / 7f, top = 500;
        int lit = Math.max(1, Math.round(l.value * cols * rows));
        float prog = clamp((s - 0.4f) / 1.4f);
        for (int i = 0; i < cols * rows; i++) {
            float x = M + (i % cols) * (size + 14), y = top + (i / cols) * (size + 14);
            boolean isLit = lit >= cols * rows || (i * 997 % (cols * rows)) < lit;
            float k = isLit ? clamp(prog * cols * rows / Math.max(1, lit) - (i % 7) * 0.1f) : 0;
            p.setColor(faint);
            r.set(x, y, x + size, y + size);
            c.drawRoundRect(r, 18, 18, p);
            if (k > 0) {
                p.setShader(new LinearGradient(x, y, x, y + size, withAlpha(LIME, k), withAlpha(GREEN, k), Shader.TileMode.CLAMP));
                c.drawRoundRect(r, 18, 18, p);
                p.setShader(null);
            }
        }
        float m = ease(clamp((s - 1.9f) / 0.35f));
        if (m > 0) {
            float cx = M + 40, cy = top + rows * (size + 14) + 60;
            stroke.setStrokeWidth(5);
            stroke.setColor(withAlpha(l.good ? GREEN : CORAL, m));
            c.drawCircle(cx, cy, 32, stroke);
            icon(c, l.good ? "check" : "cross", cx - 22, cy - 22, 44, withAlpha(l.good ? GREEN : CORAL, m));
        }
    }

    private void bucket(Canvas c, Line l, float s, float t) {
        float y = 300;
        if (!l.kicker.isEmpty()) {
            text(c, l.kicker, M, y, 42, medium, ink, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
            y += 20;
        }
        if (!l.main.isEmpty()) {
            float size = fit(l.main, black, 140, W - 2 * M);
            text(c, l.main, M, y + size * 0.9f, size, black, ink, rise(s, 0.1f), Paint.Align.LEFT, W);
            y += size;
        }
        if (!l.sub.isEmpty()) wrap(c, l.sub, M, y + 20, 42, medium, ink, rise(s, 0.25f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
        float bx = W / 2f, top = 720, bw = 420, bh = 360;
        path.reset();
        path.moveTo(bx - bw / 2, top);
        path.lineTo(bx + bw / 2, top);
        path.lineTo(bx + bw * 0.38f, top + bh);
        path.lineTo(bx - bw * 0.38f, top + bh);
        path.close();
        float level = 0.78f - 0.35f * ease(clamp((s - 0.4f) / 3f));
        c.save();
        c.clipPath(path);
        p.setColor(dark ? 0xFF1E3A30 : 0x5516765A);
        c.drawRect(bx - bw, top + bh * (1 - level) + 4 * (float) Math.sin(t * 3), bx + bw, top + bh, p);
        c.restore();
        stroke.setStrokeWidth(5);
        stroke.setColor(dark ? 0xFFB7C1BC : 0xFF4D5652);
        c.drawPath(path, stroke);
        p.setColor(dark ? 0xFF9BC9B5 : GREEN_DEEP);
        for (int i = 0; i < 6; i++) {
            float phase = (t * 0.9f + i * 0.37f) % 1f;
            c.drawCircle(bx + 30 + (i % 3) * 22 - 20, top + bh + 20 + phase * 160, 7 * (1 - phase) + 2, p);
        }
    }

    private void dots(Canvas c, Line l, float s, float t) {
        float y = 230;
        if (!l.kicker.isEmpty()) {
            text(c, l.kicker, M, y, 44, medium, ink, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
            y += 20;
        }
        String num = l.number.isEmpty() ? l.main : l.number;
        float size = fit(num, black, 170, W - 2 * M);
        text(c, countUp(num, ease(clamp(s / 1.1f))), M, y + size * 0.9f, size, black, ink, rise(s, 0.05f), Paint.Align.LEFT, W);
        if (!l.label.isEmpty()) text(c, l.label, M + 4, y + size + 50, 46, medium, soft, rise(s, 0.3f), Paint.Align.LEFT, W - 2 * M);
        float top = 640, gap = 17;
        int cols = (int) ((W - 2 * M) / gap), rows = 26;
        float prog = clamp((s - 0.3f) / 1.6f);
        p.setShader(new RadialGradient(W / 2f, top + rows * gap / 2f, 380, dark ? 0x3322C55E : 0x2216765A, 0, Shader.TileMode.CLAMP));
        c.drawRect(0, top - 60, W, top + rows * gap + 60, p);
        p.setShader(null);
        for (int yy = 0; yy < rows; yy++)
            for (int xx = 0; xx < cols; xx++) {
                int idx = yy * cols + xx;
                boolean on = (idx * 7919 % (rows * cols)) / (float) (rows * cols) < prog;
                p.setColor(on ? (dark ? 0xFF8CE06B : GREEN_DEEP) : faint);
                c.drawCircle(M + xx * gap + gap / 2, top + yy * gap, on ? 3.2f : 2.2f, p);
            }
    }

    private void bars(Canvas c, Line l, float s) {
        wrap(c, l.main, M, 190, 64, black, ink, rise(s, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        int n = Math.max(1, Math.min(4, l.items.size()));
        double max = 0;
        double[] v = new double[n];
        for (int i = 0; i < n; i++) {
            v[i] = numberOf(l.items.get(i).number.isEmpty() ? l.items.get(i).label : l.items.get(i).number);
            max = Math.max(max, v[i]);
        }
        float base = 1000, maxH = 520, bw = (W - 2 * M - (n - 1) * 30) / n;
        for (int i = 0; i < n; i++) {
            float k = ease(clamp((s - 0.3f - i * 0.25f) / 0.7f));
            float h = (float) (max > 0 ? Math.max(0.08, v[i] / max) : 0.5) * maxH * k;
            float x = M + i * (bw + 30);
            p.setShader(new LinearGradient(0, base - h, 0, base, LIME, GREEN_DEEP, Shader.TileMode.CLAMP));
            r.set(x, base - h, x + bw, base);
            c.drawRoundRect(r, 24, 24, p);
            p.setShader(null);
            Item it = l.items.get(i);
            if (!it.number.isEmpty()) text(c, countUp(it.number, k), x + bw / 2, base - h - 22, Math.min(54, bw * 0.34f), black, ink, k, Paint.Align.CENTER, bw + 30);
            text(c, it.label, x + bw / 2, base + 56, 32, medium, soft, k, Paint.Align.CENTER, bw + 20);
        }
    }

    private void tiles(Canvas c, Line l, float s) {
        if (!l.kicker.isEmpty()) text(c, l.kicker, W / 2f, 300, 44, medium, ink, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        String main = l.main.isEmpty() ? l.say : l.main;
        float size = fit(main, black, 130, W - 2 * M);
        text(c, main, W / 2f, 300 + size * 1.05f, size, black, ink, rise(s, 0.1f), Paint.Align.CENTER, W);
        int n = Math.max(2, Math.min(21, l.count > 0 ? l.count : 7));
        int cols = Math.min(7, n);
        float tw = (W - 2 * M - (cols - 1) * 12) / cols, th = tw * 0.62f, top = 640;
        for (int i = 0; i < n; i++) {
            float k = easeBack(clamp((s - 0.4f - i * 0.07f) / 0.35f));
            if (k <= 0) continue;
            float x = M + (i % cols) * (tw + 12), y = top + (i / cols) * (th + 16);
            c.save();
            c.scale(1, Math.max(0.01f, k), x + tw / 2, y + th / 2);
            p.setColor(dark ? 0xFFF1F3F2 : 0xFF0C1310);
            r.set(x, y, x + tw, y + th);
            c.drawRoundRect(r, 14, 14, p);
            text(c, String.valueOf(i + 1), x + tw / 2, y + th * 0.68f, th * 0.42f, bold, dark ? 0xFF0C1310 : 0xFFF1F3F2, 1, Paint.Align.CENTER, tw);
            c.restore();
        }
    }

    private void cta(Canvas c, Line l, float s, float t) {
        String main = l.main.isEmpty() ? l.say : l.main;
        StaticLayout lay = layout(main, 58, black, W - 2 * M - 80, Layout.Alignment.ALIGN_CENTER, 3, -0.02f);
        float h = lay.getHeight() + 90, y = H * 0.36f - h / 2;
        float a = rise(s, 0);
        float pulse = 1f + 0.03f * (float) Math.sin(t * 5);
        c.save();
        c.scale(pulse, pulse, W / 2f, y + h / 2);
        p.setShader(new LinearGradient(M, y, W - M, y + h, withAlpha(GREEN, a), withAlpha(GREEN_DEEP, a), Shader.TileMode.CLAMP));
        r.set(M, y + (1 - a) * 40, W - M, y + h + (1 - a) * 40);
        c.drawRoundRect(r, h / 2, h / 2, p);
        p.setShader(null);
        tp.setColor(Color.WHITE);
        draw(c, layout(main, 58, black, W - 2 * M - 80, Layout.Alignment.ALIGN_CENTER, 3, -0.02f, Color.WHITE), M + 40, y + 45 + (1 - a) * 40, a);
        c.restore();
        if (!l.sub.isEmpty()) wrap(c, l.sub, M, y + h + 60, 40, medium, soft, rise(s, 0.4f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        float b = 16 * (float) Math.abs(Math.sin(t * 4));
        stroke.setStrokeWidth(10);
        stroke.setColor(GREEN);
        float ay = y + h + 170 + b;
        c.drawLine(W / 2f - 36, ay, W / 2f, ay + 32, stroke);
        c.drawLine(W / 2f, ay + 32, W / 2f + 36, ay, stroke);
    }

    /* ---------- captions ---------- */

    private void drawCaption(Canvas c, Line l, long tUs) {
        if (tUs >= l.endUs + 150_000 || l.say.isEmpty()) return;
        String[] words = l.say.split("\\s+");
        int per = 6;
        int chunks = (words.length + per - 1) / per;
        float p01 = clamp((tUs - l.startUs) / (float) Math.max(1, l.endUs - l.startUs));
        int chunk = Math.min(chunks - 1, (int) (p01 * chunks));
        int from = chunk * per, to = Math.min(words.length, from + per);
        float inChunk = p01 * chunks - chunk;
        int current = from + Math.min(to - from - 1, (int) (inChunk * (to - from)));
        SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int i = from; i < to; i++) {
            int st = sb.length();
            sb.append(words[i]).append(i < to - 1 ? " " : "");
            if (i == current) sb.setSpan(new ForegroundColorSpan(dark ? LIME : GREEN_DEEP), st, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        tp.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD)); // system font covers every Indian script
        tp.setTextSize(40);
        tp.setLetterSpacing(0);
        tp.setColor(dark ? Color.WHITE : 0xFF0C1310);
        StaticLayout lay = StaticLayout.Builder.obtain(sb, 0, sb.length(), tp, (int) (W - 2 * M - 40))
            .setAlignment(Layout.Alignment.ALIGN_CENTER).setMaxLines(2).setEllipsize(TextUtils.TruncateAt.END).build();
        float y = H - 190 - lay.getHeight();
        float lw = 0;
        for (int i = 0; i < lay.getLineCount(); i++) lw = Math.max(lw, lay.getLineWidth(i));
        p.setColor(dark ? 0xD9000000 : 0xF2FFFFFF);
        r.set(W / 2f - lw / 2 - 26, y - 18, W / 2f + lw / 2 + 26, y + lay.getHeight() + 18);
        c.drawRoundRect(r, 22, 22, p);
        c.save();
        c.translate(M + 20, y);
        lay.draw(c);
        c.restore();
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
        float w = tp.measureText(s == null ? "" : s);
        return w > maxW ? Math.max(40, size * maxW / w) : size;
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
        return ease(clamp((s - delay) / 0.45f));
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
