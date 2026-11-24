package in.rupantar.app;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.graphics.Typeface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Graphics that float around the speaker, with no panels behind them: a number counting up beside the face,
 * a list ticking in, A travelling to B across the chest, a word slammed under the chin, two sides of a choice on
 * either side of the face, bars growing, a search bar typing beside the head. Placed from where the face is in
 * the finished frame; captions sit in the lower third while these are up. One drawer for the whole clip.
 */
final class PersonGraphics {
    static final int W = 1080, H = 1920;

    static final class Item {
        String icon = "", label = "", number = "";
    }

    static final class Moment {
        long fromUs, toUs;
        String look = "word", main = "", label = "", number = "", icon = "", query = "";
        /** Composed from building blocks by the planner; when present it's drawn instead of the look */
        JSONObject comp;
        final List<Item> items = new ArrayList<>();
    }

    final List<Moment> moments = new ArrayList<>();
    private final Bitmap frame = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    private final Canvas c = new Canvas(frame);
    private final Bitmap blank = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
    private final Paint clear = new Paint();
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint glow = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Icons icons = new Icons();
    private final Typeface heavy, bold;
    private final int accent;
    private final Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
    private boolean centre;

    /** moments: [{ startMs, endMs, look, main, label, number, icon, query, items: [{icon,label,number}] }], times in the finished clip */
    private final Composer composer;

    PersonGraphics(AssetManager assets, JSONArray in, int accent, int accent2, java.util.Map<String, Bitmap> logos) {
        this.accent = accent;
        heavy = FormulaOverlays.inter(assets, 900);
        bold = FormulaOverlays.inter(assets, 700);
        composer = new Composer(FormulaOverlays.inter(assets, 500), bold, heavy, accent, accent2, logos);
        clear.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
        glow.setMaskFilter(new BlurMaskFilter(40, BlurMaskFilter.Blur.NORMAL));
        for (int i = 0; in != null && i < in.length(); i++) {
            JSONObject o = in.optJSONObject(i);
            if (o == null) continue;
            Moment m = new Moment();
            m.fromUs = o.optLong("startMs") * 1000;
            m.toUs = o.optLong("endMs") * 1000;
            m.look = o.optString("look", "word");
            m.main = o.optString("main", "").replace("*", "");
            m.label = o.optString("label", "");
            m.number = o.optString("number", "");
            m.icon = o.optString("icon", "");
            m.query = o.optString("query", "");
            JSONObject comp = o.optJSONObject("comp");
            if (comp != null && comp.optJSONArray("elements") != null && comp.optJSONArray("elements").length() > 0) m.comp = comp;
            JSONArray its = o.optJSONArray("items");
            for (int k = 0; its != null && k < its.length() && k < 4; k++) {
                JSONObject it = its.optJSONObject(k);
                if (it == null) continue;
                Item x = new Item();
                x.icon = it.optString("icon", "");
                x.label = it.optString("label", "");
                x.number = it.optString("number", "");
                m.items.add(x);
            }
            if (m.toUs > m.fromUs + 400_000) moments.add(m);
        }
    }

    /** Moments as [from, to] windows, so captions can keep to the lower third meanwhile */
    List<long[]> windows() {
        List<long[]> w = new ArrayList<>();
        for (Moment m : moments) w.add(new long[]{m.fromUs, m.toUs});
        return w;
    }

