package in.rupantar.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Map;

/**
 * Building-block graphics: draws one moment the planner composed from small elements (text, counters, icons,
 * logos, arrows, bars, line charts, rings, underlines, circles, ticks, chips, bursts), placed in a region around
 * the speaker. Mirrors src/lib/web/composePaint.ts so previews match the video.
 */
final class Composer {
    static final int W = 1080, H = 1920;

    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Icons icons = new Icons();
    private final Typeface regular, bold, heavy;
    private final int accent, accent2;
    private final Map<String, Bitmap> logos;

    Composer(Typeface regular, Typeface bold, Typeface heavy, int accent, int accent2, Map<String, Bitmap> logos) {
        this.regular = regular;
        this.bold = bold;
        this.heavy = heavy;
        this.accent = accent;
        this.accent2 = accent2;
        this.logos = logos;
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeJoin(Paint.Join.ROUND);
    }

    /** A region in frame pixels; flip means x=0 is the right edge (the side next to the face is on the right) */
    static final class Box {
        final float x0, y0, x1, y1;
        final boolean flip;

        Box(float x0, float y0, float x1, float y1, boolean flip) {
            this.x0 = x0;
            this.y0 = y0;
            this.x1 = x1;
            this.y1 = y1;
            this.flip = flip;
        }
    }

    /** The regions around the face (face = {x, y, height} as shares of the frame, or null) */
    static Box region(String name, float[] face) {
        float fx = face == null ? 0.5f : face[0], fy = face == null ? 0.3f : face[1], fh = face == null || face[2] < 0.04f ? 0.16f : face[2];
        float cx = fx * W, cy = fy * H, hh = fh * H, bottom = H * 0.64f;
        Box chest = new Box(70, Math.min(H * 0.5f, cy + hh * 0.72f), W - 70, bottom, false);
        if ("chest".equals(name)) return chest;
        if ("head".equals(name)) {
            float top = Math.max(70, cy - hh * 0.62f - 380), bot = cy - hh * 0.6f;
            return bot - top < 180 ? chest : new Box(Math.max(50, cx - 460), top, Math.min(W - 50, cx + 460), bot, false);
        }
        float roomR = W - 50 - (cx + hh * 0.5f), roomL = cx - hh * 0.5f - 50;
        if (Math.max(roomR, roomL) < 400) return chest;
        return roomR >= roomL
            ? new Box(cx + hh * 0.5f, Math.max(90, cy - hh * 0.8f), W - 50, Math.min(bottom, cy + hh * 1.6f), false)
            : new Box(50, Math.max(90, cy - hh * 0.8f), cx - hh * 0.5f, Math.min(bottom, cy + hh * 1.6f), true);
    }

    private static float size(String s) {
        switch (s == null ? "m" : s) {
            case "xs": return 34;
            case "s": return 44;
            case "l": return 84;
            case "xl": return 120;
            case "xxl": return 170;
            default: return 60;
        }
    }

