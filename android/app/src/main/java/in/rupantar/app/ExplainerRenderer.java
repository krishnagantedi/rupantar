package in.rupantar.app;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Explainer videos: a picture for every few words, all from one 3D world. Each shot moves its camera
 * (push, pull, glide, rise) toward the part being talked about; a new picture arrives by zooming through
 * the last one. Labels point at parts with drawn leader lines, rings and pulses mark signals and
 * importance, and the caption sits at the top: words sharpen in as they're said, earlier words dim,
 * and the key word gets a selection box with handles.
 * Drawn at 1080x1920.
 */
@UnstableApi
final class ExplainerRenderer extends BitmapOverlay {
    static final int W = 1080, H = 1920;

    static final class Spot {
        String label;
        float x, y;
    }

    static final class Scene {
        Bitmap image;
        float sx = 0.2f, sy = 0.3f, sw = 0.6f, sh = 0.5f; // main subject box, 0..1
        final List<Spot> spots = new ArrayList<>();
    }

    static final class Shot {
        long startUs, endUs;
        int scene;
        String move = "push", focus = "", fx = "none";
    }

    static final class Word {
        String text;
        long atUs;
        boolean key;
        float x, y, w; // laid out on first use
    }

    static final class Group {
        long startUs, endUs;
        final List<Word> words = new ArrayList<>();
        boolean laid;
    }

    private final List<Scene> scenes;
    private final List<Shot> shots;
    private final List<Group> groups;
    private final int bg, accent, select;
    private final Typeface capFace, labelFace;
    private final Bitmap[] frames = new Bitmap[2];
    private int flip;
    private long baseUs = -1;

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Matrix m = new Matrix();
    private final RectF r = new RectF();
    private final Path path = new Path();
    private final float[] pt = new float[2];

    private static final float CAP_SIZE = 56, CAP_LINE = 74, CAP_Y = 228, CAP_MAX_W = 900, KEY_PAD = 10;
    private final android.graphics.Rect bounds = new android.graphics.Rect();

    ExplainerRenderer(AssetManager assets, List<Scene> scenes, List<Shot> shots, List<Group> groups, JSONObject mood, String language) {
        this.scenes = scenes;
        this.shots = shots;
        this.groups = groups;
        bg = color(mood, "bg", 0xFF0F1114);
        accent = color(mood, "accent", 0xFFE9A23B);
        select = color(mood, "select", 0xFF3D7BFF);
        capFace = face(assets, 620, language);
        labelFace = face(assets, 520, language);
        frames[0] = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        frames[1] = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        line.setStrokeJoin(Paint.Join.ROUND);
    }

    /* ---------- input ---------- */

    static List<Shot> shots(JSONArray arr) {
        List<Shot> out = new ArrayList<>();
        for (int i = 0; arr != null && i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            Shot s = new Shot();
            s.startUs = o.optLong("startMs") * 1000;
            s.endUs = o.optLong("endMs") * 1000;
            s.scene = o.optInt("scene", 0);
            s.move = o.optString("move", "push");
            s.focus = o.optString("focus", "");
            s.fx = o.optString("fx", "none");
            if (s.endUs > s.startUs) out.add(s);
        }
        return out;
    }

    static List<Group> groups(JSONArray arr) {
        List<Group> out = new ArrayList<>();
        for (int i = 0; arr != null && i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            JSONArray ws = o == null ? null : o.optJSONArray("words");
            if (ws == null || ws.length() == 0) continue;
            Group g = new Group();
            g.startUs = o.optLong("startMs") * 1000;
            g.endUs = o.optLong("endMs") * 1000;
            for (int k = 0; k < ws.length(); k++) {
                JSONObject w = ws.optJSONObject(k);
                if (w == null) continue;
                Word x = new Word();
                x.text = w.optString("text");
                x.atUs = w.optLong("at") * 1000;
                x.key = w.optBoolean("key");
                g.words.add(x);
            }
            out.add(g);
        }
        return out;
    }