    /** The frame at a moment of the finished clip; face is {x, y, height} as shares of the frame, or null */
    Bitmap at(long t, float[] face) {
        Moment m = null;
        for (Moment x : moments) if (t >= x.fromUs && t < x.toUs) { m = x; break; }
        if (m == null) return blank;
        c.drawPaint(clear);
        if (m.comp != null) {
            composer.draw(c, m.comp, (t - m.fromUs) / 1e6f, (m.toUs - t) / 1e6f, face);
            return frame;
        }
        float fx = face == null ? 0.5f : face[0], fy = face == null ? 0.3f : face[1], fh = face == null || face[2] < 0.04f ? 0.16f : face[2];
        float s = (t - m.fromUs) / 1e6f, left = (m.toUs - t) / 1e6f;
        float out = left < 0.28f ? Math.max(0, left / 0.28f) : 1f;
        // Where the face is, and which side has more room
        float cx = fx * W, cy = fy * H, hh = fh * H;
        // Beside the face when there's room on one side; otherwise on the chest, below the chin
        float roomR = W - 50 - (cx + hh * 0.5f), roomL = cx - hh * 0.5f - 50;
        centre = Math.max(roomR, roomL) < 430;
        boolean right = roomR >= roomL;
        float sideL = centre ? W / 2f - 330 : right ? cx + hh * 0.5f : 50, sideR = centre ? W / 2f + 330 : right ? W - 50 : cx - hh * 0.5f;
        float sideTop = centre ? Math.min(H * 0.5f, cy + hh * 0.72f) : Math.max(90, cy - hh * 0.7f), chest = Math.min(H * 0.6f, cy + hh * 1.35f);
        c.save();
        switch (m.look) {
            case "number": number(m, s, out, sideL, sideR, sideTop, right); break;
            case "list": list(m, s, out, sideL, sideR, sideTop, right); break;
            case "flow": flow(m, s, out, cx, cy, hh, chest); break;
            case "versus": versus(m, s, out, cx, cy, hh); break;
            case "chart": chart(m, s, out, sideL, sideR, sideTop, chest, right); break;
            case "search": search(m, s, out, cx, cy, hh, right); break;
            default: word(m, s, out, cx, chest); break;
        }
        c.restore();
        return frame;
    }

    /* ---------- the looks ---------- */

    /** A figure counting up beside the face, its label under it and an accent line drawing in */
    private void number(Moment m, float s, float out, float l, float r, float top, boolean right) {
        float in = spring(s / 0.45f);
        String full = !m.number.isEmpty() ? m.number : m.main;
        String shown = countUp(full, Math.min(1, s / 1.1f));
        float w = r - l;
        float size = fitSize(heavy, full, w, 210);
        float x = centre ? W / 2f : right ? l : r, y = top + size * 0.95f;
        alignFor(right);
        float k = 0.7f + 0.3f * in;
        c.save();
        c.scale(k, k, x, y - size / 2);
        shadowed(shown, x, y, heavy, size, Color.WHITE, (int) (255 * in * out));
        String lab = !m.label.isEmpty() ? m.label : m.number.isEmpty() ? "" : m.main;
        if (!lab.isEmpty()) shadowed(lab, x, y + size * 0.42f + 10, bold, Math.min(64, fitSize(bold, lab, w, 64)), accent, (int) (255 * Math.min(1, Math.max(0, (s - 0.25f) / 0.3f)) * out));
        // underline sweeping in
        float u = ease(Math.min(1, Math.max(0, (s - 0.35f) / 0.5f)));
        line.setColor(withAlpha(accent, out));
        line.setStrokeWidth(12);
        float lw = Math.min(w, measure(heavy, full, size)) * u;
        float ly = y + size * 0.42f + 44;
        if (centre) c.drawLine(x - lw / 2, ly, x + lw / 2, ly, line); else if (right) c.drawLine(x, ly, x + lw, ly, line); else c.drawLine(x - lw, ly, x, ly, line);
        c.restore();
    }