    /** Draws the moment s seconds in, `left` seconds before it ends */
    void draw(Canvas c, JSONObject comp, float s, float left, float[] face) {
        Box box = region(comp.optString("region", "side"), face);
        float bw = box.x1 - box.x0, bh = box.y1 - box.y0;
        float out = left < 0.28f ? Math.max(0, left / 0.28f) : 1f;
        JSONArray els = comp.optJSONArray("elements");
        for (int i = 0; els != null && i < els.length(); i++) {
            JSONObject e = els.optJSONObject(i);
            if (e == null) continue;
            String kind = e.optString("type");
            float at = (float) Math.max(0, e.optDouble("at", 0)), dur = (float) Math.max(0.2, e.optDouble("dur", "count".equals(kind) ? 1.0 : 0.8));
            float p = s - at;
            if (p < 0) continue;
            String type = e.optString("type"), anim = e.optString("anim", "pop"), colour = e.optString("color", "");
            float inA = "fade".equals(anim) ? clamp(p / 0.3f) : clamp(p / 0.18f), a = inA * out;
            float k = "pop".equals(anim) ? 0.6f + 0.4f * spring(p / 0.4f) : "slam".equals(anim) ? 1.5f - 0.5f * ease(p / 0.2f) : 1f;
            // Motion rule: things overshoot a little as they land
            float dy = "rise".equals(anim) ? (1 - spring(p / 0.45f)) * 40 : "drop".equals(anim) ? -(1 - spring(p / 0.45f)) * 120 : 0;
            float sz = size(e.optString("size", "m"));
            float x = X(box, bw, (float) e.optDouble("x", 0.5)), y = Y(box, bh, (float) e.optDouble("y", 0.5)) + dy;
            Typeface tf = "regular".equals(e.optString("weight")) ? regular : "bold".equals(e.optString("weight")) ? bold : heavy;
            Paint.Align al = align(e.optString("align", ""), box.flip);
            c.save();
            if (k != 1f) c.scale(k, k, x, y);
            switch (type) {
                case "text": {
                    String t = e.optString("text", "");
                    if ("type".equals(anim)) t = t.substring(0, (int) (clamp(p / Math.max(0.3f, t.length() * 0.045f)) * t.length()));
                    if ("wipe".equals(anim)) {
                        float wv = bw * ease(p / 0.5f);
                        float l = al == Paint.Align.RIGHT ? x - wv : al == Paint.Align.CENTER ? x - wv / 2 : x;
                        c.clipRect(l, y - sz * 1.2f, l + wv, y + sz * 0.4f + sz * 0.6f);
                    }
                    rich(c, t, x, y + sz * 0.35f, sz, tf, colour(colour, 1), a, al, bw);
                    break;
                }
                case "count": {
                    String v = e.optString("value", e.optString("text", ""));
                    shadowed(c, PersonGraphics.countUp(v, clamp(p / dur)), x, y + sz * 0.35f, sz, heavy, colour(colour.isEmpty() ? "white" : colour, 1), a, al, bw);
                    break;
                }
                case "icon": {
                    float r = sz * 0.75f;
                    String bg = e.optString("bg", "none");
                    String ic = colour.isEmpty() ? (bg.equals("none") ? "white" : "accent") : colour;
                    if ("disc".equals(bg)) {
                        fill.setColor(colour(ic, a));
                        c.drawCircle(x, y, r, fill);
                    } else if ("ring".equals(bg)) {
                        stroke.setColor(colour(ic, a));
                        stroke.setStrokeWidth(sz * 0.07f);
                        stroke.setPathEffect(null);
                        c.drawCircle(x, y, r, stroke);
                    }
                    int ink = "disc".equals(bg) ? ("white".equals(ic) || "muted".equals(ic) ? Color.argb((int) (255 * a), 16, 16, 22) : Color.argb((int) (255 * a), 255, 255, 255)) : colour(ic, a);
                    icons.draw(c, e.optString("name", "sparkle"), x - sz * 0.5f, y - sz * 0.5f, sz, ink);
                    break;
                }
                case "logo": {
                    String brand = e.optString("brand", "");
                    Bitmap img = logos == null ? null : logos.get(brand);
                    if (img != null) {
                        fill.setAlpha((int) (255 * a));
                        c.drawBitmap(img, null, new RectF(x - sz * 0.6f, y - sz * 0.6f, x + sz * 0.6f, y + sz * 0.6f), fill);
                        fill.setAlpha(255);
                    } else {
                        // No logo file for this brand: a fitting icon on a white tile
                        fill.setColor(Color.argb((int) (240 * a), 255, 255, 255));
                        c.drawRoundRect(new RectF(x - sz * 0.6f, y - sz * 0.6f, x + sz * 0.6f, y + sz * 0.6f), sz * 0.3f, sz * 0.3f, fill);
                        icons.draw(c, brandIcon(brand), x - sz * 0.4f, y - sz * 0.4f, sz * 0.8f, Color.argb((int) (255 * a), 16, 16, 22));
                    }
                    break;
                }
                case "arrow": {
                    float x2 = X(box, bw, (float) e.optDouble("x2", 1)), y2 = Y(box, bh, (float) e.optDouble("y2", 0.5));
                    float mx = (x + x2) / 2, my = (y + y2) / 2, len = (float) Math.hypot(x2 - x, y2 - y), bend = (float) e.optDouble("bend", -0.3);
                    float qx = mx + (-(y2 - y) / (len == 0 ? 1 : len)) * len * bend, qy = my + ((x2 - x) / (len == 0 ? 1 : len)) * len * bend;
                    float pr = ease(p / dur);
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                    stroke.setStrokeWidth(10);
                    stroke.setPathEffect(e.optBoolean("dashed", true) ? new DashPathEffect(new float[]{26, 18}, -p * 120) : null);
                    Path path = new Path();
                    for (int j = 0; j <= 40; j++) {
                        float t = j / 40f * pr;
                        float px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * x2, py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * qy + t * t * y2;
                        if (j == 0) path.moveTo(px, py); else path.lineTo(px, py);
                    }
                    c.drawPath(path, stroke);
                    stroke.setPathEffect(null);
                    float t = pr, t0 = Math.max(0, pr - 0.02f);
                    float qx1 = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * x2, qy1 = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * qy + t * t * y2;
                    float qx0 = (1 - t0) * (1 - t0) * x + 2 * (1 - t0) * t0 * qx + t0 * t0 * x2, qy0 = (1 - t0) * (1 - t0) * y + 2 * (1 - t0) * t0 * qy + t0 * t0 * y2;
                    if (e.optBoolean("dot", true) && pr > 0.02f && pr < 0.99f) {
                        fill.setColor(colour(colour.isEmpty() ? "accent" : colour, a * 0.35f));
                        c.drawCircle(qx1, qy1, 34, fill);
                        fill.setColor(Color.argb((int) (255 * a), 255, 255, 255));
                        c.drawCircle(qx1, qy1, 15, fill);
                    }
                    if (pr > 0.97f) {
                        c.save();
                        c.translate(qx1, qy1);
                        c.rotate((float) Math.toDegrees(Math.atan2(qy1 - qy0, qx1 - qx0)));
                        Path h = new Path();
                        h.moveTo(18, 0);
                        h.lineTo(-22, -20);
                        h.lineTo(-22, 20);
                        h.close();
                        fill.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                        c.drawPath(h, fill);
                        c.restore();
                    }
                    break;
                }
                case "bars": {
                    JSONArray vals = e.optJSONArray("values");
                    int n = vals == null ? 0 : Math.min(6, vals.length());
                    if (n == 0) break;
                    JSONArray labels = e.optJSONArray("labels");
                    float w = (float) e.optDouble("w", 0.8) * bw, h = (float) e.optDouble("h", 0.5) * bh, x0 = box.flip ? x - w : x, base = y + h, gap = w / n, bwid = gap * 0.62f;
                    float max = 1e-6f;
                    for (int j = 0; j < n; j++) max = Math.max(max, (float) vals.optDouble(j, 0));
                    int mark = e.optInt("mark", n - 1);
                    for (int j = 0; j < n; j++) {
                        float g = ease(clamp((p - j * 0.15f) / dur));
                        float hg = (h - 60) * ((float) vals.optDouble(j, 0) / max) * g, bx = x0 + j * gap;
                        fill.setColor(j == mark ? colour("accent", a) : Color.argb((int) (255 * a * 0.85f), 255, 255, 255));
                        c.drawRoundRect(new RectF(bx, base - hg - 40, bx + bwid, base - 40), 12, 12, fill);
                        String lab = labels == null ? "" : labels.optString(j, "");
                        if (!lab.isEmpty()) shadowed(c, lab, bx + bwid / 2, base, 34, bold, Color.WHITE, a * g, Paint.Align.CENTER, gap - 6);
                    }
                    break;
                }
                case "line": {
                    JSONArray vals = e.optJSONArray("values");
                    int n = vals == null ? 0 : Math.min(12, vals.length());
                    if (n < 2) break;
                    float w = (float) e.optDouble("w", 0.8) * bw, h = (float) e.optDouble("h", 0.4) * bh, x0 = box.flip ? x - w : x;
                    float min = Float.MAX_VALUE, max = -Float.MAX_VALUE;
                    for (int j = 0; j < n; j++) { float v = (float) vals.optDouble(j, 0); min = Math.min(min, v); max = Math.max(max, v); }
                    float range = max - min == 0 ? 1 : max - min, upto = ease(p / dur) * (n - 1);
                    Path path = new Path();
                    for (int j = 0; j <= (int) upto; j++) {
                        float px = x0 + w * j / (n - 1), py = y + h - ((float) vals.optDouble(j, 0) - min) / range * h;
                        if (j == 0) path.moveTo(px, py); else path.lineTo(px, py);
                    }
                    int i0 = (int) upto;
                    if (i0 < n - 1) {
                        float f = upto - i0;
                        float ax = x0 + w * i0 / (n - 1), ay = y + h - ((float) vals.optDouble(i0, 0) - min) / range * h;
                        float bx = x0 + w * (i0 + 1) / (n - 1), by = y + h - ((float) vals.optDouble(i0 + 1, 0) - min) / range * h;
                        path.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f);
                    }
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                    stroke.setStrokeWidth(10);
                    stroke.setShadowLayer(14, 0, 0, Color.argb((int) (128 * a), 0, 0, 0));
                    c.drawPath(path, stroke);
                    stroke.clearShadowLayer();
                    break;
                }
                case "ring": {
                    float r = sz, v = clamp((float) e.optDouble("value", 0.7)) * ease(p / dur);
                    stroke.setStrokeWidth(sz * 0.16f);
                    stroke.setColor(Color.argb((int) (64 * a), 255, 255, 255));
                    c.drawCircle(x, y, r, stroke);
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                    c.drawArc(new RectF(x - r, y - r, x + r, y + r), -90, v * 360, false, stroke);
                    String t = e.optString("text", "");
                    if (!t.isEmpty()) shadowed(c, t, x, y + sz * 0.18f, sz * 0.5f, heavy, Color.WHITE, a, Paint.Align.CENTER, r * 1.7f);
                    break;
                }
                case "underline": {
                    float w = (float) e.optDouble("w", 0.6) * bw * ease(p / Math.min(dur, 0.6f));
                    float sx = al == Paint.Align.RIGHT ? x - w : al == Paint.Align.CENTER ? x - w / 2 : x;
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                    stroke.setStrokeWidth(12);
                    c.drawLine(sx, y, sx + w, y, stroke);
                    break;
                }
                case "circle": {
                    float w = (float) e.optDouble("w", 0.5) * bw, h = (float) e.optDouble("h", 0.2) * bh, pr = ease(p / Math.min(dur, 0.7f));
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                    stroke.setStrokeWidth(9);
                    c.save();
                    c.rotate(-3.4f, x, y);
                    c.drawArc(new RectF(x - w / 2, y - h / 2, x + w / 2, y + h / 2), -108, pr * 378, false, stroke);
                    c.restore();
                    break;
                }
                case "check": {
                    float pr = ease(p / 0.45f), a1 = Math.min(1, pr * 2.2f), a2 = clamp(pr * 2.2f - 1);
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a));
                    stroke.setStrokeWidth(sz * 0.16f);
                    Path path = new Path();
                    path.moveTo(x - sz * 0.4f, y);
                    path.lineTo(x - sz * 0.4f + sz * 0.3f * a1, y + sz * 0.3f * a1);
                    if (a2 > 0) path.lineTo(x - sz * 0.1f + sz * 0.55f * a2, y + sz * 0.3f - sz * 0.6f * a2);
                    c.drawPath(path, stroke);
                    break;
                }
                case "chip": {
                    String t = e.optString("text", ""), ic = e.optString("name", "");
                    text.setTypeface(bold);
                    text.setTextSize(sz * 0.62f);
                    float tw = Math.min(bw - 20, text.measureText(t)), hgt = sz * 1.1f, wid = tw + sz * (ic.isEmpty() ? 0.9f : 1.7f);
                    float x0 = al == Paint.Align.RIGHT ? x - wid : al == Paint.Align.CENTER ? x - wid / 2 : x;
                    boolean dark = "dark".equals(colour);
                    fill.setColor(dark ? Color.argb((int) (240 * a), 16, 16, 22) : Color.argb((int) (240 * a), 255, 255, 255));
                    fill.setShadowLayer(24, 0, 8, Color.argb((int) (77 * a), 0, 0, 0));
                    c.drawRoundRect(new RectF(x0, y - hgt / 2, x0 + wid, y + hgt / 2), hgt / 2, hgt / 2, fill);
                    fill.clearShadowLayer();
                    int ink = dark ? Color.argb((int) (255 * a), 255, 255, 255) : Color.argb((int) (255 * a), 16, 16, 22);
                    if (!ic.isEmpty()) icons.draw(c, ic, x0 + sz * 0.3f, y - sz * 0.32f, sz * 0.64f, ink);
                    text.setTextAlign(Paint.Align.LEFT);
                    text.setColor(ink);
                    text.clearShadowLayer();
                    float shown = text.measureText(t);
                    if (shown > tw) text.setTextSize(sz * 0.62f * tw / shown);
                    c.drawText(t, x0 + sz * (ic.isEmpty() ? 0.45f : 1.15f), y + sz * 0.22f, text);
                    break;
                }
                case "burst": {
                    float pr = ease(p / 0.6f);
                    stroke.setColor(colour(colour.isEmpty() ? "accent" : colour, a * (1 - pr * 0.8f)));
                    stroke.setStrokeWidth(8);
                    for (int j = 0; j < 10; j++) {
                        double ang = j / 10.0 * Math.PI * 2;
                        float r0 = sz * (0.5f + pr * 0.6f), r1 = sz * (0.8f + pr * 1.1f);
                        c.drawLine(x + (float) Math.cos(ang) * r0, y + (float) Math.sin(ang) * r0, x + (float) Math.cos(ang) * r1, y + (float) Math.sin(ang) * r1, stroke);
                    }
                    break;
                }
                default:
                    break;
            }
            c.restore();
        }
    }

    /* ---------- helpers ---------- */

    private static float X(Box b, float bw, float x) {
        x = clamp(x);
        return b.flip ? b.x1 - x * bw : b.x0 + x * bw;
    }

    private static float Y(Box b, float bh, float y) {
        return b.y0 + clamp(y) * bh;
    }

    /** "start" is the edge next to the face, so a flipped region mirrors it */
    private static Paint.Align align(String a, boolean flip) {
        if ("center".equals(a)) return Paint.Align.CENTER;
        return ("end".equals(a)) != flip ? Paint.Align.RIGHT : Paint.Align.LEFT;
    }

    private int colour(String name, float a) {
        int base;
        switch (name) {
            case "accent": base = accent; break;
            case "accent2": base = accent2; break;
            case "dark": base = 0xFF101016; break;
            case "muted": return Color.argb((int) (184 * clamp(a)), 255, 255, 255);
            default: base = Color.WHITE; break;
        }
        return Color.argb((int) (Color.alpha(base) * clamp(a)), Color.red(base), Color.green(base), Color.blue(base));
    }

    /** Text with a soft shadow and a thin dark edge, shrunk to fit maxW */
    private void shadowed(Canvas c, String s, float x, float y, float size, Typeface tf, int color, float a, Paint.Align al, float maxW) {
        if (s == null || s.isEmpty() || a <= 0) return;
        text.setTypeface(tf);
        text.setTextSize(size);
        float w = text.measureText(s);
        if (w > maxW) {
            size = Math.max(26, size * maxW / w);
            text.setTextSize(size);
        }
        text.setTextAlign(al);
        int alpha = (int) (255 * clamp(a));
        edge.set(text);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(Math.max(3, size * 0.07f));
        edge.setColor(Color.argb((int) (alpha * 0.35f), 0, 0, 0));
        edge.setShadowLayer(size * 0.14f, 0, size * 0.05f, Color.argb((int) (alpha * 0.75f), 0, 0, 0));
        c.drawText(s, x, y, edge);
        edge.clearShadowLayer();
        text.setColor(Color.argb((int) (Color.alpha(color) * clamp(a)), Color.red(color), Color.green(color), Color.blue(color)));
        c.drawText(s, x, y, text);
    }

    /** Text with *key* words in the accent colour */
    private void rich(Canvas c, String t, float x, float y, float size, Typeface tf, int base, float a, Paint.Align al, float maxW) {
        if (!t.contains("*")) {
            shadowed(c, t, x, y, size, tf, base, a, al, maxW);
            return;
        }
        String[] parts = t.split("\\*", -1);
        String plain = t.replace("*", "");
        text.setTypeface(tf);
        text.setTextSize(size);
        float w = text.measureText(plain);
        if (w > maxW) {
            size = Math.max(26, size * maxW / w);
            text.setTextSize(size);
            w = text.measureText(plain);
        }
        float cur = al == Paint.Align.CENTER ? x - w / 2 : al == Paint.Align.RIGHT ? x - w : x;
        for (int i = 0; i < parts.length; i++) {
            if (parts[i].isEmpty()) continue;
            text.setTypeface(tf);
            text.setTextSize(size);
            float pw = text.measureText(parts[i]);
            shadowed(c, parts[i], cur, y, size, tf, i % 2 == 1 ? accent : base, a, Paint.Align.LEFT, pw + 2);
            cur += pw;
        }
    }

    static String brandIcon(String b) {
        switch (b) {
            case "youtube": case "spotify": case "netflix": return "play";
            case "instagram": case "snapchat": return "video";
            case "whatsapp": case "telegram": case "x": return "chat";
            case "facebook": case "linkedin": return "users";
            case "google": return "search";
            case "chatgpt": case "claude": case "gemini": return "sparkle";
            case "amazon": case "flipkart": return "gift";
            case "zomato": case "swiggy": return "food";
            case "paytm": case "phonepe": case "gpay": return "wallet";
            case "apple": case "android": return "phone";
            case "windows": return "grid";
            default: return "star";
        }
    }

    private static float clamp(float x) {
        return Math.max(0, Math.min(1, x));
    }

    private static float ease(float x) {
        x = clamp(x);
        return 1 - (float) Math.pow(1 - x, 3);
    }

    private static float spring(float x) {
        x = clamp(x);
        return (float) (1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2));
    }
}