    /** A scene from the server: the picture (base64) and where its subject and labelled parts are */
    static Scene scene(JSONObject o) {
        Scene s = new Scene();
        if (o == null) return s;
        String img = o.optString("image", "");
        if (!img.isEmpty()) {
            try {
                byte[] b = android.util.Base64.decode(img, android.util.Base64.DEFAULT);
                s.image = android.graphics.BitmapFactory.decodeByteArray(b, 0, b.length);
            } catch (Throwable ignored) {
                s.image = null;
            }
        }
        JSONObject sub = o.optJSONObject("subject");
        if (sub != null) {
            s.sx = (float) sub.optDouble("x", s.sx);
            s.sy = (float) sub.optDouble("y", s.sy);
            s.sw = (float) sub.optDouble("w", s.sw);
            s.sh = (float) sub.optDouble("h", s.sh);
        }
        JSONArray spots = o.optJSONArray("spots");
        for (int i = 0; spots != null && i < spots.length() && s.spots.size() < 3; i++) {
            JSONObject x = spots.optJSONObject(i);
            if (x == null) continue;
            Spot sp = new Spot();
            sp.label = x.optString("label");
            sp.x = (float) x.optDouble("x", 0.5);
            sp.y = (float) x.optDouble("y", 0.5);
            if (!sp.label.isEmpty()) s.spots.add(sp);
        }
        return s;
    }

    private static int color(JSONObject o, String k, int def) {
        try {
            return o == null || o.optString(k, "").isEmpty() ? def : Color.parseColor(o.optString(k));
        } catch (Exception e) {
            return def;
        }
    }

    private static Typeface face(AssetManager a, int weight, String language) {
        try {
            JSONObject latin = new JSONObject().put("file", "InterTight.ttf").put("wght", weight);
            String indic = "te".equals(language) ? "AnekTelugu.ttf" : "hi".equals(language) ? "AnekDevanagari.ttf" : "ta".equals(language) ? "AnekTamil.ttf" : null;
            JSONObject ind = indic == null ? null : new JSONObject().put("file", indic).put("wght", weight);
            return KeynoteRenderer.build(a, latin, ind, Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
        } catch (Exception e) {
            return Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD);
        }
    }

    /* ---------- frame ---------- */

    @Override
    public Bitmap getBitmap(long presentationTimeUs) {
        if (baseUs < 0) baseUs = presentationTimeUs;
        long tUs = presentationTimeUs - baseUs;
        flip ^= 1;
        Bitmap bmp = frames[flip];
        Canvas c = new Canvas(bmp);
        c.drawColor(bg);
        try {
            drawShots(c, tUs);
            shade(c);
            drawCaption(c, tUs);
        } catch (Throwable ignored) {
            // A bad frame shouldn't stop the video
        }
        return bmp;
    }

    private int shotAt(long tUs) {
        for (int i = shots.size() - 1; i >= 0; i--) if (tUs >= shots.get(i).startUs) return i;
        return 0;
    }