    /** Items ticking in one under another beside the face, each with its icon */
    private void list(Moment m, float s, float out, float l, float r, float top, boolean right) {
        List<Item> its = m.items;
        if (its.isEmpty()) { word(m, s, out, (l + r) / 2, top + 200); return; }
        float w = r - l, y = top + 40;
        boolean lr = centre || right;
        if (!m.main.isEmpty()) {
            alignFor(right);
            shadowed(m.main, centre ? W / 2f : right ? l : r, y + 40, heavy, Math.min(76, fitSize(heavy, m.main, w, 76)), Color.WHITE, (int) (255 * out * Math.min(1, s / 0.25f)));
            y += 90;
        }
        float row = 118;
        for (int i = 0; i < its.size(); i++) {
            float a = Math.min(1, Math.max(0, (s - 0.2f - i * 0.32f) / 0.3f));
            if (a <= 0) continue;
            float e = spring(a);
            Item it = its.get(i);
            float yy = y + i * row + 50 + (1 - e) * 40;
            int al = (int) (255 * Math.min(1, a * 1.5f) * out);
            float ix = lr ? l : r - 84;
            // icon in an accent ring, then the label
            fill.setColor(withAlpha(accent, al / 255f));
            c.drawCircle(ix + 42, yy - 14, 42, fill);
            icons.draw(c, it.icon.isEmpty() ? "check" : it.icon, ix + 18, yy - 38, 48, Color.argb(al, 255, 255, 255));
            String lab = it.number.isEmpty() ? it.label : it.number + "  " + it.label;
            text.setTextAlign(lr ? Paint.Align.LEFT : Paint.Align.RIGHT);
            float tx = lr ? ix + 104 : ix - 20;
            float avail = w - 110;
            shadowed(lab, tx, yy + 6, bold, Math.min(58, fitSize(bold, lab, avail, 58)), Color.WHITE, al);
        }
    }

    /** A to B: the first on one side of the body, the second on the other, an arrow arcing across with a dot riding it */
    private void flow(Moment m, float s, float out, float cx, float cy, float hh, float chest) {
        Item a = m.items.size() > 0 ? m.items.get(0) : null, b = m.items.size() > 1 ? m.items.get(m.items.size() - 1) : null;
        String la = a != null ? a.label : "A", lb = b != null ? b.label : m.main;
        float y = Math.max(cy + hh * 1.3f, Math.min(H * 0.58f, chest + hh * 0.3f));
        float xa = 200, xb = W - 200;
        int ala = (int) (255 * Math.min(1, s / 0.25f) * out), alb = (int) (255 * Math.min(1, Math.max(0, (s - 0.75f) / 0.25f)) * out);
        endpoint(a == null ? "" : a.icon, la, xa, y, ala);
        // the arc
        float p = ease(Math.min(1, Math.max(0, (s - 0.25f) / 0.6f)));
        Path path = new Path();
        path.moveTo(xa + 90, y - 40);
        path.quadTo(W / 2f, y - 150, xb - 90, y - 40);
        android.graphics.PathMeasure pm = new android.graphics.PathMeasure(path, false);
        Path part = new Path();
        pm.getSegment(0, pm.getLength() * p, part, true);
        line.setStrokeWidth(10);
        line.setColor(withAlpha(accent, out));
        line.setPathEffect(new android.graphics.DashPathEffect(new float[]{26, 18}, -s * 120));
        c.drawPath(part, line);
        line.setPathEffect(null);
        float[] pos = new float[2], tan = new float[2];
        pm.getPosTan(pm.getLength() * p, pos, tan);
        if (p > 0.02f) {
            fill.setColor(withAlpha(accent, out * 0.35f));
            c.drawCircle(pos[0], pos[1], 34, fill);
            fill.setColor(withAlpha(Color.WHITE, out));
            c.drawCircle(pos[0], pos[1], 16, fill);
        }
        if (p >= 0.98f) {
            // arrow head at B
            float ang = (float) Math.toDegrees(Math.atan2(tan[1], tan[0]));
            c.save();
            c.translate(pos[0], pos[1]);
            c.rotate(ang);
            Path h = new Path();
            h.moveTo(18, 0);
            h.lineTo(-22, -20);
            h.lineTo(-22, 20);
            h.close();
            fill.setColor(withAlpha(accent, out));
            c.drawPath(h, fill);
            c.restore();
        }
        endpoint(b == null ? "" : b.icon, lb, xb, y, alb);
    }

    private void endpoint(String icon, String label, float x, float y, int al) {
        if (al <= 0) return;
        fill.setColor(Color.argb((int) (al * 0.9f), 255, 255, 255));
        c.drawCircle(x, y - 70, 62, fill);
        icons.draw(c, icon.isEmpty() ? "target" : icon, x - 34, y - 104, 68, Color.argb(al, 20, 20, 26));
        text.setTextAlign(Paint.Align.CENTER);
        shadowed(label, x, y + 46, heavy, Math.min(60, fitSize(heavy, label, 330, 60)), Color.WHITE, al);
    }

    /** One word slammed in under the chin, in the accent colour, settling with a small shake */
    private void word(Moment m, float s, float out, float cx, float y) {
        String w = (!m.main.isEmpty() ? m.main : m.label).toUpperCase();
        float in = Math.min(1, s / 0.22f);
        float k = 1.45f - 0.45f * ease(in);
        float shake = s < 0.4f && s > 0.2f ? (float) Math.sin(s * 90) * 8 * (0.4f - s) / 0.2f : 0;
        float size = fitSize(heavy, w, W - 120, 170);
        c.save();
        c.translate(W / 2f + shake, y);
        c.scale(k, k);
        glow.setColor(withAlpha(accent, 0.55f * out * in));
        glow.setTypeface(heavy);
        glow.setTextSize(size);
        glow.setTextAlign(Paint.Align.CENTER);
        c.drawText(w, 0, size * 0.35f, glow);
        text.setTextAlign(Paint.Align.CENTER);
        shadowed(w, 0, size * 0.35f, heavy, size, accent, (int) (255 * in * out));
        c.restore();
    }

    /** Two choices on either side of the face, with a small VS under the chin */
    private void versus(Moment m, float s, float out, float cx, float cy, float hh) {
        String a = m.items.size() > 0 ? m.items.get(0).label : m.main, b = m.items.size() > 1 ? m.items.get(1).label : m.label;
        float y = cy + hh * 0.15f;
        float ea = spring(Math.min(1, s / 0.4f)), eb = spring(Math.min(1, Math.max(0, (s - 0.3f) / 0.4f)));
        float leftRoom = Math.max(200, cx - hh * 0.6f - 60), rightRoom = Math.max(200, W - cx - hh * 0.6f - 60);
        text.setTextAlign(Paint.Align.RIGHT);
        shadowed(a, cx - hh * 0.6f - (1 - ea) * 80, y, heavy, Math.min(84, fitSize(heavy, a, leftRoom, 84)), Color.WHITE, (int) (255 * Math.min(1, ea) * out));
        text.setTextAlign(Paint.Align.LEFT);
        shadowed(b, cx + hh * 0.6f + (1 - eb) * 80, y, heavy, Math.min(84, fitSize(heavy, b, rightRoom, 84)), accent, (int) (255 * Math.min(1, eb) * out));
        float v = Math.min(1, Math.max(0, (s - 0.55f) / 0.2f));
        text.setTextAlign(Paint.Align.CENTER);
        shadowed("VS", cx, cy + hh * 1.05f, heavy, 70 * (0.6f + 0.4f * spring(v)), Color.WHITE, (int) (255 * v * out));
    }