    private static float clamp(float v) {
        return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    private static float smooth(float v) {
        v = clamp(v);
        return v * v * (3 - 2 * v);
    }

    private static float easeOut(float v) {
        v = clamp(v);
        return 1 - (1 - v) * (1 - v) * (1 - v);
    }

    /** Camera state: zoom, offset (px) and the point it zooms about */
    private static final class Cam {
        float zoom, dx, dy, px, py;

        void mix(Cam a, Cam b, float k) {
            zoom = a.zoom + (b.zoom - a.zoom) * k;
            dx = a.dx + (b.dx - a.dx) * k;
            dy = a.dy + (b.dy - a.dy) * k;
            px = a.px + (b.px - a.px) * k;
            py = a.py + (b.py - a.py) * k;
        }
    }

    private final Cam camA = new Cam(), camB = new Cam(), cam = new Cam();

    /** Where a shot's camera is at progress k (0..1): moving slowly the whole time */
    private void camOf(Shot s, float k, Cam out) {
        Scene sc = sceneOf(s);
        // Aim: the labelled part it's about, else the subject, pulled halfway from the centre
        float fx = sc.sx + sc.sw / 2, fy = sc.sy + sc.sh / 2;
        for (Spot sp : sc.spots) if (sp.label.equalsIgnoreCase(s.focus)) { fx = sp.x; fy = sp.y; }
        out.px = W * (0.5f + (fx - 0.5f) * 0.7f);
        out.py = H * (0.55f + (fy - 0.55f) * 0.7f);
        float e = k; // linear: steady drift, like a dolly
        switch (s.move) {
            case "pull": out.zoom = 1.18f - 0.14f * e; out.dx = 0; out.dy = 0; break;
            case "left": out.zoom = 1.1f; out.dx = 70 - 140 * e; out.dy = 0; break;
            case "right": out.zoom = 1.1f; out.dx = -70 + 140 * e; out.dy = 0; break;
            case "up": out.zoom = 1.08f + 0.03f * e; out.dx = 0; out.dy = 70 - 120 * e; break;
            default: out.zoom = 1.02f + 0.16f * e; out.dx = 0; out.dy = 0;
        }
        // Zooming toward a focus means moving it toward the middle too
        float toward = (out.zoom - 1f) * 1.6f;
        out.dx += (W / 2f - out.px) * toward * 0.5f;
        out.dy += (H * 0.55f - out.py) * toward * 0.5f;
    }

    private Scene sceneOf(Shot s) {
        return scenes.get(Math.max(0, Math.min(scenes.size() - 1, s.scene)));
    }

    private static final float THROUGH = 0.5f, BLEND = 0.6f;

    private void drawShots(Canvas c, long tUs) {
        if (shots.isEmpty() || scenes.isEmpty()) return;
        int i = shotAt(tUs);
        Shot s = shots.get(i);
        float len = Math.max(0.3f, (s.endUs - s.startUs) / 1e6f);
        float local = Math.max(0, (tUs - s.startUs) / 1e6f);
        camOf(s, local / len, camB);
        Shot prev = i > 0 ? shots.get(i - 1) : null;
        boolean newPicture = prev == null || sceneOf(prev) != sceneOf(s);
        if (!newPicture && local < BLEND) {
            // Same picture: the camera carries on from where it was, easing into the new move
            camOf(prev, 1f, camA);
            cam.mix(camA, camB, smooth(local / BLEND));
        } else cam.mix(camB, camB, 0);

        if (newPicture && prev != null && local < THROUGH) {
            // Zoom through: the last picture rushes past as the new one settles in
            float k = smooth(local / THROUGH);
            camOf(prev, 1f, camA);
            camA.zoom *= 1f + 0.35f * k;
            picture(c, sceneOf(prev), camA, 1f - k);
            Cam in = new Cam();
            in.mix(cam, cam, 0);
            in.zoom *= 0.9f + 0.1f * easeOut(local / THROUGH);
            picture(c, sceneOf(s), in, k);
        } else {
            float fade = prev == null ? smooth(local / 0.4f) : 1f;
            picture(c, sceneOf(s), cam, fade);
        }
        float settle = newPicture ? clamp((local - THROUGH * 0.6f) / 0.35f) : 1f;
        effects(c, s, sceneOf(s), cam, local, settle);
        labels(c, s, sceneOf(s), cam, newPicture ? local - THROUGH * 0.7f : local + 1f, i);
    }

    /** The picture, covering the frame, through the camera */
    private void picture(Canvas c, Scene sc, Cam k, float alpha) {
        if (alpha <= 0.01f) return;
        transform(sc, k);
        if (sc.image == null) {
            // No picture: a soft glow so the frame isn't empty
            p.setShader(new RadialGradient(W / 2f, H * 0.55f, W * 0.7f, (accent & 0x00FFFFFF) | 0x33000000, 0x00000000, Shader.TileMode.CLAMP));
            p.setAlpha((int) (255 * alpha));
            c.drawRect(0, 0, W, H, p);
            p.setShader(null);
            p.setAlpha(255);
            return;
        }
        p.setAlpha((int) (255 * alpha));
        c.drawBitmap(sc.image, m, p);
        p.setAlpha(255);
    }

    /** The matrix from the picture's pixels to the frame, for a camera */
    private void transform(Scene sc, Cam k) {
        m.reset();
        if (sc.image != null) {
            float iw = sc.image.getWidth(), ih = sc.image.getHeight();
            float cover = Math.max(W / iw, H / ih);
            m.postScale(cover, cover);
            m.postTranslate((W - iw * cover) / 2f, (H - ih * cover) / 2f);
        } else {
            m.postScale(W, H);
        }
        m.postScale(k.zoom, k.zoom, k.px, k.py);
        m.postTranslate(k.dx, k.dy);
    }

    /** A point of the picture (0..1) on the frame */
    private void project(Scene sc, Cam k, float x, float y) {
        transform(sc, k);
        if (sc.image != null) {
            pt[0] = x * sc.image.getWidth();
            pt[1] = y * sc.image.getHeight();
        } else {
            pt[0] = x;
            pt[1] = y;
        }
        m.mapPoints(pt);
    }

    /** Dark at the top for the caption, and a soft vignette */
    private void shade(Canvas c) {
        p.setShader(new LinearGradient(0, 0, 0, H * 0.3f, new int[]{(bg & 0x00FFFFFF) | 0xF0000000, (bg & 0x00FFFFFF) | 0x99000000, bg & 0x00FFFFFF}, new float[]{0f, 0.55f, 1f}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H * 0.3f, p);
        p.setShader(new RadialGradient(W / 2f, H * 0.56f, H * 0.78f, 0x00000000, 0x8C000000, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
    }

    /* ---------- rings, pulses, paths, scans ---------- */

    private void effects(Canvas c, Shot s, Scene sc, Cam k, float local, float a) {
        if (a <= 0 || "none".equals(s.fx)) return;
        float cx = sc.sx + sc.sw / 2, cy = sc.sy + sc.sh / 2;
        for (Spot sp : sc.spots) if (sp.label.equalsIgnoreCase(s.focus)) { cx = sp.x; cy = sp.y; }
        project(sc, k, cx, cy);
        float x = pt[0], y = pt[1];
        float size = Math.max(260, sc.sw * W * k.zoom * 0.62f);
        int base = accent & 0x00FFFFFF;
        line.setPathEffect(null);
        switch (s.fx) {
            case "rings": {
                // Signal spreading out: flattened rings, as if lying on the ground around the subject
                for (int n = 0; n < 3; n++) {
                    float ph = ((local / 2.4f) + n / 3f) % 1f;
                    float rad = size * (0.55f + 1.6f * ph);
                    line.setStrokeWidth(3.2f);
                    line.setColor(base | ((int) (200 * a * (1 - ph) * (1 - ph)) << 24));
                    r.set(x - rad, y - rad * 0.36f, x + rad, y + rad * 0.36f);
                    c.drawOval(r, line);
                }
                break;
            }
            case "pulse": {
                float ph = (local / 1.4f) % 1f;
                p.setShader(new RadialGradient(x, y, size * 0.9f, base | ((int) (90 * a) << 24), base, Shader.TileMode.CLAMP));
                c.drawCircle(x, y, size * 0.9f, p);
                p.setShader(null);
                line.setStrokeWidth(3f);
                line.setColor(base | ((int) (230 * a * (1 - ph)) << 24));
                c.drawCircle(x, y, size * (0.35f + 0.45f * easeOut(ph)), line);
                line.setColor(base | ((int) (150 * a) << 24));
                c.drawCircle(x, y, size * 0.32f, line);
                break;
            }
            case "path": {
                // A dotted route arriving at the subject, with a light travelling along it
                path.reset();
                float sx0 = x < W / 2f ? W * 0.92f : W * 0.08f, sy0 = H * 0.86f;
                path.moveTo(sx0, sy0);
                path.quadTo((sx0 + x) / 2f, Math.min(sy0, y) - 160, x, y);
                line.setStrokeWidth(4f);
                line.setColor(base | ((int) (210 * a) << 24));
                line.setPathEffect(new DashPathEffect(new float[]{2, 16}, -local * 60));
                c.drawPath(path, line);
                line.setPathEffect(null);
                android.graphics.PathMeasure pm = new android.graphics.PathMeasure(path, false);
                float[] at = new float[2];
                pm.getPosTan(pm.getLength() * ((local / 1.8f) % 1f), at, null);
                p.setShader(new RadialGradient(at[0], at[1], 34, base | ((int) (255 * a) << 24), base, Shader.TileMode.CLAMP));
                c.drawCircle(at[0], at[1], 34, p);
                p.setShader(null);
                p.setColor(0xFFFFFFFF);
                p.setAlpha((int) (255 * a));
                c.drawCircle(at[0], at[1], 7, p);
                p.setAlpha(255);
                c.drawCircle(x, y, 9, p);
                break;
            }
            case "scan": {
                // A band of light reading the subject from top to bottom
                project(sc, k, sc.sx, sc.sy);
                float left = pt[0], top = pt[1];
                project(sc, k, sc.sx + sc.sw, sc.sy + sc.sh);
                float right = pt[0], bottom = pt[1];
                float ph = (local / 2.2f) % 1f;
                float yy = top + (bottom - top) * smooth(ph);
                p.setShader(new LinearGradient(0, yy - 120, 0, yy, base, base | ((int) (110 * a) << 24), Shader.TileMode.CLAMP));
                c.drawRect(left - 20, yy - 120, right + 20, yy, p);
                p.setShader(null);
                line.setStrokeWidth(3f);
                line.setColor(base | ((int) (240 * a) << 24));
                c.drawLine(left - 20, yy, right + 20, yy, line);
                // Corner brackets around what's being read
                line.setStrokeWidth(4f);
                float b = 40;
                path.reset();
                path.moveTo(left, top + b); path.lineTo(left, top); path.lineTo(left + b, top);
                path.moveTo(right - b, top); path.lineTo(right, top); path.lineTo(right, top + b);
                path.moveTo(right, bottom - b); path.lineTo(right, bottom); path.lineTo(right - b, bottom);
                path.moveTo(left + b, bottom); path.lineTo(left, bottom); path.lineTo(left, bottom - b);
                c.drawPath(path, line);
                break;
            }
            default:
        }
    }

    /* ---------- labels with leader lines ---------- */

    private void labels(Canvas c, Shot s, Scene sc, Cam k, float local, int shotIndex) {
        if (sc.spots.isEmpty() || local <= 0) return;
        // Labels show on the first shot of a picture, and on any shot that focuses on one of them
        boolean first = shotIndex == 0 || sceneOf(shots.get(shotIndex - 1)) != sc;
        text.setTypeface(labelFace);
        text.setTextSize(34);
        text.setShadowLayer(10, 0, 2, 0xCC000000);
        for (int n = 0; n < sc.spots.size(); n++) {
            Spot sp = sc.spots.get(n);
            boolean focus = sp.label.equalsIgnoreCase(s.focus);
            if (!first && !focus) continue;
            float a = clamp((local - 0.12f * n) / 0.3f);
            if (a <= 0) continue;
            project(sc, k, sp.x, sp.y);
            float x = pt[0], y = pt[1];
            if (x < 40 || x > W - 40 || y < H * 0.24f || y > H - 60) continue;
            boolean right = x >= W / 2f;
            float tw = text.measureText(sp.label);
            // Elbow: out diagonally, then along, ending clear of the frame edge
            float ex = x + (right ? 70 : -70), ey = y - 56;
            float run = Math.max(40, Math.min(110, (right ? W - 50 - tw - ex : ex - 50 - tw)));
            float hx = ex + (right ? run : -run);
            float len1 = (float) Math.hypot(ex - x, ey - y), len2 = Math.abs(hx - ex);
            float drawn = easeOut(a) * (len1 + len2);
            line.setPathEffect(null);
            line.setStrokeWidth(2.4f);
            line.setColor((0xFFFFFF) | ((int) (210 * Math.min(1, a * 2)) << 24));
            path.reset();
            path.moveTo(x, y);
            if (drawn <= len1) path.lineTo(x + (ex - x) * drawn / len1, y + (ey - y) * drawn / len1);
            else {
                path.lineTo(ex, ey);
                path.lineTo(ex + (hx - ex) * Math.min(1, (drawn - len1) / Math.max(1, len2)), ey);
            }
            c.drawPath(path, line);
            // The point itself, with a soft accent halo when it's the focus
            if (focus) {
                p.setShader(new RadialGradient(x, y, 40, (accent & 0x00FFFFFF) | 0x99000000, accent & 0x00FFFFFF, Shader.TileMode.CLAMP));
                c.drawCircle(x, y, 40, p);
                p.setShader(null);
            }
            p.setColor(0xFFFFFFFF);
            p.setAlpha((int) (255 * Math.min(1, a * 2)));
            c.drawCircle(x, y, 7, p);
            p.setAlpha(255);
            float ta = clamp((a - 0.55f) / 0.45f);
            if (ta > 0) {
                text.setColor(0xFFFFFFFF);
                text.setAlpha((int) (255 * ta));
                c.drawText(sp.label, right ? hx + 12 : hx - 12 - tw, ey + 12, text);
            }
        }
        text.setAlpha(255);
        text.clearShadowLayer();
    }

    /* ---------- caption ---------- */

    private void layout(Group g) {
        text.setTypeface(capFace);
        text.setTextSize(CAP_SIZE);
        float space = text.measureText(" ");
        List<List<Word>> rows = new ArrayList<>();
        List<Word> row = new ArrayList<>();
        float wRow = 0;
        for (Word w : g.words) {
            w.w = text.measureText(w.text);
            // Room around the key word for its selection box
            float own = w.w + (w.key ? 2 * KEY_PAD : 0);
            float add = (row.isEmpty() ? 0 : space) + own;
            if (!row.isEmpty() && wRow + add > CAP_MAX_W) {
                rows.add(row);
                row = new ArrayList<>();
                wRow = 0;
                add = own;
            }
            row.add(w);
            wRow += add;
        }
        if (!row.isEmpty()) rows.add(row);
        float top = CAP_Y - (rows.size() - 1) * CAP_LINE / 2f;
        for (int i = 0; i < rows.size(); i++) {
            List<Word> rw = rows.get(i);
            float total = 0;
            for (Word w : rw) total += w.w + (w.key ? 2 * KEY_PAD : 0);
            total += space * (rw.size() - 1);
            float x = (W - total) / 2f;
            for (Word w : rw) {
                w.x = x + (w.key ? KEY_PAD : 0);
                w.y = top + i * CAP_LINE;
                x += w.w + space + (w.key ? 2 * KEY_PAD : 0);
            }
        }
        g.laid = true;
    }

    private void drawCaption(Canvas c, long tUs) {
        Group g = null;
        for (Group x : groups) if (tUs >= x.startUs - 30_000 && tUs < x.endUs) { g = x; break; }
        if (g == null) return;
        if (!g.laid) layout(g);
        float out = clamp((g.endUs - tUs) / 120_000f); // a quick blur-out as the next one comes
        int newest = -1;
        for (int i = 0; i < g.words.size(); i++) if (tUs >= g.words.get(i).atUs - 40_000) newest = i;
        text.setTypeface(capFace);
        text.setTextSize(CAP_SIZE);
        for (int i = 0; i <= newest; i++) {
            Word w = g.words.get(i);
            float k = clamp((tUs - (w.atUs - 40_000)) / 170_000f);
            float in = easeOut(k);
            // Earlier words step back once the next word arrives (the key word stays bright)
            float dim = 1f;
            if (i < newest && !w.key) {
                Word next = g.words.get(i + 1);
                dim = 1f - 0.45f * clamp((tUs - (next.atUs - 40_000)) / 140_000f);
            }
            float alpha = in * dim * out;
            if (alpha <= 0.01f) continue;
            float blur = (1 - in) * 16 + (1 - out) * 12;
            float y = w.y + (1 - in) * 12;
            if (w.key) selection(c, w, tUs, out);
            text.setColor(0xFFFFFFFF);
            text.setMaskFilter(blur > 0.6f ? new BlurMaskFilter(blur, BlurMaskFilter.Blur.NORMAL) : null);
            if (blur <= 0.6f) text.setShadowLayer(14, 0, 3, 0xAA000000);
            text.setAlpha((int) (255 * alpha));
            c.drawText(w.text, w.x, y + CAP_SIZE * 0.36f, text);
            text.clearShadowLayer();
            text.setMaskFilter(null);
        }
        text.setAlpha(255);
    }

    /** A design-tool selection around the key word: the box draws across, with handles at two corners */
    private void selection(Canvas c, Word w, long tUs, float out) {
        float k = clamp((tUs - (w.atUs + 60_000)) / 200_000f);
        if (k <= 0) return;
        float e = easeOut(k);
        // Fit the word's real ink, so Indian scripts' marks above and below stay inside
        text.getTextBounds(w.text, 0, w.text.length(), bounds);
        float base = w.y + CAP_SIZE * 0.36f;
        float left = w.x - KEY_PAD, right = w.x + w.w + KEY_PAD;
        float top = Math.min(w.y - CAP_SIZE * 0.5f, base + bounds.top) - 8, bottom = Math.max(w.y + CAP_SIZE * 0.5f, base + bounds.bottom) + 8;
        float rx = left + (right - left) * e;
        int a = (int) (255 * out);
        line.setPathEffect(null);
        line.setStrokeWidth(3f);
        line.setColor((select & 0x00FFFFFF) | (a << 24));
        c.drawLine(left, top, rx, top, line);
        c.drawLine(left, bottom, rx, bottom, line);
        c.drawLine(left, top, left, bottom, line);
        if (e > 0.98f) c.drawLine(right, top, right, bottom, line);
        // Handles pop in once the box is drawn
        float h = clamp((k - 0.6f) / 0.4f);
        if (h > 0) {
            float rad = 8 * (0.6f + 0.4f * easeOut(h));
            p.setColor(0xFFFFFFFF);
            p.setAlpha((int) (a * h));
            c.drawCircle(left, top, rad + 2.5f, p);
            c.drawCircle(right, bottom, rad + 2.5f, p);
            p.setColor(select);
            p.setAlpha((int) (a * h));
            c.drawCircle(left, top, rad, p);
            c.drawCircle(right, bottom, rad, p);
            p.setAlpha(255);
        }
    }
}