    /** Bars growing beside the face with their values, no frame or grid behind them */
    private void chart(Moment m, float s, float out, float l, float r, float top, float bottom, boolean right) {
        List<Item> its = m.items;
        if (its.size() < 2) { number(m, s, out, l, r, top, right); return; }
        float base = centre ? top + 470 : Math.max(top + 320, Math.min(bottom, top + 560)), w = Math.min(r - l, centre ? 600 : 520);
        float x0 = centre ? W / 2f - w / 2 : right ? l : r - w, bw = w / its.size() * 0.62f, gap = w / its.size();
        float max = 0;
        float[] v = new float[its.size()];
        for (int i = 0; i < its.size(); i++) { v[i] = parse(its.get(i).number, i + 1); max = Math.max(max, v[i]); }
        if (!m.main.isEmpty()) {
            alignFor(right);
            shadowed(m.main, centre ? W / 2f : right ? x0 : x0 + w, top + 50, heavy, Math.min(70, fitSize(heavy, m.main, w, 70)), Color.WHITE, (int) (255 * out * Math.min(1, s / 0.25f)));
        }
        for (int i = 0; i < its.size(); i++) {
            float g = ease(Math.min(1, Math.max(0, (s - 0.15f - i * 0.18f) / 0.6f)));
            float hgt = (base - top - 140) * (v[i] / Math.max(1e-3f, max)) * g;
            float bx = x0 + i * gap;
            fill.setColor(withAlpha(i == its.size() - 1 ? accent : Color.WHITE, out * (i == its.size() - 1 ? 1f : 0.85f)));
            c.drawRoundRect(new RectF(bx, base - hgt, bx + bw, base), 14, 14, fill);
            text.setTextAlign(Paint.Align.CENTER);
            String n = its.get(i).number.isEmpty() ? "" : countUp(its.get(i).number, g);
            if (!n.isEmpty()) shadowed(n, bx + bw / 2, base - hgt - 18, heavy, 42, Color.WHITE, (int) (255 * g * out));
            shadowed(its.get(i).label, bx + bw / 2, base + 46, bold, Math.min(34, fitSize(bold, its.get(i).label, gap - 8, 34)), Color.WHITE, (int) (255 * g * out));
        }
    }

    /** A search bar floating beside the head, typing the question (a small screen-on-screen piece) */
    private void search(Moment m, float s, float out, float cx, float cy, float hh, boolean right) {
        String q = !m.query.isEmpty() ? m.query : m.main;
        float w = 640, h = 104;
        float x = centre ? W / 2f - w / 2 : right ? Math.min(W - w - 40, cx + hh * 0.45f) : Math.max(40, cx - hh * 0.45f - w), y = centre ? Math.min(H * 0.5f, cy + hh * 0.72f) + 20 : Math.max(110, cy - hh * 1.2f);
        float in = spring(Math.min(1, s / 0.35f));
        c.save();
        c.scale(0.8f + 0.2f * in, 0.8f + 0.2f * in, x + w / 2, y + h / 2);
        fill.setColor(Color.argb((int) (240 * out * Math.min(1, in)), 255, 255, 255));
        fill.setShadowLayer(30, 0, 10, 0x55000000);
        c.drawRoundRect(new RectF(x, y, x + w, y + h), h / 2, h / 2, fill);
        fill.clearShadowLayer();
        icons.draw(c, "search", x + 30, y + 26, 52, Color.argb((int) (255 * out), 90, 90, 100));
        int n = (int) Math.min(q.length(), Math.max(0, (s - 0.3f) / 0.05f));
        text.setTextAlign(Paint.Align.LEFT);
        text.setTypeface(bold);
        text.setTextSize(Math.min(46, fitSize(bold, q, w - 130, 46)));
        text.setColor(Color.argb((int) (255 * out), 20, 20, 26));
        text.clearShadowLayer();
        String typed = q.substring(0, n) + ((int) (s * 2.5f) % 2 == 0 && n < q.length() ? "|" : "");
        c.drawText(typed, x + 100, y + h / 2 + 16, text);
        c.restore();
        // suggestions dropping under it, as bare lines of text
        for (int i = 0; i < m.items.size() && i < 3; i++) {
            float a = Math.min(1, Math.max(0, (s - 0.3f - q.length() * 0.05f - i * 0.18f) / 0.25f));
            if (a <= 0) continue;
            text.setTextAlign(Paint.Align.LEFT);
            shadowed("↗ " + m.items.get(i).label, x + 34, y + h + 70 + i * 66, bold, 44, Color.WHITE, (int) (255 * a * out));
        }
    }

    /* ---------- helpers ---------- */

    private void alignFor(boolean right) {
        text.setTextAlign(centre ? Paint.Align.CENTER : right ? Paint.Align.LEFT : Paint.Align.RIGHT);
    }

    /** Text with a soft dark shadow so it reads over any background without a panel */
    private void shadowed(String s, float x, float y, Typeface tf, float size, int color, int alpha) {
        if (s == null || s.isEmpty() || alpha <= 0) return;
        text.setTypeface(tf);
        text.setTextSize(size);
        text.setColor(color);
        text.setAlpha(Math.max(0, Math.min(255, alpha)));
        // a thin dark edge keeps it readable on bright walls and shirts, without a panel
        edge.set(text);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(Math.max(3, size * 0.07f));
        edge.setStrokeJoin(Paint.Join.ROUND);
        edge.setColor(Color.argb((int) (alpha * 0.35f), 0, 0, 0));
        edge.setShadowLayer(size * 0.14f, 0, size * 0.05f, Color.argb((int) (alpha * 0.75f), 0, 0, 0));
        c.drawText(s, x, y, edge);
        edge.clearShadowLayer();
        c.drawText(s, x, y, text);
    }

    private float measure(Typeface tf, String s, float size) {
        text.setTypeface(tf);
        text.setTextSize(size);
        return text.measureText(s);
    }

    private float fitSize(Typeface tf, String s, float width, float max) {
        if (s == null || s.isEmpty()) return max;
        float w = measure(tf, s, max);
        return w <= width ? max : Math.max(28, max * width / w);
    }

    /** "2,000+" shown part of the way up: the digits count, the rest stays */
    static String countUp(String s, float p) {
        java.util.regex.Matcher mt = java.util.regex.Pattern.compile("(\\d[\\d,]*\\.?\\d*)").matcher(s);
        if (!mt.find()) return s;
        String digits = mt.group(1);
        double v;
        try { v = Double.parseDouble(digits.replace(",", "")); } catch (Exception e) { return s; }
        double now = v * ease(p);
        boolean dec = digits.contains(".");
        String n = dec ? String.format(java.util.Locale.US, "%.1f", now) : (digits.contains(",") ? String.format(java.util.Locale.US, "%,d", Math.round(now)) : String.valueOf(Math.round(now)));
        return s.substring(0, mt.start(1)) + n + s.substring(mt.end(1));
    }

    private static float parse(String s, float dflt) {
        java.util.regex.Matcher mt = java.util.regex.Pattern.compile("(\\d[\\d,]*\\.?\\d*)").matcher(s == null ? "" : s);
        if (!mt.find()) return dflt;
        try { return Float.parseFloat(mt.group(1).replace(",", "")); } catch (Exception e) { return dflt; }
    }

    private static float ease(float x) {
        x = Math.max(0, Math.min(1, x));
        return 1 - (float) Math.pow(1 - x, 3);
    }

    private static float spring(float x) {
        x = Math.max(0, Math.min(1, x));
        return (float) (1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2));
    }

    private static int withAlpha(int color, float a) {
        return Color.argb((int) (Color.alpha(color) * Math.max(0, Math.min(1, a))), Color.red(color), Color.green(color), Color.blue(color));
    }

    /** One piece's view of the drawer, with that piece's way of finding the face */
    static final class Overlay extends FormulaOverlays.Timed {
        private final PersonGraphics g;
        private final StyledCaptions.FaceAt face;

        Overlay(PersonGraphics g, StyledCaptions.FaceAt face, long offsetUs) {
            super(offsetUs, 0f, 0f);
            this.g = g;
            this.face = face;
        }

        @Override
        Bitmap at(long clipUs) {
            return g.at(clipUs, face == null ? null : face.at(clipUs));
        }
    }
}
