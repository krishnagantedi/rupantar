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
    // Presenter mode: graphics shrink into the top of the frame and the presenter shows in a circle below.
    // Circle centre is at 88.5% of the height; the presenter's video is scaled and moved (in -1..1 units) so
    // their face, about 35% from the top of HeyGen's frame, lands in it.
    static final float PRESENTER_AREA = 0.76f, PRESENTER_CY = 0.885f, PRESENTER_R = 140f;
    static final float PRESENTER_SCALE = 0.62f, PRESENTER_NDC_Y = 1f - 2f * PRESENTER_CY, PRESENTER_FACE_NDC_Y = 0.3f;
    private final boolean presenter;
    private final Paint clear = new Paint(Paint.ANTI_ALIAS_FLAG);
    private static final float SCALE = OUT_W / (float) W;
    private static final float M = 60; // side margin

    /* ---------- data ---------- */

    static final class Item {
        String icon, label, number, sub;
    }

    static final class Line {
        String say, template, kicker, main, sub, number, label, notify, icon;
        float value;
        boolean good;
        int count;
        List<Item> items = new ArrayList<>();
        long startUs, endUs, sceneEndUs;
        String alt = "";
        Bitmap image;
    }

    /** Layouts that show the line's AI picture; without one they fall back to the planned layout */
    private static final java.util.Set<String> PHOTO = new java.util.HashSet<>(java.util.Arrays.asList("illustration", "photo_mask", "photo_split", "photo_strip"));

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
            l.alt = s.optString("alt", "statement");
            String img = s.optString("image", "");
            if (!img.isEmpty()) {
                try {
                    byte[] bytes = android.util.Base64.decode(img, android.util.Base64.DEFAULT);
                    l.image = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                } catch (Throwable ignored) {
                    l.image = null;
                }
            }
            if (PHOTO.contains(l.template) && l.image == null) l.template = "illustration".equals(l.alt) || l.alt.isEmpty() ? "statement" : l.alt;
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
                    x.sub = it.optString("sub", "");
                    if (!x.label.isEmpty() || !x.number.isEmpty()) l.items.add(x);
                }
            out.add(l);
        }
        // A scene lasts until the next line starts (it holds through the pause)
        for (int i = 0; i < out.size(); i++) out.get(i).sceneEndUs = i + 1 < out.size() ? out.get(i + 1).startUs : Long.MAX_VALUE;
        return out;
    }

    /* ---------- look ---------- */

    /* The look of one video: a palette and a type style, chosen per video */
    private final boolean dark, hud;
    private boolean highlightBox;
    private float accentScale;
    // This video's picks: chart, diagram and motion styles (sent by the server so videos don't repeat)
    private final int vBars, vLine, vDonut, vOrg, vTimeline, vHub, vTransition, vCamera, vOrnament, vEntry, vIllus;
    private static float sTempo = 1f;
    private static int sEase = 0;
    private final int bg, surface, ink, soft, faint, card, cardEdge;
    private final int GREEN, GREEN_DEEP, LIME, CORAL, mid, tileTop, tileBottom, tileIcon, glowA, glowB;
    private final String typeStyle;
    private float headSpacing;

    private Typeface bold, black, medium, serif;
    private final Typeface mono, script;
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

    KeynoteRenderer(AssetManager assets, List<Line> lines, long totalUs, JSONObject style) {
        this.lines = lines;
        this.totalUs = totalUs;
        JSONObject pal = style == null ? null : style.optJSONObject("palette");
        if (pal == null) pal = new JSONObject();
        dark = pal.optBoolean("dark", true);
        hud = pal.optBoolean("hud", false);
        bg = color(pal, "bg", dark ? 0xFF040605 : 0xFFEDECE6);
        surface = color(pal, "surface", dark ? 0xFF15201C : 0xFFFFFFFF);
        ink = color(pal, "ink", dark ? 0xFFF7F8F7 : 0xFF0C1310);
        soft = color(pal, "soft", dark ? 0xFFA3ADA8 : 0xFF4D5652);
        GREEN = color(pal, "a1", 0xFF2BB673);
        LIME = color(pal, "a2", 0xFF9BE15D);
        CORAL = color(pal, "a3", 0xFFF0806A);
        GREEN_DEEP = mix(GREEN, 0xFF000000, 0.35f);
        mid = mix(GREEN, LIME, 0.5f);
        tileTop = mix(GREEN, 0xFFFFFFFF, 0.18f);
        tileBottom = mix(GREEN, 0xFF000000, 0.38f);
        tileIcon = luminance(GREEN) > 0.62f ? 0xFF111111 : 0xFFFFFFFF;
        glowA = withAlpha(GREEN, dark ? 0.3f : 0.2f);
        glowB = withAlpha(LIME, dark ? 0.2f : 0.16f);
        faint = dark ? 0x22FFFFFF : 0x1A0C1310;
        card = mix(surface, bg, dark ? 0.3f : 0f);
        cardEdge = dark ? 0x33FFFFFF : 0x1F0C1310;
        accent = dark ? LIME : GREEN;
        accent2 = CORAL;

        typeStyle = style == null ? "keynote" : style.optString("type", "keynote");
        Typeface inter800 = font(assets, 800), inter700 = font(assets, 700), inter500 = font(assets, 500);
        Typeface instrument = asset(assets, "InstrumentSerif-Italic.ttf", Typeface.create(Typeface.SERIF, Typeface.ITALIC));
        mono = asset(assets, "SpaceMono-Bold.ttf", Typeface.MONOSPACE);
        script = asset(assets, "GreatVibes-Regular.ttf", instrument);
        switch (typeStyle) {
            case "poster":
                black = asset(assets, "BebasNeue-Regular.ttf", inter800);
                bold = asset(assets, "Anton-Regular.ttf", inter700);
                serif = black;
                headSpacing = 0.01f;
                break;
            case "editorial":
                black = asset(assets, "DMSerifDisplay-Regular.ttf", inter800);
                bold = inter700;
                serif = asset(assets, "DMSerifDisplay-Italic.ttf", instrument);
                headSpacing = -0.02f;
                break;
            case "script":
                black = inter800;
                bold = inter700;
                serif = script;
                headSpacing = -0.045f;
                break;
            case "hud":
                black = inter800;
                bold = inter700;
                serif = mono;
                headSpacing = -0.03f;
                break;
            default:
                black = inter800;
                bold = inter700;
                serif = instrument;
                headSpacing = -0.045f;
        }
        medium = "hud".equals(typeStyle) ? mono : inter500;
        highlightBox = "editorial".equals(typeStyle) || "hud".equals(typeStyle);
        accentScale = "script".equals(typeStyle) ? 1.35f : 1.12f;

        // The preset library sends exact fonts, with an Indian-language font for each role
        JSONObject fonts = style == null ? null : style.optJSONObject("fonts");
        if (fonts != null) {
            JSONObject indic = fonts.optJSONObject("indic");
            JSONObject iDisplay = indic == null ? null : indic.optJSONObject("display");
            JSONObject iBody = indic == null ? null : indic.optJSONObject("body");
            JSONObject iAccent = indic == null ? null : indic.optJSONObject("accent");
            black = build(assets, fonts.optJSONObject("display"), iDisplay, black);
            bold = build(assets, fonts.optJSONObject("bold"), iDisplay, bold);
            medium = build(assets, fonts.optJSONObject("body"), iBody, medium);
            serif = build(assets, fonts.optJSONObject("accent"), iAccent != null ? iAccent : iDisplay, serif);
            headSpacing = (float) fonts.optDouble("spacing", headSpacing);
            highlightBox = fonts.optBoolean("highlight", false);
            accentScale = (float) fonts.optDouble("accentScale", 1.12);
        }

        JSONObject vj = style == null ? null : style.optJSONObject("variants");
        java.util.Random vr = new java.util.Random();
        vBars = pickV(vj, "bars", 5, vr);
        vLine = pickV(vj, "line", 4, vr);
        vDonut = pickV(vj, "donut", 4, vr);
        vOrg = pickV(vj, "org", 4, vr);
        vTimeline = pickV(vj, "timeline", 4, vr);
        vHub = pickV(vj, "hub", 3, vr);
        vTransition = pickV(vj, "transition", 15, vr);
        vCamera = pickV(vj, "camera", 4, vr);
        // The creator's brief can ask for a still frame: no camera move and a background that doesn't drift
        still = vj != null && vj.optBoolean("still", false);
        vOrnament = pickV(vj, "ornament", 6, vr);
        vEntry = pickV(vj, "entry", 4, vr);
        vIllus = pickV(vj, "illus", 4, vr);
        presenter = style != null && style.optBoolean("presenter", false);
        clear.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR));
        int tempo = pickV(vj, "tempo", 3, vr);
        sTempo = tempo == 0 ? 1f : tempo == 1 ? 0.75f : 1.25f;
        sEase = pickV(vj, "ease", 3, vr);

        frames[0] = Bitmap.createBitmap(OUT_W, OUT_H, Bitmap.Config.ARGB_8888);
        frames[1] = Bitmap.createBitmap(OUT_W, OUT_H, Bitmap.Config.ARGB_8888);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
    }

    /** One font role: the Latin font (with its weight and axes) and, behind it, the Indian-language font */
    static Typeface build(AssetManager a, JSONObject spec, JSONObject indic, Typeface fallback) {
        if (spec == null || spec.optString("file", "").isEmpty()) return fallback;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.graphics.fonts.Font latin = fontOf(a, spec);
                android.graphics.fonts.FontFamily fam = new android.graphics.fonts.FontFamily.Builder(latin).build();
                Typeface.CustomFallbackBuilder b = new Typeface.CustomFallbackBuilder(fam);
                if (indic != null && !indic.optString("file", "").isEmpty()) {
                    try {
                        b.addCustomFallback(new android.graphics.fonts.FontFamily.Builder(fontOf(a, indic)).build());
                    } catch (Exception ignored) {
                        // fall through to the system font for Indian scripts
                    }
                }
                b.setSystemFallback("sans-serif");
                b.setStyle(latin.getStyle());
                return b.build();
            }
            if (Build.VERSION.SDK_INT >= 26) {
                return new Typeface.Builder(a, "fonts/" + spec.getString("file")).setFontVariationSettings(axes(spec)).build();
            }
            return Typeface.createFromAsset(a, "fonts/" + spec.getString("file"));
        } catch (Exception e) {
            return fallback;
        }
    }

    @androidx.annotation.RequiresApi(29)
    private static android.graphics.fonts.Font fontOf(AssetManager a, JSONObject spec) throws Exception {
        android.graphics.fonts.Font.Builder fb = new android.graphics.fonts.Font.Builder(a, "fonts/" + spec.getString("file"));
        String ax = axes(spec);
        if (!ax.isEmpty()) fb.setFontVariationSettings(ax);
        int w = spec.optInt("wght", 0);
        if (w > 0) fb.setWeight(Math.max(1, Math.min(1000, w)));
        return fb.build();
    }

    private static String axes(JSONObject spec) {
        StringBuilder sb = new StringBuilder();
        if (spec.optInt("wght", 0) > 0) sb.append("'wght' ").append(spec.optInt("wght"));
        if (spec.optInt("wdth", 0) > 0) sb.append(sb.length() > 0 ? ", " : "").append("'wdth' ").append(spec.optInt("wdth"));
        String extra = spec.optString("axes", "");
        if (!extra.isEmpty()) sb.append(sb.length() > 0 ? ", " : "").append(extra);
        return sb.toString();
    }

    private boolean still;

    private static int pickV(JSONObject vj, String key, int count, java.util.Random r) {
        int v = vj == null ? -1 : vj.optInt(key, -1);
        return v >= 0 && v < count ? v : r.nextInt(count);
    }

    private static Typeface asset(AssetManager a, String file, Typeface fallback) {
        try {
            return Typeface.createFromAsset(a, "fonts/" + file);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static int color(JSONObject o, String k, int def) {
        try {
            String v = o.optString(k, "");
            return v.isEmpty() ? def : Color.parseColor(v);
        } catch (Exception e) {
            return def;
        }
    }

    private static int mix(int a, int b, float f) {
        int ar = (a >> 16) & 0xFF, ag = (a >> 8) & 0xFF, ab = a & 0xFF;
        int br = (b >> 16) & 0xFF, bg2 = (b >> 8) & 0xFF, bb = b & 0xFF;
        return 0xFF000000 | ((int) (ar + (br - ar) * f) << 16) | ((int) (ag + (bg2 - ag) * f) << 8) | (int) (ab + (bb - ab) * f);
    }

    private static float luminance(int c) {
        return (0.299f * ((c >> 16) & 0xFF) + 0.587f * ((c >> 8) & 0xFF) + 0.114f * (c & 0xFF)) / 255f;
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
        return drawAt(presentationTimeUs - baseUs);
    }

    /* Cut-ins: graphics that show inside a talking-head clip only while their words are said */
    private boolean cutIns;
    private Bitmap blank;

    /** Makes this renderer draw only during its lines (each ends at its own end), and nothing in between */
    KeynoteRenderer cutIns() {
        cutIns = true;
        for (Line l : lines) l.sceneEndUs = l.endUs;
        blank = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
        return this;
    }

    /** The frame at this moment of the finished clip: a graphic, or an empty frame between graphics */
    Bitmap frameAt(long clipUs) {
        for (Line l : lines) if (clipUs >= l.startUs && clipUs < l.endUs) return drawAt(clipUs);
        return blank;
    }

    /** Whether a cut-in is on screen at this moment (captions and badges make way or move) */
    boolean showing(long clipUs) {
        for (Line l : lines) if (clipUs >= l.startUs && clipUs < l.endUs) return true;
        return false;
    }

    private Bitmap drawAt(long tUs) {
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

        drawBackground(c, still ? 0 : t, li);
        int save = c.save();
        if (presenter) c.scale(PRESENTER_AREA, PRESENTER_AREA, W / 2f, 0);
        // Camera: each video moves its own way (none at all with a still frame)
        if (!still) switch (vCamera) {
            // Motion rule: the frame is never still. A drift, a gentle float, or a push-in that slows as it ends
            case 1: c.translate(14 * (float) Math.sin(t * 0.5), 10 * (float) Math.cos(t * 0.4)); break;
            case 3: c.translate(8 * (float) Math.sin(t * 0.32), 6 * (float) Math.sin(t * 0.27 + 1)); break;
            default: {
                float pz = clamp(local / Math.max(1f, sceneLen));
                float zoom = 1f + 0.025f * (1 - (1 - pz) * (1 - pz));
                c.scale(zoom, zoom, W / 2f, H * 0.42f);
            }
        }
        // Scene change: each video has its own transition
        float in = ease(clamp(local / 0.32f)), out = clamp(exit / 0.22f);
        float fade = clamp(exit / 0.15f) * clamp(local / 0.08f + 0.2f);
        switch (vTransition) {
            case 1: c.translate(0, (1 - in) * H * 0.18f - (1 - out) * H * 0.14f); break;
            case 2: c.translate((1 - in) * W * 0.55f - (1 - out) * W * 0.5f, 0); break;
            case 3: {
                float sc = (1.18f - 0.18f * in) * (1f - 0.08f * (1 - out));
                c.scale(sc, sc, W / 2f, H / 2f);
                break;
            }
            case 4: {
                if (in < 1) {
                    Path iris = new Path();
                    iris.addCircle(W / 2f, H * 0.47f, Math.max(1, in * H * 0.9f), Path.Direction.CW);
                    c.clipPath(iris);
                }
                fade = clamp(exit / 0.15f);
                break;
            }
            // Ported from video-shotcraft (Apache-2.0): wipe-transitions/BlindsSlice as vertical blinds opening in a wave
            case 6: {
                if (local < 0.5f) {
                    Path blinds = new Path();
                    float sw = W / 9f;
                    for (int i = 0; i < 9; i++) {
                        float k = ease(clamp((local - i * 0.028f) / 0.2f));
                        if (k > 0) blinds.addRect(i * sw + sw * (1 - k) / 2, 0, i * sw + sw * (1 - k) / 2 + sw * k + 0.5f, H, Path.Direction.CW);
                    }
                    c.clipPath(blinds);
                }
                fade = clamp(exit / 0.15f);
                break;
            }
            // card-flip-reveal: the scene turns in on its vertical axis
            case 7: {
                float kin = local < 0.42f ? easeBack(clamp(local / 0.42f)) : 1, kout = exit < 0.22f ? clamp(exit / 0.22f) : 1;
                c.scale(Math.max(0.001f, Math.min(kin, kout)), 1, W / 2f, 0);
                fade = 1;
                break;
            }
            // line-carry-transition: a line draws down the screen, the scene appearing above it
            case 8: {
                if (local < 0.5f) c.clipRect(0, 0, W, ease(clamp(local / 0.45f)) * (H + 20));
                fade = clamp(exit / 0.15f);
                break;
            }
            // page-turn-transitions (barn door): the scene shows through a gap opening from the centre
            case 9: {
                if (local < 0.5f) {
                    float g = (W / 2f + 20) * (float) Math.pow(clamp(local / 0.45f), 2);
                    c.clipRect(W / 2f - g, 0, W / 2f + g, H);
                }
                fade = clamp(exit / 0.15f);
                break;
            }
            // mosaic-reframe: tiles pop in along a diagonal
            case 10: {
                if (local < 0.6f) {
                    Path tiles = new Path();
                    int cols = 5, rows = 9;
                    float tw = W / (float) cols, th = H / (float) rows;
                    for (int r0 = 0; r0 < rows; r0++) for (int c0 = 0; c0 < cols; c0++) {
                        float k = easeBack(clamp((local - (r0 + c0) * 0.025f) / 0.18f));
                        if (k <= 0) continue;
                        float w = tw * Math.min(1.02f, k), h = th * Math.min(1.02f, k);
                        tiles.addRect(c0 * tw + (tw - w) / 2, r0 * th + (th - h) / 2, c0 * tw + (tw + w) / 2, r0 * th + (th + h) / 2, Path.Direction.CW);
                    }
                    c.clipPath(tiles);
                }
                fade = clamp(exit / 0.15f);
                break;
            }
            // print-texture-transitions (ink bleed): a ragged blot spreads from a drop point
            case 11: {
                if (local < 0.7f) c.clipPath(inkBlot(local, 0));
                fade = clamp(exit / 0.15f);
                break;
            }
            // gradient-transition: a coloured band sweeps diagonally, the scene behind it
            case 12: {
                if (local < 0.55f) {
                    float x = -W * 0.6f + ease(clamp(local / 0.5f)) * W * 2.2f;
                    Path d = new Path();
                    d.moveTo(-W, 0);
                    d.lineTo(x, 0);
                    d.lineTo(x - W * 0.6f, H);
                    d.lineTo(-W, H);
                    d.close();
                    c.clipPath(d);
                }
                fade = clamp(exit / 0.15f);
                break;
            }
            // white-flash cut: a punch in on the new scene under a flash
            case 13: {
                float z = 1 + 0.08f * (1 - ease(clamp(local / 0.5f)));
                c.scale(z, z, W / 2f, H / 2f);
                fade = clamp(exit / 0.12f);
                break;
            }
            // bottom-push-stack-wipe: the new scene pushes up from the bottom edge
            case 14: {
                if (local < 0.6f) c.translate(0, H * (1 - easeOut3(clamp(local / 0.55f))));
                fade = clamp(exit / 0.15f);
                break;
            }
            default:
        }
        int layer = fade < 1 ? c.saveLayerAlpha(0, 0, W, H, (int) (255 * fade)) : -1;
        try {
            scene(c, l, local, t);
        } catch (Throwable ignored) {
            // A bad scene shouldn't break the video; the caption still shows
        }
        if (layer >= 0) c.restoreToCount(layer);
        c.restoreToCount(save);
        transitionOver(c, bmp, local, exit, t);
        if (hud) drawHud(c, t, li);
        if (presenter) presenterWindow(c, t);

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
            case "bars": barsVariant(c, l, s); break;
            case "tiles": tiles(c, l, s); break;
            case "cta": cta(c, l, s, t); break;
            case "bento": bento(c, l, s); break;
            case "numbered": numbered(c, l, s); break;
            case "radial": radial(c, l, s); break;
            case "hub": hubVariant(c, l, s, t); break;
            case "timeline": timelineVariant(c, l, s); break;
            case "line_chart": lineVariant(c, l, s, false); break;
            case "area_chart": lineVariant(c, l, s, true); break;
            case "donut": donutVariant(c, l, s); break;
            case "org": orgVariant(c, l, s); break;
            case "kinetic": kinetic(c, l, s); break;
            case "glow": glowWord(c, l, s, t); break;
            case "frame": frameTitle(c, l, s); break;
            case "poster": poster(c, l, s); break;
            case "stack": stackWords(c, l, s); break;
            case "editorial": editorial(c, l, s); break;
            case "illustration": illustration(c, l, s, t); break;
            case "typewriter": typewriter(c, l, s); break;
            case "word_swap": wordSwap(c, l, s); break;
            case "big_split": bigSplit(c, l, s); break;
            case "word_pile": wordPile(c, l, s); break;
            case "marquee": marquee(c, l, s); break;
            case "highlight": highlighter(c, l, s); break;
            case "code": codeEditor(c, l, s); break;
            case "terminal": terminal(c, l, s); break;
            case "diff": codeDiff(c, l, s); break;
            case "bar_race": barRace(c, l, s); break;
            case "waffle": waffleScene(c, l, s); break;
            case "venn": vennScene(c, l, s); break;
            case "flow": flow(c, l, s); break;
            case "phone_chat": phoneChat(c, l, s); break;
            case "notifications": notifications(c, l, s); break;
            case "search": search(c, l, s); break;
            case "burst": burst(c, l, s); break;
            case "swarm": swarm(c, l, s); break;
            case "shapes": shapes(c, l, s); break;
            case "character": character(c, l, s); break;
            case "character_board": characterBoard(c, l, s); break;
            case "character_duo": characterDuo(c, l, s); break;
            case "photo_mask": if (l.image != null) photoMask(c, l, s); else statement(c, l, s); break;
            case "photo_split": if (l.image != null) photoSplit(c, l, s); else statement(c, l, s); break;
            case "photo_strip": if (l.image != null) photoStrip(c, l, s); else statement(c, l, s); break;
            case "beat_words": beatWords(c, l, s); break;
            case "equalizer": equalizer(c, l, s); break;
            case "pulse_rings": pulseRings(c, l, s); break;
            case "outline_fill": outlineFill(c, l, s); break;
            case "gradient_sweep": gradientSweep(c, l, s); break;
            case "glitch_cycle": glitchCycle(c, l, s); break;
            case "word_roll": wordRoll(c, l, s); break;
            case "text_mask": textMask(c, l, s); break;
            case "freeze_frame": freezeFrame(c, l, s); break;
            case "letterspace": letterspace(c, l, s); break;
            case "orbit_ring": orbitRing(c, l, s); break;
            case "neon_build": neonBuild(c, l, s); break;
            case "spotlight_card": spotlightCard(c, l, s); break;
            case "crash_zoom": crashZoom(c, l, s); break;
            case "grain_dissolve": grainDissolve(c, l, s); break;
            case "neon_marquee": neonMarquee(c, l, s); break;
            case "gauge_trio": gaugeTrio(c, l, s); break;
            case "before_after": beforeAfter(c, l, s); break;
            case "timeline_travel": timelineTravel(c, l, s); break;
            case "chart_burst": chartBurst(c, l, s); break;
            case "marker_underline": markerUnderline(c, l, s); break;
            case "blur_slide": blurSlide(c, l, s); break;
            case "flying_words": flyingWords(c, l, s); break;
            case "brace_expand": braceExpand(c, l, s); break;
            case "countdown_arc": countdownArc(c, l, s); break;
            case "pill_slot": pillSlot(c, l, s); break;
            case "paper_title": paperTitle(c, l, s); break;
            case "deck_deal": deckDeal(c, l, s); break;
            case "list_press": listPress(c, l, s); break;
            case "radial_wave": radialWave(c, l, s); break;
            case "doc_typewriter": docTypewriter(c, l, s); break;
            case "score_slam": scoreSlam(c, l, s); break;
            case "scan_bracket": scanBracket(c, l, s); break;
            case "spotlight_reveal": spotlightReveal(c, l, s); break;
            case "riso_hit": risoHit(c, l, s); break;
            case "reticle_lock": reticleLock(c, l, s); break;
            case "hit_combo": hitCombo(c, l, s); break;
            case "aurora_flip": auroraFlip(c, l, s); break;
            case "chip_select": chipSelect(c, l, s); break;
            case "filter_grid": filterGrid(c, l, s); break;
            case "voice_wave": voiceWave(c, l, s); break;
            case "theme_sweep": themeSweep(c, l, s); break;
            case "picker_wheel": pickerWheel(c, l, s); break;
            case "hashtag_pill": hashtagPill(c, l, s); break;
            case "icon_field": iconField(c, l, s); break;
            case "fracture": fracture(c, l, s); break;
            case "lead_zoom": leadZoom(c, l, s); break;
            case "column_converge": columnConverge(c, l, s); break;
            case "title_demote": titleDemote(c, l, s); break;
            case "word_relay": wordRelay(c, l, s); break;
            case "relay_geometry": relayGeometry(c, l, s); break;
            case "carousel_3d": carousel3d(c, l, s); break;
            case "card_fan": cardFan(c, l, s); break;
            case "trace_draw": traceDraw(c, l, s); break;
            case "bento_light": bentoLight(c, l, s); break;
            case "quad_split": quadSplit(c, l, s); break;
            case "flash_crops": flashCrops(c, l, s); break;
            case "comic_panels": comicPanels(c, l, s); break;
            case "rank_iris": rankIris(c, l, s); break;
            case "wordmark_lockup": wordmarkLockup(c, l, s); break;
            case "strip_away": stripAway(c, l, s); break;
            case "split_rise": splitRise(c, l, s); break;
            case "letter_drift": letterDrift(c, l, s); break;
            case "text_on_path": textOnPath(c, l, s); break;
            case "letter_drop": letterDrop(c, l, s); break;
            case "weight_pump": weightPump(c, l, s); break;
            case "karaoke_fill": karaokeFill(c, l, s); break;
            case "typo_retype": typoRetype(c, l, s); break;
            case "brand_ink": brandInk(c, l, s); break;
            case "sweep_light": sweepLight(c, l, s); break;
            case "sheen_card": sheenCard(c, l, s); break;
            case "attention_bounce": attentionBounce(c, l, s); break;
            case "flyline": flyline(c, l, s); break;
            case "glow_orbs": glowOrbs(c, l, s); break;
            case "phone_ripple": phoneRipple(c, l, s); break;
            case "scan_assemble": scanAssemble(c, l, s); break;
            case "scroll_brake": scrollBrake(c, l, s); break;
            case "diagram_build": diagramBuild(c, l, s); break;
            case "collab_cursors": collabCursors(c, l, s); break;
            case "segmented_thumb": segmentedThumb(c, l, s); break;
            case "gap_dial": gapDial(c, l, s); break;
            case "magician_card": magicianCard(c, l, s); break;
            case "beat_list": beatListCycle(c, l, s); break;
            case "jump_punch": jumpPunch(c, l, s); break;
            case "versus_slam": versusSlam(c, l, s); break;
            case "letterform_zoom": letterformZoom(c, l, s); break;
            case "avatar_bracket": avatarBracket(c, l, s); break;
            case "bezier_merge": bezierMerge(c, l, s); break;
            case "cloner_echo": clonerEcho(c, l, s); break;
            case "product_assemble": productAssemble(c, l, s); break;
            case "group_photo": groupPhoto(c, l, s); break;
            case "space_steps": spaceSteps(c, l, s); break;
            case "cursor_tour": cursorTour(c, l, s); break;
            case "parallax_layers": parallaxLayers(c, l, s); break;
            case "tilt_reveal": tiltReveal(c, l, s); break;
            case "exploded_view": explodedView(c, l, s); break;
            case "pull_back": pullBack(c, l, s); break;
            case "terminal_hop": terminalHop(c, l, s); break;
            case "skeleton_type": skeletonType(c, l, s); break;
            case "brand_frame": brandFrame(c, l, s); break;
            case "scan_annotate": scanAnnotate(c, l, s); break;
            case "panel_to_canvas": panelToCanvas(c, l, s); break;
            case "crane_rise": craneRise(c, l, s); break;
            case "dataviz_landscape": datavizLandscape(c, l, s); break;
            case "icon_bloom": iconBloom(c, l, s); break;
            case "input_morph": inputMorph(c, l, s); break;
            case "trailer_bumper": trailerBumper(c, l, s); break;
            case "card_tumble": cardTumble(c, l, s); break;
            case "barn_door": barnDoor(c, l, s); break;
            case "ink_bleed": inkBleed(c, l, s); break;
            case "portal_wipe": portalWipe(c, l, s); break;
            case "whip_brake": whipBrake(c, l, s); break;
            case "light_leak": lightLeak(c, l, s); break;
            case "doc_park": docPark(c, l, s); break;
            case "research_stack": researchStack(c, l, s); break;
            case "row_embed": rowEmbed(c, l, s); break;
            case "value_bars": valueBars(c, l, s); break;
            case "hub_map": hubMap(c, l, s); break;
            case "neon_forerun": neonForerun(c, l, s); break;
            case "waterfall_wall": waterfallWall(c, l, s); break;
            case "list_drift": listDrift(c, l, s); break;
            case "tabletop_drop": tabletopDrop(c, l, s); break;
            case "drone_dive": droneDive(c, l, s); break;
            case "bullet_time": bulletTime(c, l, s); break;
            case "oscilloscope": oscilloscope(c, l, s); break;
            case "dot_swarm": dotSwarm(c, l, s); break;
            case "tape_pointer": tapePointer(c, l, s); break;
            case "anime_impact": animeImpact(c, l, s); break;
            case "impact_burst": impactBurst(c, l, s); break;
            case "kanada_snap": kanadaSnap(c, l, s); break;
            case "glow_wake": glowWake(c, l, s); break;
            case "slide_spotlight": slideSpotlight(c, l, s); break;
            case "palette_ripple": paletteRipple(c, l, s); break;
            case "invisible_cut": invisibleCut(c, l, s); break;
            case "wireframe_draw": wireframeDraw(c, l, s); break;
            case "graze_tour": grazeTour(c, l, s); break;
            case "steep_glide": steepGlide(c, l, s); break;
            case "sakuga_cut": sakugaCut(c, l, s); break;
            case "shadow_lift": shadowLift(c, l, s); break;
            case "dictation_pill": dictationPill(c, l, s); break;
            case "chip_handled": chipHandled(c, l, s); break;
            case "crash_stop": crashStop(c, l, s); break;
            case "word_ticker": wordTicker(c, l, s); break;
            default: quote(c, l, s);
        }
    }

    /* ---------- kinetic type (same layouts as the website's motionPaint.ts) ---------- */

    private static String plainOf(String x) {
        return x == null ? "" : x.replace("*", "");
    }

    private static String keyWord(String x) {
        Matcher m = Pattern.compile("\\*([^*]+)\\*").matcher(x == null ? "" : x);
        if (m.find()) return m.group(1).trim();
        String[] w = plainOf(x).trim().split("\\s+");
        return w.length == 0 ? "" : w[w.length - 1];
    }

    private static String withKey(String x) {
        return x.contains("*") ? x : x.trim().replaceAll("(\\S+)$", "*$1*");
    }

    private int accentInk() {
        return !dark && luminance(accent) > 0.55f ? mix(accent, 0xFF000000, 0.45f) : accent;
    }

    private String mainOrSay(Line l) {
        return l.main.isEmpty() ? l.say : l.main;
    }

    private static final class KWord {
        String text;
        boolean acc;
        float w, x;
        int row;
    }

    /** Wraps words into rows at the largest size (up to max) that fits maxLines; *stars* mark accent words */
    private float layWords(String raw, float max, int maxLines, float width, List<KWord> out) {
        float size = max;
        while (true) {
            out.clear();
            boolean inAcc = false;
            for (String part : raw.trim().split("\\s+")) {
                if (part.isEmpty()) continue;
                boolean starts = part.startsWith("*");
                boolean acc = inAcc || starts;
                if (starts) inAcc = true;
                if (part.endsWith("*") && (part.length() > 1 || !starts)) inAcc = false;
                KWord w = new KWord();
                w.text = part.replace("*", "");
                w.acc = acc;
                if (w.text.isEmpty()) continue;
                tp.setTypeface(acc ? serif : black);
                tp.setTextSize(size);
                tp.setLetterSpacing(acc ? 0 : headSpacing);
                w.w = tp.measureText(w.text);
                out.add(w);
            }
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(headSpacing);
            float space = tp.measureText(" ");
            float x = 0;
            int row = 0;
            boolean fits = true;
            for (KWord w : out) {
                if (w.w > width) fits = false;
                if (x > 0 && x + w.w > width) {
                    x = 0;
                    row++;
                }
                w.x = x;
                w.row = row;
                x += w.w + space;
            }
            tp.setLetterSpacing(0);
            if ((fits && row < maxLines) || size <= max * 0.45f) return size;
            size *= 0.9f;
        }
    }

    private static int rowsOf(List<KWord> ws) {
        return ws.isEmpty() ? 1 : ws.get(ws.size() - 1).row + 1;
    }

    /** Draws laid-out words; chars limits how many letters show (-1: all). Returns the caret's {x, row}. */
    private float[] drawWords(Canvas c, List<KWord> ws, float x0, float top, float size, int color, float a, int chars) {
        float lh = size * 1.05f, cx = x0;
        int crow = 0, left = chars < 0 ? Integer.MAX_VALUE : chars;
        for (KWord w : ws) {
            if (left <= 0) break;
            String t = left >= w.text.length() ? w.text : w.text.substring(0, left);
            left -= w.text.length() + 1;
            tp.setTypeface(w.acc ? serif : black);
            tp.setTextSize(size);
            tp.setLetterSpacing(w.acc ? 0 : headSpacing);
            tp.setColor(withAlpha(w.acc ? accentInk() : color, a));
            c.drawText(t, x0 + w.x, top + w.row * lh + size * 0.82f, tp);
            cx = x0 + w.x + tp.measureText(t);
            crow = w.row;
        }
        tp.setLetterSpacing(0);
        return new float[]{cx, crow};
    }

    /** Typed letter by letter behind a blinking caret; the key word lands in the accent */
    private void typewriter(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(withKey(mainOrSay(l)), 96, 4, W - 2 * M, ws);
        float lh = size * 1.05f, height = rowsOf(ws) * lh, top = H * 0.46f - height / 2;
        float cps = 20 / sTempo;
        int total = 0;
        for (KWord w : ws) total += w.text.length() + 1;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 44, 30, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        float[] caret = drawWords(c, ws, M, top, size, ink, 1, (int) (s * cps));
        float done = total / cps;
        if (s < done || ((int) (s * 2.4f)) % 2 == 0) {
            p.setColor(accent);
            float cy = top + caret[1] * lh;
            c.drawRect(caret[0] + 8, cy + size * 0.06f, caret[0] + 8 + Math.max(5, size * 0.08f), cy + size * 0.98f, p);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + height + 84, 40, medium, soft, rise(s - done, 0.05f), Paint.Align.LEFT, W - 2 * M);
    }

    /** A fixed lead line and a slot that rolls through words before landing on the last one */
    private void wordSwap(Canvas c, Line l, float s) {
        String raw = mainOrSay(l);
        String lead = plainOf(raw.replaceAll("\\*[^*]+\\*\\s*$", "")).trim();
        if (lead.isEmpty()) lead = plainOf(raw);
        String key = keyWord(raw);
        List<String> words = new ArrayList<>();
        for (Item it : l.items) if (it.label != null && !it.label.isEmpty() && words.size() < 5) words.add(it.label);
        if (words.size() < 2) {
            words.clear();
            for (String w : plainOf(raw).split("\\s+")) if (w.length() > 2 && !w.equals(key) && words.size() < 3) words.add(w);
            words.add(key);
        }
        float per = 0.5f * sTempo;
        int last = words.size() - 1, idx = Math.min(last, (int) (s / per));
        float k = clamp((s - idx * per) / 0.24f);
        float leadSize = fit(lead, black, 80, W - 2 * M);
        float slot = 150;
        for (String w : words) slot = Math.min(slot, fit(w, serif, 150, W - 2 * M));
        float yLead = H * 0.42f, ySlot = yLead + slot * 1.15f;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, yLead - leadSize - 24, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        text(c, lead, W / 2f, yLead, leadSize, black, ink, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        int save = c.save();
        c.clipRect(0, ySlot - slot * 1.02f, W, ySlot + slot * 0.32f);
        float e = easeBack(k);
        if (idx > 0) text(c, words.get(idx - 1), W / 2f, ySlot - e * slot * 1.2f, slot, serif, soft, 1, Paint.Align.CENTER, W - 2 * M);
        text(c, words.get(idx), W / 2f, ySlot + (1 - e) * slot * 1.2f, slot, serif, idx == last ? accentInk() : ink, 1, Paint.Align.CENTER, W - 2 * M);
        c.restoreToCount(save);
        if (idx == last) {
            float u = ease(clamp((s - idx * per - 0.25f) / 0.4f));
            tp.setTypeface(serif);
            tp.setTextSize(slot);
            tp.setLetterSpacing(-0.045f);
            float tw = Math.min(W - 2 * M, tp.measureText(words.get(idx)));
            tp.setLetterSpacing(0);
            p.setColor(accent);
            r.set(W / 2f - tw / 2, ySlot + 26, W / 2f - tw / 2 + Math.max(1, tw * u), ySlot + 34);
            c.drawRoundRect(r, 4, 4, p);
            if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, ySlot + 130, 40, medium, soft, rise(s - idx * per, 0.35f), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** One huge word that splits open, halves sliding apart to reveal the line inside */
    private void bigSplit(Canvas c, Line l, float s) {
        String raw = mainOrSay(l);
        String word = plainOf(keyWord(raw)).toUpperCase(Locale.US);
        float size = Math.min(330, fit(word, black, 330, W - 2 * M + 30));
        float cy = H * 0.48f, inK = easeBack(clamp(s / 0.38f));
        String inside = plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? l.kicker : raw.replaceAll("\\*[^*]+\\*", "")).trim();
        float open = inside.isEmpty() ? 0 : ease(clamp((s - 0.6f) / 0.42f));
        float gap = open * 86;
        for (int half = 0; half < 2; half++) {
            int save = c.save();
            c.translate(0, half == 1 ? gap : -gap);
            if (half == 0) c.clipRect(0, 0, W, cy);
            else c.clipRect(0, cy, W, H);
            float sc = 0.72f + 0.28f * inK;
            c.scale(sc, sc, W / 2f, cy);
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.03f);
            tp.setTextAlign(Paint.Align.CENTER);
            tp.setColor(withAlpha(half == 1 ? accent : ink, clamp(inK)));
            c.drawText(word, W / 2f, cy + size * 0.36f, tp);
            tp.setTextAlign(Paint.Align.LEFT);
            tp.setLetterSpacing(0);
            c.restoreToCount(save);
        }
        if (open > 0) {
            p.setColor(withAlpha(accent2, open));
            float hw = (W / 2f - M) * open;
            c.drawRect(W / 2f - hw, cy - 46, W / 2f + hw, cy - 43, p);
            c.drawRect(W / 2f - hw, cy + 43, W / 2f + hw, cy + 46, p);
            text(c, inside, W / 2f, cy + 15, 42, bold, ink, open, Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** Words fall into place one by one and pile up, slightly tilted; the key word in the accent serif */
    private void wordPile(Canvas c, Line l, float s) {
        String[] all = withKey(mainOrSay(l)).trim().split("\\s+");
        int n = Math.min(6, all.length);
        float floor = H * 0.74f;
        float[] sizes = new float[n], lands = new float[n];
        for (int i = 0; i < n; i++) sizes[i] = fit(plainOf(all[i]), all[i].contains("*") ? serif : black, i == n - 1 ? 150 : 118, W - 2 * M - 60);
        float y = floor;
        for (int i = n - 1; i >= 0; i--) {
            lands[i] = y;
            y -= sizes[i] * 0.9f;
        }
        for (int i = 0; i < n; i++) {
            float k = clamp((s - i * 0.16f * sTempo) / 0.4f);
            if (k <= 0) continue;
            float fall = k < 0.72f ? (k / 0.72f) * (k / 0.72f) : 1 - (float) Math.sin((k - 0.72f) / 0.28f * Math.PI) * 0.05f;
            float yy = -sizes[i] + (lands[i] + sizes[i]) * fall;
            String t = plainOf(all[i]);
            boolean acc = all[i].contains("*");
            int save = c.save();
            c.translate(W / 2f, yy);
            c.rotate((Math.floorMod((t + i).hashCode(), 7) - 3) * 0.8f);
            text(c, t, 0, 0, sizes[i], acc ? serif : black, acc ? accentInk() : (i % 2 == 1 ? soft : ink), 1, Paint.Align.CENTER, W - 2 * M);
            c.restoreToCount(save);
        }
        p.setColor(withAlpha(ink, 0.25f * rise(s, 0)));
        c.drawRect(M, floor + 26, W - M, floor + 29, p);
        float after = n * 0.16f * sTempo + 0.3f;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, y - 10, 30, medium, soft, rise(s - after, 0), Paint.Align.CENTER, W - 2 * M);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, floor + 100, 38, medium, soft, rise(s - after, 0.1f), Paint.Align.CENTER, W - 2 * M);
    }

    private void cardBox(Canvas c, float x, float y, float w, float h, float rad, float a) {
        if (a <= 0) return;
        p.setColor(withAlpha(dark ? 0x12FFFFFF : 0xB3FFFFFF, a));
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, rad, rad, p);
        stroke.setStrokeWidth(1.5f);
        stroke.setColor(withAlpha(cardEdge, a));
        c.drawRoundRect(r, rad, rad, stroke);
    }

    /** Rows of the key word scrolling both ways, outlined; the centre row filled; the full line on a pill below */
    private void marquee(Canvas c, Line l, float s) {
        String raw = mainOrSay(l);
        String word = plainOf(keyWord(raw)).toUpperCase(Locale.US);
        String unitText = word + "  ·  ";
        int rows = 7;
        float rh = 140, size = 118, top = H * 0.44f - rows * rh / 2;
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        float unit = Math.max(1, tp.measureText(unitText));
        for (int i = 0; i < rows; i++) {
            boolean centre = i == 3;
            int dir = i % 2 == 1 ? 1 : -1;
            float off = (((s * 80 * dir) % unit) + unit) % unit;
            float yy = top + i * rh + size * 0.8f;
            float a = rise(s, Math.abs(i - 3) * 0.07f);
            if (centre) {
                tp.setStyle(Paint.Style.FILL);
                tp.setColor(withAlpha(accent, a));
            } else {
                tp.setStyle(Paint.Style.STROKE);
                tp.setStrokeWidth(2);
                tp.setColor(withAlpha(ink, a * (0.3f - Math.abs(i - 3) * 0.05f)));
            }
            for (float x = off - 2 * unit; x < W + unit; x += unit) c.drawText(centre ? unitText : word, x, yy, tp);
        }
        tp.setStyle(Paint.Style.FILL);
        String line = plainOf(raw);
        float k = rise(s, 0.45f);
        tp.setTypeface(bold);
        tp.setTextSize(44);
        float tw = Math.min(W - 2 * M, tp.measureText(line) + 90);
        cardBox(c, (W - tw) / 2, H * 0.83f - 52, tw, 104, 52, k);
        text(c, line, W / 2f, H * 0.83f + 15, 44, bold, ink, k, Paint.Align.CENTER, tw - 60);
    }

    /** A sentence, then a marker sweeps behind the key word */
    private void highlighter(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(withKey(mainOrSay(l)), 92, 4, W - 2 * M, ws);
        float lh = size * 1.05f, height = rowsOf(ws) * lh, top = H * 0.46f - height / 2;
        float a = rise(s, 0.05f);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 44, 30, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        float k = ease(clamp((s - 0.5f) / 0.45f));
        if (k > 0) {
            p.setColor(withAlpha(accent, dark ? 0.22f : 0.26f));
            for (KWord w : ws) {
                if (!w.acc) continue;
                float wy = top + w.row * lh;
                r.set(M + w.x - 10, wy + size * 0.14f, M + w.x - 10 + (w.w + 20) * k, wy + size);
                c.drawRoundRect(r, 10, 10, p);
            }
        }
        drawWords(c, ws, M, top + (1 - a) * 28, size, ink, a, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + height + 84, 40, medium, soft, rise(s, 0.75f), Paint.Align.LEFT, W - 2 * M);
    }

    /* ---------- code on screen ---------- */

    private static final Pattern TOK = Pattern.compile("(//.*|#.*|--.*)|(\"[^\"]*\"?|'[^']*'?|`[^`]*`?)|(\\d+(?:\\.\\d+)?)|([A-Za-z_$][\\w$]*)|(\\s+)|(.)");
    private static final Pattern KEYWORDS = Pattern.compile("const|let|var|function|return|if|else|for|while|import|from|export|def|class|async|await|new|true|false|null|None|True|False|print|in|of|and|or|not|try|except|catch|public|private|static|void|int|string|select|where|with|as|SELECT|FROM|WHERE");
    private static final int SYN_KW = 0xFFC792EA, SYN_STR = 0xFFC3E88D, SYN_NUM = 0xFFF78C6C, SYN_FN = 0xFF82AAFF, SYN_COM = 0xFF6A7390, SYN_ID = 0xFFE6EDF3, SYN_PUN = 0xFF89DDFF;

    private static List<Object[]> tokens(String line) {
        List<Object[]> out = new ArrayList<>();
        Matcher m = TOK.matcher(line);
        while (m.find()) {
            String t = m.group();
            if (t.isEmpty()) break;
            char next = m.end() < line.length() ? line.charAt(m.end()) : ' ';
            int col = m.group(1) != null ? SYN_COM : m.group(2) != null ? SYN_STR : m.group(3) != null ? SYN_NUM
                : m.group(4) != null ? (KEYWORDS.matcher(t).matches() ? SYN_KW : next == '(' ? SYN_FN : SYN_ID) : m.group(5) != null ? SYN_ID : SYN_PUN;
            out.add(new Object[]{t, col});
        }
        return out;
    }

    /** A dark editor or terminal window with a title bar */
    private void codeWindow(Canvas c, float x, float y, float w, float h, String title, float a, boolean term) {
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setColor(withAlpha(term ? 0xFF0B0D10 : 0xFF0F141B, a));
        body.setShadowLayer(40, 0, 18, withAlpha(0x73000000, a));
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, 22, 22, body);
        Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(1.5f);
        edge.setColor(withAlpha(0x1FFFFFFF, a));
        c.drawRoundRect(r, 22, 22, edge);
        Path bar = new Path();
        bar.addRoundRect(new RectF(x, y, x + w, y + 58), new float[]{22, 22, 22, 22, 0, 0, 0, 0}, Path.Direction.CW);
        p.setColor(withAlpha(term ? 0xFF15181D : 0xFF161C25, a));
        c.drawPath(bar, p);
        int[] dots = {0xFFFF5F57, 0xFFFEBC2E, 0xFF28C840};
        for (int i = 0; i < 3; i++) {
            p.setColor(withAlpha(dots[i], a));
            c.drawCircle(x + 32 + i * 26, y + 29, 8, p);
        }
        tp.setTypeface(medium);
        tp.setTextSize(24);
        tp.setLetterSpacing(0);
        tp.setColor(withAlpha(0x99E6EDF3, a));
        tp.setTextAlign(Paint.Align.CENTER);
        c.drawText(TextUtils.ellipsize(title, tp, w - 200, TextUtils.TruncateAt.END).toString(), x + w / 2, y + 37, tp);
        tp.setTextAlign(Paint.Align.LEFT);
    }

    private float monoSize(List<String> lines, float width, float max) {
        tp.setTypeface(mono);
        tp.setTextSize(100);
        tp.setLetterSpacing(0);
        float cw = tp.measureText("M") / 100f;
        int longest = 8;
        for (String x : lines) longest = Math.max(longest, x.length());
        return Math.max(18, Math.min(max, width / (longest * cw)));
    }

    /** The headline above a code window; returns its height plus the gap below it (0 when there is none) */
    private float codeTitle(Canvas c, String main, float y, float s, boolean draw) {
        if (main == null || main.isEmpty()) return 0;
        List<KWord> ws = new ArrayList<>();
        float size = layWords(main, 76, 2, W - 2 * M, ws);
        if (draw) {
            float a = rise(s, 0);
            drawWords(c, ws, M, y + (1 - a) * 28, size, ink, a, -1);
        }
        return rowsOf(ws) * size * 1.05f + 40;
    }

    /** Code typed into an editor, with syntax colours and line numbers */
    private void codeEditor(Canvas c, Line l, float s) {
        List<String> code = new ArrayList<>();
        for (Item it : l.items) if (it.label != null && !it.label.isEmpty() && code.size() < 8) code.add(it.label);
        if (code.isEmpty()) code.add(plainOf(mainOrSay(l)));
        float winW = W - 2 * M + 20, pad = 76;
        float size = monoSize(code, winW - pad - 30, 32), lh = size * 1.55f;
        float winH = 58 + 36 + code.size() * lh + 30;
        float cps = 30 / sTempo;
        float titleH = codeTitle(c, l.main, 0, s, false), subH = l.sub.isEmpty() ? 0 : 84;
        float y0 = Math.max(110, H * 0.47f - (titleH + winH + subH) / 2);
        codeTitle(c, l.main, y0, s, true);
        float x = M - 10, a = rise(s, 0.1f), y = y0 + titleH + (1 - a) * 30;
        codeWindow(c, x, y, winW, winH, plainOf(l.kicker).isEmpty() ? "main.py" : plainOf(l.kicker), a, false);
        float budget = Math.max(0, (s - 0.35f) * cps), curX = 0;
        int curLine = -1;
        tp.setTypeface(mono);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        for (int i = 0; i < code.size(); i++) {
            float by = y + 58 + 36 + i * lh + size;
            tp.setColor(withAlpha(0x47E6EDF3, a));
            tp.setTextAlign(Paint.Align.RIGHT);
            c.drawText(String.valueOf(i + 1), x + pad - 24, by, tp);
            tp.setTextAlign(Paint.Align.LEFT);
            if (budget <= 0) continue;
            float xx = x + pad;
            for (Object[] tk : tokens(code.get(i))) {
                if (budget <= 0) break;
                String t = (String) tk[0];
                String part = t.substring(0, (int) Math.min(t.length(), Math.ceil(budget)));
                budget -= t.length();
                tp.setColor(withAlpha((Integer) tk[1], a));
                c.drawText(part, xx, by, tp);
                xx += tp.measureText(part);
            }
            budget -= 1;
            curLine = i;
            curX = xx;
        }
        if (curLine >= 0 && (budget < 0 || ((int) (s * 2.4f)) % 2 == 0)) {
            p.setColor(withAlpha(0xFFE6EDF3, a));
            float cy = y + 58 + 36 + curLine * lh;
            c.drawRect(curX + 3, cy + size * 0.1f, curX + 6, cy + size * 1.2f, p);
        }
        int total = 0;
        for (String ln : code) total += ln.length() + 1;
        float done = 0.35f + total / cps;
        if (!l.sub.isEmpty()) text(c, l.sub, M, y0 + titleH + winH + 74, 40, medium, soft, rise(s - done, 0), Paint.Align.LEFT, W - 2 * M);
    }

    /** Commands typed into a terminal, each with its output, ending on a success line */
    private void terminal(Canvas c, Line l, float s) {
        List<String[]> cmds = new ArrayList<>();
        for (Item it : l.items) if (it.label != null && !it.label.isEmpty() && cmds.size() < 4) cmds.add(new String[]{it.label.replaceAll("^\\$\\s*", ""), it.sub == null ? "" : it.sub});
        if (cmds.isEmpty()) cmds.add(new String[]{plainOf(mainOrSay(l)), ""});
        String ok = "✓ " + plainOf(!l.sub.isEmpty() ? l.sub : !l.main.isEmpty() ? l.main : "Done");
        List<String> all = new ArrayList<>();
        List<Integer> kinds = new ArrayList<>(); // 0 command, 1 output, 2 success
        List<Float> ats = new ArrayList<>();
        float cps = 26 / sTempo, t = 0.4f;
        for (String[] cmd : cmds) {
            all.add(cmd[0]);
            kinds.add(0);
            ats.add(t);
            t += cmd[0].length() / cps + 0.25f;
            if (!cmd[1].isEmpty()) {
                all.add(cmd[1]);
                kinds.add(1);
                ats.add(t);
                t += 0.3f;
            }
        }
        all.add(ok);
        kinds.add(2);
        ats.add(t + 0.1f);
        float winW = W - 2 * M + 20;
        List<String> measure = new ArrayList<>();
        for (int i = 0; i < all.size(); i++) measure.add(kinds.get(i) == 0 ? "$ " + all.get(i) : all.get(i));
        float size = monoSize(measure, winW - 70, 30), lh = size * 1.6f;
        float winH = 58 + 34 + all.size() * lh + 26;
        boolean showTitle = !l.main.isEmpty() && !l.sub.isEmpty();
        float titleH = showTitle ? codeTitle(c, l.main, 0, s, false) : 0;
        float y0 = Math.max(110, H * 0.47f - (titleH + winH) / 2);
        if (showTitle) codeTitle(c, l.main, y0, s, true);
        float x = M - 10, a = rise(s, 0.1f), y = y0 + titleH + (1 - a) * 30;
        codeWindow(c, x, y, winW, winH, plainOf(l.kicker).isEmpty() ? "terminal" : plainOf(l.kicker), a, true);
        tp.setTypeface(mono);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        float caretX = -1, caretY = 0;
        for (int i = 0; i < all.size(); i++) {
            if (s < ats.get(i)) continue;
            float by = y + 58 + 34 + i * lh + size, x0 = x + 34;
            if (kinds.get(i) == 0) {
                int n = Math.min(all.get(i).length(), (int) ((s - ats.get(i)) * cps));
                tp.setColor(withAlpha(accent, a));
                c.drawText("$", x0, by, tp);
                String typed = all.get(i).substring(0, n);
                tp.setColor(withAlpha(0xFFE6EDF3, a));
                c.drawText(typed, x0 + size * 1.25f, by, tp);
                caretX = x0 + size * 1.25f + tp.measureText(typed);
                caretY = by;
            } else {
                tp.setColor(withAlpha(kinds.get(i) == 2 ? 0xFF3FD47A : 0x8CE6EDF3, a));
                c.drawText(all.get(i), x0, by, tp);
                caretX = -1;
            }
        }
        if (caretX >= 0 && ((int) (s * 2.4f)) % 2 == 0) {
            p.setColor(withAlpha(0xFFE6EDF3, a));
            c.drawRect(caretX + 4, caretY - size * 0.85f, caretX + 4 + size * 0.55f, caretY + size * 0.2f, p);
        }
    }

    /** Before and after: old lines struck out in red, new lines slide in green */
    private void codeDiff(Canvas c, Line l, float s) {
        List<String[]> pairs = new ArrayList<>();
        for (Item it : l.items) {
            String a0 = it.label == null ? "" : it.label, b0 = it.sub == null ? "" : it.sub;
            if ((!a0.isEmpty() || !b0.isEmpty()) && pairs.size() < 3) pairs.add(new String[]{a0, b0});
        }
        boolean fromItems = !pairs.isEmpty();
        if (!fromItems) pairs.add(new String[]{plainOf(l.kicker.isEmpty() ? "old way" : l.kicker), plainOf(mainOrSay(l))});
        float winW = W - 2 * M + 20;
        List<String> measure = new ArrayList<>();
        for (String[] pr : pairs) {
            measure.add("- " + pr[0]);
            measure.add("+ " + pr[1]);
        }
        float size = monoSize(measure, winW - 60, 30), lh = size * 1.9f;
        float winH = 58 + 30 + pairs.size() * lh * 2 + 30;
        float titleH = codeTitle(c, l.main, 0, s, false);
        boolean showSub = fromItems && !l.sub.isEmpty();
        float y0 = Math.max(110, H * 0.47f - (titleH + winH + (showSub ? 84 : 0)) / 2);
        codeTitle(c, l.main, y0, s, true);
        float x = M - 10, a = rise(s, 0.1f), y = y0 + titleH + (1 - a) * 30;
        codeWindow(c, x, y, winW, winH, plainOf(l.kicker).isEmpty() ? "changes" : plainOf(l.kicker), a, false);
        tp.setTypeface(mono);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        for (int i = 0; i < pairs.size(); i++) {
            String[] pr = pairs.get(i);
            float t0 = 0.4f + i * 0.75f * sTempo;
            float yOld = y + 58 + 30 + i * lh * 2, yNew = yOld + lh;
            float kOld = clamp((s - t0) / 0.25f), strike = ease(clamp((s - t0 - 0.3f) / 0.3f)), kNew = ease(clamp((s - t0 - 0.5f) / 0.3f));
            if (kOld > 0 && !pr[0].isEmpty()) {
                p.setColor(withAlpha(0x29F85149, a * kOld));
                c.drawRect(x + 1, yOld, x + winW - 1, yOld + lh - 6, p);
                tp.setColor(withAlpha(0xFFFFA198, a * kOld));
                String txt = "- " + pr[0];
                c.drawText(txt, x + 26, yOld + lh / 2 + size * 0.35f, tp);
                p.setColor(withAlpha(0xFFFFA198, a * kOld));
                c.drawRect(x + 26, yOld + lh / 2 - 2, x + 26 + tp.measureText(txt) * strike, yOld + lh / 2 + 1, p);
            }
            if (kNew > 0 && !pr[1].isEmpty()) {
                p.setColor(withAlpha(0x2E3FB950, a * kNew));
                c.drawRect(x + 1, yNew, x + 1 + (winW - 2) * kNew, yNew + lh - 6, p);
                tp.setColor(withAlpha(0xFF7EE787, a * kNew));
                c.drawText("+ " + pr[1], x + 26 + (1 - kNew) * 40, yNew + lh / 2 + size * 0.35f, tp);
            }
        }
        if (showSub) text(c, l.sub, M, y0 + titleH + winH + 74, 40, medium, soft, rise(s, 0.4f + pairs.size() * 0.75f * sTempo), Paint.Align.LEFT, W - 2 * M);
    }

    /* ---------- charts and diagrams (batch 2; same layouts as motionPaint.ts) ---------- */

    private int onAccent() {
        return luminance(accent) > 0.55f ? 0xFF111316 : 0xFFFFFFFF;
    }

    /** The headline at the top of a data scene; returns where the content may start */
    private float header(Canvas c, Line l, float s) {
        float y = 150;
        if (!l.kicker.isEmpty()) {
            text(c, plainOf(l.kicker), M, y, 30, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
            y += 26;
        }
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 80, 2, W - 2 * M, ws);
        float a = rise(s, 0.05f);
        drawWords(c, ws, M, y + (1 - a) * 24, size, ink, a, -1);
        return y + rowsOf(ws) * size * 1.05f + 60;
    }

    /** Horizontal bars that grow and re-sort by value, numbers counting up */
    private void barRace(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        int n = Math.min(6, l.items.size());
        if (n == 0) return;
        float[] vals = new float[n];
        float max = 1;
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            vals[i] = (float) numberOf(it.number != null && !it.number.isEmpty() ? it.number : it.label);
            max = Math.max(max, vals[i]);
        }
        float grow = ease(clamp((s - 0.3f) / 0.9f));
        Integer[] order = new Integer[n];
        float[] score = new float[n];
        for (int i = 0; i < n; i++) {
            order[i] = i;
            score[i] = vals[i] * grow * (0.6f + 0.4f * grow) + (1 - grow) * (n - i);
        }
        java.util.Arrays.sort(order, (x, y) -> Float.compare(score[y], score[x]));
        int[] rank = new int[n];
        for (int r0 = 0; r0 < n; r0++) rank[order[r0]] = r0;
        float rowH = Math.min(150, (H * 0.86f - top) / n);
        float settle = ease(clamp((s - 0.9f) / 0.5f));
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            float y = top + (i + (rank[i] - i) * settle) * rowH;
            float a = rise(s, 0.1f + i * 0.06f);
            float w = Math.max(8, (W - 2 * M - 150) * (vals[i] / max) * grow);
            boolean lead = rank[i] == 0;
            String label = plainOf(it.label != null && !it.label.isEmpty() ? it.label : it.number);
            text(c, label, M, y + 30, 32, bold, ink, a, Paint.Align.LEFT, W - 2 * M);
            p.setShader(new LinearGradient(M, 0, M + w, 0, withAlpha(lead ? accent : mix(accent, bg, 0.45f), a), withAlpha(lead ? accent2 : mix(accent, bg, 0.25f), a), Shader.TileMode.CLAMP));
            r.set(M, y + 48, M + w, y + 48 + rowH * 0.36f);
            c.drawRoundRect(r, rowH * 0.18f, rowH * 0.18f, p);
            p.setShader(null);
            String num = it.number != null && !it.number.isEmpty() ? it.number : String.valueOf((int) vals[i]);
            text(c, countUp(num, grow), M + w + 18, y + 48 + rowH * 0.27f, 34, black, lead ? accentInk() : soft, a, Paint.Align.LEFT, 160);
        }
    }

    /** A 10x10 waffle that fills to the percentage while the number counts up */
    private void waffleScene(Canvas c, Line l, float s) {
        String numText = !l.number.isEmpty() ? l.number : !l.items.isEmpty() && l.items.get(0).number != null ? l.items.get(0).number : "50";
        float pct = (float) Math.max(0, Math.min(100, numberOf(numText)));
        float k = ease(clamp((s - 0.3f) / 1.0f));
        int lit = Math.round(pct * k);
        float cell = 46, gap = 10, size = 10 * cell + 9 * gap, x0 = (W - size) / 2, y0 = H * 0.36f;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, 170, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        text(c, countUp(!l.number.isEmpty() ? l.number : ((int) pct) + "%", k), W / 2f, 300, 150, black, accentInk(), rise(s, 0.05f), Paint.Align.CENTER, W - 2 * M);
        for (int i = 0; i < 100; i++) {
            int row = i / 10, col = i % 10, ord = (9 - row) * 10 + col;
            boolean on = ord < lit;
            float a = rise(s, 0.1f + (row + col) * 0.015f);
            p.setColor(on ? withAlpha(ord == lit - 1 ? accent2 : accent, a) : withAlpha(ink, 0.08f * a));
            r.set(x0 + col * (cell + gap), y0 + row * (cell + gap), x0 + col * (cell + gap) + cell, y0 + row * (cell + gap) + cell);
            c.drawRoundRect(r, 10, 10, p);
        }
        String label = plainOf(!l.label.isEmpty() ? l.label : mainOrSay(l));
        wrap(c, label, M, y0 + size + 50, 52, bold, ink, rise(s, 0.6f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
    }

    /** Two or three overlapping circles, each labelled, the shared idea in the middle */
    private void vennScene(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(3, l.items.size()));
        float cx = W / 2f, cy = H * 0.5f, rad = n == 2 ? 190 : 170;
        int[] cols = {accent, accent2, mix(accent, accent2, 0.5f)};
        float[][] centres = n == 2 ? new float[][]{{cx - 120, cy}, {cx + 120, cy}} : new float[][]{{cx, cy - 115}, {cx - 125, cy + 85}, {cx + 125, cy + 85}};
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, 190, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        for (int i = 0; i < n; i++) {
            float k = easeBack(clamp((s - 0.15f - i * 0.2f) / 0.45f));
            if (k <= 0) continue;
            float x = centres[i][0], y = centres[i][1];
            p.setColor(withAlpha(cols[i], clamp(k) * (dark ? 0.32f : 0.28f)));
            c.drawCircle(x, y, rad * k, p);
            stroke.setStrokeWidth(3);
            stroke.setColor(withAlpha(cols[i], clamp(k)));
            c.drawCircle(x, y, rad * k, stroke);
            String lab = i < l.items.size() ? plainOf(l.items.get(i).label) : "";
            float lx = n == 2 ? x + (i == 1 ? 70 : -70) : x + (x - cx) * 0.55f;
            float ly = n == 2 ? y : y + (y - cy) * 0.6f;
            if (!lab.isEmpty()) text(c, lab, lx, ly + 12, 34, bold, ink, clamp(k), Paint.Align.CENTER, rad);
        }
        String mid = plainOf(mainOrSay(l));
        float ka = rise(s, 0.75f), off = n == 2 ? 0 : 10;
        tp.setTypeface(black);
        tp.setTextSize(40);
        tp.setLetterSpacing(0);
        float tw = Math.min(W - 2 * M, tp.measureText(mid) + 50);
        p.setColor(withAlpha(surface, ka));
        r.set(cx - tw / 2, cy - 38 + off, cx + tw / 2, cy + 38 + off);
        c.drawRoundRect(r, 38, 38, p);
        text(c, mid, cx, cy + 14 + off, 40, black, dark ? 0xFF111111 : ink, ka, Paint.Align.CENTER, tw - 30);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.84f, 40, medium, soft, rise(s, 0.9f), Paint.Align.CENTER, W - 2 * M);
    }

    /** A top-to-bottom flowchart: boxes drop in and arrows draw between them */
    private void flow(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        int n = Math.min(5, l.items.size());
        if (n == 0) return;
        float gap = 46, boxH = Math.min(110, (H * 0.9f - top - gap * (n - 1)) / n);
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            float y = top + i * (boxH + gap), t0 = 0.25f + i * 0.32f * sTempo;
            float k = easeBack(clamp((s - t0) / 0.35f));
            if (i > 0) {
                float ak = ease(clamp((s - t0 + 0.12f) / 0.2f));
                stroke.setStrokeWidth(4);
                stroke.setColor(withAlpha(accent, ak));
                c.drawLine(W / 2f, y - gap + 4, W / 2f, y - gap + 4 + (gap - 12) * ak, stroke);
                if (ak > 0.95f) {
                    path.reset();
                    path.moveTo(W / 2f - 10, y - 14);
                    path.lineTo(W / 2f + 10, y - 14);
                    path.lineTo(W / 2f, y - 2);
                    path.close();
                    p.setColor(accent);
                    c.drawPath(path, p);
                }
            }
            if (k <= 0) continue;
            boolean last = i == n - 1;
            int save = c.save();
            c.scale(0.9f + 0.1f * k, 0.9f + 0.1f * k, W / 2f, y + boxH / 2);
            if (last) {
                p.setColor(withAlpha(accent, clamp(k)));
                r.set(M, y, W - M, y + boxH);
                c.drawRoundRect(r, 24, 24, p);
            } else cardBox(c, M, y, W - 2 * M, boxH, 24, clamp(k));
            c.restoreToCount(save);
            float sz = Math.min(boxH * 0.5f, 54);
            tile(c, M + 22, y + (boxH - sz) / 2, sz, it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon, clamp(k));
            text(c, plainOf(it.label), M + 44 + sz, y + boxH / 2 + 12, 36, bold, last ? onAccent() : ink, clamp(k), Paint.Align.LEFT, W - 2 * M - sz - 80);
        }
    }

    /* ---------- phone and product UI ---------- */

    /** A phone frame; returns the screen box */
    private RectF phoneFrame(Canvas c, float cx, float top, float w, float h, float a) {
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setColor(withAlpha(0xFF0C0D10, a));
        body.setShadowLayer(50, 0, 24, withAlpha(0x73000000, a));
        r.set(cx - w / 2, top, cx + w / 2, top + h);
        c.drawRoundRect(r, 64, 64, body);
        p.setColor(withAlpha(dark ? 0xFF16181D : 0xFFF4F5F7, a));
        RectF scr = new RectF(cx - w / 2 + 14, top + 14, cx + w / 2 - 14, top + h - 14);
        c.drawRoundRect(scr, 52, 52, p);
        p.setColor(withAlpha(0xFF0C0D10, a));
        r.set(cx - 60, top + 30, cx + 60, top + 64);
        c.drawRoundRect(r, 17, 17, p);
        return scr;
    }

    private void clipRound(Canvas c, RectF box, float rad) {
        Path clip = new Path();
        clip.addRoundRect(box, rad, rad, Path.Direction.CW);
        c.clipPath(clip);
    }

    /** Chat bubbles arriving on a phone, typing dots before each */
    private void phoneChat(Canvas c, Line l, float s) {
        List<String> msgs = new ArrayList<>();
        for (Item it : l.items) if (it.label != null && !it.label.isEmpty() && msgs.size() < 5) msgs.add(plainOf(it.label));
        if (msgs.isEmpty()) msgs.add(plainOf(mainOrSay(l)));
        float a = rise(s, 0);
        float pw = 540, ph = 980, top = H * 0.5f - ph / 2 + 40;
        String head = plainOf(!l.main.isEmpty() ? l.main : l.kicker);
        if (!head.isEmpty()) text(c, head, W / 2f, top - 40, 44, black, ink, a, Paint.Align.CENTER, W - 2 * M);
        RectF sc = phoneFrame(c, W / 2f, top + (1 - a) * 60, pw, ph, a);
        int screenInk = dark ? 0xFFF2F3F5 : 0xFF111316, screenSoft = dark ? 0x8CF2F3F5 : 0x8C111316;
        int save = c.save();
        clipRound(c, sc, 52);
        p.setColor(dark ? 0x0FFFFFFF : 0x0A000000);
        c.drawRect(sc.left, sc.top, sc.right, sc.top + 120, p);
        p.setColor(accent);
        c.drawCircle(sc.left + 60, sc.top + 86, 22, p);
        tp.setTypeface(bold);
        tp.setTextSize(24);
        tp.setLetterSpacing(0);
        tp.setColor(screenInk);
        c.drawText(plainOf(l.kicker).isEmpty() ? "Chat" : plainOf(l.kicker), sc.left + 96, sc.top + 94, tp);
        float y = sc.top + 150, per = 0.55f * sTempo;
        for (int i = 0; i < msgs.size(); i++) {
            float t0 = 0.3f + i * per;
            if (s < t0) break;
            boolean mine = i % 2 == 1;
            tp.setTypeface(medium);
            tp.setTextSize(32);
            float maxW = sc.width() * 0.76f;
            List<String> rows = new ArrayList<>();
            String row = "";
            for (String w : msgs.get(i).split("\\s+")) {
                String t = row.isEmpty() ? w : row + " " + w;
                if (tp.measureText(t) > maxW - 40 && !row.isEmpty()) {
                    rows.add(row);
                    row = w;
                } else row = t;
            }
            if (!row.isEmpty()) rows.add(row);
            float widest = 0;
            for (String rr0 : rows) widest = Math.max(widest, tp.measureText(rr0));
            float bw = Math.min(maxW, widest + 40), bh = rows.size() * 40 + 30;
            boolean typing = s < t0 + 0.28f;
            float k = ease(clamp((s - t0 - 0.28f) / 0.2f));
            float w0 = typing ? 90 : bw, h0 = typing ? 52 : bh;
            float bx = mine ? sc.right - 24 - w0 : sc.left + 24;
            p.setColor(mine ? accent : dark ? 0xFF2A2D34 : 0xFFFFFFFF);
            r.set(bx, y, bx + w0, y + h0);
            c.drawRoundRect(r, 24, 24, p);
            if (typing) {
                for (int d = 0; d < 3; d++) {
                    p.setColor(mine ? withAlpha(onAccent(), 0.6f + 0.4f * (float) Math.sin(s * 10 - d)) : screenSoft);
                    c.drawCircle(bx + 26 + d * 19, y + 26, 6, p);
                }
                y += 52 + 18;
                continue;
            }
            tp.setColor(withAlpha(mine ? onAccent() : screenInk, k));
            for (int j = 0; j < rows.size(); j++) c.drawText(rows.get(j), bx + 20, y + 46 + j * 40, tp);
            y += bh + 18;
        }
        c.restoreToCount(save);
    }

    /** Notifications slide onto a lock screen, stacking up */
    private void notifications(Canvas c, Line l, float s) {
        List<Item> items = new ArrayList<>();
        for (Item it : l.items) if (items.size() < 4) items.add(it);
        if (items.isEmpty()) {
            Item it = new Item();
            it.icon = l.icon.isEmpty() ? "bell" : l.icon;
            it.label = plainOf(mainOrSay(l));
            it.sub = l.sub;
            it.number = "";
            items.add(it);
        }
        float a = rise(s, 0);
        float pw = 540, ph = 980, top = H * 0.5f - ph / 2 + 40;
        if (!l.main.isEmpty()) text(c, plainOf(l.main), W / 2f, top - 40, 44, black, ink, a, Paint.Align.CENTER, W - 2 * M);
        RectF sc = phoneFrame(c, W / 2f, top + (1 - a) * 60, pw, ph, a);
        int save = c.save();
        clipRound(c, sc, 52);
        p.setShader(new LinearGradient(0, sc.top, 0, sc.bottom, withAlpha(mix(accent, 0xFF000000, 0.55f), a), withAlpha(mix(accent2, 0xFF000000, 0.7f), a), Shader.TileMode.CLAMP));
        c.drawRect(sc, p);
        p.setShader(null);
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setLetterSpacing(0);
        tp.setColor(withAlpha(0xFFFFFFFF, a));
        tp.setTypeface(medium);
        tp.setTextSize(24);
        c.drawText(plainOf(l.kicker).isEmpty() ? "Monday, 9 June" : plainOf(l.kicker), W / 2f, sc.top + 120, tp);
        tp.setTypeface(black);
        tp.setTextSize(104);
        c.drawText("9:41", W / 2f, sc.top + 230, tp);
        tp.setTextAlign(Paint.Align.LEFT);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float k = ease(clamp((s - 0.35f - i * 0.45f * sTempo) / 0.3f));
            if (k <= 0) continue;
            float ny = sc.top + 290 + i * 140 - (1 - k) * 80;
            p.setColor(withAlpha(0xE0FFFFFF, k));
            r.set(sc.left + 20, ny, sc.right - 20, ny + 124);
            c.drawRoundRect(r, 26, 26, p);
            p.setColor(withAlpha(mix(accent, 0xFF000000, 0.1f), k));
            r.set(sc.left + 38, ny + 28, sc.left + 104, ny + 94);
            c.drawRoundRect(r, 16, 16, p);
            icon(c, it.icon == null || it.icon.isEmpty() ? "bell" : it.icon, sc.left + 52, ny + 42, 38, withAlpha(0xFFFFFFFF, k));
            tp.setTypeface(bold);
            tp.setTextSize(30);
            tp.setColor(withAlpha(0xFF111316, k));
            c.drawText(TextUtils.ellipsize(plainOf(it.label), tp, sc.width() - 170, TextUtils.TruncateAt.END).toString(), sc.left + 122, ny + 56, tp);
            tp.setTypeface(medium);
            tp.setTextSize(26);
            tp.setColor(withAlpha(0x99111316, k));
            String sub = plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : it.number);
            c.drawText(TextUtils.ellipsize(sub, tp, sc.width() - 170, TextUtils.TruncateAt.END).toString(), sc.left + 122, ny + 94, tp);
        }
        c.restoreToCount(save);
    }

    /** A search bar types the question, then results tick in */
    private void search(Canvas c, Line l, float s) {
        String q = plainOf(!l.kicker.isEmpty() ? l.kicker : mainOrSay(l));
        float cps = 18 / sTempo;
        int n = Math.min(q.length(), (int) (Math.max(0, s - 0.2f) * cps));
        float done = 0.2f + q.length() / cps, top = H * 0.3f;
        if (!l.kicker.isEmpty() && !l.main.isEmpty()) {
            List<KWord> ws = new ArrayList<>();
            float size = layWords(l.main, 76, 2, W - 2 * M, ws);
            drawWords(c, ws, M, top - rowsOf(ws) * size * 1.05f - 50, size, ink, rise(s, 0), -1);
        }
        float a = rise(s, 0.05f);
        Paint bar = new Paint(Paint.ANTI_ALIAS_FLAG);
        bar.setColor(withAlpha(dark ? 0xFF1C1F25 : 0xFFFFFFFF, a));
        bar.setShadowLayer(30, 0, 12, withAlpha(0x4D000000, a));
        r.set(M, top, W - M, top + 96);
        c.drawRoundRect(r, 48, 48, bar);
        icon(c, "search", M + 30, top + 28, 40, withAlpha(soft, a));
        String typed = q.substring(0, n);
        text(c, typed, M + 92, top + 60, 34, medium, ink, a, Paint.Align.LEFT, W - 2 * M - 120);
        if (s < done || ((int) (s * 2.4f)) % 2 == 0) {
            tp.setTypeface(medium);
            tp.setTextSize(34);
            tp.setLetterSpacing(-0.02f);
            float cx = M + 96 + tp.measureText(typed);
            tp.setLetterSpacing(0);
            p.setColor(accent);
            c.drawRect(cx, top + 28, cx + 3, top + 70, p);
        }
        int count = Math.min(4, l.items.size());
        for (int i = 0; i < count; i++) {
            Item it = l.items.get(i);
            float k = rise(s - done, 0.15f + i * 0.12f);
            if (k <= 0) continue;
            float y = top + 140 + i * 130, dy = (1 - k) * 30;
            cardBox(c, M, y + dy, W - 2 * M, 110, 26, k);
            tile(c, M + 22, y + 22 + dy, 66, it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon, k);
            text(c, plainOf(it.label), M + 110, y + 50 + dy, 32, bold, ink, k, Paint.Align.LEFT, W - 2 * M - 220);
            String sub = plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : it.number);
            if (!sub.isEmpty()) text(c, sub, M + 110, y + 88 + dy, 26, medium, soft, k, Paint.Align.LEFT, W - 2 * M - 220);
            float ck = easeBack(clamp((s - done - 0.35f - i * 0.12f) / 0.3f));
            if (ck > 0) {
                p.setColor(withAlpha(accent, clamp(ck)));
                c.drawCircle(W - M - 50, y + 55 + dy, 22 * ck, p);
                icon(c, "check", W - M - 64, y + 41 + dy, 28, withAlpha(onAccent(), clamp(ck)));
            }
        }
    }

    /* ---------- particles and shapes ---------- */

    private static float rnd(int i, int salt) {
        double x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
        return (float) (x - Math.floor(x));
    }

    /** A number or word lands with a burst of confetti */
    private void burst(Canvas c, Line l, float s) {
        String big = !l.number.isEmpty() ? l.number : keyWord(mainOrSay(l));
        float cx = W / 2f, cy = H * 0.45f;
        float k = easeBack(clamp((s - 0.15f) / 0.4f)), boom = clamp((s - 0.3f) / 1.6f);
        int[] cols = {accent, accent2, LIME, GREEN, ink};
        for (int i = 0; i < 90 && boom > 0; i++) {
            float ang = rnd(i, 1) * 6.2832f, sp = 300 + rnd(i, 2) * 520;
            float d = sp * (1 - (1 - boom) * (1 - boom) * (1 - boom));
            float x = cx + (float) Math.cos(ang) * d, y = cy + (float) Math.sin(ang) * d + 260 * boom * boom;
            float sz = 6 + rnd(i, 3) * 12;
            int save = c.save();
            c.translate(x, y);
            c.rotate((float) Math.toDegrees(rnd(i, 4) * 6 + s * (rnd(i, 5) * 8 - 4)));
            p.setColor(withAlpha(cols[i % cols.length], clamp(1.25f - boom)));
            if (i % 3 == 0) c.drawCircle(0, 0, sz / 2, p);
            else c.drawRect(-sz / 2, -sz / 4, sz / 2, sz / 4, p);
            c.restoreToCount(save);
        }
        glow(c, cx, cy, 300, withAlpha(accent, 0.35f * clamp(k)));
        if (k > 0) {
            int save = c.save();
            c.translate(cx, cy);
            c.scale(k, k);
            float size = fit(big, black, 210, W - 2 * M);
            text(c, countUp(big, ease(clamp((s - 0.15f) / 1.0f))), 0, size * 0.36f, size, black, accentInk(), 1, Paint.Align.CENTER, W - 2 * M);
            c.restoreToCount(save);
        }
        String label = plainOf(!l.number.isEmpty() ? (!l.label.isEmpty() ? l.label : mainOrSay(l)) : l.sub);
        if (!label.isEmpty()) wrap(c, label, M, cy + 170, 52, bold, ink, rise(s, 0.5f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - 200, 32, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** Drifting particles gather into a ring around the idea */
    private void swarm(Canvas c, Line l, float s) {
        float cx = W / 2f, cy = H * 0.46f, g = ease(clamp((s - 0.1f) / 1.3f));
        for (int i = 0; i < 140; i++) {
            float sx = rnd(i, 7) * W, sy = rnd(i, 8) * H;
            float ang = i / 140f * 6.2832f + s * 0.35f;
            float rr0 = 250 + (float) Math.sin(i * 3.1f + s * 2) * 14;
            float tx = cx + (float) Math.cos(ang) * rr0, ty = cy + (float) Math.sin(ang) * rr0;
            float x = sx + (tx - sx) * g + (float) Math.sin(s * 1.3f + i) * 6 * (1 - g);
            float y = sy + (ty - sy) * g + (float) Math.cos(s * 1.1f + i) * 6 * (1 - g);
            p.setColor(withAlpha(i % 5 == 0 ? accent2 : accent, 0.35f + 0.5f * rnd(i, 9)));
            c.drawCircle(x, y, 2 + rnd(i, 10) * 4, p);
        }
        glow(c, cx, cy, 240, withAlpha(accent, 0.25f * g));
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 84, 3, 400, ws);
        centreRows(ws, 400);
        float a = rise(s, 0.5f), height = rowsOf(ws) * size * 1.05f;
        drawWords(c, ws, cx - 200, cy - height / 2 + (1 - a) * 20, size, ink, a, -1);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), cx, cy - 300, 30, medium, soft, rise(s, 0.2f), Paint.Align.CENTER, W - 2 * M);
        if (!l.sub.isEmpty()) text(c, l.sub, cx, cy + 340, 40, medium, soft, rise(s, 0.8f), Paint.Align.CENTER, W - 2 * M);
    }

    /** Shifts each row of laid-out words so the row is centred in width */
    private void centreRows(List<KWord> ws, float width) {
        int rows = rowsOf(ws);
        for (int row = 0; row < rows; row++) {
            float end = 0;
            for (KWord w : ws) if (w.row == row) end = Math.max(end, w.x + w.w);
            float shift = (width - end) / 2;
            for (KWord w : ws) if (w.row == row) w.x += shift;
        }
    }

    /** Bold geometric shapes tumble in behind a statement */
    private void shapes(Canvas c, Line l, float s) {
        int[] cols = {accent, accent2, mix(accent, accent2, 0.5f), ink};
        String[] kinds = {"circle", "square", "tri", "half", "ring", "bar"};
        float[][] pos = {{0.24f, 0.24f, 150}, {0.78f, 0.2f, 130}, {0.2f, 0.76f, 150}, {0.8f, 0.74f, 170}, {0.55f, 0.12f, 70}, {0.5f, 0.88f, 120}};
        for (int i = 0; i < kinds.length; i++) {
            float k = easeBack(clamp((s - i * 0.09f) / 0.5f));
            if (k <= 0) continue;
            float x = pos[i][0] * W, y = pos[i][1] * H + (1 - clamp(k)) * 120, sz = pos[i][2];
            int save = c.save();
            c.translate(x, y);
            c.rotate((float) Math.toDegrees((1 - clamp(k)) * 1.2f + Math.sin(s * 0.8f + i) * 0.08f));
            c.scale(k, k);
            int col = withAlpha(cols[i % cols.length], 0.9f);
            p.setColor(col);
            switch (kinds[i]) {
                case "circle": c.drawCircle(0, 0, sz / 2, p); break;
                case "square": c.drawRect(-sz / 2, -sz / 2, sz / 2, sz / 2, p); break;
                case "tri":
                    path.reset();
                    path.moveTo(0, -sz / 2);
                    path.lineTo(sz / 2, sz / 2);
                    path.lineTo(-sz / 2, sz / 2);
                    path.close();
                    c.drawPath(path, p);
                    break;
                case "half": c.drawArc(new RectF(-sz / 2, -sz / 2, sz / 2, sz / 2), 180, 180, true, p); break;
                case "ring":
                    stroke.setStrokeWidth(14);
                    stroke.setColor(col);
                    c.drawCircle(0, 0, sz / 2, stroke);
                    break;
                default:
                    r.set(-sz, -14, sz, 14);
                    c.drawRoundRect(r, 14, 14, p);
            }
            c.restoreToCount(save);
        }
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 100, 4, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float height = rowsOf(ws) * size * 1.05f, a = rise(s, 0.45f), cy = H * 0.48f - height / 2;
        p.setColor(withAlpha(bg, 0.9f * a));
        r.set(M - 10, cy - 30, W - M + 10, cy + height + 30);
        c.drawRoundRect(r, 30, 30, p);
        drawWords(c, ws, M, cy + (1 - a) * 24, size, ink, a, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, cy + height + 90, 40, medium, soft, rise(s, 0.7f), Paint.Align.CENTER, W - 2 * M);
    }

    /* ---------- characters (batch 3): an original round mascot in the video's colours ---------- */

    /** The mascot, feet at (x, y). mood: 0 happy, 1 think, 2 wow. point: -1 left, 1 right, 0 none */
    private void mascot(Canvas c, float x, float y, float size, int body, int mood, float t, boolean talk, int point, float a) {
        if (a <= 0) return;
        float bob = (float) Math.sin(t * 3) * size * 0.015f;
        float w = size * 0.8f, h = size * 0.86f, top = y - h - size * 0.1f + bob;
        p.setColor(withAlpha(0x40000000, a));
        r.set(x - w * 0.42f, y + 4 - size * 0.05f, x + w * 0.42f, y + 4 + size * 0.05f);
        c.drawOval(r, p);
        p.setColor(withAlpha(mix(body, 0xFF000000, 0.25f), a));
        r.set(x - w * 0.24f, y - size * 0.16f, x - w * 0.1f, y + size * 0.01f);
        c.drawRoundRect(r, size * 0.05f, size * 0.05f, p);
        r.set(x + w * 0.1f, y - size * 0.16f, x + w * 0.24f, y + size * 0.01f);
        c.drawRoundRect(r, size * 0.05f, size * 0.05f, p);
        float shoulderY = top + h * 0.55f;
        drawArm(c, x, w, size, shoulderY, top, h, body, mood, t, point, -1, a);
        p.setShader(new LinearGradient(x - w / 2, top, x + w / 2, top + h, withAlpha(mix(body, 0xFFFFFFFF, 0.22f), a), withAlpha(mix(body, 0xFF000000, 0.12f), a), Shader.TileMode.CLAMP));
        Path b = new Path();
        float rt = w * 0.5f, rb = w * 0.32f;
        b.addRoundRect(new RectF(x - w / 2, top, x + w / 2, top + h), new float[]{rt, rt, rt, rt, rb, rb, rb, rb}, Path.Direction.CW);
        c.drawPath(b, p);
        p.setShader(null);
        drawArm(c, x, w, size, shoulderY, top, h, body, mood, t, point, 1, a);
        float eyeY = top + h * 0.38f, eyeDx = w * 0.17f, eyeR = size * (mood == 2 ? 0.085f : 0.07f);
        float blink = (t % 3.2f) > 3.05f ? 0.15f : 1f;
        for (int side = -1; side <= 1; side += 2) {
            p.setColor(withAlpha(0xFFFFFFFF, a));
            r.set(x + side * eyeDx - eyeR, eyeY - eyeR * blink, x + side * eyeDx + eyeR, eyeY + eyeR * blink);
            c.drawOval(r, p);
            if (blink > 0.5f) {
                float lx = mood == 1 ? -0.35f : point != 0 ? point * 0.35f : 0, ly = mood == 1 ? -0.45f : point != 0 ? 0 : 0.1f;
                p.setColor(withAlpha(0xFF15161A, a));
                c.drawCircle(x + side * eyeDx + lx * eyeR, eyeY + ly * eyeR, eyeR * 0.5f, p);
            }
            p.setColor(withAlpha(0x59FF7878, a));
            r.set(x + side * w * 0.3f - size * 0.05f, eyeY + size * 0.12f - size * 0.03f, x + side * w * 0.3f + size * 0.05f, eyeY + size * 0.12f + size * 0.03f);
            c.drawOval(r, p);
        }
        float my = top + h * 0.62f;
        int mouth = withAlpha(0xFF3A1D1D, a);
        p.setColor(mouth);
        stroke.setColor(mouth);
        stroke.setStrokeWidth(size * 0.022f);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        if (talk) {
            float o = 0.3f + 0.7f * Math.abs((float) Math.sin(t * 11)) * (0.6f + 0.4f * (float) Math.sin(t * 3.7f));
            r.set(x - size * 0.08f, my - size * 0.06f * o - 2, x + size * 0.08f, my + size * 0.06f * o + 2);
            c.drawOval(r, p);
        } else if (mood == 2) {
            r.set(x - size * 0.05f, my + size * 0.02f - size * 0.065f, x + size * 0.05f, my + size * 0.02f + size * 0.065f);
            c.drawOval(r, p);
        } else if (mood == 1) {
            c.drawLine(x - size * 0.06f, my, x + size * 0.05f, my - size * 0.01f, stroke);
        } else {
            r.set(x - size * 0.09f, my - size * 0.13f, x + size * 0.09f, my + size * 0.05f);
            c.drawArc(r, 27, 126, false, stroke);
        }
        stroke.setStrokeCap(Paint.Cap.BUTT);
        if (mood == 1) {
            for (int i = 0; i < 3; i++) {
                float k = (t * 1.2f + i * 0.33f) % 1f;
                text(c, "?", x + w * 0.55f + i * size * 0.12f, top - size * 0.05f - k * size * 0.3f, size * (0.14f + i * 0.03f), black, accent2, a * (1 - k), Paint.Align.CENTER, 100);
            }
        }
        if (mood == 2) {
            stroke.setStrokeWidth(6);
            for (int i = 0; i < 4; i++) {
                double ang = -Math.PI / 2 + (i - 1.5) * 0.45;
                stroke.setColor(withAlpha(accent2, a * (0.6f + 0.4f * (float) Math.sin(t * 8 + i))));
                float cy = top + h * 0.3f;
                c.drawLine(x + (float) Math.cos(ang) * size * 0.6f, cy + (float) Math.sin(ang) * size * 0.6f, x + (float) Math.cos(ang) * size * 0.72f, cy + (float) Math.sin(ang) * size * 0.72f, stroke);
            }
        }
    }

    private void drawArm(Canvas c, float x, float w, float size, float shoulderY, float top, float h, int body, int mood, float t, int point, int side, float a) {
        float sx = x + side * w * 0.47f, ex, ey;
        if (point == side) {
            ex = sx + side * size * 0.32f;
            ey = shoulderY - size * 0.2f + (float) Math.sin(t * 4) * size * 0.02f;
        } else if (mood == 1 && side == 1) {
            ex = x + w * 0.12f;
            ey = top + h * 0.62f;
        } else if (mood == 2) {
            ex = sx + side * size * 0.2f;
            ey = shoulderY - size * 0.32f;
        } else {
            float wave = mood == 0 && side == -1 && point == 0 ? (float) Math.sin(t * 6) * 0.25f : 0;
            ex = sx + side * size * 0.16f;
            ey = shoulderY + size * (0.2f - wave);
        }
        Paint arm = new Paint(Paint.ANTI_ALIAS_FLAG);
        arm.setStyle(Paint.Style.STROKE);
        arm.setStrokeWidth(size * 0.06f);
        arm.setStrokeCap(Paint.Cap.ROUND);
        arm.setColor(withAlpha(mix(body, 0xFF000000, 0.18f), a));
        Path pa = new Path();
        pa.moveTo(sx, shoulderY);
        pa.quadTo((sx + ex) / 2 + side * size * 0.04f, (shoulderY + ey) / 2 + size * 0.04f, ex, ey);
        c.drawPath(pa, arm);
        p.setColor(withAlpha(mix(body, 0xFFFFFFFF, 0.2f), a));
        c.drawCircle(ex, ey, size * 0.055f, p);
    }

    private int moodOf(Line l) {
        return (l.say + l.main).contains("?") ? 1 : l.number.matches(".*\\d.*") ? 2 : 0;
    }

    /** A speech bubble with the line in it, a short tail leaning towards (tx, ty); returns its height */
    private float bubble(Canvas c, float x, float y, float w, String str, float size, float tx, float ty, float a, int fill, int color) {
        if (a <= 0) return 0;
        List<KWord> ws = new ArrayList<>();
        float sz = layWords(plainOf(str), size, 4, w - 60, ws);
        centreRows(ws, w - 60);
        float h = rowsOf(ws) * sz * 1.05f + 54;
        int save = c.save();
        float sc = 0.7f + 0.3f * a;
        c.scale(sc, sc, tx, ty);
        Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
        bp.setColor(withAlpha(fill, a));
        bp.setShadowLayer(24, 0, 10, withAlpha(0x4D000000, a));
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, 36, 36, bp);
        bp.clearShadowLayer();
        float bx = Math.max(x + 60, Math.min(x + w - 60, tx));
        boolean down = ty > y + h;
        float by = down ? y + h - 2 : y + 2;
        float tipX = bx + Math.max(-50, Math.min(50, tx - bx)), tipY = by + (down ? 56 : -56);
        Path tail = new Path();
        tail.moveTo(bx - 24, by);
        tail.lineTo(tipX, tipY);
        tail.lineTo(bx + 24, by);
        tail.close();
        c.drawPath(tail, bp);
        c.restoreToCount(save);
        drawWords(c, ws, x + 30, y + 27, sz, color, a, -1);
        return h;
    }

    /** The mascot says the line in a speech bubble */
    private void character(Canvas c, Line l, float s) {
        int mood = moodOf(l);
        float k = easeBack(clamp(s / 0.45f));
        float cx = W * 0.34f, feet = H * 0.86f;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, 140, 30, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        String said = !l.number.isEmpty() ? l.number + (l.label.isEmpty() ? "" : " " + l.label) : mainOrSay(l);
        bubble(c, M, 190, W - 2 * M, said, !l.number.isEmpty() ? 84 : 66, cx + 120, feet - 470, rise(s, 0.25f), surface, dark ? 0xFF111316 : ink);
        mascot(c, cx, feet + (1 - clamp(k)) * 200, 400, accent, mood, s, s < 2.2f, 0, clamp(k));
        if (!l.sub.isEmpty()) text(c, l.sub, W * 0.72f, feet - 40, 36, medium, soft, rise(s, 0.7f), Paint.Align.CENTER, W * 0.5f);
    }

    /** The mascot points at a board while its points tick in */
    private void characterBoard(Canvas c, Line l, float s) {
        int n = Math.min(4, l.items.size());
        float top = header(c, l, s);
        float bw = W - 2 * M, rowH = 96, bh = n * rowH + 50, a = rise(s, 0.1f);
        cardBox(c, M, top + (1 - a) * 30, bw, bh, 30, a);
        for (int i = 0; i < n; i++) {
            float k = rise(s, 0.4f + i * 0.35f), y = top + 25 + i * rowH + (1 - a) * 30;
            float ck = easeBack(clamp((s - 0.55f - i * 0.35f) / 0.3f));
            p.setColor(withAlpha(accent, clamp(ck)));
            c.drawCircle(M + 56, y + rowH / 2, 24 * ck, p);
            if (ck > 0.5f) icon(c, "check", M + 41, y + rowH / 2 - 15, 30, onAccent());
            text(c, plainOf(l.items.get(i).label), M + 104, y + rowH / 2 + 12, 36, bold, ink, k, Paint.Align.LEFT, bw - 140);
        }
        float feet = Math.min(H * 0.97f, top + bh + 430);
        float ka = easeBack(clamp((s - 0.2f) / 0.45f));
        mascot(c, W * 0.62f, feet + (1 - clamp(ka)) * 160, 330, accent, 0, s, s < 2.4f, -1, clamp(ka));
    }

    /** Two mascots: one asks, the other answers */
    private void characterDuo(Canvas c, Line l, float s) {
        String q = plainOf(!l.kicker.isEmpty() ? l.kicker : !l.items.isEmpty() ? l.items.get(0).label : "So what's the trick?");
        float feet = H * 0.86f;
        float k1 = easeBack(clamp(s / 0.4f)), k2 = easeBack(clamp((s - 0.2f) / 0.4f));
        boolean asking = s < 1.3f;
        bubble(c, M, 150, W * 0.62f, q, 50, W * 0.27f, feet - 360, rise(s, 0.2f), dark ? 0xFF2A2D34 : 0xFFFFFFFF, dark ? 0xFFF2F3F5 : ink);
        bubble(c, W * 0.3f, 500, W * 0.7f - M, mainOrSay(l), 58, W * 0.74f, feet - 330, rise(s, 1.3f), accent, onAccent());
        mascot(c, W * 0.27f, feet + (1 - clamp(k1)) * 200, 300, accent2, asking ? 1 : 0, s, asking, 0, clamp(k1));
        mascot(c, W * 0.74f, feet + (1 - clamp(k2)) * 200, 320, accent, s > 1.3f ? 0 : 2, s + 0.7f, !asking && s < 3.2f, 0, clamp(k2));
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.95f, 32, medium, soft, rise(s, 1.8f), Paint.Align.CENTER, W - 2 * M);
    }

    /* ---------- photos: the line's AI picture in new frames ---------- */

    /** Draws a bitmap to cover a box, zoomed by z, focused at (fx, fy) */
    private void cover(Canvas c, Bitmap img, float x, float y, float w, float h, float z, float fx, float fy) {
        float ir = img.getWidth() / (float) img.getHeight(), br = w / h;
        float sw = img.getWidth(), sh = img.getHeight();
        if (ir > br) sw = img.getHeight() * br;
        else sh = img.getWidth() / br;
        sw /= z;
        sh /= z;
        float sx = (img.getWidth() - sw) * Math.max(0, Math.min(1, fx)), sy = (img.getHeight() - sh) * Math.max(0, Math.min(1, fy));
        android.graphics.Rect src = new android.graphics.Rect((int) sx, (int) sy, (int) (sx + sw), (int) (sy + sh));
        r.set(x, y, x + w, y + h);
        c.drawBitmap(img, src, r, imgPaint);
    }

    /** The key word, huge, cut out of the photo; the rest of the line and a small print below */
    private void photoMask(Canvas c, Line l, float s) {
        Bitmap img = l.image;
        String word = plainOf(keyWord(mainOrSay(l))).toUpperCase(Locale.US);
        float size = Math.min(300, fit(word, black, 300, W - 2 * M + 20));
        float cy = H * 0.42f, a = rise(s, 0);
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        float tw = tp.measureText(word), x0 = (W - tw) / 2, top = cy - size * 0.75f;
        float z = Math.max(tw / img.getWidth(), size * 1.1f / img.getHeight()) * (1.15f + 0.08f * clamp(s / 4));
        float pan = (img.getWidth() * z - tw) * (0.3f + 0.4f * clamp(s / 4));
        android.graphics.BitmapShader sh = new android.graphics.BitmapShader(img, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        android.graphics.Matrix m = new android.graphics.Matrix();
        m.setScale(z, z);
        m.postTranslate(x0 - pan, top - (img.getHeight() * z - size * 1.1f) / 2);
        sh.setLocalMatrix(m);
        int save = c.save();
        float sc = 0.85f + 0.15f * a;
        c.scale(sc, sc, W / 2f, cy);
        tp.setShader(sh);
        tp.setAlpha((int) (255 * a));
        c.drawText(word, x0, cy + size * 0.32f, tp);
        tp.setShader(null);
        tp.setStyle(Paint.Style.STROKE);
        tp.setStrokeWidth(3);
        tp.setColor(withAlpha(accent, a));
        c.drawText(word, x0, cy + size * 0.32f, tp);
        tp.setStyle(Paint.Style.FILL);
        c.restoreToCount(save);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, top - 30, 32, medium, soft, rise(s, 0.1f), Paint.Align.CENTER, W - 2 * M);
        String rest = plainOf(mainOrSay(l).replaceAll("\\*[^*]+\\*", "")).trim();
        if (!rest.isEmpty()) wrap(c, rest, M, cy + size * 0.55f, 64, bold, ink, rise(s, 0.45f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        float pk = rise(s, 0.8f), pw = 300, ph = 220;
        if (pk > 0) {
            int sv = c.save();
            c.translate(W / 2f, H * 0.8f);
            c.rotate(-2.3f);
            Paint frame = new Paint(Paint.ANTI_ALIAS_FLAG);
            frame.setColor(withAlpha(0xFFFFFFFF, pk));
            frame.setShadowLayer(24, 0, 8, withAlpha(0x59000000, pk));
            c.drawRect(-pw / 2 - 12, -ph / 2 - 12, pw / 2 + 12, ph / 2 + 38, frame);
            imgPaint.setAlpha((int) (255 * pk));
            cover(c, img, -pw / 2, -ph / 2, pw, ph, 1.05f, 0.5f, 0.5f);
            imgPaint.setAlpha(255);
            c.restoreToCount(sv);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.93f, 34, medium, soft, rise(s, 1), Paint.Align.CENTER, W - 2 * M);
    }

    /** A diagonal wipe opens the photo across the top; the line sits below an accent bar */
    private void photoSplit(Canvas c, Line l, float s) {
        float k = ease(clamp(s / 0.7f)), ph = H * 0.56f;
        int save = c.save();
        Path clip = new Path();
        clip.moveTo(0, 0);
        clip.lineTo(W * k * 1.4f, 0);
        clip.lineTo(W * k * 1.4f - 200, ph);
        clip.lineTo(0, ph);
        clip.close();
        c.clipPath(clip);
        cover(c, l.image, 0, 0, W, ph, 1.04f + 0.06f * clamp(s / 4), 0.5f, 0.5f);
        p.setShader(new LinearGradient(0, ph * 0.6f, 0, ph, 0x00000000, withAlpha(bg, 0.85f), Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, ph, p);
        p.setShader(null);
        c.restoreToCount(save);
        p.setColor(accent);
        c.drawRect(0, ph - 6, W * ease(clamp((s - 0.45f) / 0.5f)), ph + 6, p);
        float y = ph + 70;
        if (!l.kicker.isEmpty()) {
            text(c, plainOf(l.kicker), M, y, 30, medium, accentInk(), rise(s, 0.5f), Paint.Align.LEFT, W - 2 * M);
            y += 30;
        }
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 92, 3, W - 2 * M, ws);
        float a = rise(s, 0.6f);
        drawWords(c, ws, M, y + (1 - a) * 28, size, ink, a, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, M, y + rowsOf(ws) * size * 1.05f + 70, 38, medium, soft, rise(s, 0.9f), Paint.Align.LEFT, W - 2 * M);
    }

    /** A film strip of three frames from the photo slides across; the middle one lands in focus */
    private void photoStrip(Canvas c, Line l, float s) {
        float fw = 380, fh = 500, gap = 40, y = H * 0.18f;
        float offset = (1 - ease(clamp(s / 1.1f))) * 700 - s * 12;
        p.setColor(0xFF111214);
        c.drawRect(-60, y - 60, W + 60, y + fh + 60, p);
        p.setColor(0xBFFFFFFF);
        for (int i = -2; i < 14; i++) {
            float hx = ((i * 60 + offset * 0.6f) % (W + 120)) - 60;
            r.set(hx, y - 44, hx + 30, y - 22);
            c.drawRoundRect(r, 5, 5, p);
            r.set(hx, y + fh + 22, hx + 30, y + fh + 44);
            c.drawRoundRect(r, 5, 5, p);
        }
        for (int i = -1; i <= 1; i++) {
            float x = W / 2f - fw / 2 + i * (fw + gap) + offset;
            int save = c.save();
            c.clipRect(x, y, x + fw, y + fh);
            cover(c, l.image, x, y, fw, fh, 1.25f, 0.5f + i * 0.4f, 0.5f);
            if (i != 0) {
                p.setColor(0x73000000);
                c.drawRect(x, y, x + fw, y + fh, p);
            }
            c.restoreToCount(save);
        }
        float ty = y + fh + 150;
        if (!l.kicker.isEmpty()) {
            text(c, plainOf(l.kicker), M, ty, 30, medium, soft, rise(s, 0.6f), Paint.Align.LEFT, W - 2 * M);
            ty += 30;
        }
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 84, 3, W - 2 * M, ws);
        float a = rise(s, 0.7f);
        drawWords(c, ws, M, ty + (1 - a) * 28, size, ink, a, -1);
    }

    /* ---------- music-synced: motion on a steady beat ---------- */

    private static final float BEAT = 0.5f;

    /** 1 on each beat, fading quickly after */
    private static float hit(float s) {
        return (float) Math.exp(-((s / (BEAT * sTempo)) % 1f) * 6);
    }

    /** One word per beat, each a full-screen cut with colours flipping; the whole line after */
    private void beatWords(Canvas c, Line l, float s) {
        String[] all = plainOf(mainOrSay(l)).trim().split("\\s+");
        int n = Math.min(6, all.length);
        float beat = BEAT * sTempo;
        int i = (int) (s / beat);
        if (i < n) {
            boolean flip = i % 2 == 1;
            p.setColor(flip ? accent : bg);
            c.drawRect(-100, -100, W + 100, H + 100, p);
            float h0 = hit(s);
            String w = all[i].toUpperCase(Locale.US);
            float size = fit(w, black, 260, W - 2 * M);
            int save = c.save();
            c.translate(W / 2f, H * 0.48f);
            c.scale(1 + 0.12f * h0, 1 + 0.12f * h0);
            text(c, w, 0, size * 0.36f, size, black, flip ? onAccent() : ink, 1, Paint.Align.CENTER, W - 2 * M);
            c.restoreToCount(save);
            text(c, (i + 1) + " / " + n, W / 2f, H * 0.9f, 28, mono, flip ? onAccent() : soft, 1, Paint.Align.CENTER, W);
        } else {
            List<KWord> ws = new ArrayList<>();
            float size = layWords(withKey(mainOrSay(l)), 96, 4, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            float height = rowsOf(ws) * size * 1.05f, a = rise(s - n * beat, 0);
            drawWords(c, ws, M, H * 0.46f - height / 2, size, ink, a, -1);
            if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.46f + height / 2 + 80, 40, medium, soft, rise(s - n * beat, 0.3f), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** Bars bouncing on the beat under a headline that pulses with it */
    private void equalizer(Canvas c, Line l, float s) {
        int n = 22;
        float bw = (W - 2 * M) / n, base = H * 0.8f, h0 = hit(s);
        for (int i = 0; i < n; i++) {
            float centre = 1 - Math.abs(i - n / 2f) / (n / 2f);
            float noise = 0.5f + 0.5f * (float) (Math.sin(s * 7.3f + i * 1.9f) * Math.sin(s * 3.1f + i * 0.7f));
            float h = (60 + 340 * centre * (0.35f + 0.65f * h0) * noise) * rise(s, i * 0.01f);
            float x = M + i * bw + 4, bwi = bw - 8;
            p.setShader(new LinearGradient(0, base - h, 0, base, accent2, accent, Shader.TileMode.CLAMP));
            r.set(x, base - h, x + bwi, base);
            c.drawRoundRect(r, bwi / 2, bwi / 2, p);
            p.setShader(null);
            p.setColor(withAlpha(accent, 0.18f));
            r.set(x, base + 14, x + bwi, base + 14 + h * 0.35f);
            c.drawRoundRect(r, bwi / 2, bwi / 2, p);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, H * 0.22f, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        List<KWord> ws = new ArrayList<>();
        float size = layWords(withKey(mainOrSay(l)), 100, 3, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float height = rowsOf(ws) * size * 1.05f, sc = 1 + 0.035f * h0;
        int save = c.save();
        c.scale(sc, sc, W / 2f, H * 0.36f);
        drawWords(c, ws, M, H * 0.36f - height / 2, size, ink, rise(s, 0.1f), -1);
        c.restoreToCount(save);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.36f + height / 2 + 70, 40, medium, soft, rise(s, 0.4f), Paint.Align.CENTER, W - 2 * M);
    }

    /** Rings ripple out on every beat around a pulsing number or word */
    private void pulseRings(Canvas c, Line l, float s) {
        float cx = W / 2f, cy = H * 0.44f, beat = BEAT * sTempo;
        for (int j = 0; j < 5; j++) {
            float age = ((s / beat) % 1f) + j;
            stroke.setColor(withAlpha(j % 2 == 1 ? accent2 : accent, Math.max(0, 0.55f - age * 0.11f) * rise(s, 0)));
            stroke.setStrokeWidth(Math.max(1, 6 - age));
            c.drawCircle(cx, cy, 120 + age * 120, stroke);
        }
        float h0 = hit(s);
        glow(c, cx, cy, 260, withAlpha(accent, 0.3f + 0.2f * h0));
        String big = !l.number.isEmpty() ? l.number : keyWord(mainOrSay(l));
        float size = fit(big, black, 170, 560);
        int save = c.save();
        c.translate(cx, cy);
        c.scale(1 + 0.08f * h0, 1 + 0.08f * h0);
        text(c, countUp(big, ease(clamp(s / 1.0f))), 0, size * 0.36f, size, black, accentInk(), rise(s, 0), Paint.Align.CENTER, 600);
        c.restoreToCount(save);
        String label = plainOf(!l.number.isEmpty() ? (!l.label.isEmpty() ? l.label : mainOrSay(l)) : (!l.sub.isEmpty() ? l.sub : mainOrSay(l).replaceAll("\\*[^*]+\\*", ""))).trim();
        if (!label.isEmpty()) wrap(c, label, M, H * 0.72f, 52, bold, ink, rise(s, 0.5f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, H * 0.14f, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /* ---------- ported from video-shotcraft (Apache-2.0, github.com/Vincentwei1021/video-shotcraft), reworked for 9:16 ---------- */

    private Bitmap tearBuf, maskBmp;

    /** Effects drawn over the finished frame at a scene change */
    private void transitionOver(Canvas c, Bitmap frame, float local, float exit, float t) {
        if (vTransition == 5) {
            // tear-streak-transitions/GlitchDisplace: uneven strips jitter sideways, then settle
            float g = local < 0.3f ? 1 - local / 0.3f : exit < 0.18f ? 1 - exit / 0.18f : 0;
            if (g <= 0.02f) return;
            if (tearBuf == null || tearBuf.getWidth() != frame.getWidth()) tearBuf = Bitmap.createBitmap(frame.getWidth(), frame.getHeight(), Bitmap.Config.ARGB_8888);
            new Canvas(tearBuf).drawBitmap(frame, 0, 0, null);
            int step = (int) (t * 15);
            float y = 0;
            int i = 0;
            p.setColor(withAlpha(accent, 0.5f * g));
            while (y < H) {
                float h = H * (0.025f + 0.07f * rnd(i, 41 + step));
                float energy = rnd(i, 43) < 0.2f ? 0 : rnd(i, 44) < 0.4f ? 1 : 0.35f;
                float d = rnd(i, 45 + step) * 2 - 1;
                float off = d * d * d * 105 * g * energy;
                if (off != 0) {
                    android.graphics.Rect src = new android.graphics.Rect(0, (int) (y * SCALE), frame.getWidth(), (int) Math.min(frame.getHeight(), (y + h) * SCALE));
                    r.set(off, y, off + W, y + h);
                    c.drawBitmap(tearBuf, src, r, null);
                    c.drawRect(0, y, W, y + 1.5f, p);
                }
                y += h;
                i++;
            }
        } else if (vTransition == 9 && local < 0.5f) {
            float g = (W / 2f + 20) * (float) Math.pow(clamp(local / 0.45f), 2);
            p.setColor(withAlpha(accent, 0.9f * (1 - clamp(local / 0.5f))));
            c.drawRect(W / 2f - g - 3, 0, W / 2f - g + 1, H, p);
            c.drawRect(W / 2f + g - 1, 0, W / 2f + g + 3, H, p);
        } else if (vTransition == 11 && local < 0.75f) {
            Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
            rim.setStyle(Paint.Style.STROKE);
            rim.setStrokeWidth(26);
            rim.setColor(withAlpha(mix(accent, 0xFF000000, 0.5f), 0.5f * (1 - clamp(local / 0.75f))));
            c.drawPath(inkBlot(local, 14), rim);
        } else if (vTransition == 12 && local < 0.55f) {
            float x = -W * 0.6f + ease(clamp(local / 0.5f)) * W * 2.2f;
            Path band = new Path();
            band.moveTo(x, 0);
            band.lineTo(x + 260, 0);
            band.lineTo(x + 260 - W * 0.6f, H);
            band.lineTo(x - W * 0.6f, H);
            band.close();
            p.setShader(new LinearGradient(x - W * 0.3f, 0, x + 260 - W * 0.3f, 0, new int[]{accent, accent2, accent2 & 0x00FFFFFF}, new float[]{0, 0.5f, 1}, Shader.TileMode.CLAMP));
            c.drawPath(band, p);
            p.setShader(null);
        } else if (vTransition == 13 && local < 0.6f) {
            float k = clamp(local / 0.6f);
            p.setColor(withAlpha(0xFFFFFFFF, (float) Math.pow(1 - k, 4) * 0.95f));
            c.drawRect(-50, -50, W + 50, H + 50, p);
        } else if (vTransition == 14 && local < 0.6f) {
            float y = H * (1 - easeOut3(clamp(local / 0.55f)));
            p.setShader(new LinearGradient(0, y - 56, 0, y, 0x00000000, 0x59000000, Shader.TileMode.CLAMP));
            c.drawRect(0, y - 56, W, y, p);
            p.setShader(null);
            p.setColor(withAlpha(ink, 0.3f));
            c.drawRect(0, y, W, y + 2, p);
        } else if (vTransition == 8 && local < 0.5f) {
            float y = ease(clamp(local / 0.45f)) * (H + 20), a = 1 - clamp((local - 0.4f) / 0.1f);
            p.setColor(withAlpha(accent, a));
            c.drawRect(0, y - 3, W, y + 3, p);
            p.setColor(withAlpha(accent2, a));
            c.drawCircle(W * 0.5f + (float) Math.sin(local * 9) * 160, y, 12, p);
        }
    }

    /** outline-word-fill: an outlined word shrinks into a turning dashed sight, then snaps solid with a flash */
    private void outlineFill(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l))).toUpperCase(Locale.US);
        float cx = W / 2f, cy = H * 0.45f, R = 270;
        float ws = 1 + 2.2f * (1 - ease(clamp((s - 0.06f) / 0.37f)));
        float size = Math.min(170, fit(word, black, 170, W - 2 * M - 40));
        float POP = 1.75f * sTempo;
        boolean lit = s >= POP;
        float flash = lit ? 1 - ease(clamp((s - POP) / 0.27f)) : 0;
        float warm = ease(clamp((s - POP + 0.32f) / 0.3f));
        float shrink = ease(clamp((s - 0.27f) / 1.45f)), cin = ease(clamp((s - 0.27f) / 0.33f)), ext = ease(clamp((s - 0.93f) / 0.6f));
        int lineCol = lit ? accent : withAlpha(ink, 0.35f + 0.4f * warm);
        int sv = c.save();
        c.translate(cx, cy);
        float sc = 1 + 1.8f * (1 - shrink);
        c.scale(sc, sc);
        Paint ln = new Paint(Paint.ANTI_ALIAS_FLAG);
        ln.setStyle(Paint.Style.STROKE);
        ln.setColor(withAlpha(lineCol, cin));
        ln.setStrokeWidth(2);
        int sv2 = c.save();
        c.rotate(Math.min(s, POP) * 6.6f);
        ln.setPathEffect(new android.graphics.DashPathEffect(new float[]{16, 13}, 0));
        c.drawCircle(0, 0, R, ln);
        ln.setPathEffect(null);
        ln.setStrokeWidth(2.5f);
        for (int k = 0; k < 4; k++) {
            c.rotate(90);
            c.drawLine(0, -R - 16, 0, -R + 8, ln);
        }
        c.restoreToCount(sv2);
        c.rotate(-s * 4.2f);
        for (int k = 0; k < 72; k++) {
            boolean major = k % 6 == 0;
            ln.setColor(withAlpha(lineCol, cin * (major ? 0.7f : 0.3f)));
            ln.setStrokeWidth(major ? 2 : 1.2f);
            c.drawLine(0, -(R - 24), 0, -(R - (major ? 42 : 32)), ln);
            c.rotate(5);
        }
        c.restoreToCount(sv);
        if (lit && s - POP < 0.47f) {
            float k = (s - POP) / 0.47f;
            stroke.setColor(withAlpha(accent, 0.55f * (1 - k)));
            stroke.setStrokeWidth(2 + 10 * (1 - k));
            c.drawCircle(cx, cy, R + k * 110, stroke);
        }
        float end = cx - R - 20;
        ln.setColor(withAlpha(lineCol, ext));
        ln.setStrokeWidth(2);
        ln.setPathEffect(new android.graphics.DashPathEffect(new float[]{10, 9}, 0));
        c.drawLine(0, cy, end * ext, cy, ln);
        c.drawLine(W, cy, W - end * ext, cy, ln);
        String before = plainOf(l.kicker), after = plainOf(!l.sub.isEmpty() ? l.sub : l.number);
        if (!before.isEmpty()) text(c, before.toUpperCase(Locale.US), M - 20, cy - R - 60, 24, mono, soft, ext, Paint.Align.LEFT, W / 2f - M);
        if (!after.isEmpty()) text(c, after.toUpperCase(Locale.US), W - M + 20, cy + R + 80, 24, mono, lit ? accentInk() : soft, ext, Paint.Align.RIGHT, W / 2f);
        int sv3 = c.save();
        c.translate(cx, cy);
        c.scale(ws, ws);
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        tp.setTextAlign(Paint.Align.CENTER);
        float born = clamp(s / 0.13f);
        if (!lit) {
            tp.setStyle(Paint.Style.STROKE);
            tp.setStrokeWidth(2 / ws);
            tp.setColor(withAlpha(warm > 0 ? mix(soft, accent, warm) : soft, born));
            c.drawText(word, 0, size * 0.36f, tp);
            tp.setStyle(Paint.Style.FILL);
        } else {
            tp.setShadowLayer(30 + 60 * flash, 0, 0, withAlpha(accent, 0.65f * flash + 0.18f));
            tp.setColor(flash > 0.3f ? mix(ink, 0xFFFFFFFF, flash) : ink);
            c.drawText(word, 0, size * 0.36f, tp);
            tp.clearShadowLayer();
        }
        tp.setTextAlign(Paint.Align.LEFT);
        c.restoreToCount(sv3);
        String rest = plainOf(mainOrSay(l).replaceAll("\\*[^*]+\\*", "")).trim();
        if (!rest.isEmpty()) text(c, rest, cx, cy + size * 0.36f + 90, 40, bold, soft, ease(clamp((s - POP - 0.07f) / 0.45f)), Paint.Align.CENTER, W - 2 * M);
    }

    /** gradient-word-sweep: a big word charges up as a glowing gradient sweeps through it */
    private void gradientSweep(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l)));
        float size = Math.min(190, fit(word, black, 190, W - 2 * M));
        float cy = H * 0.46f, inA = ease(clamp(s / 0.4f)), sweep = ease(clamp((s - 0.35f) / 1.2f));
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.03f);
        float tw = tp.measureText(word), x0 = (W - tw) / 2, front = x0 - 40 + (tw + 80) * sweep, base = cy + size * 0.36f;
        int sv = c.save();
        c.translate((1 - inA) * -40, 0);
        tp.setColor(withAlpha(ink, 0.16f * inA));
        c.drawText(word, x0, base, tp);
        int sv2 = c.save();
        c.clipRect(0, 0, front, H);
        tp.setShader(new LinearGradient(x0, 0, x0 + tw, 0, new int[]{accent2, accent, mix(accent, 0xFFFFFFFF, 0.5f)}, new float[]{0, 0.55f, 1}, Shader.TileMode.CLAMP));
        tp.setAlpha((int) (255 * inA));
        tp.setShadowLayer(36, 0, 0, withAlpha(accent, 0.55f * (0.7f + 0.3f * (float) Math.sin(s * 3))));
        c.drawText(word, x0, base, tp);
        tp.clearShadowLayer();
        tp.setShader(null);
        c.restoreToCount(sv2);
        if (sweep < 1) {
            int sv3 = c.save();
            c.clipRect(front - 140, 0, front, H);
            tp.setShader(new LinearGradient(front - 140, 0, front, 0, 0x00FFFFFF, 0xBFFFFFFF, Shader.TileMode.CLAMP));
            c.drawText(word, x0, base, tp);
            tp.setShader(null);
            c.restoreToCount(sv3);
        }
        tp.setLetterSpacing(0);
        c.restoreToCount(sv);
        float[] sparks = {0.55f, 0.85f, 1.1f, 1.35f};
        Paint bolt = new Paint(Paint.ANTI_ALIAS_FLAG);
        bolt.setStyle(Paint.Style.STROKE);
        bolt.setStrokeWidth(3);
        for (float t00 : sparks) {
            float t0 = t00 * sTempo, k = (s - t0) / 0.12f;
            if (k < 0 || k > 1) continue;
            float fx = x0 - 40 + (tw + 80) * ease(clamp((t0 - 0.35f) / 1.2f)), yy = cy - size * 0.8f;
            bolt.setColor(withAlpha(mix(accent2, 0xFFFFFFFF, 0.4f), 1 - k));
            Path pa = new Path();
            pa.moveTo(fx, yy);
            for (int j = 0; j < 5; j++) {
                yy += size * 0.32f;
                pa.lineTo(fx + (rnd(j, Math.round(t0 * 100)) - 0.5f) * 60, yy);
            }
            c.drawPath(pa, bolt);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - size * 0.75f - 20, 32, medium, soft, rise(s, 0.1f), Paint.Align.CENTER, W - 2 * M);
        String rest = plainOf(!l.sub.isEmpty() ? l.sub : mainOrSay(l).replaceAll("\\*[^*]+\\*", "")).trim();
        if (!rest.isEmpty()) wrap(c, rest, M, cy + size * 0.6f, 52, bold, ink, rise(s, 0.9f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
    }

    /** glitch-cycle: a status slot scrambles through each phrase, glitching on each change, settling clean on the last */
    private void glitchCycle(Canvas c, Line l, float s) {
        List<String> phrases = new ArrayList<>();
        for (Item it : l.items) if (it.label != null && !it.label.isEmpty() && phrases.size() < 4) phrases.add(plainOf(it.label).toUpperCase(Locale.US));
        if (phrases.size() < 2) {
            phrases.clear();
            phrases.add(plainOf(l.kicker.isEmpty() ? "loading" : l.kicker).toUpperCase(Locale.US));
            phrases.add(plainOf(keyWord(mainOrSay(l))).toUpperCase(Locale.US));
        }
        int slots = 0;
        for (String x : phrases) slots = Math.max(slots, x.length());
        int n = phrases.size();
        float per = 0.95f * sTempo;
        int idx = Math.min(n - 1, (int) (s / per));
        float ph = (s - idx * per) / per;
        float[] kf = idx == n - 1 ? new float[]{1, 0, 0, 0, 0, 0, 0} : new float[]{1, 0, 0, 0.1f, 0, 0, 1};
        float pos = Math.min(5.999f, ph * 6);
        int lo = (int) pos;
        float gN = kf[lo] + (kf[lo + 1] - kf[lo]) * (pos - lo);
        int frame = (int) (s * 15);
        String cur = phrases.get(idx);
        int padL = (slots - cur.length()) / 2;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < slots; i++) sb.append(i >= padL && i < padL + cur.length() ? cur.charAt(i - padL) : ' ');
        String GLYPH = "#%&@$*+=?/<>01ABXZ";
        for (int i = 0; i < slots; i++) if (sb.charAt(i) != ' ' && rnd(i, frame) < gN) sb.setCharAt(i, GLYPH.charAt((int) (rnd(i, frame + 7) * GLYPH.length()) % GLYPH.length()));
        String shown = sb.toString();
        float size = Math.min(84, (W - 2 * M) / (slots * 0.62f));
        float cy = H * 0.46f, jx = (rnd(1, frame) - 0.5f) * 2 * gN * 26, jy = (rnd(2, frame) - 0.5f) * 2 * gN * 7;
        tp.setTypeface(mono);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        tp.setTextAlign(Paint.Align.CENTER);
        if (gN > 0.05f) {
            tp.setColor(withAlpha(accent2, 0.7f));
            c.drawText(shown, W / 2f + jx - gN * 9, cy + jy, tp);
            tp.setColor(withAlpha(accent, 0.7f));
            c.drawText(shown, W / 2f + jx + gN * 9, cy + jy, tp);
        }
        tp.setColor(ink);
        c.drawText(shown, W / 2f + jx, cy + jy, tp);
        tp.setTextAlign(Paint.Align.LEFT);
        float bw = Math.min(W - 2 * M, slots * size * 0.62f + 60), bh = size + 60;
        stroke.setColor(withAlpha(ink, 0.5f));
        stroke.setStrokeWidth(3);
        int[][] corners = {{-1, -1}, {1, -1}, {-1, 1}, {1, 1}};
        for (int[] cr : corners) {
            float x = W / 2f + cr[0] * bw / 2, y = cy - size * 0.35f + cr[1] * bh / 2;
            c.drawLine(x - cr[0] * 26, y, x, y, stroke);
            c.drawLine(x, y, x, y - cr[1] * 26, stroke);
        }
        boolean done = idx == n - 1 && ph > 0.4f;
        p.setColor(done ? accent : withAlpha(accent, 0.5f + 0.5f * (float) Math.sin(s * 6)));
        c.drawCircle(M + 10, cy - bh - 40, 8, p);
        text(c, done ? plainOf(mainOrSay(l)).toUpperCase(Locale.US) : "STEP " + (idx + 1) + "/" + n, M + 30, cy - bh - 31, 24, mono, soft, 1, Paint.Align.LEFT, W - 2 * M - 40);
        float prog = clamp(s / (per * (n - 0.4f)));
        p.setColor(withAlpha(ink, 0.12f));
        c.drawRect(M, cy + bh, W - M, cy + bh + 6, p);
        p.setColor(accent);
        c.drawRect(M, cy + bh, M + (W - 2 * M) * prog, cy + bh + 6, p);
        text(c, Math.round(prog * 100) + "%", W - M, cy + bh + 50, 26, mono, soft, 1, Paint.Align.RIGHT, 200);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, cy + bh + 140, 40, medium, soft, rise(s - per * (n - 0.6f), 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** vertical-word-roll-blur-cycle: a drum of words rolls up, neighbours greyed and soft, the centre word tinting on landing */
    private void wordRoll(Canvas c, Line l, float s) {
        String raw = mainOrSay(l);
        String lead = plainOf(raw.replaceAll("\\*[^*]+\\*\\s*$", "")).trim();
        if (lead.isEmpty()) lead = plainOf(raw);
        String key = plainOf(keyWord(raw));
        List<String> words = new ArrayList<>();
        for (Item it : l.items) if (it.label != null && !it.label.isEmpty() && words.size() < 5) words.add(plainOf(it.label));
        if (words.size() < 2) {
            words.clear();
            for (String w : plainOf(raw).split("\\s+")) if (w.length() > 2 && !w.equals(key) && words.size() < 3) words.add(w);
            words.add(key);
        }
        int last = words.size() - 1;
        float per = 0.55f * sTempo;
        int stepI = Math.min(last, (int) (s / per));
        float f = clamp((s - stepI * per) / (per * 0.8f));
        float pos = stepI == 0 ? 0 : stepI - 1 + (1 - (float) Math.pow(1 - f, 5) + (float) Math.sin(f * Math.PI) * 0.06f);
        float size = 116;
        for (String w : words) size = Math.min(size, fit(w, black, 116, W - 2 * M));
        float rowH = size * 1.2f, cy = H * 0.52f, ls = fit(lead, bold, 64, W - 2 * M);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - rowH * 1.9f - ls - 10, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        text(c, lead, W / 2f, cy - rowH * 1.6f, ls, bold, ink, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        int sv = c.save();
        c.clipRect(0, cy - rowH * 1.3f, W, cy + rowH * 1.3f);
        for (int i = 0; i < words.size(); i++) {
            float d = i - Math.min(pos, last);
            if (Math.abs(d) > 1.6f) continue;
            float near = clamp(1 - Math.abs(d));
            boolean landed = i == Math.round(pos) && f > 0.8f;
            int sv2 = c.save();
            c.translate(W / 2f, cy + d * rowH);
            c.scale(1, 1 - 0.25f * Math.min(1, Math.abs(d)));
            float blur = Math.abs(d) > 0.15f ? Math.min(6, Math.abs(d) * 5) : 0;
            if (blur > 0) tp.setMaskFilter(new android.graphics.BlurMaskFilter(blur, android.graphics.BlurMaskFilter.Blur.NORMAL));
            text(c, words.get(i), 0, size * 0.36f, size, black, landed && i == last ? accentInk() : landed ? ink : mix(soft, ink, near * 0.6f), 0.25f + 0.75f * near, Paint.Align.CENTER, W - 2 * M);
            tp.setMaskFilter(null);
            c.restoreToCount(sv2);
        }
        c.restoreToCount(sv);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, cy + rowH * 1.9f, 40, medium, soft, rise(s - last * per, 0.3f), Paint.Align.CENTER, W - 2 * M);
    }

    /** The living panel behind text-as-mask: a flowing area chart and breathing bars */
    private void maskPanel(Canvas c, float s, float a) {
        p.setShader(new LinearGradient(0, 0, 0, H, withAlpha(mix(accent, 0xFF000000, 0.4f), a), withAlpha(mix(accent2, 0xFF000000, 0.55f), a), Shader.TileMode.CLAMP));
        c.drawRect(-60, -60, W + 60, H + 60, p);
        Path area = new Path();
        area.moveTo(0, H);
        for (int x = 0; x <= W; x += 12) area.lineTo(x, H * 0.55f - 120 * (float) Math.sin(x / 120f + s * 1.8f) - 80 * (float) Math.sin(x / 47f - s * 2.6f) - x * 0.25f);
        area.lineTo(W, H);
        area.close();
        p.setShader(new LinearGradient(0, H * 0.25f, 0, H, withAlpha(accent, 0.85f * a), withAlpha(accent2, 0.25f * a), Shader.TileMode.CLAMP));
        c.drawPath(area, p);
        p.setShader(null);
        p.setColor(withAlpha(0xFFFFFFFF, 0.22f * a));
        for (int i = 0; i < 9; i++) {
            float h = 90 + 160 * (0.5f + 0.5f * (float) Math.sin(s * 2.2f + i * 0.9f));
            c.drawRect(M + i * 70, H * 0.86f - h, M + i * 70 + 40, H * 0.86f, p);
        }
    }

    /** text-as-mask: a living chart shows through a huge word, then the camera dives through a letter into it */
    private void textMask(Canvas c, Line l, float s) {
        String raw = mainOrSay(l);
        String word = plainOf(keyWord(raw)).toUpperCase(Locale.US);
        float size = Math.min(300, fit(word, black, 300, W - 2 * M + 30));
        float cy = H * 0.46f;
        float dive = s > 1.6f * sTempo ? clamp((s - 1.6f * sTempo) / 0.8f) : 0;
        float Z = (float) Math.exp(Math.log(40) * Math.pow(dive, 1.8));
        if (dive < 0.85f) {
            if (maskBmp == null) maskBmp = Bitmap.createBitmap((int) W, (int) H, Bitmap.Config.ARGB_8888);
            maskBmp.eraseColor(0);
            maskPanel(new Canvas(maskBmp), s, 1);
            float inA = ease(clamp(s / 0.6f)), zs = Z * (1.04f - 0.04f * inA);
            int sv = c.save();
            c.scale(zs, zs, W / 2f, cy);
            c.clipRect(0, cy + size * 0.36f - size * 1.1f * inA, W, cy + size * 0.36f + 10);
            android.graphics.BitmapShader sh = new android.graphics.BitmapShader(maskBmp, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            android.graphics.Matrix m = new android.graphics.Matrix();
            m.setTranslate(-W / 2f, -cy);
            m.postScale(1 / zs, 1 / zs);
            m.postTranslate(W / 2f, cy);
            sh.setLocalMatrix(m);
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(0);
            tp.setTextAlign(Paint.Align.CENTER);
            tp.setColor(0xFFFFFFFF);
            tp.setShadowLayer(30, 0, 12, 0x59000000);
            tp.setShader(sh);
            c.drawText(word, W / 2f, cy + size * 0.36f, tp);
            tp.setShader(null);
            tp.clearShadowLayer();
            tp.setTextAlign(Paint.Align.LEFT);
            c.restoreToCount(sv);
        }
        if (dive > 0.7f) maskPanel(c, s, clamp((dive - 0.7f) / 0.3f));
        if (dive < 0.2f) {
            float fadeOut = 1 - dive * 5;
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - size * 0.75f - 24, 32, medium, soft, rise(s, 0.2f) * fadeOut, Paint.Align.CENTER, W - 2 * M);
            String rest = plainOf(raw.replaceAll("\\*[^*]+\\*", "")).trim();
            if (!rest.isEmpty()) text(c, rest, W / 2f, cy + size * 0.6f, 48, bold, ink, rise(s, 0.45f) * fadeOut, Paint.Align.CENTER, W - 2 * M);
        }
        float settled = ease(clamp((s - 2.4f * sTempo) / 0.5f));
        if (settled > 0) {
            String big = !l.number.isEmpty() ? l.number : plainOf(!l.sub.isEmpty() ? l.sub : raw);
            List<KWord> ws = new ArrayList<>();
            float sz = layWords(plainOf(big), !l.number.isEmpty() ? 150 : 80, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, H * 0.24f + (1 - settled) * 30, sz, 0xFFFFFFFF, settled, -1);
            if (!l.number.isEmpty() && !l.label.isEmpty()) text(c, plainOf(l.label), W / 2f, H * 0.24f + rowsOf(ws) * sz * 1.05f + 60, 40, medium, 0xBFFFFFFF, settled, Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** speed-ramp-freeze: cards stream past, freeze with a shutter flash, a marker circles one, then the stream moves on */
    private void freezeFrame(Canvas c, Line l, float s) {
        List<Item> cards = new ArrayList<>();
        for (Item it : l.items) if (cards.size() < 6) cards.add(it);
        if (cards.size() < 3) {
            for (String w : plainOf(mainOrSay(l)).split("\\s+")) {
                if (cards.size() < 4 && w.length() > 2) {
                    Item it = new Item();
                    it.icon = "sparkle";
                    it.label = w;
                    it.sub = "";
                    it.number = "";
                    cards.add(it);
                }
            }
        }
        int n = cards.size();
        if (n == 0) return;
        String key = plainOf(keyWord(mainOrSay(l))).toLowerCase(Locale.US);
        int target = -1;
        for (int i = 0; i < n; i++) if (plainOf(cards.get(i).label).toLowerCase(Locale.US).contains(key)) { target = i; break; }
        if (target < 0) target = Math.min(n - 1, 1);
        float cw = 400, ch = 300, gap = 40, y = H * 0.4f;
        float FREEZE = 1.1f * sTempo, THAW = 2.9f * sTempo;
        float scroll = s < FREEZE ? s * 260 : s < THAW ? FREEZE * 260 : FREEZE * 260 + 520 * ease(clamp((s - THAW) / 0.6f));
        float x0 = W / 2f - cw / 2 - target * (cw + gap) + FREEZE * 260 - scroll;
        boolean frozen = s >= FREEZE && s < THAW + 0.2f;
        for (int i = 0; i < n; i++) {
            Item it = cards.get(i);
            float x = x0 + i * (cw + gap);
            if (x > W + 40 || x + cw < -40) continue;
            float dim = frozen && i != target ? 0.4f : 1;
            cardBox(c, x, y, cw, ch, 28, dim);
            tile(c, x + 30, y + 30, 70, it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon, dim);
            text(c, plainOf(it.label), x + 30, y + 170, 40, black, ink, dim, Paint.Align.LEFT, cw - 60);
            String sub = plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : it.number);
            if (!sub.isEmpty()) text(c, sub, x + 30, y + 230, 28, medium, soft, dim, Paint.Align.LEFT, cw - 60);
        }
        if (s >= FREEZE && s < FREEZE + 0.1f) {
            p.setColor(withAlpha(0xFFFFFFFF, 0.6f * (1 - (s - FREEZE) / 0.1f)));
            c.drawRect(-50, -50, W + 50, H + 50, p);
        }
        float vf = frozen ? easeBack(clamp((s - FREEZE) / 0.27f)) * (s > THAW - 0.2f ? clamp((THAW + 0.1f - s) / 0.3f) : 1) : 0;
        if (vf > 0) {
            stroke.setColor(withAlpha(accent, clamp(vf)));
            stroke.setStrokeWidth(5);
            float inset = 40;
            for (int sx = 0; sx < 2; sx++) for (int sy = 0; sy < 2; sy++) {
                float x = sx == 1 ? W - inset : inset, yy = sy == 1 ? H - 140 : 140;
                c.drawLine(x + (sx == 1 ? -50 : 50) * vf, yy, x, yy, stroke);
                c.drawLine(x, yy, x, yy + (sy == 1 ? -50 : 50) * vf, stroke);
            }
        }
        text(c, frozen ? "❚❚ PAUSED" : "● LIVE", M + 10, 200, 26, mono, frozen ? accentInk() : soft, 1, Paint.Align.LEFT, 300);
        if (frozen) {
            float circle = ease(clamp((s - FREEZE - 0.3f) / 0.33f));
            float cxm = W / 2f, cym = y + ch / 2;
            Paint mk = new Paint(Paint.ANTI_ALIAS_FLAG);
            mk.setStyle(Paint.Style.STROKE);
            mk.setStrokeWidth(7);
            mk.setStrokeCap(Paint.Cap.ROUND);
            mk.setColor(accent);
            Path loop = new Path();
            int steps = (int) (60 * circle * 1.08f);
            for (int k = 0; k <= steps; k++) {
                double a = -Math.PI * 0.6 + k / 60.0 * Math.PI * 2;
                float wob = 1 + 0.03f * (float) Math.sin(k * 0.9);
                float px = cxm + (float) Math.cos(a) * (cw / 2 + 40) * wob, py = cym + (float) Math.sin(a) * (ch / 2 + 40) * wob;
                if (k == 0) loop.moveTo(px, py);
                else loop.lineTo(px, py);
            }
            c.drawPath(loop, mk);
            float arrow = ease(clamp((s - FREEZE - 0.65f) / 0.25f));
            if (arrow > 0) {
                float ax = W - M - 40, ay = y + ch + 220;
                Path ar = new Path();
                ar.moveTo(ax, ay);
                ar.quadTo(ax - 20, ay - 120 * arrow, ax - 140 * arrow, ay - 170 * arrow);
                c.drawPath(ar, mk);
            }
            wrap(c, plainOf(mainOrSay(l)), M, y + ch + 260, 64, black, ink, rise(s - FREEZE, 0.9f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, y - 60, 32, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    private static float easeOut3(float x) {
        return 1 - (1 - x) * (1 - x) * (1 - x);
    }

    /** The ragged ink blot of the ink-bleed transition; grow pushes the edge outwards */
    private Path inkBlot(float local, float grow) {
        float rad = H * 1.25f * ease(clamp((local - 0.05f) / 0.6f)) + grow;
        Path b = new Path();
        for (int a = 0; a <= 64; a++) {
            double ang = a / 64.0 * Math.PI * 2;
            float wob = 1 + 0.08f * (float) Math.sin(ang * 5 + local * 9) + 0.05f * (float) Math.sin(ang * 11 - local * 7);
            float x = W * 0.45f + (float) Math.cos(ang) * rad * wob, y = H * 0.4f + (float) Math.sin(ang) * rad * wob;
            if (a == 0) b.moveTo(x, y);
            else b.lineTo(x, y);
        }
        b.close();
        return b;
    }

    /* ---------- video-shotcraft ports, batch 2: openings and outros ---------- */

    /** letterspace-materialize: the word draws itself in thin strokes, wide-spaced, closing in as it fills */
    private void letterspace(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l)));
        float k = ease(clamp(s / 1.4f));
        float size = Math.min(150, fit(word, black, 150, W - 2 * M - 60)), cy = H * 0.46f, base = cy + size * 0.36f;
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing((1 - k) * 0.5f);
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setStyle(Paint.Style.STROKE);
        tp.setStrokeWidth(2);
        tp.setPathEffect(new android.graphics.DashPathEffect(new float[]{Math.max(0.1f, size * 6 * k), size * 6}, 0));
        tp.setColor(withAlpha(ink, 0.9f));
        c.drawText(word, W / 2f, base, tp);
        tp.setPathEffect(null);
        tp.setStyle(Paint.Style.FILL);
        tp.setColor(withAlpha(ink, ease(clamp((s - 1.1f) / 0.5f))));
        c.drawText(word, W / 2f, base, tp);
        int sv = c.save();
        c.translate(0, 2 * (base + 10));
        c.scale(1, -1);
        tp.setShader(new LinearGradient(0, base - size * 0.8f, 0, base, withAlpha(ink, 0), withAlpha(ink, 0.14f * k), Shader.TileMode.CLAMP));
        c.drawText(word, W / 2f, base, tp);
        tp.setShader(null);
        c.restoreToCount(sv);
        tp.setLetterSpacing(0);
        tp.setTextAlign(Paint.Align.LEFT);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - size * 0.7f, 30, medium, soft, rise(s, 0.6f), Paint.Align.CENTER, W - 2 * M);
        String rest = plainOf(!l.sub.isEmpty() ? l.sub : mainOrSay(l).replaceAll("\\*[^*]+\\*", "")).trim();
        if (!rest.isEmpty()) text(c, rest, W / 2f, base + size + 40, 42, medium, soft, rise(s, 1.3f), Paint.Align.CENTER, W - 2 * M);
    }

    /** orbit-ring-title-open: cards circle an ellipse behind the title; a highlighter sweeps the key word */
    private void orbitRing(Canvas c, Line l, float s) {
        List<Item> items = new ArrayList<>();
        for (Item it : l.items) if (items.size() < 8) items.add(it);
        if (items.isEmpty()) for (String w : plainOf(mainOrSay(l)).split("\\s+")) {
            Item it = new Item();
            it.icon = "sparkle";
            it.label = w;
            it.sub = "";
            it.number = "";
            items.add(it);
        }
        int n = Math.max(6, items.size());
        float cx = W / 2f, cy = H * 0.47f, rx = 290, ry = 470, open = ease(clamp(s / 0.8f));
        Integer[] order = new Integer[n];
        float[] th = new float[n];
        for (int i = 0; i < n; i++) {
            order[i] = i;
            th[i] = (float) (i / (double) n * Math.PI * 2 + s * 0.35);
        }
        java.util.Arrays.sort(order, (a, b) -> Float.compare((float) Math.sin(th[a]), (float) Math.sin(th[b])));
        stroke.setColor(withAlpha(ink, 0.12f * open));
        stroke.setStrokeWidth(1.5f);
        r.set(cx - rx * open, cy - ry * open, cx + rx * open, cy + ry * open);
        c.drawOval(r, stroke);
        for (int oi : order) {
            Item it = items.get(oi % items.size());
            float depth = (float) Math.sin(th[oi]);
            float x = cx + (float) Math.cos(th[oi]) * rx * open, y = cy + depth * ry * open * 0.92f;
            float sc = 0.88f + 0.12f * depth, a = open * (0.45f + 0.55f * (depth + 1) / 2), w = 230 * sc, h = 150 * sc;
            cardBox(c, x - w / 2, y - h / 2, w, h, 22, a);
            tile(c, x - w / 2 + 18, y - h / 2 + 18, 46 * sc, it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon, a);
            text(c, plainOf(it.label), x - w / 2 + 18, y + h / 2 - 22, 26 * sc, bold, ink, a, Paint.Align.LEFT, w - 36);
        }
        p.setShader(new RadialGradient(cx, cy, 330, new int[]{withAlpha(bg, 0.92f), withAlpha(bg, 0.92f), withAlpha(bg, 0)}, new float[]{0, 0.12f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(0, cy - 330, W, cy + 330, p);
        p.setShader(null);
        String raw = mainOrSay(l), key = plainOf(keyWord(raw)), lead = plainOf(raw.replaceAll("\\*[^*]+\\*", "")).trim();
        if (!lead.isEmpty()) text(c, lead, cx, cy - 70, 44, bold, soft, rise(s, 0.3f), Paint.Align.CENTER, W - 2 * M);
        float ks = Math.min(140, fit(key, black, 140, W - 2 * M));
        tp.setTypeface(black);
        tp.setTextSize(ks);
        tp.setLetterSpacing(-0.045f);
        float kw = Math.min(W - 2 * M, tp.measureText(key));
        tp.setLetterSpacing(0);
        float sweep = ease(clamp((s - 0.9f) / 0.4f));
        p.setColor(LIME);
        c.drawRect(cx - kw / 2 - 16, cy + 20, cx - kw / 2 - 16 + (kw + 32) * sweep, cy + 20 + ks * 0.95f, p);
        text(c, key, cx, cy + 20 + ks * 0.8f, ks, black, ink, rise(s, 0.5f), Paint.Align.CENTER, W - 2 * M);
        int sv = c.save();
        c.clipRect(cx - kw / 2 - 16, 0, cx - kw / 2 - 16 + (kw + 32) * sweep, H);
        text(c, key, cx, cy + 20 + ks * 0.8f, ks, black, 0xFF111316, 1, Paint.Align.CENTER, W - 2 * M);
        c.restoreToCount(sv);
        if (!l.sub.isEmpty()) text(c, l.sub, cx, cy + ks + 110, 32, mono, soft, rise(s, 1.3f), Paint.Align.CENTER, W - 2 * M);
    }

    /** stroke-segment-build: the word is a neon sign whose tubes light one by one, then the sign surges */
    private void neonBuild(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l))).toUpperCase(Locale.US);
        float size = Math.min(220, fit(word, black, 220, W - 2 * M)), cy = H * 0.44f, base = cy + size * 0.36f;
        int segs = 14;
        float seg = size * 0.9f;
        float[] lit = new float[segs];
        for (int i = 0; i < segs; i++) lit[i] = 0.15f + 1.4f * (1 - (float) Math.pow(1 - i / (float) segs, 1.6)) * sTempo;
        float all = lit[segs - 1] + 0.25f;
        float surge = s > all ? 1 + 0.4f * (float) Math.exp(-(s - all) * 5) : 1;
        int lit2 = 0;
        for (float t0 : lit) if (s > t0) lit2++;
        glow(c, W / 2f, cy, 520, withAlpha(accent, 0.05f + 0.18f * (lit2 / (float) segs) * surge));
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        tp.setTextAlign(Paint.Align.CENTER);
        tp.setStyle(Paint.Style.STROKE);
        tp.setStrokeJoin(Paint.Join.ROUND);
        tp.setStrokeCap(Paint.Cap.ROUND);
        tp.setStrokeWidth(9);
        tp.setColor(withAlpha(accent, 0.12f));
        c.drawText(word, W / 2f, base, tp);
        float[] flick = {1, 0, 1, 0.4f, 1, 0.2f, 1};
        for (int i = 0; i < segs; i++) {
            if (s < lit[i]) continue;
            float fl = s - lit[i] < 0.23f ? flick[((int) ((s - lit[i]) * 30)) % 7] : 0.58f * surge + (surge > 1 ? 0.3f : 0.42f);
            tp.setPathEffect(new android.graphics.DashPathEffect(new float[]{seg * 0.8f, seg * (segs - 0.8f)}, i * seg));
            tp.setStrokeWidth(8);
            tp.setColor(withAlpha(accent, Math.min(1, fl)));
            if (fl > 0) tp.setShadowLayer(28 * fl, 0, 0, accent);
            c.drawText(word, W / 2f, base, tp);
            tp.clearShadowLayer();
            tp.setStrokeWidth(2.5f);
            tp.setColor(withAlpha(0xFFFFFFFF, 0.8f * Math.min(1, fl)));
            c.drawText(word, W / 2f, base, tp);
        }
        tp.setPathEffect(null);
        tp.setStyle(Paint.Style.FILL);
        tp.setStrokeJoin(Paint.Join.MITER);
        tp.setStrokeCap(Paint.Cap.BUTT);
        tp.setTextAlign(Paint.Align.LEFT);
        float after = rise(s - all, 0.2f);
        String rest = plainOf(!l.sub.isEmpty() ? l.sub : mainOrSay(l).replaceAll("\\*[^*]+\\*", "")).trim();
        if (!rest.isEmpty()) text(c, rest, W / 2f, base + 120, 44, bold, ink, after, Paint.Align.CENTER, W - 2 * M);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker).toUpperCase(Locale.US), W / 2f, cy - size * 0.7f, 26, mono, soft, after, Paint.Align.CENTER, W - 2 * M);
    }

    private int targetOf(List<Item> items, Line l, int fallback) {
        String key = plainOf(keyWord(mainOrSay(l))).toLowerCase(Locale.US);
        for (int i = 0; i < items.size(); i++) if (plainOf(items.get(i).label).toLowerCase(Locale.US).contains(key)) return i;
        return Math.min(items.size() - 1, fallback);
    }

    /** spotlight-hero-card: a spotlight hunts across a dark page, locks on the key card and lifts it */
    private void spotlightCard(Canvas c, Line l, float s) {
        List<Item> items = new ArrayList<>();
        for (Item it : l.items) if (items.size() < 6) items.add(it);
        int n = items.size();
        if (n == 0) return;
        int target = targetOf(items, l, 2);
        float cw = (W - 2 * M - 30) / 2f, ch = 200, top = H * 0.2f;
        float[] hunt = {0.3f * sTempo, 0.55f * sTempo, 0.8f * sTempo};
        float LOCK = 1.05f * sTempo;
        int[] stops = {0, Math.min(n - 1, 3), Math.min(n - 1, 1), target};
        int si = 0;
        while (si < hunt.length && s > hunt[si]) si++;
        int from = stops[Math.max(0, si - 1)], to = stops[si];
        float segK = si == 0 ? 1 : ease(clamp((s - hunt[Math.min(si, hunt.length) - 1]) / 0.25f));
        float fx = M + (from % 2) * (cw + 30), fy = top + (from / 2) * (ch + 30), tx = M + (to % 2) * (cw + 30), ty = top + (to / 2) * (ch + 30);
        float sx = fx + (tx - fx) * segK + cw / 2, sy = fy + (ty - fy) * segK + ch / 2;
        float on = s < 0.12f ? (s < 0.06f ? 1 : 0.5f) : 1;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float px = M + (i % 2) * (cw + 30), py = top + (i / 2) * (ch + 30);
            float rise0 = i == target ? easeBack(clamp((s - LOCK - 0.1f) / 0.35f)) : 0;
            float bob = i == target && s > LOCK + 0.45f ? (float) Math.sin((s - LOCK) * 3) * 4 : 0;
            float y = py - rise0 * 24 + bob;
            cardBox(c, px, y, cw, ch, 26, 1);
            tile(c, px + 24, y + 24, 60, it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon, 1);
            text(c, plainOf(it.label), px + 24, y + 140, 34, black, ink, 1, Paint.Align.LEFT, cw - 48);
            String sub = plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : it.number);
            if (!sub.isEmpty()) text(c, sub, px + 24, y + 178, 24, medium, soft, 1, Paint.Align.LEFT, cw - 48);
        }
        float lockK = ease(clamp((s - LOCK) / 0.3f)), rad = 260 - 60 * lockK;
        p.setShader(new RadialGradient(sx, sy, rad, new int[]{0, 0, withAlpha(0xFF000000, (0.72f + 0.12f * lockK) * on)}, new float[]{0, 0.55f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(-50, -50, W + 50, H + 50, p);
        p.setShader(null);
        if (lockK > 0) {
            float px = M + (target % 2) * (cw + 30), py = top + (target / 2) * (ch + 30);
            float lap = clamp((s - LOCK - 0.3f) / 0.9f);
            if (lap > 0 && lap < 1) {
                Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
                rim.setStyle(Paint.Style.STROKE);
                rim.setStrokeWidth(4);
                rim.setColor(0xFFE9C77B);
                rim.setShadowLayer(18, 0, 0, 0xFFE9C77B);
                float per = 2 * (cw + ch);
                rim.setPathEffect(new android.graphics.DashPathEffect(new float[]{per * 0.22f, per}, -per * lap * 2));
                r.set(px, py - 24, px + cw, py - 24 + ch);
                c.drawRoundRect(r, 26, 26, rim);
            }
            List<KWord> ws = new ArrayList<>();
            float size = layWords(mainOrSay(l), 76, 2, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, H * 0.78f, size, ink, rise(s - LOCK, 0.4f), -1);
        }
    }

    /** crash-zoom-punch: a finder hops across a wall of tiles, crash-zooms into the key one, the screen shakes */
    private void crashZoom(Canvas c, Line l, float s) {
        List<Item> items = new ArrayList<>();
        for (Item it : l.items) if (items.size() < 6) items.add(it);
        int n = items.size();
        if (n == 0) return;
        int target = targetOf(items, l, 3);
        float tw = (W - 2 * M - 24) / 2f, th = 210, top = H * 0.22f, HIT = 1.0f * sTempo;
        float zk = s < HIT - 0.25f ? 0 : ease(clamp((s - (HIT - 0.25f)) / 0.25f));
        float tcx = M + (target % 2) * (tw + 24) + tw / 2, tcy = top + (target / 2) * (th + 24) + th / 2;
        float z = 1 + zk * ((W - 60) / tw - 1);
        float shake = s > HIT ? 14 * (float) Math.exp(-(s - HIT) / 0.06f) * (float) Math.sin((s - HIT) * 90) : 0;
        int sv = c.save();
        c.translate(0, shake);
        c.translate(tcx + (W / 2f - tcx) * zk, tcy + (H * 0.4f - tcy) * zk);
        c.scale(z, z);
        c.translate(-tcx, -tcy);
        p.setColor(withAlpha(ink, 0.05f));
        for (float x = 0; x < W; x += 48) c.drawRect(x, 0, x + 1, H, p);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float px = M + (i % 2) * (tw + 24), py = top + (i / 2) * (th + 24);
            cardBox(c, px, py, tw, th, 22, i == target ? 1 : 1 - 0.6f * zk);
            tile(c, px + 20, py + 20, 56, it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon, 1);
            text(c, plainOf(it.label), px + 20, py + 140, 32, black, ink, 1, Paint.Align.LEFT, tw - 40);
            String sub = plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : it.number);
            if (!sub.isEmpty()) text(c, sub, px + 20, py + 178, 22, medium, soft, 1, Paint.Align.LEFT, tw - 40);
        }
        if (zk == 0) {
            int[] hops = {0, Math.min(n - 1, 4), target};
            int hi = Math.min(hops.length - 1, (int) (s / (HIT - 0.25f) * hops.length));
            float px = M + (hops[hi] % 2) * (tw + 24), py = top + (hops[hi] / 2) * (th + 24);
            stroke.setColor(LIME);
            stroke.setStrokeWidth(4);
            float[][] cs = {{px, py, 1, 1}, {px + tw, py, -1, 1}, {px, py + th, 1, -1}, {px + tw, py + th, -1, -1}};
            for (float[] q : cs) {
                c.drawLine(q[0] + q[2] * 30, q[1], q[0], q[1], stroke);
                c.drawLine(q[0], q[1], q[0], q[1] + q[3] * 30, stroke);
            }
        }
        c.restoreToCount(sv);
        if (s > HIT && s < HIT + 0.1f) {
            p.setColor(withAlpha(LIME, 0.55f * (1 - (s - HIT) / 0.1f)));
            c.drawRect(-50, -50, W + 50, H + 50, p);
        }
        if (s > HIT) {
            for (int j = 0; j < 2; j++) {
                float k = clamp((s - HIT - j * 0.08f) / 0.5f);
                if (k <= 0 || k >= 1) continue;
                stroke.setColor(withAlpha(LIME, 0.6f * (1 - k)));
                stroke.setStrokeWidth(4);
                r.set(30 - k * 60, H * 0.4f - th * z / 2 - k * 60, W - 30 + k * 60, H * 0.4f + th * z / 2 + k * 60);
                c.drawRoundRect(r, 26, 26, stroke);
            }
            List<KWord> ws = new ArrayList<>();
            float size = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, H * 0.78f, size, ink, rise(s - HIT, 0.25f), -1);
        }
    }

    private Bitmap grainText;
    private String grainKey = "";

    /** grain-dissolve: the line boils into grain, then condenses into a crisp glowing sign-off */
    private void grainDissolve(Canvas c, Line l, float s) {
        String line = plainOf(mainOrSay(l));
        float size = Math.min(110, fit(line, black, 110, W - 2 * M)), cy = H * 0.46f;
        int gh = (int) Math.ceil(size * 1.6f);
        if (grainText == null || !grainKey.equals(line + size)) {
            grainKey = line + size;
            grainText = Bitmap.createBitmap((int) W, gh, Bitmap.Config.ARGB_8888);
            Canvas g = new Canvas(grainText);
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.045f);
            tp.setTextAlign(Paint.Align.CENTER);
            tp.setColor(ink);
            g.drawText(line, W / 2f, size * 1.1f, tp);
            tp.setTextAlign(Paint.Align.LEFT);
            tp.setLetterSpacing(0);
        }
        // The words come clear by 40% of the scene at the latest (a short closing line never showed them)
        float span = Math.max(0.8f, ((l.sceneEndUs > l.startUs ? l.sceneEndUs : l.endUs) - l.startUs) / 1e6f);
        float t1 = Math.min(1.2f * sTempo, span * 0.4f - 0.3f), settle = Math.min(0.6f, Math.max(0.25f, span * 0.2f));
        t1 = Math.max(0.35f, t1);
        float boil = s < t1 ? ease(clamp(s / Math.min(0.5f, t1))) : 1 - ease(clamp((s - t1) / settle));
        float top = cy - size * 1.1f;
        int frame = (int) (s * 20), cell = 6;
        float condense = s > t1 ? 1 + 0.06f * (1 - ease(clamp((s - t1) / settle))) : 1;
        int sv = c.save();
        c.scale(condense, condense, W / 2f, cy);
        if (boil < 0.02f) c.drawBitmap(grainText, 0, top, null);
        else {
            android.graphics.Rect src = new android.graphics.Rect();
            for (int y = 0; y < gh; y += cell) for (int x = 0; x < W; x += cell) {
                int i = (y / cell) * 997 + x / cell;
                float dx = (rnd(i, frame) - 0.5f) * 2 * 26 * boil, dy = (rnd(i, frame + 3) - 0.5f) * 2 * 26 * boil;
                src.set(x, y, x + cell, Math.min(gh, y + cell));
                r.set(x + dx, top + y + dy, x + dx + cell, top + y + dy + cell);
                c.drawBitmap(grainText, src, r, null);
            }
        }
        c.restoreToCount(sv);
        if (s < t1) {
            Paint box = new Paint(Paint.ANTI_ALIAS_FLAG);
            box.setStyle(Paint.Style.STROKE);
            box.setStrokeWidth(2);
            box.setColor(withAlpha(ink, 0.4f * boil));
            box.setPathEffect(new android.graphics.DashPathEffect(new float[]{8, 6}, 0));
            c.drawRect(M - 10, top - 10, W - M + 10, top + gh + 10, box);
        }
        stroke.setColor(withAlpha(ink, 0.35f));
        stroke.setStrokeWidth(3);
        float[][] cs = {{40, 160, 1, 1}, {W - 40, 160, -1, 1}, {40, H - 160, 1, -1}, {W - 40, H - 160, -1, -1}};
        for (float[] q : cs) {
            c.drawLine(q[0] + q[2] * 36, q[1], q[0], q[1], stroke);
            c.drawLine(q[0], q[1], q[0], q[1] + q[3] * 36, stroke);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, cy + size * 0.9f, 38, medium, soft, rise(s - 1.6f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** neon-triple-marquee: three rows of neon words scroll on a brick wall, taking turns to light up */
    private void neonMarquee(Canvas c, Line l, float s) {
        List<String> words = new ArrayList<>();
        if (!l.items.isEmpty()) for (Item it : l.items) { if (it.label != null && !it.label.isEmpty() && words.size() < 3) words.add(plainOf(it.label)); }
        else for (String w : plainOf(mainOrSay(l)).split("\\s+")) if (!w.isEmpty() && words.size() < 3) words.add(w);
        if (words.isEmpty()) words.add("GO");
        while (words.size() < 3) words.add(words.get(words.size() - 1));
        int[] cols = {mix(accent, 0xFF00E5FF, 0.4f), mix(accent2, 0xFFFF2BD6, 0.4f), 0xFFFFB347};
        p.setColor(withAlpha(ink, 0.04f));
        int row = 0;
        for (float y = 0; y < H; y += 44, row++) for (float x = row % 2 == 1 ? -50 : 0; x < W; x += 100) c.drawRect(x + 2, y + 2, x + 98, y + 42, p);
        Paint tube = new Paint(Paint.ANTI_ALIAS_FLAG);
        tube.setTypeface(black);
        tube.setTextSize(120);
        tube.setStyle(Paint.Style.STROKE);
        tube.setStrokeJoin(Paint.Join.ROUND);
        for (int i = 0; i < 3; i++) {
            float y = H * 0.27f + i * 190;
            float ph = (s / (1.4f * sTempo) + i / 3f) % 1f;
            float on = s > i * 0.17f ? (float) Math.pow(Math.max(0, Math.cos((ph - 0.17f) * Math.PI * 2)), 2) : 0;
            int dir = i % 2 == 1 ? 1 : -1;
            String unit = words.get(i).toUpperCase(Locale.US) + "  ◇  ";
            float uw = Math.max(1, tube.measureText(unit));
            float off = (((s * 70 * dir) % uw) + uw) % uw;
            for (float x = off - 2 * uw; x < W + uw; x += uw) {
                tube.setStrokeWidth(5);
                tube.setColor(withAlpha(cols[i], 0.18f));
                c.drawText(unit, x, y, tube);
                if (on > 0.05f) {
                    tube.setShadowLayer(30 * on, 0, 0, cols[i]);
                    tube.setColor(withAlpha(cols[i], on));
                    c.drawText(unit, x, y, tube);
                    tube.clearShadowLayer();
                    tube.setStrokeWidth(1.5f);
                    tube.setColor(withAlpha(0xFFFFFFFF, 0.85f * on));
                    c.drawText(unit, x, y, tube);
                }
            }
        }
        p.setShader(new LinearGradient(0, H * 0.78f, 0, H, withAlpha(accent, 0.12f), withAlpha(accent, 0), Shader.TileMode.CLAMP));
        c.drawRect(0, H * 0.78f, W, H, p);
        p.setShader(null);
        String cta = plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? l.kicker : mainOrSay(l));
        float k = rise(s, 0.6f);
        tp.setTypeface(bold);
        tp.setTextSize(44);
        float tw = Math.min(W - 2 * M, tp.measureText(cta) + 90);
        cardBox(c, (W - tw) / 2, H * 0.85f - 52, tw, 104, 52, k);
        text(c, cta, W / 2f, H * 0.85f + 15, 44, bold, ink, k, Paint.Align.CENTER, tw - 60);
    }

    /* ---------- video-shotcraft ports, batch 3: data, typography and UI ---------- */

    private List<Item> itemsOf(Line l, int n) {
        List<Item> out = new ArrayList<>();
        for (Item it : l.items) if (out.size() < n) out.add(it);
        if (out.isEmpty()) for (String w : plainOf(mainOrSay(l)).split("\\s+")) {
            if (w.length() > 2 && out.size() < n) {
                Item it = new Item();
                it.icon = "sparkle";
                it.label = w;
                it.sub = "";
                it.number = "";
                out.add(it);
            }
        }
        return out;
    }

    private static String iconOf(Item it) {
        return it.icon == null || it.icon.isEmpty() ? "sparkle" : it.icon;
    }

    private static String subOf(Item it) {
        return plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : it.number);
    }

    /** gauge-readout-moves: three dials self-test, needles flinging to full and settling on their values */
    private void gaugeTrio(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        int n = Math.min(3, l.items.size());
        if (n == 0) return;
        float[] vals = new float[n];
        float max = 100;
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            vals[i] = (float) Math.max(0, Math.min(100, numberOf(it.number != null && !it.number.isEmpty() ? it.number : it.label)));
            max = Math.max(max, vals[i]);
        }
        float R = n == 1 ? 200 : n == 2 ? 140 : 88, gap = (W - 2 * M) / (float) n;
        boolean ok = s > 1.6f;
        text(c, ok ? "● All systems normal" : "● Running self-test…", M, top - 10, 26, mono, ok ? accentInk() : soft, 1, Paint.Align.LEFT, W - 2 * M);
        Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
        arc.setStyle(Paint.Style.STROKE);
        arc.setStrokeCap(Paint.Cap.ROUND);
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            float cx = M + gap * (i + 0.5f), cy = top + 60 + R, t0 = 0.4f + i * 0.13f;
            float out = ease(clamp((s - t0) / 0.4f)), back = clamp((s - t0 - 0.4f) / 0.66f), target = vals[i] / max;
            float over = (float) Math.sin(back * Math.PI) * 0.06f * (1 - back);
            float v = back > 0 ? 1 + (target - 1) * ease(back) - over : out;
            r.set(cx - R, cy - R, cx + R, cy + R);
            arc.setStrokeWidth(16);
            arc.setColor(withAlpha(ink, 0.1f));
            c.drawArc(r, 135, 270, false, arc);
            arc.setColor(accent);
            c.drawArc(r, 135, 270 * Math.max(0.001f, v), false, arc);
            arc.setStrokeWidth(2);
            arc.setColor(withAlpha(ink, 0.3f));
            for (int k = 0; k <= 10; k++) {
                double a = Math.PI * 0.75 + Math.PI * 1.5 * k / 10;
                c.drawLine(cx + (float) Math.cos(a) * (R - 26), cy + (float) Math.sin(a) * (R - 26), cx + (float) Math.cos(a) * (R - 36), cy + (float) Math.sin(a) * (R - 36), arc);
            }
            double na = Math.PI * 0.75 + Math.PI * 1.5 * v;
            arc.setStrokeWidth(5);
            arc.setColor(ink);
            c.drawLine(cx, cy, cx + (float) Math.cos(na) * (R - 30), cy + (float) Math.sin(na) * (R - 30), arc);
            p.setColor(ink);
            c.drawCircle(cx, cy, 10, p);
            if (back >= 1) text(c, plainOf(it.number != null && !it.number.isEmpty() ? it.number : String.valueOf((int) vals[i])), cx, cy + R * 0.75f, Math.min(56, R * 0.42f), black, accentInk(), easeBack(clamp((s - t0 - 1.06f) / 0.25f)), Paint.Align.CENTER, gap);
            text(c, plainOf(it.label), cx, cy + R + 30, 26, bold, soft, rise(s, 0.2f + i * 0.1f), Paint.Align.CENTER, gap - 10);
        }
    }

    /** before-after-slider-scrub: a divider flings across and back, wiping the dull "before" into a crisp "after" */
    private void beforeAfter(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        Item a = l.items.size() > 0 ? l.items.get(0) : null, b = l.items.size() > 1 ? l.items.get(1) : null;
        float bw = W - 2 * M, bh = Math.min(H * 0.86f - top, 620);
        float f1 = clamp((s - 0.3f) / 0.35f), f2 = clamp((s - 0.65f) / 0.7f);
        float x = f1 < 1 ? 0.08f + 0.68f * ease(f1) : 0.76f - 0.36f * ease(f2);
        float sx = M + bw * x;
        for (int pass = 0; pass < 2; pass++) {
            boolean after = pass == 1;
            Item it = after ? b : a;
            int sv = c.save();
            if (after) c.clipRect(sx, 0, W, H);
            p.setColor(after ? mix(accent, bg, 0.82f) : mix(ink, bg, 0.9f));
            r.set(M, top, M + bw, top + bh);
            c.drawRoundRect(r, 28, 28, p);
            tile(c, M + 40, top + 40, 90, it != null ? iconOf(it) : after ? "check" : "cross", after ? 1 : 0.5f);
            String label = it != null ? plainOf(it.label) : after ? plainOf(mainOrSay(l)) : plainOf(l.kicker.isEmpty() ? "Before" : l.kicker);
            text(c, label, M + 40, top + 220, 56, black, after ? ink : soft, after ? 1 : 0.6f, Paint.Align.LEFT, bw - 80);
            if (it != null && !subOf(it).isEmpty()) text(c, subOf(it), M + 40, top + 290, 36, medium, soft, after ? 1 : 0.5f, Paint.Align.LEFT, bw - 80);
            text(c, after ? "AFTER" : "BEFORE", after ? M + bw - 40 : M + 40, top + bh - 40, 26, mono, after ? accentInk() : soft, 1, after ? Paint.Align.RIGHT : Paint.Align.LEFT, 200);
            c.restoreToCount(sv);
        }
        p.setColor(0xFFFFFFFF);
        c.drawRect(sx - 1.5f, top - 20, sx + 1.5f, top + bh + 20, p);
        c.drawCircle(sx, top + bh / 2, 30, p);
        text(c, "‹ ›", sx, top + bh / 2 + 9, 26, black, 0xFF111316, 1, Paint.Align.CENTER, 80);
    }

    /** timeline-travel: the camera glides along a time axis, milestone cards springing up as it passes */
    private void timelineTravel(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        int n = items.size();
        if (n == 0) return;
        float step = 460, axisY = H * 0.62f;
        float travel = s < 0.3f ? 0 : Math.min(1, (s - 0.3f) / (1.7f * sTempo));
        float cam = (n - 1) * step * (travel < 0.85f ? travel / 0.85f * 0.97f : 0.97f + 0.03f * ease((travel - 0.85f) / 0.15f));
        float push = 1 + 0.18f * ease(clamp((s - 0.3f - 1.7f * sTempo) / 0.4f));
        if (!l.main.isEmpty()) {
            List<KWord> ws = new ArrayList<>();
            float size = layWords(l.main, 70, 2, W - 2 * M, ws);
            drawWords(c, ws, M, 150, size, ink, rise(s, 0), -1);
        }
        int sv = c.save();
        c.scale(push, push, W / 2f, axisY);
        c.translate(-cam, 0);
        p.setColor(withAlpha(ink, 0.25f));
        c.drawRect(-200, axisY, n * step + 400, axisY + 3, p);
        for (int k = -2; k < n * 4 + 4; k++) {
            float tx = W / 2f + k * (step / 4), th = k % 4 == 0 ? 18 : 8;
            c.drawRect(tx, axisY - th, tx + 2, axisY + th, p);
        }
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float x = W / 2f + i * step;
            boolean passed = cam + 120 >= i * step, last = i == n - 1;
            float pk = passed ? easeBack(clamp((s - 0.3f - (i / (float) Math.max(1, n - 1)) * 1.7f * sTempo * 0.85f + 0.1f) / 0.35f)) : 0;
            p.setColor(last ? accent : ink);
            c.drawCircle(x, axisY, 12, p);
            p.setColor(withAlpha(ink, 0.25f));
            text(c, subOf(it), x, axisY + 60, 30, mono, soft, 1, Paint.Align.CENTER, 300);
            if (pk <= 0) continue;
            float cw = 360, chh = 230, cy = axisY - 60 - chh * pk;
            if (last) {
                p.setColor(withAlpha(accent, clamp(pk)));
                r.set(x - cw / 2, cy, x + cw / 2, cy + chh * pk);
                c.drawRoundRect(r, 26, 26, p);
            } else cardBox(c, x - cw / 2, cy, cw, chh * pk, 26, clamp(pk));
            int sv2 = c.save();
            c.clipRect(x - cw / 2, cy, x + cw / 2, cy + chh * pk);
            tile(c, x - cw / 2 + 24, cy + 24, 56, iconOf(it), 1);
            text(c, plainOf(it.label), x - cw / 2 + 24, cy + 150, 36, black, last ? onAccent() : ink, 1, Paint.Align.LEFT, cw - 48);
            c.restoreToCount(sv2);
            p.setColor(withAlpha(ink, 0.25f));
        }
        c.restoreToCount(sv);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.88f, 38, medium, soft, rise(s - 2.1f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** chart-live-moves: a line climbs, the last value smashes through the ceiling, the axis rescales */
    private void chartBurst(Canvas c, Line l, float s) {
        int n = Math.min(8, l.items.size());
        if (n < 2) {
            statement(c, l, s);
            return;
        }
        float top = header(c, l, s);
        float[] vals = new float[n];
        float oldMax = 0, newMax = 0;
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            vals[i] = (float) numberOf(it.number != null && !it.number.isEmpty() ? it.number : it.label);
            if (i < n - 1) oldMax = Math.max(oldMax, vals[i]);
            newMax = Math.max(newMax, vals[i]);
        }
        oldMax = oldMax * 1.15f;
        if (oldMax <= 0) oldMax = 1;
        newMax = Math.max(1, newMax * 1.1f);
        float x0 = M, x1 = W - M, y0 = H * 0.8f, y1 = top + 80;
        float grow = ease(clamp((s - 0.2f) / 1.0f)), shock = ease(clamp((s - 1.45f * sTempo) / 0.4f));
        float scaleMax = oldMax + (newMax - oldMax) * shock;
        int gridN = (int) (4 + 4 * shock);
        p.setColor(withAlpha(ink, 0.08f));
        for (int g = 0; g <= gridN; g++) {
            float gy = y0 - (y0 - y1) * g / (float) gridN;
            c.drawRect(x0, gy, x1, gy + 1.5f, p);
        }
        p.setColor(ink);
        c.drawRect(x0, y0, x1, y0 + 3, p);
        p.setColor(withAlpha(ink, 1 - shock));
        c.drawRect(x0, y1, x1, y1 + 3, p);
        float[] xs = new float[n], ys = new float[n];
        for (int i = 0; i < n; i++) {
            xs[i] = x0 + (x1 - x0) * i / (n - 1f);
            ys[i] = Math.max(top - 30, y0 - (y0 - y1) * vals[i] / scaleMax);
        }
        float shown = Math.min(n - 1, grow * (n - 1));
        Path line = new Path();
        line.moveTo(xs[0], ys[0]);
        int fi = (int) shown;
        for (int i = 1; i <= fi; i++) line.lineTo(xs[i], ys[i]);
        float fr = shown - fi;
        if (fi < n - 1) line.lineTo(xs[fi] + (xs[fi + 1] - xs[fi]) * fr, ys[fi] + (ys[fi + 1] - ys[fi]) * fr);
        stroke.setColor(ink);
        stroke.setStrokeWidth(5);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        c.drawPath(line, stroke);
        stroke.setStrokeJoin(Paint.Join.MITER);
        if (grow >= 1) {
            float ly = ys[n - 1] - (1 - shock) * 40;
            p.setColor(accent);
            c.drawCircle(xs[n - 1], ly, 14, p);
            Item last = l.items.get(n - 1);
            text(c, plainOf(last.number != null && !last.number.isEmpty() ? last.number : String.valueOf((int) vals[n - 1])), xs[n - 1] - 20, ly - 36, 56, black, accentInk(), easeBack(clamp((s - 1.85f * sTempo) / 0.3f)), Paint.Align.RIGHT, W);
        }
        int every = (int) Math.ceil(n / 6.0);
        for (int i = 0; i < n; i++) if (i % every == 0 || i == n - 1) text(c, plainOf(l.items.get(i).label), xs[i], y0 + 46, 24, mono, soft, 1, Paint.Align.CENTER, 160);
        if (!l.sub.isEmpty()) text(c, l.sub, M, H * 0.92f, 36, medium, soft, rise(s - 2 * sTempo, 0), Paint.Align.LEFT, W - 2 * M);
    }

    /** marker-underline-title: the title settles, then a marker stroke draws under the key word */
    private void markerUnderline(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(withKey(mainOrSay(l)), 110, 4, W - 2 * M, ws);
        float lh = size * 1.05f, height = rowsOf(ws) * lh, top = H * 0.44f - height / 2, a = rise(s, 0);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 44, 30, medium, soft, a, Paint.Align.LEFT, W - 2 * M);
        drawWords(c, ws, M, top + (1 - a) * 30, size, ink, a, -1);
        float k = ease(clamp((s - 0.55f) / 0.5f));
        if (k > 0) {
            Paint mk = new Paint(Paint.ANTI_ALIAS_FLAG);
            mk.setStyle(Paint.Style.STROKE);
            mk.setStrokeCap(Paint.Cap.ROUND);
            mk.setColor(accent);
            for (KWord w : ws) {
                if (!w.acc) continue;
                float y = top + w.row * lh + size * 1.02f;
                int steps = 24;
                float px = 0, py = 0;
                for (int j = 0; j <= steps * k; j++) {
                    float t = j / (float) steps;
                    float xx = M + w.x - 6 + (w.w + 12) * t, yy = y + (float) Math.sin(t * 3.2f) * 4 - t * 6;
                    if (j > 0) {
                        mk.setStrokeWidth(10 + 6 * (float) Math.sin(t * Math.PI));
                        c.drawLine(px, py, xx, yy, mk);
                    }
                    px = xx;
                    py = yy;
                }
            }
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + height + 90, 40, medium, soft, rise(s, 0.8f), Paint.Align.LEFT, W - 2 * M);
    }

    /** blur-slide: each word rises out of blur in step, the subtitle overlapping the end */
    private void blurSlide(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 104, 4, W - 2 * M, ws);
        float lh = size * 1.05f, height = rowsOf(ws) * lh, top = H * 0.42f - height / 2;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker).toUpperCase(Locale.US), M, top - 50, 26, mono, accentInk(), rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        for (int i = 0; i < ws.size(); i++) {
            KWord w = ws.get(i);
            float p0 = ease(clamp((s - 0.1f - i * 0.09f) / 0.45f));
            if (p0 <= 0) continue;
            tp.setTypeface(w.acc ? serif : serif);
            tp.setTextSize(size);
            tp.setLetterSpacing(0);
            tp.setColor(withAlpha(w.acc ? accentInk() : ink, p0));
            if (p0 < 0.98f) tp.setMaskFilter(new android.graphics.BlurMaskFilter((1 - p0) * 14 + 0.1f, android.graphics.BlurMaskFilter.Blur.NORMAL));
            c.drawText(w.text, M + w.x, top + w.row * lh + size * 0.82f + (1 - p0) * 40, tp);
            tp.setMaskFilter(null);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + height + 80, 40, medium, soft, rise(s, 0.1f + ws.size() * 0.09f), Paint.Align.LEFT, W - 2 * M);
    }

    /** flying-words: words rush out of a tunnel of rings and speed lines towards the camera */
    private void flyingWords(Canvas c, Line l, float s) {
        List<Item> words = itemsOf(l, 6);
        float cx = W / 2f, cy = H * 0.46f, P = 900;
        for (int k = 0; k < 8; k++) {
            float z = ((k / 8f + s * 0.35f) % 1f) * 3000 - 2600, sc = P / (P - z);
            stroke.setColor(withAlpha(accent, Math.min(0.35f, 0.05f + sc * 0.12f)));
            stroke.setStrokeWidth(1 + sc);
            r.set(cx - 300 * sc, cy - 520 * sc, cx + 300 * sc, cy + 520 * sc);
            c.drawOval(r, stroke);
        }
        stroke.setStrokeWidth(1.5f);
        for (int i = 0; i < 50; i++) {
            double ang = rnd(i, 61) * Math.PI * 2;
            float z = ((rnd(i, 62) + s * 0.6f) % 1f) * 3000 - 2600;
            float sc = P / (P - z), sc2 = P / (P - z + 140), r0 = 160 + rnd(i, 63) * 400;
            stroke.setColor(withAlpha(ink, Math.min(0.7f, sc * 0.25f)));
            c.drawLine(cx + (float) Math.cos(ang) * r0 * sc2, cy + (float) Math.sin(ang) * r0 * sc2 * 1.6f, cx + (float) Math.cos(ang) * r0 * sc, cy + (float) Math.sin(ang) * r0 * sc * 1.6f, stroke);
        }
        float per = 0.42f * sTempo;
        for (int i = 0; i < words.size(); i++) {
            float t = (s - i * per) / (per * 2.4f);
            if (t < 0 || t > 1) continue;
            float z = -2600 + t * 3300, sc = P / (P - z);
            float life = t < 0.2f ? t / 0.2f : t < 0.7f ? 1 : 1 - (t - 0.7f) / 0.3f;
            double ang = rnd(i, 64) * Math.PI * 2;
            float off = 120 * (1 - t);
            int sv = c.save();
            c.translate(cx + (float) Math.cos(ang) * off * sc, cy + (float) Math.sin(ang) * off * sc);
            c.scale(sc, sc);
            text(c, plainOf(words.get(i).label), 0, 30, 80, black, i == words.size() - 1 ? accentInk() : ink, clamp(life), Paint.Align.CENTER, 900);
            c.restoreToCount(sv);
        }
        float end = words.size() * per + per;
        if (s > end) {
            List<KWord> ws = new ArrayList<>();
            float size = layWords(mainOrSay(l), 96, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, cy - rowsOf(ws) * size * 1.05f / 2, size, ink, rise(s - end, 0), -1);
        }
    }

    /** brace-expand: a pair of braces springs apart and the word is revealed between them like a curtain */
    private void braceExpand(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l)));
        float size = Math.min(120, fit(word, black, 120, W - 2 * M - 160));
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        float tw = tp.measureText(word);
        tp.setLetterSpacing(0);
        float cy = H * 0.46f, k = easeBack(clamp((s - 0.2f) / 0.5f));
        float half = (tw / 2 + 30) * Math.max(0, k), bs = 60 + 120 * clamp(k);
        p.setColor(withAlpha(ink, 0.08f));
        for (float y = 40; y < H; y += 40) for (float x = 20; x < W; x += 40) c.drawRect(x, y, x + 2, y + 2, p);
        int sv = c.save();
        c.clipRect(W / 2f - half, 0, W / 2f + half, H);
        text(c, word, W / 2f, cy + size * 0.36f, size, black, ink, 1, Paint.Align.CENTER, W);
        c.restoreToCount(sv);
        tp.setShadowLayer(24, 0, 0, accent);
        text(c, "{", W / 2f - half - bs * 0.2f, cy + bs * 0.34f, bs, mono, accent, rise(s, 0), Paint.Align.RIGHT, 300);
        text(c, "}", W / 2f + half + bs * 0.2f, cy + bs * 0.34f, bs, mono, accent, rise(s, 0), Paint.Align.LEFT, 300);
        tp.clearShadowLayer();
        if (!l.kicker.isEmpty()) text(c, "// " + plainOf(l.kicker), W / 2f, cy - 160, 28, mono, soft, rise(s, 0.6f), Paint.Align.CENTER, W - 2 * M);
        String rest = plainOf(!l.sub.isEmpty() ? l.sub : mainOrSay(l).replaceAll("\\*[^*]+\\*", "")).trim();
        if (!rest.isEmpty()) text(c, rest, W / 2f, cy + 170, 40, medium, soft, rise(s, 0.8f), Paint.Align.CENTER, W - 2 * M);
    }

    /** countdown-arc-scatter: numbers ride a big dial arc, the dial stops and the key number lands as the title */
    private void countdownArc(Canvas c, Line l, float s) {
        String big = plainOf(!l.number.isEmpty() ? l.number : keyWord(mainOrSay(l)));
        float cx = W / 2f, cy = H * 1.05f, R = 760;
        float spin = ease(clamp(s / 1.1f)), scatter = ease(clamp((s - 1.2f) / 0.4f));
        String[] digits = {"9", "8", "7", "6", big, "4", "3", "2", "1"};
        stroke.setColor(withAlpha(ink, 0.12f));
        stroke.setStrokeWidth(1.5f);
        r.set(cx - R - 90, cy - R - 90, cx + R + 90, cy + R + 90);
        c.drawArc(r, 198, 144, false, stroke);
        for (int i = 0; i < digits.length; i++) {
            if (i == 4) continue;
            double ang = -Math.PI / 2 + (i - 4) * 0.2 + (1 - spin) * 1.68;
            float x = cx + (float) Math.cos(ang) * R, y = cy + (float) Math.sin(ang) * R;
            int sv = c.save();
            c.translate(x, y - scatter * 60 * (i % 2 == 1 ? 1 : -1));
            c.rotate((float) Math.toDegrees(ang + Math.PI / 2));
            if (scatter > 0.05f) tp.setMaskFilter(new android.graphics.BlurMaskFilter(scatter * 10, android.graphics.BlurMaskFilter.Blur.NORMAL));
            text(c, digits[i], 0, 30, 90, black, soft, 1 - scatter, Paint.Align.CENTER, 200);
            tp.setMaskFilter(null);
            c.restoreToCount(sv);
        }
        double angK = -Math.PI / 2 + (1 - spin) * 1.68;
        float kx = cx + (float) Math.cos(angK) * R, ky = cy + (float) Math.sin(angK) * R;
        float land = ease(clamp((s - 1.15f) / 0.45f));
        float tx = kx + (W / 2f - kx) * land, ty = ky + (H * 0.4f - ky) * land;
        float size = 90 + (Math.min(200, fit(big, black, 200, W - 2 * M)) - 90) * land;
        int sv = c.save();
        c.translate(tx, ty);
        c.rotate((float) Math.toDegrees((angK + Math.PI / 2) * (1 - land)));
        text(c, big, 0, size * 0.36f, size, black, accentInk(), 1, Paint.Align.CENTER, W);
        c.restoreToCount(sv);
        if (s > 1.1f) {
            String label = plainOf(!l.label.isEmpty() ? l.label : !l.sub.isEmpty() ? l.sub : mainOrSay(l).replaceAll("\\*[^*]+\\*", ""));
            wrap(c, label, M, H * 0.4f + 140, 56, bold, ink, rise(s - 1.4f, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 3);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, H * 0.18f, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** pill-slot-cycle: a sentence with a pill that flips through options like a slot, then resolves */
    private void pillSlot(Canvas c, Line l, float s) {
        String raw = mainOrSay(l);
        String lead = plainOf(raw.replaceAll("\\*[^*]+\\*\\s*$", "")).trim();
        if (lead.isEmpty()) lead = plainOf(raw);
        List<Item> opts = itemsOf(l, 6);
        if (opts.isEmpty()) {
            statement(c, l, s);
            return;
        }
        int n = opts.size();
        float per = 0.45f * sTempo;
        int idx = Math.min(n - 1, (int) (s / per));
        float k = clamp((s - idx * per) / 0.22f), resolve = ease(clamp((s - n * per - 0.2f) / 0.4f));
        float ls = fit(lead, black, 84, W - 2 * M), cy = H * 0.42f, py = cy + 90;
        text(c, lead, W / 2f, cy, ls, black, ink, rise(s, 0) * (1 - resolve), Paint.Align.CENTER, W - 2 * M);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - ls - 30, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        if (resolve < 1) {
            int sv = c.save();
            c.clipRect(0, py - 40, W, py + 132);
            if (idx > 0 && k < 1) drawPill(c, opts.get(idx - 1), py - ease(k) * 110, (1 - k) * (1 - resolve), ease(k) * 0.6f);
            drawPill(c, opts.get(idx), py + (1 - easeBack(k)) * 110, (idx == 0 ? clamp(s / 0.2f) : 1) * (1 - resolve), (1 - k) * 0.66f);
            c.restoreToCount(sv);
        }
        if (resolve > 0) {
            List<KWord> ws = new ArrayList<>();
            float size = layWords(withKey(raw), 76, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, cy - ls + 10, size, ink, resolve, -1);
        }
    }

    private void drawPill(Canvas c, Item it, float y, float a, float rot) {
        if (a <= 0) return;
        String label = plainOf(it.label);
        tp.setTypeface(bold);
        tp.setTextSize(52);
        tp.setLetterSpacing(0);
        float pw = tp.measureText(label) + 140;
        int sv = c.save();
        c.scale(1, Math.max(0.05f, (float) Math.cos(rot)), W / 2f, y + 46);
        p.setColor(withAlpha(surface, a));
        r.set(W / 2f - pw / 2, y, W / 2f + pw / 2, y + 92);
        c.drawRoundRect(r, 46, 46, p);
        tile(c, W / 2f - pw / 2 + 18, y + 16, 60, iconOf(it), a);
        text(c, label, W / 2f - pw / 2 + 96, y + 64, 52, bold, dark ? 0xFF111316 : ink, a, Paint.Align.LEFT, pw);
        c.restoreToCount(sv);
    }

    /** paper-title-card: each word is pressed onto the page, the key word in accent with an underline */
    private void paperTitle(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(withKey(mainOrSay(l)), 96, 4, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float lh = size * 1.05f, height = rowsOf(ws) * lh, top = H * 0.44f - height / 2;
        KWord key = null;
        for (int i = 0; i < ws.size(); i++) {
            KWord w = ws.get(i);
            if (w.acc && key == null) key = w;
            float p0 = ease(clamp((s - 0.1f - i * 0.13f) / 0.3f));
            if (p0 <= 0) continue;
            float sc = 1 + 0.6f * (1 - p0), wx = M + w.x, wy = top + w.row * lh;
            int sv = c.save();
            c.scale(sc, sc, wx + w.w / 2, wy + size / 2);
            tp.setTypeface(w.acc ? serif : black);
            tp.setTextSize(size);
            tp.setLetterSpacing(w.acc ? 0 : headSpacing);
            tp.setColor(withAlpha(w.acc ? accentInk() : ink, p0));
            if (p0 < 0.98f) tp.setMaskFilter(new android.graphics.BlurMaskFilter((1 - p0) * 8 + 0.1f, android.graphics.BlurMaskFilter.Blur.NORMAL));
            c.drawText(w.text, wx, wy + size * 0.82f, tp);
            tp.setMaskFilter(null);
            tp.setLetterSpacing(0);
            c.restoreToCount(sv);
        }
        if (key != null) {
            float u = ease(clamp((s - 0.15f - ws.size() * 0.13f) / 0.35f));
            float kx = M + key.x, ky = top + key.row * lh + size * 1.05f;
            p.setColor(accent);
            c.drawRect(kx + key.w / 2 - key.w / 2 * u, ky, kx + key.w / 2 + key.w / 2 * u, ky + 6, p);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, top + height + 90, 40, medium, soft, rise(s, 0.3f + ws.size() * 0.13f), Paint.Align.CENTER, W - 2 * M);
    }

    /** deck-deal-flyin: cards are dealt from a deck into a grid, faster and faster */
    private void deckDeal(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 6);
        int n = items.size();
        float cw = (W - 2 * M - 24) / 2f, ch = 190, deckX = W / 2f - cw / 2, deckY = H * 0.82f;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float t0 = 0.5f + 0.22f * (1 - (float) Math.pow(1 - i / (float) n, 1.5)) * n * 0.6f;
            float k = ease(clamp((s - t0) / 0.3f));
            float gx = M + (i % 2) * (cw + 24), gy = top + (i / 2) * (ch + 24);
            float x = deckX + (gx - deckX) * k, y = deckY - i * 4 + (gy - deckY + i * 4) * k;
            int sv = c.save();
            c.rotate((float) Math.toDegrees((1 - k) * 0.18f * (i % 2 == 1 ? 1 : -1)), x + cw / 2, y + ch / 2);
            cardBox(c, x, y, cw, ch, 22, 1);
            if (k > 0.5f) {
                tile(c, x + 20, y + 20, 56, iconOf(it), k);
                text(c, plainOf(it.label), x + 20, y + 130, 34, black, ink, k, Paint.Align.LEFT, cw - 40);
                if (!subOf(it).isEmpty()) text(c, subOf(it), x + 20, y + 166, 24, medium, soft, k, Paint.Align.LEFT, cw - 40);
            }
            c.restoreToCount(sv);
        }
    }

    /** list-stack-press: cards fly up and stack; each landing presses the stack, and a counter ticks */
    private void listPress(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        int n = items.size();
        float beat = 0.4f * sTempo, cw = W - 2 * M, ch = 130, base = H * 0.78f;
        int landed = 0;
        for (int i = 0; i < n; i++) if (s > 0.3f + i * beat + 0.3f) landed = i + 1;
        float lastLand = 0.3f + (landed - 1) * beat + 0.3f;
        float pk = clamp((s - lastLand) / 0.27f);
        float press = landed > 0 ? (float) Math.sin(pk * Math.PI) * 6 * (1 - pk) : 0;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float t0 = 0.3f + i * beat, k = ease(clamp((s - t0) / 0.3f));
            if (k <= 0) continue;
            float y = base - (i + 1) * (ch + 16) + (1 - k) * 600 + (i < landed - 1 ? press : 0);
            int sv = c.save();
            c.rotate((float) Math.toDegrees((1 - k) * (i % 2 == 1 ? 0.035f : -0.035f)), W / 2f, y + ch / 2);
            float sc = 1 + 0.06f * (1 - k);
            c.scale(sc, sc, W / 2f, y + ch / 2);
            cardBox(c, M, y, cw, ch, 24, 1);
            tile(c, M + 24, y + 30, 70, iconOf(it), 1);
            text(c, plainOf(it.label), M + 120, y + 78, 40, black, ink, 1, Paint.Align.LEFT, cw - 260);
            p.setColor(accent);
            c.drawRect(M, y + ch - 8, M + cw * ease(clamp((s - t0 - 0.35f) / 0.3f)), y + ch - 2, p);
            c.restoreToCount(sv);
        }
        text(c, String.valueOf(landed), W - M, 210, 140, black, accentInk(), rise(s, 0), Paint.Align.RIGHT, 300);
        text(c, plainOf(l.kicker.isEmpty() ? "done" : l.kicker), W - M, 250, 28, mono, soft, rise(s, 0), Paint.Align.RIGHT, 400);
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 70, 3, W - 2 * M - 220, ws);
        drawWords(c, ws, M, 140, size, ink, rise(s, 0), -1);
        if (n > 0 && s > 0.3f + n * beat + 0.4f) {
            float gx = (s - 0.3f - n * beat - 0.4f) / 0.6f * (W + 400) - 200;
            p.setShader(new LinearGradient(gx - 120, 0, gx + 120, 0, new int[]{0x00FFFFFF, 0x1FFFFFFF, 0x00FFFFFF}, null, Shader.TileMode.CLAMP));
            c.drawRect(0, base - n * (ch + 16), W, base, p);
            p.setShader(null);
        }
    }

    /** radial-wave: a grid of dots ripples out from the centre, leaving the number or idea in the middle */
    private void radialWave(Canvas c, Line l, float s) {
        int cols = 11, rows = 19;
        float gx = W / (cols + 1f), gy = H / (rows + 1f), cx = W / 2f, cy = H * 0.46f;
        for (int r0 = 1; r0 <= rows; r0++) for (int c0 = 1; c0 <= cols; c0++) {
            float x = c0 * gx, y = r0 * gy;
            float d = (float) Math.hypot(x - cx, y - cy) / 900;
            float p1 = clamp((s - 0.1f - d * 1.1f) / 0.35f), p2 = clamp((s - 1.6f - (1.3f - d) * 0.9f) / 0.35f);
            float pulse = (float) Math.sin(p1 * Math.PI) * 0.5f + (float) Math.sin(p2 * Math.PI) * 0.4f;
            float sc = p1 > 0 ? 1 + pulse : 0;
            if (sc <= 0) continue;
            p.setColor(withAlpha(pulse > 0.15f ? accent : ink, 0.25f + 0.6f * pulse));
            c.drawCircle(x, y, 5 * sc, p);
        }
        p.setShader(new RadialGradient(cx, cy, 300, new int[]{withAlpha(bg, 0.95f), withAlpha(bg, 0.95f), withAlpha(bg, 0)}, new float[]{0, 0.1f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(0, cy - 300, W, cy + 300, p);
        p.setShader(null);
        if (!l.number.isEmpty()) {
            String big = plainOf(l.number);
            float size = Math.min(190, fit(big, black, 190, W - 2 * M));
            text(c, countUp(big, ease(clamp((s - 0.4f) / 1.0f))), cx, cy + size * 0.36f, size, black, accentInk(), rise(s, 0.3f), Paint.Align.CENTER, W);
            wrap(c, plainOf(!l.label.isEmpty() ? l.label : mainOrSay(l)), M, cy + size * 0.6f, 48, bold, ink, rise(s, 0.7f), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        } else {
            List<KWord> ws = new ArrayList<>();
            float size = layWords(mainOrSay(l), 88, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, cy - rowsOf(ws) * size * 1.05f / 2, size, ink, rise(s, 0.4f), -1);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, cy - 250, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** document-typewriter-reveal: a document window writes itself behind a single accent pen tip */
    private void docTypewriter(Canvas c, Line l, float s) {
        List<Item> lines = itemsOf(l, 6);
        float wx = M - 10, wy = H * 0.2f, ww = W - 2 * M + 20, wh = H * 0.62f, a = rise(s, 0);
        Paint win = new Paint(Paint.ANTI_ALIAS_FLAG);
        win.setColor(withAlpha(0xFFF7F5EF, a));
        win.setShadowLayer(60, 0, 0, withAlpha(accent, 0.4f * a));
        r.set(wx, wy, wx + ww, wy + wh);
        c.drawRoundRect(r, 26, 26, win);
        Path bar = new Path();
        bar.addRoundRect(new RectF(wx, wy, wx + ww, wy + 56), new float[]{26, 26, 26, 26, 0, 0, 0, 0}, Path.Direction.CW);
        p.setColor(withAlpha(0xFFEBE7DD, a));
        c.drawPath(bar, p);
        int[] dots = {0xFFFF5F57, 0xFFFEBC2E, 0xFF28C840};
        for (int i = 0; i < 3; i++) {
            p.setColor(withAlpha(dots[i], a));
            c.drawCircle(wx + 30 + i * 24, wy + 28, 7, p);
        }
        List<String> texts = new ArrayList<>();
        texts.add(plainOf(mainOrSay(l)));
        for (Item it : lines) texts.add(plainOf(it.label) + (it.sub != null && !it.sub.isEmpty() ? " — " + it.sub : ""));
        float y = wy + 130, per = 0.32f * sTempo;
        for (int i = 0; i < texts.size(); i++) {
            float size = i == 0 ? 52 : 32;
            Typeface tf = i == 0 ? black : medium;
            float k = clamp((s - 0.3f - i * per) / per);
            if (k > 0) {
                tp.setTypeface(tf);
                tp.setTextSize(size);
                tp.setLetterSpacing(0);
                float tw = Math.min(ww - 80, tp.measureText(texts.get(i)));
                if (i == 0 && k >= 1) {
                    p.setColor(withAlpha(accent, 0.25f * ease(clamp((s - 0.3f - per) / 0.3f))));
                    c.drawRect(wx + 36, y - size * 0.85f, wx + 44 + tw, y + size * 0.25f, p);
                }
                int sv = c.save();
                c.clipRect(wx + 40, y - size, wx + 44 + tw * k, y + size * 0.4f);
                text(c, texts.get(i), wx + 40, y, size, tf, i == 0 ? 0xFF15161A : 0xFF3B3D44, 1, Paint.Align.LEFT, ww - 80);
                c.restoreToCount(sv);
                if (k < 1) {
                    p.setColor(accent);
                    c.drawRect(wx + 42 + tw * k, y - size * 0.85f, wx + 46 + tw * k, y + size * 0.15f, p);
                }
            }
            y += size * 1.9f;
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), wx + ww / 2, wy + 37, 22, medium, 0x8C141414, a, Paint.Align.CENTER, ww - 200);
    }

    /* ---------- video-shotcraft ports, batch 4: effects, interaction and openings ---------- */

    private static final String[] ICONS = {"video", "chat", "star", "chart", "rocket", "users", "check", "sparkle"};
    private static final int DARK_INK = 0xFF111316;

    private int panelFill() {
        return dark ? mix(bg, 0xFFFFFFFF, 0.08f) : 0xFFFFFFFF;
    }

    private void blurText(float radius) {
        tp.setMaskFilter(radius > 0.3f ? new android.graphics.BlurMaskFilter(radius, android.graphics.BlurMaskFilter.Blur.NORMAL) : null);
    }

    private void roundFill(Canvas c, float x, float y, float w, float h, float rad, int color) {
        p.setColor(color);
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, rad, rad, p);
    }

    private void shadowFill(Canvas c, float x, float y, float w, float h, float rad, int color, float blur, float dy) {
        Paint sp = new Paint(Paint.ANTI_ALIAS_FLAG);
        sp.setColor(color);
        if (blur > 0) sp.setShadowLayer(blur, 0, dy, 0x66000000);
        r.set(x, y, x + w, y + h);
        c.drawRoundRect(r, rad, rad, sp);
    }

    private void pointer(Canvas c, float x, float y, float sc) {
        Path a = new Path();
        a.moveTo(x, y);
        a.lineTo(x, y + 46 * sc);
        a.lineTo(x + 12 * sc, y + 34 * sc);
        a.lineTo(x + 22 * sc, y + 54 * sc);
        a.lineTo(x + 30 * sc, y + 50 * sc);
        a.lineTo(x + 20 * sc, y + 31 * sc);
        a.lineTo(x + 36 * sc, y + 31 * sc);
        a.close();
        p.setColor(0xFFFFFFFF);
        c.drawPath(a, p);
        stroke.setColor(DARK_INK);
        stroke.setStrokeWidth(3);
        c.drawPath(a, stroke);
    }

    private void corners(Canvas c, float cx, float cy, float w, float h, float arm, int color, float width) {
        Paint b = new Paint(Paint.ANTI_ALIAS_FLAG);
        b.setStyle(Paint.Style.STROKE);
        b.setStrokeCap(Paint.Cap.ROUND);
        b.setStrokeJoin(Paint.Join.ROUND);
        b.setColor(color);
        b.setStrokeWidth(width);
        int[][] ds = {{-1, -1}, {1, -1}, {-1, 1}, {1, 1}};
        for (int[] d : ds) {
            float x = cx + d[0] * w / 2, y = cy + d[1] * h / 2;
            Path pa = new Path();
            pa.moveTo(x, y - d[1] * arm);
            pa.lineTo(x, y);
            pa.lineTo(x - d[0] * arm, y);
            c.drawPath(pa, b);
        }
    }

    /** score-slam: a score card hangs in front of the lens, slams onto the screen, and the impact shakes the frame */
    private void scoreSlam(Canvas c, Line l, float s) {
        String big = plainOf(!l.number.isEmpty() ? l.number : keyWord(mainOrSay(l)));
        float hit = 0.5f, k = s < 0.28f ? 0 : clamp((s - 0.28f) / (hit - 0.28f)), fall = k * k * k, after = s - hit;
        float spring = after > 0 ? 1 + 0.035f * (float) Math.exp(-after / 0.12f) * (float) Math.cos(after * 30) - 0.035f * (float) Math.exp(-after / 0.05f) : 0.965f;
        float sc = s < hit ? 2.6f - 1.635f * fall : spring;
        float shake = after > 0 ? 18 * (float) Math.exp(-after / 0.07f) * (float) Math.sin(after * 90) : 0;
        float cw = W - 2 * M, ch = 330, cx = W / 2f, cy = H * 0.36f;
        int sv = c.save();
        c.translate(0, shake);
        if (after > 0 && after < 0.6f) {
            float rr = easeOut3(clamp(after / 0.45f)) * 520;
            stroke.setColor(withAlpha(accent, 0.8f * (1 - clamp(after / 0.6f))));
            stroke.setStrokeWidth(10 * (1 - clamp(after / 0.6f)) + 1);
            c.drawCircle(cx, cy, rr, stroke);
            for (int i = 0; i < 16; i++) {
                double a = rnd(i, 71) * Math.PI * 2;
                float sp = 300 + rnd(i, 72) * 500, tt = clamp(after / 0.55f);
                float x = cx + (float) Math.cos(a) * sp * easeOut3(tt), y = cy + (float) Math.sin(a) * sp * easeOut3(tt) + 400 * tt * tt;
                p.setColor(withAlpha(i % 3 != 0 ? accent : 0xFFFFFFFF, 1 - tt));
                int s2 = c.save();
                c.translate(x, y);
                c.rotate((float) Math.toDegrees(a + tt * 6));
                c.drawRect(-7, -3, 7 + rnd(i, 73) * 16, 3, p);
                c.restoreToCount(s2);
            }
        }
        int s3 = c.save();
        c.scale(sc, sc, cx, cy);
        c.rotate(s < hit ? (float) Math.toDegrees(0.09f * (1 - fall)) : 0, cx, cy);
        shadowFill(c, cx - cw / 2, cy - ch / 2, cw, ch, 30, withAlpha(panelFill(), clamp(s / 0.2f)), 50, 20);
        stroke.setColor(withAlpha(accent, 0.6f));
        stroke.setStrokeWidth(2);
        c.drawRoundRect(r, 30, 30, stroke);
        float second = after > 0.1f ? 1 + 0.16f * (float) Math.exp(-(after - 0.1f) / 0.08f) : 1;
        float size = Math.min(170, fit(big, black, 170, cw - 80));
        int s4 = c.save();
        c.scale(second, second, cx, cy + 20);
        if (s < hit) blurText(10 * (1 - fall));
        text(c, big, cx, cy + 20 + size * 0.36f, size, black, accentInk(), 1, Paint.Align.CENTER, cw);
        blurText(0);
        c.restoreToCount(s4);
        if (!l.label.isEmpty()) text(c, plainOf(l.label), cx, cy + ch / 2 - 30, 30, bold, soft, 1, Paint.Align.CENTER, cw - 60);
        c.restoreToCount(s3);
        if (!l.kicker.isEmpty() && after > 0.15f) {
            float ka = ease(clamp((after - 0.15f) / 0.25f));
            String kk = plainOf(l.kicker).toUpperCase(Locale.US);
            tp.setTypeface(mono);
            tp.setTextSize(24);
            tp.setLetterSpacing(0);
            float kw = tp.measureText(kk) + 40;
            roundFill(c, cx - kw / 2, cy - ch / 2 - 22 - (1 - ka) * 20, kw, 44, 22, withAlpha(accent, ka));
            text(c, kk, cx, cy - ch / 2 + 8 - (1 - ka) * 20, 24, mono, onAccent(), ka, Paint.Align.CENTER, kw);
        }
        c.restoreToCount(sv);
        if (after > 0 && after < 0.07f) {
            p.setColor(withAlpha(0xFFFFFFFF, 0.45f * (1 - after / 0.07f)));
            c.drawRect(0, 0, W, H, p);
        }
        String title = !l.number.isEmpty() ? mainOrSay(l) : l.sub;
        if (!title.isEmpty() && after > 0.35f) {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(title, 64, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            float ra = rise(after - 0.35f, 0);
            drawWords(c, ws, M, cy + ch / 2 + 90 + (1 - ra) * 30, ts, ink, ra, -1);
        }
        if (!l.number.isEmpty() && !l.sub.isEmpty() && after > 0.8f) text(c, l.sub, W / 2f, H * 0.86f, 36, medium, soft, rise(after - 0.8f, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** scan-bracket-sweep: a document lands, corner brackets close in, and a band of light reads it */
    private void scanBracket(Canvas c, Line l, float s) {
        List<Item> rows = itemsOf(l, 7);
        float dw = W - 2 * M, dh = 200 + rows.size() * 78, dx = M, dy = H * 0.5f - dh / 2;
        float land = easeBack(clamp((s - 0.1f) / 0.4f));
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, dy - 110, 30, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        int sv = c.save();
        float ds = 0.9f + 0.1f * land;
        c.scale(ds, ds, W / 2f, H / 2f);
        shadowFill(c, dx, dy, dw, dh, 18, withAlpha(panelFill(), clamp(land)), 40 * clamp(land) + 0.1f, 18 * land);
        c.restoreToCount(sv);
        float ta = clamp(land);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 52, 2, dw - 80, ws);
        drawWords(c, ws, dx + 40, dy + 44, ts, ink, ta, -1);
        float y0 = dy + 64 + rowsOf(ws) * ts * 1.05f;
        p.setColor(withAlpha(ink, 0.15f * ta));
        c.drawRect(dx + 40, y0 - 14, dx + dw - 40, y0 - 12, p);
        float sp = s - 0.75f, per = 0.55f * sTempo;
        int passes = 4;
        float u = clamp(sp / (per * passes)), ph = sp > 0 ? Math.min(passes, sp / per) : 0;
        int leg = (int) Math.floor(Math.min(ph, passes - 0.0001f));
        float frac = ph - leg;
        int dir = leg % 2 == 0 ? 1 : -1;
        float pos = sp <= 0 || u >= 1 ? -1 : dir > 0 ? (1 - (float) Math.cos(frac * Math.PI)) / 2 : (1 + (float) Math.cos(frac * Math.PI)) / 2;
        float vel = (float) Math.sin(frac * Math.PI), by = dy + pos * dh;
        for (int i = 0; i < rows.size(); i++) {
            Item it = rows.get(i);
            float ry = y0 + 40 + i * 78;
            float lit = pos >= 0 ? clamp(1 - Math.abs(by - ry + 14) / 70) : 0;
            if (lit > 0) {
                p.setColor(withAlpha(accent, 0.18f * lit));
                c.drawRect(dx + 20, ry - 46, dx + dw - 20, ry + 18, p);
            }
            text(c, plainOf(it.label), dx + 40, ry, 32, bold, ink, ta, Paint.Align.LEFT, dw * 0.6f);
            String right = subOf(it);
            if (!right.isEmpty()) text(c, right, dx + dw - 40, ry, 28, mono, lit > 0.3f ? accentInk() : soft, ta, Paint.Align.RIGHT, dw * 0.35f);
            p.setColor(withAlpha(ink, 0.07f * ta));
            c.drawRect(dx + 40, ry + 22, dx + dw - 40, ry + 23.5f, p);
        }
        if (pos >= 0) {
            int s2 = c.save();
            c.clipRect(dx, dy, dx + dw, dy + dh);
            float trail = 30 + 160 * vel;
            p.setShader(new LinearGradient(0, by, 0, by - dir * trail, withAlpha(accent, 0.35f), withAlpha(accent, 0), Shader.TileMode.CLAMP));
            c.drawRect(dx, Math.min(by, by - dir * trail), dx + dw, Math.max(by, by - dir * trail), p);
            p.setShader(null);
            Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
            line.setColor(mix(accent, 0xFFFFFFFF, 0.5f));
            line.setShadowLayer(24, 0, 0, accent);
            c.drawRect(dx, by - 1.5f, dx + dw, by + 1.5f, line);
            c.restoreToCount(s2);
        }
        float bk = easeBack(clamp((s - 0.35f) / 0.35f));
        if (bk > 0) {
            float off = 40 * (1 - bk) - 14;
            corners(c, dx + dw / 2, dy + dh / 2, dw + 2 * off, dh + 2 * off, 60, withAlpha(ink, clamp(bk * 2)), 5);
        }
    }

    /** corner-spotlight-reveal: from the dark, a spotlight in the top corner grows until the slide is lit */
    private void spotlightReveal(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 96, 4, W - 2 * M, ws);
        float top = H * 0.3f, height = rowsOf(ws) * size * 1.05f;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 40, 30, medium, accentInk(), 1, Paint.Align.LEFT, W - 2 * M);
        drawWords(c, ws, M, top, size, ink, 1, -1);
        int n = Math.min(4, l.items.size());
        for (int i = 0; i < n; i++) {
            Item it = l.items.get(i);
            float y = top + height + 60 + i * 120;
            cardBox(c, M, y, W - 2 * M, 100, 22, 1);
            tile(c, M + 18, y + 18, 64, iconOf(it), 1);
            text(c, plainOf(it.label), M + 104, y + 62, 34, bold, ink, 1, Paint.Align.LEFT, W - 2 * M - 140);
        }
        if (n == 0 && !l.sub.isEmpty()) text(c, l.sub, M, top + height + 70, 40, medium, soft, 1, Paint.Align.LEFT, W - 2 * M);
        // The light opens from the top-left corner until its clear middle covers the far corner too
        // (it stopped at 1700 px, short of the 2200 px diagonal, so the bottom of the frame stayed dark)
        float open = ease(clamp((s - 0.15f) / (1.5f * sTempo)));
        if (open >= 1) return;
        float far = (float) Math.hypot(W, H) / 0.55f, rr = 60 + open * far;
        int night = dark ? 0xFF050506 : 0xFF0C0D10;
        p.setShader(new RadialGradient(0, 0, rr, new int[]{withAlpha(night, 0), withAlpha(night, 0), withAlpha(night, 0.97f)}, new float[]{0, 0.55f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        {
            p.setShader(new RadialGradient(0, 0, rr * 0.6f, 0x1FFFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
        }
        p.setShader(null);
    }

    /** riso-misregistration-hit: the title slams in and splits into two ink plates that wobble, then snap into register */
    private void risoHit(Canvas c, Line l, float s) {
        float sx = W * 0.72f, sy = H * 0.36f, R = 240, roll = ease(clamp(s / 0.5f));
        p.setColor(withAlpha(accent2, 0.85f));
        for (float y = -R; y <= R; y += 18) for (float x = -R; x <= R; x += 18) {
            float d = (float) Math.hypot(x, y) / R;
            if (d > 1 || sy + y > sy - R + roll * 2 * R) continue;
            c.drawCircle(sx + x, sy + y, 7.5f * (1 - d * 0.75f), p);
        }
        List<KWord> ws = new ArrayList<>();
        float size = layWords(plainOf(mainOrSay(l)).toUpperCase(Locale.US), 150, 4, W - 2 * M, ws);
        float top = H * 0.32f, height = rowsOf(ws) * size * 1.05f;
        float hit = 0.55f, a = s - hit, inK = clamp((s - 0.3f) / (hit - 0.3f));
        if (inK <= 0) return;
        float sc = a < 0 ? 1.4f - 0.4f * inK * inK : 1 + (a < 0.13f ? 0.012f * (float) Math.sin(a / 0.13f * Math.PI) : 0);
        float snapAt = 1.45f * sTempo;
        float wob = a > 0 && s < snapAt ? 22 * (float) Math.cos(a * 24) * (float) Math.exp(-a / 0.45f) + 9 : 0;
        int sv = c.save();
        c.scale(sc, sc, W / 2f, top + height / 2);
        if (wob != 0) {
            tp.setXfermode(new android.graphics.PorterDuffXfermode(dark ? android.graphics.PorterDuff.Mode.SCREEN : android.graphics.PorterDuff.Mode.MULTIPLY));
            drawWords(c, ws, M - wob, top - wob * 0.25f, size, accent, 1, -1);
            drawWords(c, ws, M + wob, top + wob * 0.25f, size, accent2, 1, -1);
            tp.setXfermode(null);
        } else drawWords(c, ws, M, top, size, ink, inK, -1);
        c.restoreToCount(sv);
        if (s >= snapAt) {
            float st = easeBack(clamp((s - snapAt) / 0.25f)), cx = W - M - 90, cy = top + height + 120;
            int s2 = c.save();
            c.translate(cx, cy);
            c.rotate(-11.5f);
            c.scale(1.6f - 0.6f * st, 1.6f - 0.6f * st);
            stroke.setColor(withAlpha(accent2, clamp(st * 1.5f)));
            stroke.setStrokeWidth(5);
            c.drawCircle(0, 0, 80, stroke);
            stroke.setStrokeWidth(2);
            c.drawCircle(0, 0, 66, stroke);
            text(c, plainOf(l.kicker.isEmpty() ? "on point" : l.kicker).toUpperCase(Locale.US), 0, 10, 22, mono, accent2, clamp(st * 1.5f), Paint.Align.CENTER, 130);
            c.restoreToCount(s2);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, H * 0.86f, 38, medium, soft, rise(s - snapAt, 0), Paint.Align.LEFT, W - 2 * M - 200);
    }

    /** reticle-lock-on: corner brackets fly in from off screen, overshoot, and bite onto one card */
    private void reticleLock(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        float gap = 22, cw = (W - 2 * M - gap) / 2, ch = 200, lock = 1.45f;
        int target = Math.min(items.size() - 1, 1);
        boolean locked = s >= lock;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float x = M + (i % 2) * (cw + gap), y = top + (i / 2) * (ch + gap);
            float a = rise(s, 0.1f + i * 0.05f) * (locked && i != target ? 0.45f : 1);
            cardBox(c, x, y, cw, ch, 22, a);
            tile(c, x + 20, y + 20, 60, iconOf(it), a);
            text(c, plainOf(it.label), x + 20, y + 130, 32, black, ink, a, Paint.Align.LEFT, cw - 40);
            if (!subOf(it).isEmpty()) text(c, subOf(it), x + 20, y + 168, 24, medium, soft, a, Paint.Align.LEFT, cw - 40);
        }
        float tx = M + (target % 2) * (cw + gap), ty = top + (target / 2) * (ch + gap);
        float fly = easeOut3(clamp((s - 0.45f) / 0.35f)), shr = clamp((s - 0.65f) / 0.8f);
        float zoom = shr < 0.6f ? 2.2f - 1.26f * ease(shr / 0.6f) : 0.94f + 0.06f * ease((shr - 0.6f) / 0.4f);
        float pulse = locked ? 1 - 0.04f * (float) Math.sin(clamp((s - lock) / 0.15f) * Math.PI) : 1;
        if (fly > 0) {
            float w = cw * zoom * pulse + 24, h = ch * zoom * pulse + 24;
            float cx = tx + cw / 2 + (1 - fly) * 500, cy = ty + ch / 2 + (1 - fly) * 700;
            if (locked) {
                stroke.setColor(withAlpha(accent, 0.9f));
                stroke.setStrokeWidth(3);
                r.set(tx, ty, tx + cw, ty + ch);
                c.drawRoundRect(r, 22, 22, stroke);
            }
            corners(c, cx, cy, w, h, 34, 0xFFFFFFFF, 9);
            corners(c, cx, cy, w, h, 34, accent, 5);
            stroke.setColor(withAlpha(accent, 0.6f));
            stroke.setStrokeWidth(2);
            c.drawLine(cx - 12, cy, cx + 12, cy, stroke);
            c.drawLine(cx, cy - 12, cx, cy + 12, stroke);
        }
        if (locked) {
            float pa = easeBack(clamp((s - lock - 0.05f) / 0.3f));
            String label = "● " + plainOf(items.get(target).label);
            tp.setTypeface(bold);
            tp.setTextSize(26);
            tp.setLetterSpacing(0);
            float pw = tp.measureText(label) + 44;
            float px = Math.min(W - M - pw, Math.max(M, tx + cw / 2 - pw / 2)), py = ty - 70 + (1 - pa) * 14;
            roundFill(c, px, py, pw, 50, 25, withAlpha(DARK_INK, clamp(pa)));
            text(c, label, px + 22, py + 34, 26, bold, 0xFFFFFFFF, clamp(pa), Paint.Align.LEFT, pw);
        }
    }

    /** hit-counter: cards slam into slots one by one; every hit freezes the frame, pops a number and bumps a combo */
    private void hitCombo(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        float beat = 0.62f * sTempo, first = 0.45f, t = s;
        for (int i = 0; i < n; i++) {
            float h = first + i * beat + 0.3f;
            if (s > h) t -= Math.min(s - h, 0.066f);
        }
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 70, 3, W - 2 * M - 200, ws);
        drawWords(c, ws, M, 150, size, ink, rise(s, 0), -1);
        int hits = 0;
        float slotH = 170, gap = 34, y0 = H * 0.36f;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float y = y0 + i * (slotH + gap);
            stroke.setPathEffect(new android.graphics.DashPathEffect(new float[]{10, 10}, 0));
            stroke.setColor(withAlpha(ink, 0.25f));
            stroke.setStrokeWidth(2);
            r.set(M, y, W - M, y + slotH);
            c.drawRoundRect(r, 24, 24, stroke);
            stroke.setPathEffect(null);
            text(c, String.format(Locale.US, "%02d", i + 1), M + 24, y + 40, 22, mono, soft, 1, Paint.Align.LEFT, 80);
            float t0 = first + i * beat, k = clamp((t - t0) / 0.3f);
            if (k <= 0) continue;
            float land = t - t0 - 0.3f;
            if (land >= 0) hits = i + 1;
            float fall = k * k, sq = land >= 0 ? 0.12f * (float) Math.exp(-land / 0.06f) : 0;
            float cy = y - (1 - fall) * 600;
            int sv = c.save();
            c.scale(1 + sq, land >= 0 ? 1 - sq : 1 + 0.15f * (1 - fall), W / 2f, cy + slotH);
            shadowFill(c, M, cy, W - 2 * M, slotH, 24, land >= 0 && land < 0.05f ? 0xFFFFFFFF : dark ? mix(surface, bg, 0.1f) : 0xFFFFFFFF, 30, 12);
            c.restoreToCount(sv);
            tile(c, M + 28, cy + 45, 80, iconOf(it), 1);
            text(c, plainOf(it.label), M + 136, cy + 100, 40, black, dark ? DARK_INK : ink, 1, Paint.Align.LEFT, W - 2 * M - 170);
            if (land >= 0 && land < 0.6f) {
                float rr = easeOut3(clamp(land / 0.4f)) * 360;
                stroke.setColor(withAlpha(0xFFFFFFFF, 1 - clamp(land / 0.4f)));
                stroke.setStrokeWidth(6);
                r.set(W / 2f - rr, y + slotH - rr * 0.3f, W / 2f + rr, y + slotH + rr * 0.3f);
                c.drawOval(r, stroke);
            }
            if (land >= 0) {
                String dmg = plainOf(it.number == null || it.number.isEmpty() ? "+1" : it.number);
                float da = land < 0.9f ? 1 : 1 - clamp((land - 0.9f) / 0.3f);
                int s2 = c.save();
                c.translate(W - M - 30, y - 10 - easeOut3(clamp(land / 0.5f)) * 50);
                c.skew(-0.2f, 0);
                text(c, dmg, 4, 4, 58, black, 0x99000000, da, Paint.Align.RIGHT, 300);
                text(c, dmg, 0, 0, 58, black, accentInk(), da, Paint.Align.RIGHT, 300);
                c.restoreToCount(s2);
            }
        }
        if (hits > 0) {
            float lastHit = first + (hits - 1) * beat + 0.3f, pop = 1 + 0.3f * (float) Math.exp(-(t - lastHit) / 0.1f);
            int s2 = c.save();
            c.translate(W - M, 230);
            c.scale(pop, pop);
            c.skew(-0.2f, 0);
            text(c, "×" + hits, 0, 0, 90 + hits * 25, black, accentInk(), 1, Paint.Align.RIGHT, 400);
            c.restoreToCount(s2);
            for (int k2 = 0; k2 < n; k2++) {
                p.setColor(k2 < hits ? accent : withAlpha(ink, 0.15f));
                float bx = W - M - (n - k2) * 46 + 6;
                c.drawRect(bx, 260, bx + 40, 270, p);
            }
        }
        if (!l.sub.isEmpty() && hits == n) text(c, l.sub, M, H * 0.92f, 38, bold, ink, rise(t - (first + (n - 1) * beat + 0.6f), 0), Paint.Align.LEFT, W - 2 * M);
    }

    /** aurora-bloom-bg-flip: a soft aurora rises on a pale stage, the stage drops to dark, and the line changes */
    private void auroraFlip(Canvas c, Line l, float s) {
        float flipAt = 1.05f * sTempo, f = ease(clamp((s - flipAt) / 0.35f));
        int light = dark ? 0xFFECEBE6 : mix(bg, 0xFFFFFFFF, 0.4f), night = dark ? bg : 0xFF101114;
        c.drawColor(mix(light, night, f));
        float rise0 = ease(clamp(s / 1.0f));
        int[] cols = {accent, accent2, mix(accent, accent2, 0.5f)};
        float[] xs = {0.35f, 0.6f, 0.5f}, ds = {0, 0.12f, 0.25f}, rs = {420, 300, 360};
        for (int i = 0; i < 3; i++) {
            float bx = W * xs[i] + (float) Math.sin(s * 0.8f + i) * 40, by = H * (1.15f - 0.55f * rise0) + ds[i] * 200 + (float) Math.cos(s * 0.6f + i) * 30;
            float rr = rs[i] * (1 - 0.06f * f);
            p.setShader(new RadialGradient(bx, by, rr, withAlpha(cols[i], 0.7f - 0.25f * f), withAlpha(cols[i], 0), Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
        }
        p.setShader(null);
        String A = plainOf(!l.kicker.isEmpty() ? l.kicker : !l.sub.isEmpty() ? l.sub : "Before");
        float out = clamp((s - flipAt + 0.25f) / 0.3f);
        if (out < 1) {
            List<KWord> ws = new ArrayList<>();
            float sz = layWords(A, 92, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            blurText(out * 16);
            drawWords(c, ws, M, H * 0.42f - rowsOf(ws) * sz * 1.05f / 2 - out * 30 - s * 6, sz, 0xFF15161A, rise(s, 0) * (1 - out), -1);
            blurText(0);
        }
        float inK = ease(clamp((s - flipAt - 0.3f) / 0.45f));
        if (inK > 0) {
            int col = mix(accent, 0xFFF6F5F0, ease(clamp((s - flipAt - 0.6f) / 0.5f)));
            List<KWord> ws = new ArrayList<>();
            float sz = layWords(plainOf(mainOrSay(l)), 104, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            blurText((1 - inK) * 16);
            drawWords(c, ws, M, H * 0.42f - rowsOf(ws) * sz * 1.05f / 2 + (1 - inK) * 12, sz, col, inK, -1);
            blurText(0);
        }
    }

    /** chip-grid-single-select: options land, a cursor taps one, it turns solid, the rest fade, the answer rises */
    private void chipSelect(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        int n = items.size();
        if (n == 0) return;
        int pick = -1;
        for (int i = 0; i < n; i++) if (pick < 0 && ("check".equals(items.get(i).icon) || "star".equals(items.get(i).icon))) pick = i;
        if (pick < 0) pick = Math.min(1, n - 1);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, 150, 30, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        List<KWord> ws = new ArrayList<>();
        float qs = layWords(mainOrSay(l), 76, 3, W - 2 * M, ws);
        drawWords(c, ws, M, 180, qs, ink, rise(s, 0.05f), -1);
        float chipH = 96, gap = 20, y0 = 180 + rowsOf(ws) * qs * 1.05f + 90;
        tp.setTypeface(bold);
        tp.setTextSize(36);
        tp.setLetterSpacing(0);
        float[] widths = new float[n], px = new float[n], py = new float[n];
        for (int i = 0; i < n; i++) widths[i] = tp.measureText(plainOf(items.get(i).label)) + 120;
        List<List<Integer>> rows = new ArrayList<>();
        rows.add(new ArrayList<>());
        float rw = 0;
        for (int i = 0; i < n; i++) {
            List<Integer> cur = rows.get(rows.size() - 1);
            if (rw + widths[i] > W - 2 * M && !cur.isEmpty()) {
                rows.add(new ArrayList<>());
                rw = 0;
            }
            rows.get(rows.size() - 1).add(i);
            rw += widths[i] + gap;
        }
        for (int ri = 0; ri < rows.size(); ri++) {
            float tw = -gap;
            for (int i : rows.get(ri)) tw += widths[i] + gap;
            float x = (W - tw) / 2;
            for (int i : rows.get(ri)) {
                px[i] = x;
                py[i] = y0 + ri * (chipH + gap);
                x += widths[i] + gap;
            }
        }
        float click = 1.35f * sTempo, settle = click + 1.0f, mv = ease(clamp((s - settle) / 0.5f));
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float inA = easeBack(clamp((s - 0.3f - i * 0.07f) / 0.35f));
            boolean chosen = i == pick;
            float a = clamp(inA);
            if (!chosen && s > click) a *= Math.max(0, 1 - 0.82f * clamp((s - click) / 0.3f) - 0.18f * clamp((s - settle) / 0.3f));
            if (a <= 0.01f) continue;
            float w = widths[i], x = px[i], yy = py[i] + (1 - inA) * 30, sc = 1;
            if (chosen) {
                x = px[i] + ((W - w) / 2 - px[i]) * mv;
                yy = py[i] + (y0 - 40 - py[i]) * mv;
                sc = 1 - 0.12f * mv + (s > click ? 0.04f * (float) Math.sin(clamp((s - click - 0.04f) / 0.2f) * Math.PI) : 0);
            }
            float fill = chosen ? clamp((s - click - 0.035f) / 0.17f) : 0;
            boolean pressed = chosen && s > click && s < click + 0.035f;
            int sv = c.save();
            c.scale(sc, sc, x + w / 2, yy + chipH / 2);
            shadowFill(c, x, yy, w, chipH, chipH / 2, withAlpha(pressed ? withAlpha(ink, 0.3f) : mix(panelFill(), ink, fill), a), 16 + mv * 20, 6 + mv * 10);
            c.restoreToCount(sv);
            icon(c, iconOf(it), x + 34, yy + 30, 36, fill > 0.5f ? bg : soft);
            text(c, plainOf(it.label), x + 86, yy + 61, 36, bold, fill > 0.5f ? bg : ink, a, Paint.Align.LEFT, w);
        }
        float ca = clamp((s - 0.7f) / 0.6f);
        if (ca > 0 && s < settle) {
            float k = ease(ca), tx = px[pick] + widths[pick] * 0.6f, ty = py[pick] + chipH * 0.6f;
            float cx = W + 40 + (tx - W - 40) * k, cy = H + 40 + (ty - H - 40) * k - (float) Math.sin(k * Math.PI) * 120;
            pointer(c, cx, cy, s > click && s < click + 0.12f ? 0.85f : 1);
        }
        if (mv > 0) {
            String big = plainOf(!l.number.isEmpty() ? l.number : l.sub);
            if (!big.isEmpty()) {
                float size = Math.min(150, fit(big, black, 150, W - 2 * M));
                text(c, big, W / 2f, y0 + 120 + size * 0.8f, size, black, accentInk(), rise(s - settle - 0.2f, 0), Paint.Align.CENTER, W - 2 * M);
                if (!l.number.isEmpty() && !l.label.isEmpty()) text(c, plainOf(l.label), W / 2f, y0 + 190 + size * 0.8f, 36, medium, soft, rise(s - settle - 0.4f, 0), Paint.Align.CENTER, W - 2 * M);
            }
        }
    }

    /** type-and-filter: a query is typed, the grid filters down to one card, which slides up and is tapped */
    private void filterGrid(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        Item target = items.get(0);
        String query = plainOf(!l.label.isEmpty() ? l.label : target.label);
        float sy = 170, sh = 92;
        roundFill(c, M, sy, W - 2 * M, sh, 46, dark ? mix(surface, bg, 0.1f) : 0xFFFFFFFF);
        float typing = 0.25f, per = 0.07f * sTempo;
        int typed = Math.max(0, Math.min(query.length(), (int) Math.floor((s - typing) / per)));
        float done = typing + query.length() * per;
        stroke.setColor(withAlpha(accent, typed > 0 && s < done + 0.4f ? 0.9f : 0.25f));
        stroke.setStrokeWidth(3);
        c.drawRoundRect(r, 46, 46, stroke);
        icon(c, "search", M + 32, sy + 28, 36, soft);
        text(c, typed > 0 ? query.substring(0, typed) : "Search…", M + 86, sy + 60, 36, medium, typed > 0 ? (dark ? DARK_INK : ink) : soft, 1, Paint.Align.LEFT, W - 2 * M - 120);
        if (s < done + 0.6f && ((int) Math.floor(s * 3)) % 2 == 0) {
            tp.setTypeface(medium);
            tp.setTextSize(36);
            tp.setLetterSpacing(-0.02f);
            float cx = M + 88 + tp.measureText(query.substring(0, typed));
            p.setColor(accent);
            c.drawRect(cx, sy + 26, cx + 3, sy + 68, p);
        }
        float gap = 18, cw = (W - 2 * M - gap * 2) / 3, ch = 200, gy = sy + sh + 50;
        int tIndex = 4;
        float filt = done + 0.35f, slide = ease(clamp((s - filt - 0.4f) / 0.45f));
        for (int i = 0; i < 9; i++) {
            if (i == tIndex) continue;
            Item it = items.get((i + 1) % items.size());
            float k = clamp((s - filt - i * 0.03f) / 0.3f), a = rise(s, 0.1f + i * 0.03f) * (1 - k);
            if (a <= 0) continue;
            float x = M + (i % 3) * (cw + gap), y = gy + (i / 3) * (ch + gap) + k * 30;
            cardBox(c, x, y, cw, ch, 20, a);
            tile(c, x + 18, y + 18, 52, iconOf(it), a * 0.7f);
            p.setColor(withAlpha(ink, 0.12f * a));
            c.drawRect(x + 18, y + 110, x + cw - 32, y + 124, p);
            c.drawRect(x + 18, y + 136, x + cw - 62, y + 148, p);
        }
        float fx = M + (tIndex % 3) * (cw + gap), fy = gy + (tIndex / 3) * (ch + gap);
        float x = fx + (M - fx) * slide, y = fy + (gy - fy) * slide, w = cw + (W - 2 * M - cw) * slide, h = ch * (1 + 0.6f * slide);
        float a = rise(s, 0.1f + tIndex * 0.03f);
        cardBox(c, x, y, w, h, 22, a);
        tile(c, x + 18, y + 18, 52 * (1 + 0.4f * slide), iconOf(target), a);
        boolean hasSub = target.sub != null && !target.sub.isEmpty();
        text(c, plainOf(target.label), x + 18, y + h - (hasSub ? 70 : 34), 30 * Math.min(1.5f, 1 + 1.2f * slide), black, ink, a, Paint.Align.LEFT, w - 36);
        if (hasSub) text(c, plainOf(target.sub), x + 18, y + h - 28, 26, medium, soft, a * slide, Paint.Align.LEFT, w - 36);
        float tap = filt + 0.95f;
        if (s > tap) {
            float k = clamp((s - tap) / 0.45f);
            for (float d : new float[]{0, 0.15f}) {
                float kk = clamp(k - d);
                stroke.setColor(withAlpha(accent, 1 - kk));
                stroke.setStrokeWidth(4);
                c.drawCircle(x + w * 0.7f, y + h * 0.5f, 20 + kk * 90, stroke);
            }
            Paint gl = new Paint(Paint.ANTI_ALIAS_FLAG);
            gl.setStyle(Paint.Style.STROKE);
            gl.setStrokeWidth(4);
            gl.setColor(accent);
            gl.setShadowLayer(20, 0, 0, accent);
            r.set(x, y, x + w, y + h);
            c.drawRoundRect(r, 22, 22, gl);
        }
    }

    /** voice-waveform-live: speech arrives word by word over a live waveform, then is sent as a message */
    private void voiceWave(Canvas c, Line l, float s) {
        String[] words = plainOf(mainOrSay(l)).trim().split("\\s+");
        int n = words.length;
        float per = 0.2f * sTempo, start = 0.35f, talkEnd = start + n * per, send = talkEnd + 0.35f;
        float sent = ease(clamp((s - send) / 0.4f));
        StringBuilder first4 = new StringBuilder();
        for (int i = 0; i < Math.min(4, n); i++) first4.append(i > 0 ? " " : "").append(words[i]);
        float size = Math.min(76, fit(first4.toString(), black, 76, W - 2 * M));
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        float sp = tp.measureText(" ");
        float[] wx = new float[n];
        int[] wr = new int[n];
        float x = 0;
        int row = 0;
        for (int i = 0; i < n; i++) {
            float ww = tp.measureText(words[i]);
            if (x + ww > W - 2 * M - 40 && x > 0) {
                row++;
                x = 0;
            }
            wx[i] = x;
            wr[i] = row;
            x += ww + sp;
        }
        int rows = row + 1;
        float lh = size * 1.12f, by = H * 0.24f, blockY = by + (H * 0.3f - by) * sent;
        if (sent > 0) {
            Path bub = new Path();
            bub.addRoundRect(new RectF(M - 10, blockY - 20, W - M + 10, blockY - 20 + rows * lh + 60), new float[]{36, 36, 36, 36, 8, 8, 36, 36}, Path.Direction.CW);
            p.setColor(withAlpha(accent, sent));
            c.drawPath(bub, p);
        }
        for (int i = 0; i < n; i++) {
            float t0 = start + i * per, k = clamp((s - t0) / 0.15f);
            if (k <= 0) continue;
            float fresh = clamp(1 - (s - t0 - 0.1f) / 0.25f);
            int col = sent > 0.5f ? onAccent() : mix(ink, accentInk(), fresh);
            blurText((1 - k) * 6);
            text(c, words[i], M + 20 + wx[i], blockY + 20 + wr[i] * lh + size * 0.85f + (1 - k) * 12, size, black, col, k, Paint.Align.LEFT, W);
            blurText(0);
        }
        if (sent > 0) text(c, plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? l.kicker : "Sent"), W - M, blockY + rows * lh + 90, 26, mono, soft, sent, Paint.Align.RIGHT, W - 2 * M);
        float py = H * 0.68f, ph = 150;
        shadowFill(c, M - 10, py, W - 2 * M + 20, ph, ph / 2, dark ? mix(surface, bg, 0.15f) : 0xFFFFFFFF, 40, 0);
        int bars = 30;
        float bx0 = M + 140, bw = W - 2 * M - 170, collapse = 1 - clamp((s - send) / 0.4f);
        for (int i = 0; i < bars; i++) {
            float t = s - (bars - 1 - i) * 0.05f;
            float env = t < start - 0.1f || t > talkEnd + 0.05f ? 0 : clamp((t - start + 0.1f) / 0.12f) * clamp((talkEnd + 0.05f - t) / 0.12f);
            float syl = 0.45f + 0.55f * Math.abs((float) Math.sin(t * 13 + rnd(i, 81) * 3)) * (0.6f + 0.4f * rnd((int) Math.floor(t * 20), 82));
            float mid = (float) Math.pow(Math.sin((i + 0.5) / bars * Math.PI), 0.8);
            float h = Math.max(8, 110 * env * syl * mid * collapse);
            roundFill(c, bx0 + i * bw / bars, py + ph / 2 - h / 2, bw / bars - 5, h, 4, withAlpha(accent, 0.35f + 0.65f * i / bars));
        }
        float env = s < start - 0.1f || s > talkEnd + 0.05f ? 0 : clamp((s - start + 0.1f) / 0.12f) * clamp((talkEnd + 0.05f - s) / 0.12f);
        float lvl = env * collapse;
        p.setColor(withAlpha(accent, 0.25f * lvl));
        c.drawCircle(M + 70, py + ph / 2, 46 + 16 * lvl, p);
        p.setColor(sent > 0.5f ? withAlpha(soft, 0.6f) : accent);
        c.drawCircle(M + 70, py + ph / 2, 44, p);
        icon(c, "mic", M + 52, py + ph / 2 - 18, 36, onAccent());
    }

    /** theme-sweep-toggle: a switch is flipped and night sweeps across the schedule on a slanted line */
    private void themeSweep(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 5);
        float px = M - 10, pw = W - 2 * M + 20, rowH = 120, ph = 100 + items.size() * rowH, py = top + 30;
        float flip = 0.9f * sTempo, knob = ease(clamp((s - flip) / 0.25f)), sweep = ease(clamp((s - flip - 0.1f) / 0.75f));
        int sv = c.saveLayerAlpha(0, 0, W, H, (int) (255 * rise(s, 0.1f)));
        themeWorld(c, l, items, false, px, py, pw, ph, rowH, knob, sweep, s, flip);
        if (sweep > 0) {
            float slant = (float) Math.tan(Math.toRadians(15)) * ph;
            float ex = px + pw + slant - sweep * (pw + slant * 2);
            int s2 = c.save();
            Path clip = new Path();
            clip.moveTo(ex, py);
            clip.lineTo(px + pw + 10, py);
            clip.lineTo(px + pw + 10, py + ph);
            clip.lineTo(ex + slant, py + ph);
            clip.close();
            c.clipPath(clip);
            themeWorld(c, l, items, true, px, py, pw, ph, rowH, knob, sweep, s, flip);
            c.restoreToCount(s2);
            if (sweep < 1) {
                int s3 = c.save();
                Path card = new Path();
                card.addRoundRect(new RectF(px, py, px + pw, py + ph), 30, 30, Path.Direction.CW);
                c.clipPath(card);
                stroke.setColor(0x8CFFAA5A);
                stroke.setStrokeWidth(26);
                c.drawLine(ex - 14, py, ex + slant - 14, py + ph, stroke);
                stroke.setColor(0xFFFFFFFF);
                stroke.setStrokeWidth(3);
                c.drawLine(ex, py, ex + slant, py + ph, stroke);
                c.restoreToCount(s3);
            }
        }
        c.restoreToCount(sv);
    }

    private void themeWorld(Canvas c, Line l, List<Item> items, boolean night, float px, float py, float pw, float ph, float rowH, float knob, float sweep, float s, float flip) {
        int base = night ? 0xFF151821 : 0xFFF8F5EE, txt = night ? 0xFFEEF0F6 : 0xFF1A1B1F, sub = night ? 0x8CEEF0F6 : 0x8C1A1B1F;
        roundFill(c, px, py, pw, ph, 30, base);
        text(c, night ? "Tonight" : "Today", px + 30, py + 62, 34, black, txt, 1, Paint.Align.LEFT, pw);
        int[] hues = {accent, accent2, mix(accent, accent2, 0.5f), mix(accent, 0xFF5B8CFF, 0.5f)};
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float y = py + 100 + i * rowH;
            int hue = hues[i % hues.length];
            roundFill(c, px + 24, y, pw - 48, rowH - 18, 18, withAlpha(hue, night ? 0.22f : 0.16f));
            p.setColor(hue);
            c.drawRect(px + 24, y + 12, px + 30, y + rowH - 30, p);
            text(c, plainOf(it.label), px + 50, y + 46, 30, bold, txt, 1, Paint.Align.LEFT, pw - 260);
            text(c, subOf(it), px + pw - 44, y + 46, 24, mono, sub, 1, Paint.Align.RIGHT, 200);
            if (night && i == 0 && sweep >= 1) {
                float g = ease(clamp((s - flip - 0.9f) / 0.3f));
                Paint gl = new Paint(Paint.ANTI_ALIAS_FLAG);
                gl.setStyle(Paint.Style.STROKE);
                gl.setStrokeWidth(3);
                gl.setColor(withAlpha(accent, g));
                if (g > 0.05f) gl.setShadowLayer(20 * g, 0, 0, accent);
                r.set(px + 24, y, px + pw - 24, y + rowH - 18);
                c.drawRoundRect(r, 18, 18, gl);
            }
        }
        float tx = px + pw - 150, ty = py + 26;
        roundFill(c, tx, ty, 120, 56, 28, night ? 0xFF2B3142 : 0xFFE6E1D6);
        float kx = tx + 28 + 64 * knob;
        p.setColor(night ? 0xFFDFE4FF : 0xFFFFB84D);
        c.drawCircle(kx, ty + 28, 22, p);
        if (knob > 0.5f) {
            p.setColor(0xFF2B3142);
            c.drawCircle(kx + 9, ty + 20, 18, p);
        }
    }

    /** picker-carousel-feature-cycle: options scroll through a fixed focus pill, each snapping into place */
    private void pickerWheel(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 7);
        int n = items.size();
        if (n == 0) return;
        float cy = H * 0.58f, rowH = 120;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, 150, 30, medium, soft, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 76, 3, W - 2 * M, ws);
        drawWords(c, ws, M, 180, ts, ink, rise(s, 0.05f), -1);
        float per = 0.5f * sTempo, step = Math.max(0, Math.min(n - 1, (s - 0.4f) / per));
        int si = (int) step;
        float fr = step - si, snap = 1 - (float) Math.pow(1 - clamp(fr / 0.7f), 5), pos = Math.min(n - 1, si + snap);
        boolean dock = fr > 0.7f || si >= n - 1;
        float breathe = dock ? 1 + 0.06f * (float) Math.sin(clamp((fr - 0.7f) / 0.3f) * Math.PI) : 1;
        float pillX = M + 110, pillW = W - 2 * M - 110;
        int sv = c.save();
        c.scale(1, breathe, 0, cy);
        shadowFill(c, pillX, cy - 54, pillW, 108, 54, dark ? mix(surface, bg, 0.1f) : 0xFFFFFFFF, 30, 10);
        c.restoreToCount(sv);
        int s2 = c.save();
        c.clipRect(0, cy - rowH * 2.6f, W, cy + rowH * 2.6f);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float d = i - pos, y = cy + d * rowH, ad = Math.abs(d);
            if (ad > 2.6f) continue;
            float a = clamp(1 - ad * 0.38f) * rise(s, 0.1f), sz = 44 - Math.min(ad, 2) * 7;
            boolean on = ad < 0.5f;
            icon(c, iconOf(it), pillX + 34, y - sz * 0.45f, sz * 0.9f, on ? accent : withAlpha(soft, a));
            text(c, plainOf(it.label), pillX + 34 + sz + 18, y + sz * 0.36f, sz, on ? black : bold, on ? (dark ? DARK_INK : ink) : soft, a, Paint.Align.LEFT, pillW - 120);
        }
        c.restoreToCount(s2);
        float bs = 84;
        Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
        bp.setShader(new LinearGradient(M, cy - bs / 2, M + bs, cy + bs / 2, mix(accent, 0xFF000000, 0.2f), accent, Shader.TileMode.CLAMP));
        bp.setShadowLayer(24, 0, 0, withAlpha(accent, 0.5f));
        r.set(M - 10, cy - bs / 2, M - 10 + bs, cy + bs / 2);
        c.drawRoundRect(r, 24, 24, bp);
        icon(c, "sparkle", M + 10, cy - 22, 44, onAccent());
    }

    /** hashtag-to-pill-materialize: a typed #tag hard-cuts into a solid pill, which shrinks onto the finished page */
    private void hashtagPill(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l))).toLowerCase(Locale.US).replaceAll("\\s+", "");
        String tag = "#" + word;
        float per = 0.11f * sTempo, start = 0.2f;
        int typed = Math.max(0, Math.min(tag.length(), (int) Math.floor((s - start) / per) + 1));
        float cut = start + tag.length() * per + 0.15f, move = cut + 0.55f, reveal = move + 0.55f;
        String ic = l.items.isEmpty() ? "sparkle" : iconOf(l.items.get(0));
        float size = Math.min(110, fit(tag, bold, 110, W - 2 * M - 200));
        tp.setTypeface(bold);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.02f);
        if (s < cut) {
            if (s < start) return;
            float tw = tp.measureText(tag), cw = tp.measureText(tag.substring(0, typed));
            text(c, tag.substring(0, typed), W / 2f - tw / 2, H * 0.47f, size, bold, soft, 1, Paint.Align.LEFT, W);
            p.setColor(accent2);
            c.drawRect(W / 2f - tw / 2 + cw + 6, H * 0.47f - size * 0.8f, W / 2f - tw / 2 + cw + 12, H * 0.47f + size * 0.2f, p);
            return;
        }
        float pw = tp.measureText(word) + size * 1.9f, ph = size * 1.6f;
        float k = ease(clamp((s - move) / 0.55f)), sc = 1 - 0.55f * k;
        float tx = M + pw * 0.45f / 2, ty = 260;
        float cx = W / 2f + (tx - W / 2f) * k, cy = H * 0.47f - size * 0.32f + (ty - H * 0.47f + size * 0.32f) * k;
        boolean page = s >= reveal;
        if (page) {
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, 170, 24, mono, soft, 1, Paint.Align.LEFT, W - 2 * M);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 80, 3, W - 2 * M, ws);
            drawWords(c, ws, M, 340, ts, ink, 1, -1);
            float y = 340 + rowsOf(ws) * ts * 1.05f + 70;
            List<String> body = new ArrayList<>();
            for (Item it : l.items) body.add(plainOf(it.label + (it.sub != null && !it.sub.isEmpty() ? " — " + it.sub : "")));
            if (body.isEmpty()) body.add(plainOf(l.sub));
            for (int i = 0; i < Math.min(5, body.size()); i++) text(c, body.get(i), M, y + i * 56, 32, medium, soft, rise(s - reveal, 0.1f + i * 0.1f), Paint.Align.LEFT, W - 2 * M);
        }
        int sv = c.save();
        c.translate(cx, cy);
        c.scale(sc, sc);
        shadowFill(c, -pw / 2, -ph / 2, pw, ph, ph / 2, page ? mix(accent, bg, 0.65f) : dark ? mix(ink, bg, 0.82f) : 0xFFECECEE, 30 * (1 - k) + 0.1f, 10 * (1 - k));
        icon(c, ic, -pw / 2 + size * 0.45f, -size * 0.42f, size * 0.84f, page ? ink : soft);
        text(c, word, -pw / 2 + size * 1.45f, size * 0.36f, size, bold, page ? ink : soft, 1, Paint.Align.LEFT, W);
        c.restoreToCount(sv);
    }

    /** icon-field-colorize: unlit keycaps appear from the centre, waves of colour light them, the title lands */
    private void iconField(Canvas c, Line l, float s) {
        int cols = 6, rows = 11;
        float gap = 14, cw = (W - 80 - gap * (cols - 1)) / cols, y0 = (H - rows * (cw + gap)) / 2;
        int[] bands = {mix(accent, 0xFFFFD166, 0.5f), accent, mix(accent, accent2, 0.5f), accent2};
        float dim = s > 0.85f && s < 1.0f ? 0.12f * (float) Math.sin((s - 0.85f) / 0.15f * Math.PI) : 0;
        Paint kp = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int rr = 0; rr < rows; rr++) for (int q = 0; q < cols; q++) {
            float x = 40 + q * (cw + gap), y = y0 + rr * (cw + gap);
            float d = (float) Math.hypot(q - (cols - 1) / 2f, rr - (rows - 1) / 2f) / 6;
            float ap = clamp((s - d * 0.55f - rnd(rr * 9 + q, 91) * 0.08f) / 0.22f);
            if (ap <= 0) continue;
            float pop = ap < 1 ? 0.6f + 0.46f * ease(ap) - 0.06f * clamp((ap - 0.7f) / 0.3f) : 1;
            int band = Math.min(3, (int) Math.floor(rr / (float) rows * 4));
            float ft = 1.0f + band * 0.12f + rr * 0.035f + q * 0.008f, fk = clamp((s - ft) / 0.13f);
            float flash = fk > 0 && fk < 1 ? (float) Math.sin(fk * Math.PI) : 0, sc = pop * (1 + 0.22f * flash);
            int sv = c.save();
            c.translate(x + cw / 2, y + cw / 2 - (1 - ap) * 10);
            c.scale(sc, sc);
            int col = bands[band];
            kp.setColor(withAlpha(fk > 0.5f ? col : mix(0xFF1C1A18, bg, 0.3f), clamp(ap) * (1 - dim)));
            if (fk > 0.5f) kp.setShadowLayer(22, 0, 0, col);
            else kp.clearShadowLayer();
            r.set(-cw / 2, -cw / 2, cw / 2, cw / 2);
            c.drawRoundRect(r, cw * 0.24f, cw * 0.24f, kp);
            if (flash > 0) {
                p.setColor(withAlpha(0xFFFFFFFF, 0.6f * flash));
                c.drawRoundRect(r, cw * 0.24f, cw * 0.24f, p);
            }
            icon(c, ICONS[(rr * 7 + q * 3) % ICONS.length], -cw * 0.25f, -cw * 0.25f, cw * 0.5f, fk > 0.5f ? 0xD9141210 : 0x47FFFFFF);
            c.restoreToCount(sv);
        }
        float ta = ease(clamp((s - 1.85f * sTempo) / 0.4f));
        if (ta > 0) {
            p.setShader(new RadialGradient(W / 2f, H / 2f, 560, withAlpha(0xFF0A0A0C, 0.92f * ta), withAlpha(0xFF0A0A0C, 0.8f * ta), Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
            p.setShader(null);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 100, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            float hh = rowsOf(ws) * ts * 1.05f;
            drawWords(c, ws, M, H / 2f - hh / 2 + (1 - ta) * 30, ts, 0xFFF6F5F0, ta, -1);
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, H / 2f - hh / 2 - 40, 28, mono, accentInk(), ta, Paint.Align.CENTER, W);
        }
    }

    /** fracture-reassemble: tiles of one poster fly in from scattered 3D positions and click together */
    private void fracture(Canvas c, Line l, float s) {
        int cols = 5, rows = 8;
        float tw = W / (float) cols, th = H / (float) rows;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 104, 4, W - 2 * M, ws);
        float hh = rowsOf(ws) * ts * 1.05f;
        for (int rr = 0; rr < rows; rr++) for (int q = 0; q < cols; q++) {
            int i = rr * cols + q;
            float d = Math.abs(q - 2) + Math.abs(rr - 3.5f), t0 = 0.05f + d * 0.07f, raw = clamp((s - t0) / 0.75f);
            if (raw <= 0) continue;
            float k = raw < 0.5f ? 2 * raw * raw * (1 - 0.2f * raw) : 1 - (float) Math.pow(1 - raw, 4);
            float settle = raw >= 1 ? 0 : 1 - k;
            float ox = (rnd(i, 101) * 2 - 1) * 700 * settle, oy = (rnd(i, 102) * 2 - 1) * 900 * settle;
            float rot = (rnd(i, 103) * 2 - 1) * 2.2f * settle;
            float fxs = (float) Math.cos((rnd(i, 104) * 2 - 1) * 2.6f * settle), fys = (float) Math.cos((rnd(i, 105) * 2 - 1) * 2.6f * settle);
            float z = 1 + (rnd(i, 106) - 0.3f) * 1.4f * settle;
            float wob = raw > 0.85f && raw < 1 ? (float) Math.sin((raw - 0.85f) / 0.15f * Math.PI * 2) * 0.02f : 0;
            float x = q * tw, y = rr * th;
            int sv = c.saveLayerAlpha(0, 0, W, H, (int) (255 * clamp(raw * 3)));
            c.translate(x + tw / 2 + ox, y + th / 2 + oy);
            c.rotate((float) Math.toDegrees(rot + wob));
            c.scale(z * fxs, z * fys);
            c.translate(-(x + tw / 2), -(y + th / 2));
            c.clipRect(x - 0.5f, y - 0.5f, x + tw + 0.5f, y + th + 0.5f);
            p.setShader(new LinearGradient(0, 0, W, H, mix(bg, accent, 0.25f), mix(bg, 0xFF000000, 0.3f), Shader.TileMode.CLAMP));
            c.drawRect(x, y, x + tw, y + th, p);
            p.setShader(new RadialGradient(W / 2f, H * 0.95f, W, withAlpha(accent, 0.6f), withAlpha(accent, 0), Shader.TileMode.CLAMP));
            c.drawRect(x, y, x + tw, y + th, p);
            p.setShader(null);
            stroke.setColor(withAlpha(accent, 0.8f));
            stroke.setStrokeWidth(3);
            r.set(W / 2f - W * 0.9f, H * 1.3f - H * 0.42f, W / 2f + W * 0.9f, H * 1.3f + H * 0.42f);
            c.drawArc(r, 180, 180, false, stroke);
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, H * 0.3f - 40, 30, mono, accentInk(), 1, Paint.Align.LEFT, W);
            drawWords(c, ws, M, H * 0.3f, ts, ink, 1, -1);
            if (!l.sub.isEmpty()) text(c, l.sub, M, H * 0.3f + hh + 70, 38, medium, soft, 1, Paint.Align.LEFT, W - 2 * M);
            float shade = 1 - Math.abs(fxs * fys);
            if (shade > 0.01f) {
                p.setColor(withAlpha(0xFF000000, shade * 0.7f));
                c.drawRect(x, y, x + tw, y + th, p);
            }
            c.restoreToCount(sv);
        }
    }

    /* ---------- video-shotcraft ports, batch 5: type, cards, rhythm and outros ---------- */

    private void drawOne(Canvas c, KWord w, float x, float top, float size, int color, float a) {
        List<KWord> one = new ArrayList<>();
        KWord k = new KWord();
        k.text = w.text;
        k.acc = w.acc;
        k.w = w.w;
        k.x = 0;
        k.row = 0;
        one.add(k);
        drawWords(c, one, x, top, size, color, a, -1);
    }

    /** lead-word-zoom-assemble: the first word fills the screen, then shrinks into place as the rest slide in */
    private void leadZoom(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 96, 4, W - 2 * M, ws);
        if (ws.isEmpty()) return;
        float lh = size * 1.05f, height = rowsOf(ws) * lh, top = H * 0.42f - height / 2;
        KWord first = ws.get(0);
        float hold = 0.55f, k = ease(clamp((s - hold) / 0.55f));
        float big = Math.min(2.3f, (W - 2 * M) / Math.max(1, first.w)), push = 1 + 0.06f * clamp(s / hold);
        float sc = big * push + (1 - big * push) * k;
        float fx = M + first.w / 2, fy = top + size * 0.8f;
        float cx = W / 2f + (fx - W / 2f) * k, cy = H * 0.45f + (fy - H * 0.45f) * k;
        int sv = c.save();
        c.translate(cx, cy);
        c.scale(sc, sc);
        c.translate(-fx, -fy);
        drawOne(c, first, M, top, size, ink, clamp(s / 0.15f));
        c.restoreToCount(sv);
        for (int i = 1; i < ws.size(); i++) {
            KWord w = ws.get(i);
            float p0 = ease(clamp((s - hold - 0.15f - (i - 1) * 0.05f) / 0.4f));
            if (p0 > 0) drawOne(c, w, M + w.x + (1 - p0) * size * 0.5f, top + w.row * lh, size, ink, p0);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + height + 70, 40, medium, soft, rise(s - hold - 0.4f, 0), Paint.Align.LEFT, W - 2 * M);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 40, 30, mono, accentInk(), rise(s - hold - 0.3f, 0), Paint.Align.LEFT, W - 2 * M);
    }

    /** text-column-converge: a fixed word on the left, rotating words on the right, then the pair closes to the centre */
    private void columnConverge(Canvas c, Line l, float s) {
        String lead = plainOf(l.kicker.isEmpty() ? "New" : l.kicker).toUpperCase(Locale.US);
        List<String> all = new ArrayList<>();
        for (Item it : itemsOf(l, 5)) all.add(plainOf(it.label).toUpperCase(Locale.US));
        String fin = plainOf(keyWord(mainOrSay(l))).toUpperCase(Locale.US);
        all.add(fin);
        float per = 0.38f * sTempo;
        int idx = Math.min(all.size() - 1, (int) Math.floor(Math.max(0, s - 0.2f) / per));
        boolean settled = s > 0.2f + all.size() * per;
        float k = ease(clamp((s - 0.2f - all.size() * per) / 0.8f));
        float size = Math.min(84, fit(lead + " " + fin, black, 84, W - 2 * M));
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(size > 70 ? -0.045f : -0.02f);
        float lw = tp.measureText(lead), fw = tp.measureText(fin), sp = size * 0.3f, y = H * 0.46f;
        float total = lw + sp + fw, lx1 = (W - total) / 2, rx1 = lx1 + total;
        float lx = M + (lx1 - M) * k, rx = W - M + (rx1 - W + M) * k;
        text(c, lead, lx, y, size, black, ink, rise(s, 0), Paint.Align.LEFT, W);
        if (s > 0.2f) {
            String word = all.get(idx);
            float wsz = Math.min(size, fit(word, black, size, W - 2 * M - lw - sp));
            float fresh = clamp((s - 0.2f - idx * per) / 0.08f);
            text(c, word, rx, y, wsz, black, idx == all.size() - 1 ? accentInk() : ink, settled ? 1 : fresh, Paint.Align.RIGHT, W);
        }
        if (k >= 1) {
            int sv = c.save();
            c.skew(-0.2f, 0);
            text(c, plainOf(!l.sub.isEmpty() ? l.sub : mainOrSay(l)).toUpperCase(Locale.US), W / 2f + H * 0.56f * 0.2f, H * 0.56f, 34, bold, soft, clamp((s - 0.2f - all.size() * per - 1.4f) / 0.12f), Paint.Align.CENTER, W - 2 * M);
            c.restoreToCount(sv);
        }
    }

    /** title-demote-to-label: a one-word poster title shrinks into a section label, and the section content arrives */
    private void titleDemote(Canvas c, Line l, float s) {
        String w0 = plainOf(keyWord(mainOrSay(l)));
        float big = Math.min(220, fit(w0 + ".", black, 220, W - 2 * M));
        float dem = 0.75f * sTempo, k = clamp((s - dem) / 0.55f);
        float e = k < 0.4f ? 0.5f * (k / 0.4f) * (k / 0.4f) : 0.5f + 0.5f * (1 - (float) Math.pow(1 - (k - 0.4f) / 0.6f, 3));
        float small = 34, sc = 1 + (small / big - 1) * e;
        tp.setTypeface(black);
        tp.setTextSize(big);
        tp.setLetterSpacing(-0.045f);
        float ww = tp.measureText(w0 + "."), wordW = tp.measureText(w0);
        float x0 = W / 2f - ww / 2, y0 = H * 0.48f, x1 = M + 76, y1 = 150;
        p.setColor(withAlpha(ink, 0.12f));
        c.drawRect(M, 110, W - M, 111.5f, p);
        String kk = plainOf(l.kicker.isEmpty() ? "01" : l.kicker);
        text(c, kk, M, 90, 22, mono, soft, 1 - clamp((s - dem) / 0.2f), Paint.Align.LEFT, W);
        if (e > 0.9f) text(c, (kk.length() > 4 ? kk.substring(0, 4) : kk) + " /", M, y1, small, mono, soft, clamp((e - 0.9f) / 0.1f), Paint.Align.LEFT, 200);
        int sv = c.save();
        c.translate(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e);
        c.scale(sc, sc);
        text(c, w0, 0, 0, big, black, ink, rise(s, 0), Paint.Align.LEFT, W * 4);
        text(c, ".", wordW, 0, big, black, accentInk(), rise(s, 0), Paint.Align.LEFT, W);
        c.restoreToCount(sv);
        if (k >= 1) {
            String rest = plainOf(mainOrSay(l).replaceFirst("\\*[^*]+\\*", "")).trim();
            if (rest.isEmpty()) rest = plainOf(l.sub);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(rest, 70, 3, W - 2 * M, ws);
            drawWords(c, ws, M, 230, ts, ink, rise(s - dem - 0.55f, 0), -1);
            float hh = rowsOf(ws) * ts * 1.05f;
            for (int i = 0; i < Math.min(4, l.items.size()); i++) {
                Item it = l.items.get(i);
                float y = 260 + hh + 40 + i * 130, a = rise(s - dem - 0.55f, 0.2f + i * 0.1f);
                p.setColor(withAlpha(ink, 0.12f * a));
                c.drawRect(M, y, W - M, y + 1.5f, p);
                text(c, String.format(Locale.US, "%02d", i + 1), M, y + 66, 24, mono, accentInk(), a, Paint.Align.LEFT, 80);
                text(c, plainOf(it.label), M + 80, y + 66, 38, bold, ink, a, Paint.Align.LEFT, W - 2 * M - 80);
                if (it.sub != null && !it.sub.isEmpty()) text(c, plainOf(it.sub), M + 80, y + 104, 26, medium, soft, a, Paint.Align.LEFT, W - 2 * M - 80);
            }
        }
    }

    /** word-relay-filmstrip: a strip of evidence cards steps along while one big verb swaps in place */
    private void wordRelay(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        int n = items.size();
        if (n == 0) return;
        float per = 0.75f * sTempo, step = Math.max(0, Math.min(n - 1, (s - 0.2f) / per));
        int si = (int) step;
        float fr = step - si, move = fr > 0.7f ? ease((fr - 0.7f) / 0.3f) : 0, pos = si + move;
        float cw = 400, ch = 470, gap = 40, cy = H * 0.36f;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float d = i - pos, x = W / 2f + d * (cw + gap) - cw / 2, ad = Math.min(1, Math.abs(d)), sc = 1 - 0.06f * ad;
            int sv = c.save();
            c.scale(sc, sc, x + cw / 2, cy);
            boolean blk = i % 2 == 0;
            float a = rise(s, 0) * (1 - 0.5f * ad);
            roundFill(c, x, cy - ch / 2, cw, ch, 26, withAlpha(blk ? 0xFF16171B : 0xFFF4F2EC, a));
            int fg = blk ? 0xFFF4F2EC : 0xFF16171B;
            tile(c, x + 30, cy - ch / 2 + 30, 80, iconOf(it), a);
            p.setColor(withAlpha(fg, 0.12f * a));
            for (int rr = 0; rr < 4; rr++) c.drawRect(x + 30, cy - ch / 2 + 150 + rr * 34, x + cw - 30 - rr * 40, cy - ch / 2 + 164 + rr * 34, p);
            text(c, subOf(it), x + 30, cy + ch / 2 - 90, 26, mono, withAlpha(fg, 0.6f), a, Paint.Align.LEFT, cw - 60);
            text(c, plainOf(it.label), x + 30, cy + ch / 2 - 40, 40, black, fg, a, Paint.Align.LEFT, cw - 60);
            c.restoreToCount(sv);
        }
        String noun = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        String verb = plainOf(items.get(Math.min(n - 1, Math.round(pos))).label);
        float vy = H * 0.78f;
        text(c, noun, M, vy, 64, black, ink, rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        float swap = fr > 0.7f ? Math.abs((float) Math.sin((fr - 0.7f) / 0.3f * Math.PI)) : 0;
        float vs = Math.min(110, fit(verb, black, 110, W - 2 * M));
        blurText(swap * 8);
        text(c, verb, M, vy + vs + 10 - swap * 20, vs, black, accentInk(), rise(s, 0.1f) * (1 - swap * 0.8f), Paint.Align.LEFT, W - 2 * M);
        blurText(0);
    }

    /** word-relay-geometry: each word arrives with its own shape — a spinning ring, three closing circles, a sheen */
    private void relayGeometry(Canvas c, Line l, float s) {
        List<Item> its = itemsOf(l, 3);
        int n = its.size();
        if (n == 0) return;
        float per = 1.0f * sTempo;
        int idx = Math.min(n - 1, (int) Math.floor(s / per));
        float t = s - idx * per, cx = W / 2f, cy = H * 0.46f;
        String w = plainOf(its.get(idx).label);
        float inK = ease(clamp(t / 0.3f)), out = idx < n - 1 ? clamp((t - per + 0.18f) / 0.18f) : 0, a = inK * (1 - out);
        Paint g = new Paint(Paint.ANTI_ALIAS_FLAG);
        g.setStyle(Paint.Style.STROKE);
        g.setStrokeCap(Paint.Cap.ROUND);
        if (idx % 3 == 0) {
            float rot = t * 1.4f * (1 - 0.4f * clamp(t));
            int sv = c.save();
            c.rotate((float) Math.toDegrees(rot), cx, cy);
            g.setPathEffect(new android.graphics.DashPathEffect(new float[]{6, 14}, 0));
            g.setColor(withAlpha(ink, 0.4f * a));
            g.setStrokeWidth(2);
            c.drawCircle(cx, cy, 250, g);
            g.setPathEffect(null);
            g.setColor(withAlpha(ink, 0.25f * a));
            for (int k = 0; k < 60; k++) {
                double ang = k / 60.0 * Math.PI * 2;
                float r2 = k % 5 != 0 ? 290 : 300;
                c.drawLine(cx + (float) Math.cos(ang) * 280, cy + (float) Math.sin(ang) * 280, cx + (float) Math.cos(ang) * r2, cy + (float) Math.sin(ang) * r2, g);
            }
            c.restoreToCount(sv);
            float ca = t * 3.2f;
            g.setColor(withAlpha(accent, a));
            g.setStrokeWidth(5);
            r.set(cx - 250, cy - 250, cx + 250, cy + 250);
            c.drawArc(r, (float) Math.toDegrees(ca - 0.9f), (float) Math.toDegrees(0.9f), false, g);
            p.setColor(withAlpha(0xFFFFFFFF, a));
            c.drawCircle(cx + (float) Math.cos(ca) * 250, cy + (float) Math.sin(ca) * 250, 7, p);
        } else if (idx % 3 == 1) {
            for (int k = 0; k < 3; k++) {
                float gr = ease(clamp((t - k * 0.2f) / 0.5f)), close = ease(clamp((t - 0.7f) / 0.3f)) * 40;
                double ang = k / 3.0 * Math.PI * 2 - Math.PI / 2;
                float ox = (float) Math.cos(ang) * (90 - close), oy = (float) Math.sin(ang) * (90 - close);
                g.setColor(withAlpha(ink, 0.6f * a));
                g.setStrokeWidth(2.5f);
                r.set(cx + ox - 200, cy + oy - 200, cx + ox + 200, cy + oy + 200);
                c.drawArc(r, -90, 360 * gr, false, g);
            }
        }
        float size = Math.min(120, fit(w, black, 120, W - 2 * M)), sc = 1.06f - 0.06f * inK - 0.14f * out;
        int sv = c.save();
        c.scale(sc, sc, cx, cy);
        blurText((1 - inK) * 8 + out * 8);
        boolean last = idx == n - 1 && idx % 3 == 2;
        if (last && t > 0.25f) {
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.045f);
            float tw = tp.measureText(w), sw = (clamp((t - 0.25f) / 0.5f) * 2 - 0.5f) * W;
            text(c, w, cx, cy + size * 0.36f, size, black, ink, a, Paint.Align.CENTER, W);
            tp.setShader(new LinearGradient(cx - tw / 2 + sw - 120, 0, cx - tw / 2 + sw + 120, 0, new int[]{withAlpha(accent, 0), mix(accent, 0xFFFFFFFF, 0.4f), withAlpha(accent, 0)}, null, Shader.TileMode.CLAMP));
            text(c, w, cx, cy + size * 0.36f, size, black, 0xFFFFFFFF, a, Paint.Align.CENTER, W);
            tp.setShader(null);
            if (t > 0.8f) {
                float gl = clamp((t - 0.8f) / 0.3f);
                tp.setShadowLayer(30 * gl + 0.1f, 0, 0, 0xFFFFFFFF);
                text(c, w, cx, cy + size * 0.36f, size, black, 0xFFFFFFFF, gl, Paint.Align.CENTER, W);
                tp.clearShadowLayer();
            }
        } else text(c, w, cx, cy + size * 0.36f, size, black, ink, a, Paint.Align.CENTER, W);
        blurText(0);
        c.restoreToCount(sv);
        if (!l.main.isEmpty() && s > n * per - 0.2f) wrap(c, plainOf(mainOrSay(l)), M, H * 0.78f, 44, bold, soft, rise(s - n * per + 0.2f, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
    }

    /** carousel-3d: cards on a ring turn a step at a time; the one at the front lights up */
    private void carousel3d(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 8);
        if (items.isEmpty()) return;
        int n = Math.max(items.size(), 5);
        double step = Math.PI * 2 / n;
        float k = s / (0.7f * sTempo);
        int ki = (int) Math.floor(k);
        float kf = k - ki;
        double ang = (ki + 0.5f * kf + 0.5f * ease(clamp((kf - 0.38f) / 0.62f))) * step;
        float cx = W / 2f, cy = top + (H - top) * 0.42f, R = 300, cw = 280, ch = 380;
        Integer[] order = new Integer[n];
        float[] zs = new float[n], xs = new float[n];
        for (int i = 0; i < n; i++) {
            order[i] = i;
            zs[i] = (float) Math.cos(i * step - ang);
            xs[i] = (float) Math.sin(i * step - ang);
        }
        java.util.Arrays.sort(order, (p1, p2) -> Float.compare(zs[p1], zs[p2]));
        for (int i : order) {
            Item it = items.get(i % items.size());
            float z = zs[i], x = xs[i], sc = 0.62f + 0.38f * (z + 1) / 2;
            boolean front = z > 0.96f;
            float px = cx + x * R, py = cy - (1 - z) * 40;
            float sx = sc * Math.max(0.25f, Math.abs((float) Math.cos(Math.asin(Math.min(1, Math.abs(x))) * 0.6)));
            float a = rise(s, 0) * (0.35f + 0.65f * (z + 1) / 2);
            int sv = c.save();
            c.translate(px, py);
            c.scale(sx, sc);
            roundFill(c, -cw / 2, -ch / 2, cw, ch, 24, withAlpha(front ? mix(bg, accent, 0.22f) : panelFill(), a));
            stroke.setColor(front ? accent : withAlpha(ink, 0.12f));
            stroke.setStrokeWidth(front ? 4 : 1.5f);
            c.drawRoundRect(r, 24, 24, stroke);
            text(c, String.format(Locale.US, "%02d", i + 1), -cw / 2 + 24, -ch / 2 + 46, 22, mono, soft, a, Paint.Align.LEFT, 80);
            icon(c, iconOf(it), -50, -110, 100, front ? accent : withAlpha(ink, 0.35f));
            text(c, plainOf(it.number == null ? "" : it.number), -cw / 2 + 24, ch / 2 - 90, 54, black, front ? accentInk() : ink, a, Paint.Align.LEFT, cw - 48);
            text(c, plainOf(it.label), -cw / 2 + 24, ch / 2 - 36, 30, bold, ink, a, Paint.Align.LEFT, cw - 48);
            c.restoreToCount(sv);
        }
        p.setShader(new RadialGradient(cx, cy + ch / 2 + 30, 260, withAlpha(accent, 0.25f), withAlpha(accent, 0), Shader.TileMode.CLAMP));
        c.drawRect(0, cy, W, cy + ch, p);
        p.setShader(null);
    }

    /** card-stack: cards spring up into a pile, then the whole pile fans open like a hand of cards */
    private void cardFan(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 7);
        int n = items.size();
        float mid = (n - 1) / 2f, cw = 250, ch = 340, cx = W / 2f, cy = top + (H - top) * 0.45f;
        float fanAt = 0.35f + n * 0.12f + 0.25f, fan = easeBack(clamp((s - fanAt) / 0.55f));
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float k = easeBack(clamp((s - 0.35f - i * 0.12f) / 0.4f));
            if (k <= 0) continue;
            float d = i - mid;
            int sv = c.save();
            c.translate(cx + d * (n > 5 ? 62 : 80) * fan, cy + ch * 0.8f + (1 - k) * 700);
            c.rotate((float) Math.toDegrees(d * 0.11f * fan));
            c.translate(0, -ch * 0.8f);
            boolean hero = Math.round(mid) == i;
            shadowFill(c, -cw / 2, -ch / 2, cw, ch, 22, hero ? accent : panelFill(), 24, 10);
            roundFill(c, -cw / 2 + 14, -ch / 2 + 14, cw - 28, ch * 0.5f, 14, hero ? 0x1F000000 : withAlpha(ink, 0.06f));
            icon(c, iconOf(it), -36, -ch / 2 + 14 + ch * 0.25f - 36, 72, hero ? onAccent() : withAlpha(ink, 0.45f));
            text(c, plainOf(it.label), -cw / 2 + 22, ch / 2 - 66, 30, black, hero ? onAccent() : ink, 1, Paint.Align.LEFT, cw - 44);
            if (!subOf(it).isEmpty()) text(c, subOf(it), -cw / 2 + 22, ch / 2 - 28, 22, mono, hero ? onAccent() : soft, 1, Paint.Align.LEFT, cw - 44);
            c.restoreToCount(sv);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.92f, 36, medium, soft, rise(s - fanAt - 0.4f, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** draw-svg-trace: an ink pen runs round a card's outline, the card inks in, and the key number gets underlined */
    private void traceDraw(Canvas c, Line l, float s) {
        float x = M - 10, w = W - 2 * M + 20, h = 640, y = H * 0.5f - h / 2, rad = 30;
        p.setColor(withAlpha(ink, 0.07f));
        for (float yy = 30; yy < H; yy += 30) for (float xx = 15; xx < W; xx += 30) c.drawRect(xx, yy, xx + 2, yy + 2, p);
        float k = clamp((s - 0.2f) / (1.0f * sTempo)), ink2 = clamp((s - 0.2f - 1.0f * sTempo) / 0.3f);
        boolean done = k >= 1;
        if (ink2 > 0) roundFill(c, x, y, w, h, rad, withAlpha(dark ? mix(bg, 0xFFFFFFFF, 0.06f) : 0xFFFFFFFF, ink2));
        Path outline = new Path();
        outline.addRoundRect(new RectF(x, y, x + w, y + h), rad, rad, Path.Direction.CW);
        android.graphics.PathMeasure pm = new android.graphics.PathMeasure(outline, false);
        float len = pm.getLength();
        Path seg = new Path();
        pm.getSegment(0, len * k, seg, true);
        Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
        pen.setStyle(Paint.Style.STROKE);
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setColor(ink);
        pen.setStrokeWidth(done ? 2 + 2 * (1 - ink2) : 3);
        c.drawPath(seg, pen);
        if (!done && k > 0) {
            float[] pt = new float[2];
            pm.getPosTan(len * k, pt, null);
            p.setColor(accent);
            c.drawCircle(pt[0], pt[1], 7, p);
        }
        stroke.setColor(withAlpha(ink, 0.35f * rise(s, 0)));
        stroke.setStrokeWidth(1.5f);
        float[][] cs = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
        for (float[] q : cs) {
            c.drawLine(q[0] - 20, q[1], q[0] + 20, q[1], stroke);
            c.drawLine(q[0], q[1] - 20, q[0], q[1] + 20, stroke);
        }
        if (ink2 > 0) {
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker).toUpperCase(Locale.US), x + 40, y + 70, 22, mono, soft, ink2, Paint.Align.LEFT, w - 80);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 60, 3, w - 80, ws);
            drawWords(c, ws, x + 40, y + 100, ts, ink, ink2, -1);
            float hh = rowsOf(ws) * ts * 1.05f;
            String big = plainOf(l.number);
            if (!big.isEmpty()) {
                float size = Math.min(170, fit(big, black, 170, w - 80)), by = y + 100 + hh + size;
                text(c, big, x + 40, by, size, black, ink, ink2, Paint.Align.LEFT, w - 80);
                tp.setTypeface(black);
                tp.setTextSize(size);
                tp.setLetterSpacing(-0.045f);
                float uw = tp.measureText(big), u = ease(clamp((s - 0.2f - 1.0f * sTempo - 0.4f) / 0.4f));
                if (u > 0) {
                    Path ul = new Path();
                    ul.moveTo(x + 40, by + 24);
                    ul.quadTo(x + 40 + uw * u * 0.5f, by + 34, x + 40 + uw * u, by + 18);
                    pen.setColor(accent2);
                    pen.setStrokeWidth(7);
                    c.drawPath(ul, pen);
                }
            }
            String foot = plainOf(!l.label.isEmpty() ? l.label : l.sub);
            if (!foot.isEmpty()) text(c, foot, x + 40, y + h - 50, 30, medium, soft, ink2, Paint.Align.LEFT, w - 80);
        }
    }

    /** bento-light-up: a dark bento wall wakes one cell at a time, a comet tracing each border before it lights */
    private void bentoLight(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 6);
        float gap = 16, full = W - 2 * M, rowH = Math.min(220, (H * 0.9f - top - gap * 2) / 3);
        float[][] spans = {{0.58f, 0.42f}, {0.42f, 0.58f}, {0.5f, 0.5f}};
        float per = 0.32f * sTempo, start = 0.4f;
        float push = 1 + 0.04f * ease(clamp((s - start - items.size() * per - 0.2f) / 0.8f));
        int sv = c.save();
        c.scale(push, push, W / 2f, top + rowH * 1.5f);
        int i = 0;
        for (int rr = 0; rr < 3 && i < items.size(); rr++) {
            float x = M;
            for (float f : spans[rr]) {
                if (i >= items.size()) break;
                Item it = items.get(i);
                float w = full * f - gap / 2, y = top + rr * (rowH + gap), h = rowH;
                float t0 = start + i * per, trace = clamp((s - t0) / 0.27f), lit = ease(clamp((s - t0 - 0.2f) / 0.3f));
                roundFill(c, x, y, w, h, 22, mix(dark ? mix(bg, 0xFFFFFFFF, 0.04f) : mix(bg, 0xFF000000, 0.04f), dark ? mix(bg, 0xFFFFFFFF, 0.1f) : 0xFFFFFFFF, lit));
                if (trace > 0) {
                    Paint cp = new Paint(Paint.ANTI_ALIAS_FLAG);
                    cp.setStyle(Paint.Style.STROKE);
                    if (trace >= 1) {
                        cp.setColor(withAlpha(accent, 0.5f));
                        cp.setStrokeWidth(1.5f);
                        c.drawRoundRect(r, 22, 22, cp);
                    } else {
                        Path o = new Path();
                        o.addRoundRect(new RectF(x, y, x + w, y + h), 22, 22, Path.Direction.CW);
                        android.graphics.PathMeasure pm = new android.graphics.PathMeasure(o, false);
                        float L = pm.getLength(), head = L * trace;
                        Path seg = new Path();
                        pm.getSegment(Math.max(0, head - L * 0.18f), head, seg, true);
                        cp.setColor(accent);
                        cp.setStrokeWidth(3);
                        cp.setShadowLayer(14, 0, 0, accent);
                        c.drawPath(seg, cp);
                    }
                }
                float a = 0.2f + 0.8f * lit;
                tile(c, x + 20, y + 20 + (1 - lit) * 10, 58, iconOf(it), a);
                if (it.number != null && !it.number.isEmpty()) text(c, plainOf(it.number), x + w - 20, y + 64, 44, black, lit > 0.5f ? accentInk() : soft, a, Paint.Align.RIGHT, w - 100);
                boolean hasSub = it.sub != null && !it.sub.isEmpty();
                text(c, plainOf(it.label), x + 20, y + h - (hasSub ? 52 : 26), 32, black, ink, a, Paint.Align.LEFT, w - 40);
                if (hasSub) text(c, plainOf(it.sub), x + 20, y + h - 20, 22, medium, soft, a, Paint.Align.LEFT, w - 40);
                x += w + gap;
                i++;
            }
        }
        c.restoreToCount(sv);
    }

    /** quad-split-parallel-scenes: four panels play their own tiny scenes at once, beats offset from each other */
    private void quadSplit(Canvas c, Line l, float s) {
        float gap = 8, pw = (W - gap * 3) / 2, ph = (H - gap * 3) / 2;
        List<Item> items = itemsOf(l, 3);
        float[][] pos = {{gap, gap}, {gap * 2 + pw, gap}, {gap, gap * 2 + ph}, {gap * 2 + pw, gap * 2 + ph}};
        int[] cols = {0xFFF2EDE4, 0xFF17140F, accent, mix(0xFFC9A27C, bg, 0.2f)};
        for (int i = 0; i < 4; i++) {
            float x = pos[i][0], y = pos[i][1], t = s - i * 0.12f, a = clamp(t / 0.12f);
            int sv = c.save();
            Path clip = new Path();
            clip.addRoundRect(new RectF(x, y, x + pw, y + ph), 20, 20, Path.Direction.CW);
            c.clipPath(clip);
            p.setColor(withAlpha(cols[i], a));
            c.drawRect(x, y, x + pw, y + ph, p);
            if (i == 0) {
                p.setColor(0xFFE1DBD0);
                c.drawRect(x, y, x + pw, y + 44, p);
                int[] dots = {0xFFFF5F57, 0xFFFEBC2E, 0xFF28C840};
                for (int j = 0; j < 3; j++) {
                    p.setColor(dots[j]);
                    c.drawCircle(x + 22 + j * 18, y + 22, 6, p);
                }
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(plainOf(mainOrSay(l)), 46, 4, pw - 50, ws);
                float ra = rise(t, 0.2f);
                drawWords(c, ws, x + 25, y + 90 + (1 - ra) * 20, ts, 0xFF16171A, ra, -1);
            } else if (i == 1) {
                float pr = clamp((t - 0.3f) / 1.2f);
                text(c, "$ rupantar render", x + 24, y + 70, 22, mono, 0xFFC8C2B6, a, Paint.Align.LEFT, pw);
                p.setColor(0x1AFFFFFF);
                c.drawRect(x + 24, y + 110, x + pw - 24, y + 124, p);
                p.setColor(accent);
                c.drawRect(x + 24, y + 110, x + 24 + (pw - 48) * pr, y + 124, p);
                text(c, Math.round(pr * 100) + "%", x + 24, y + 170, 64, black, 0xFFF2EDE4, a, Paint.Align.LEFT, pw);
                if (pr >= 1) {
                    float z = easeBack(clamp((t - 1.5f) / 0.3f));
                    if (z > 0.05f) text(c, "✓ ready", x + 24, y + ph - 60, 40 * z, black, accent, clamp(z), Paint.Align.LEFT, pw);
                }
            } else if (i == 2) {
                for (int j = 0; j < items.size(); j++) {
                    float k = clamp((t - 0.25f - j * 0.35f) / 0.12f);
                    if (k <= 0) continue;
                    float sc = 1 + 1.4f * (1 - k);
                    String lb = plainOf(items.get(j).label);
                    int s2 = c.save();
                    c.translate(x + 25, y + 110 + j * 150);
                    c.scale(sc, sc);
                    text(c, lb, 0, 0, Math.min(84, fit(lb, black, 84, pw - 50)), black, onAccent(), k, Paint.Align.LEFT, pw - 50);
                    c.restoreToCount(s2);
                }
            } else {
                float btnY = y + ph * 0.42f, clickAt = 1.0f;
                boolean pressed = t > clickAt;
                roundFill(c, x + 30, btnY, pw - 60, 80, 40, pressed ? accent : 0xFF16171A);
                text(c, pressed ? "Published" : "Publish", x + pw / 2, btnY + 52, 32, black, pressed ? onAccent() : 0xFFFFFFFF, a, Paint.Align.CENTER, pw);
                float ck = ease(clamp((t - 0.4f) / 0.6f));
                float cx = x + pw + 30 + (x + pw * 0.62f - x - pw - 30) * ck, cy = y + ph + 40 + (btnY + 50 - y - ph - 40) * ck;
                pointer(c, cx, cy, 0.75f);
                if (t > clickAt + 0.3f) {
                    float nk = easeBack(clamp((t - clickAt - 0.3f) / 0.35f));
                    roundFill(c, x + 20, y + 30 - (1 - nk) * 120, pw - 40, 90, 18, 0xFFFFFFFF);
                    text(c, plainOf(l.sub.isEmpty() ? "Live now" : l.sub), x + 40, y + 86 - (1 - nk) * 120, 26, bold, 0xFF16171A, 1, Paint.Align.LEFT, pw - 80);
                }
            }
            c.restoreToCount(sv);
        }
    }

    /** paparazzi-flash: three flashes, each cutting to a tighter crop of the same card, landing on the number */
    private void flashCrops(Canvas c, Line l, float s) {
        float per = 0.55f * sTempo, start = 0.35f;
        int shot = Math.max(0, Math.min(3, (int) Math.floor((s - start) / per) + 1));
        String big = plainOf(!l.number.isEmpty() ? l.number : keyWord(mainOrSay(l)));
        float bigSize = Math.min(170, fit(big, black, 170, W - 2 * M - 80));
        tp.setTypeface(black);
        tp.setTextSize(bigSize);
        tp.setLetterSpacing(-0.045f);
        float[] crops = {1, 1, 1.4f, Math.max(1.5f, Math.min(2.6f, (W - 100) / Math.max(1, tp.measureText(big))))};
        float zoom = crops[shot] * (1 + 0.015f * (s - start - (shot - 1) * per));
        float cx = W / 2f, cy = H * 0.48f, cw = W - 2 * M, ch = 620, focusY = shot >= 3 ? cy + 40 : cy;
        int sv = c.save();
        c.translate(W / 2f, H * 0.48f);
        c.scale(zoom, zoom);
        c.translate(-cx, -focusY);
        String back = plainOf(l.kicker.isEmpty() ? "rupantar" : l.kicker);
        for (float yy = -200; yy < H + 200; yy += 90) for (float xx = -200; xx < W + 200; xx += 180) text(c, back, xx + (((int) (yy / 90)) % 2) * 90, yy, 20, mono, withAlpha(ink, 0.08f), 1, Paint.Align.LEFT, 200);
        shadowFill(c, cx - cw / 2, cy - ch / 2, cw, ch, 30, panelFill(), 50, 0);
        stroke.setColor(withAlpha(accent, 0.7f));
        stroke.setStrokeWidth(3);
        c.drawRoundRect(r, 30, 30, stroke);
        if (!l.label.isEmpty()) text(c, plainOf(l.label).toUpperCase(Locale.US), cx, cy - ch / 2 + 80, 26, mono, accentInk(), 1, Paint.Align.CENTER, cw - 80);
        text(c, big, cx, cy + 40 + bigSize * 0.36f, bigSize, black, ink, 1, Paint.Align.CENTER, cw - 80);
        wrap(c, plainOf(mainOrSay(l)), cx - cw / 2 + 50, cy + ch / 2 - 150, 40, bold, soft, 1, Layout.Alignment.ALIGN_CENTER, cw - 100, 2);
        c.restoreToCount(sv);
        corners(c, W / 2f, H / 2f, W - 80, H - 180, 40, 0xBFFFFFFF, 3);
        text(c, shot + "/3", W - 60, 140, 24, mono, 0xBFFFFFFF, 1, Paint.Align.RIGHT, 200);
        text(c, "● REC", 60, 140, 24, mono, accent2, ((int) (s * 2)) % 2 == 1 ? 1 : 0.4f, Paint.Align.LEFT, 200);
        float since = s - start - (shot - 1) * per;
        if (shot >= 1 && since < 0.2f) {
            float f = 1 - since / 0.2f;
            p.setColor(withAlpha(0xFFFFFFFF, 0.95f * f * f));
            c.drawRect(0, 0, W, H, p);
        }
    }

    /** comic-panel-split: three slanted panels snap in one after another, the last one taking the screen */
    private void comicPanels(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        if (n == 0) return;
        float per = 0.5f * sTempo, start = 0.25f, slant = 70;
        int last = n - 1;
        float eat = ease(clamp((s - start - last * per - 0.6f) / 0.5f));
        c.drawColor(0xFF16100F);
        float bandH = H / (float) n;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float k = clamp((s - start - i * per) / 0.12f);
            if (k <= 0) continue;
            if (i != last && eat > 0) continue;
            float y0 = i * bandH, y1 = (i + 1) * bandH;
            if (i == last) y0 = y0 * (1 - eat);
            float pad = 10;
            Path pa = new Path();
            pa.moveTo(0, y0 + pad + (i > 0 ? slant : 0) * (i == last ? 1 - eat : 1));
            pa.lineTo(W, y0 + pad);
            pa.lineTo(W, y1 - pad - (i < last ? slant : 0));
            pa.lineTo(0, y1 - pad);
            pa.close();
            p.setColor(i % 2 == 1 ? mix(accent, 0xFF16100F, 0.25f) : 0xFFF3EAD8);
            c.drawPath(pa, p);
            stroke.setColor(0xFFF3EAD8);
            stroke.setStrokeWidth(6);
            c.drawPath(pa, stroke);
            int sv = c.save();
            c.clipPath(pa);
            int fg = i % 2 == 1 ? 0xFFFFFFFF : 0xFF16100F;
            float mid = (y0 + y1) / 2, zoom = 1 + 0.25f * (1 - ease(clamp((s - start - i * per) / 0.5f)));
            c.scale(zoom, zoom, W / 2f, mid);
            if (i == last) {
                stroke.setColor(withAlpha(fg, 0.15f * (1 - eat)));
                stroke.setStrokeWidth(3);
                for (int rr = 0; rr < 28; rr++) {
                    double a = rr / 28.0 * Math.PI * 2;
                    c.drawLine(W / 2f + (float) Math.cos(a) * 200, mid + (float) Math.sin(a) * 200, W / 2f + (float) Math.cos(a) * 900, mid + (float) Math.sin(a) * 900, stroke);
                }
            }
            icon(c, iconOf(it), W - M - 150, mid - 75, 150, withAlpha(fg, 0.2f));
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it.label), i == last ? 70 + 30 * eat : 64, 2, W - 2 * M - 60, ws);
            float hh = rowsOf(ws) * ts * 1.05f;
            drawWords(c, ws, M, mid - hh / 2, ts, fg, k, -1);
            if (it.sub != null && !it.sub.isEmpty()) text(c, plainOf(it.sub), M, mid + hh / 2 + 40, 28, bold, withAlpha(fg, 0.7f), k, Paint.Align.LEFT, W - 2 * M);
            float by = y0 + pad + (i > 0 ? slant : 0) + 20;
            p.setColor(0xFFF3EAD8);
            c.drawRect(M - 20, by, M + 70, by + 44, p);
            stroke.setColor(0xFF16100F);
            stroke.setStrokeWidth(3);
            c.drawRect(M - 20, by, M + 70, by + 44, stroke);
            text(c, String.format(Locale.US, "%02d", i + 1), M + 25, by + 32, 24, mono, 0xFF16100F, 1, Paint.Align.CENTER, 90);
            c.restoreToCount(sv);
        }
        if (eat > 0.6f && !l.main.isEmpty()) wrap(c, plainOf(mainOrSay(l)), M, H * 0.82f, 46, bold, last % 2 == 1 ? 0xFFFFFFFF : 0xFF16100F, ease((eat - 0.6f) / 0.4f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
    }

    /** circle-match-iris: a ranking list, your avatar pulses, and its circle opens into a ring chart of your number */
    private void rankIris(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        if (items.isEmpty()) return;
        int me = Math.min(items.size() - 1, 2);
        float rowH = 130, top = H * 0.24f, iris = 1.3f * sTempo, k = ease(clamp((s - iris) / 0.7f));
        float ax = M + 90, ay = top + me * rowH + rowH / 2;
        if (k < 1) {
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 50, 30, mono, soft, rise(s, 0), Paint.Align.LEFT, W);
            for (int i = 0; i < items.size(); i++) {
                Item it = items.get(i);
                float y = top + i * rowH;
                boolean focus = i == me;
                float a = rise(s, 0.05f + i * 0.05f) * (s > 0.5f && !focus ? 0.32f : 1);
                text(c, String.valueOf(i + 1), M, y + 78, 40, black, soft, a, Paint.Align.LEFT, 40);
                p.setColor(focus ? accent : withAlpha(ink, 0.18f * a));
                c.drawCircle(ax, y + rowH / 2, 36, p);
                text(c, plainOf(it.label), M + 150, y + 78, 42, black, ink, a, Paint.Align.LEFT, W - 2 * M - 300);
                text(c, plainOf(it.number == null ? "" : it.number), W - M, y + 78, 36, mono, focus ? accentInk() : soft, a, Paint.Align.RIGHT, 200);
            }
            for (float d : new float[]{0.6f, 0.9f}) {
                float pr = clamp((s - d) / 0.5f);
                if (pr > 0 && pr < 1) {
                    stroke.setColor(withAlpha(accent, 1 - pr));
                    stroke.setStrokeWidth(3);
                    c.drawCircle(ax, ay, 36 + pr * 60, stroke);
                }
            }
        }
        if (k > 0) {
            float cx = ax + (W / 2f - ax) * k, cy = ay + (H * 0.42f - ay) * k, R = 36 + (250 - 36) * k, lw = 72 - 28 * k;
            int sv = c.save();
            Path clip = new Path();
            clip.addCircle(cx, cy, R + 600 * k * k, Path.Direction.CW);
            c.clipPath(clip);
            c.drawColor(bg);
            String num = !l.number.isEmpty() ? l.number : items.get(me).number == null ? "" : items.get(me).number;
            boolean pct = l.number.contains("%");
            float v = pct ? clamp((float) numberOf(num) / 100f) : 1;
            Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
            ring.setStyle(Paint.Style.STROKE);
            ring.setStrokeWidth(lw);
            ring.setColor(withAlpha(ink, 0.12f));
            c.drawCircle(cx, cy, R, ring);
            float fill = ease(clamp((s - iris - 0.4f) / 0.8f));
            ring.setColor(accent);
            ring.setStrokeCap(Paint.Cap.ROUND);
            r.set(cx - R, cy - R, cx + R, cy + R);
            c.drawArc(r, -90, 360 * Math.max(0.001f, v * fill), false, ring);
            String big = plainOf(!num.isEmpty() ? num : items.get(me).label);
            if (k >= 1) {
                float size = Math.min(110, fit(big, black, 110, 360));
                text(c, countUp(big, fill), cx, cy + size * 0.36f, size, black, ink, 1, Paint.Align.CENTER, 400);
                wrap(c, plainOf(!l.label.isEmpty() ? l.label : mainOrSay(l)), M, cy + R + 80, 48, bold, ink, rise(s - iris - 0.6f, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
            }
            c.restoreToCount(sv);
        }
    }

    /** logo-shrink-wordmark-lockup: a big ring spins down into a solid mark, which steps aside for the name */
    private void wordmarkLockup(Canvas c, Line l, float s) {
        String name = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        float k = clamp(s / (0.75f * sTempo));
        float e = k < 0.5f ? 4 * k * k * k : 1 - (float) Math.pow(-2 * k + 2, 3) / 2;
        float size = Math.min(110, fit(name, black, 110, W - 2 * M - 150));
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        float nw = tp.measureText(name), mark = size * 1.1f, gapM = 30, total = mark + gapM + nw;
        float slide = ease(clamp((s - 0.75f * sTempo - 0.15f) / 0.45f)), cy = H * 0.46f;
        float mx = W / 2f + (W / 2f - total / 2 + mark / 2 - W / 2f) * slide;
        float R = 420 - (420 - mark / 2) * e, rot = e * 2.6f;
        p.setShader(new RadialGradient(mx, cy, Math.max(1, R * 1.6f), withAlpha(accent, 0.35f * (1 - e * 0.6f)), withAlpha(accent, 0), Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
        if (e < 1) {
            float[][] lags = {{0.06f, 0.15f}, {0.03f, 0.3f}, {0, 1}};
            for (float[] lg : lags) {
                float ee = Math.max(0, e - lg[0]), rr = 420 - (420 - mark / 2) * ee;
                stroke.setColor(withAlpha(accent, lg[1]));
                stroke.setStrokeWidth(14 + 10 * ee);
                r.set(mx - rr, cy - rr, mx + rr, cy + rr);
                float st = (float) Math.toDegrees(rot - lg[0] * 10);
                c.drawArc(r, st, 153, false, stroke);
                c.drawArc(r, st + 180, 153, false, stroke);
            }
        } else {
            float snap = clamp((s - 0.75f * sTempo) / 0.4f);
            if (snap < 1) {
                stroke.setColor(withAlpha(accent, 1 - snap));
                stroke.setStrokeWidth(3);
                c.drawCircle(mx, cy, mark / 2 + snap * 160, stroke);
            }
            roundFill(c, mx - mark / 2, cy - mark / 2, mark, mark, mark * 0.28f, accent);
            icon(c, l.icon == null || l.icon.isEmpty() ? "sparkle" : l.icon, mx - mark * 0.3f, cy - mark * 0.3f, mark * 0.6f, onAccent());
        }
        if (slide > 0) {
            float x = W / 2f - total / 2 + mark + gapM;
            for (int i = 0; i < name.length(); i++) {
                String ch = name.substring(i, i + 1);
                tp.setTypeface(black);
                tp.setTextSize(size);
                tp.setLetterSpacing(-0.045f);
                float cw = tp.measureText(ch);
                float p0 = ease(clamp((s - 0.75f * sTempo - 0.35f - i * 0.04f) / 0.3f));
                if (p0 > 0) {
                    blurText((1 - p0) * 2.5f);
                    text(c, ch, x + (1 - p0) * 8, cy + size * 0.36f, size, black, ink, p0, Paint.Align.LEFT, 200);
                    blurText(0);
                }
                x += cw;
            }
            String tag = plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? mainOrSay(l) : "");
            if (!tag.isEmpty()) text(c, tag, W / 2f, cy + mark / 2 + 90, 36, medium, accentInk(), rise(s - 0.75f * sTempo - 0.35f - name.length() * 0.04f, 0.1f), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** ui-strip-away-outro: an editor's panels evaporate from the edges in, leaving only the button, then the name */
    private void stripAway(Canvas c, Line l, float s) {
        float click = 0.6f;
        float[][] layers = {{0, 0, W, 90, 0, -1}, {0, 90, 150, H - 90, -1, 0}, {W - 170, 90, 170, H - 90, 1, 0}, {170, 120, W - 360, H * 0.55f, 0, -1}, {170, 140 + H * 0.55f, W - 360, H * 0.3f, 0, 1}};
        String btn = plainOf(l.label.isEmpty() ? "Publish" : l.label);
        tp.setTypeface(black);
        tp.setTextSize(34);
        tp.setLetterSpacing(-0.02f);
        float bw = tp.measureText(btn) + 80, bh = 76, bx0 = W - 20 - bw, by0 = 8;
        float fly = ease(clamp((s - click - 0.9f) / 0.5f));
        float bx = bx0 + (W / 2f - bw / 2 - bx0) * fly, by = by0 + (H * 0.46f - bh / 2 - by0) * fly;
        for (int i = 0; i < layers.length; i++) {
            float[] L = layers[i];
            float k = ease(clamp((s - click - 0.15f - (layers.length - 1 - i) * 0.08f) / 0.35f));
            if (k >= 1) continue;
            int sv = c.saveLayerAlpha(0, 0, W, H, (int) (255 * (1 - k) * rise(s, 0)));
            c.translate(L[4] * k * 80, L[5] * k * 80);
            float x = L[0], y = L[1], w = L[2], h = L[3];
            roundFill(c, x + 6, y + 6, w - 12, h - 12, 14, i < 3 ? (dark ? mix(bg, 0xFFFFFFFF, 0.06f) : 0xFFF3F2EE) : panelFill());
            stroke.setColor(withAlpha(ink, 0.1f));
            stroke.setStrokeWidth(1.5f);
            c.drawRoundRect(r, 14, 14, stroke);
            if (i == 1) for (int rr = 0; rr < 8; rr++) {
                p.setColor(withAlpha(ink, rr == 2 ? 0.3f : 0.12f));
                c.drawRect(x + 24, y + 40 + rr * 56, x + w - 36, y + 56 + rr * 56, p);
            }
            if (i == 2) for (int rr = 0; rr < 6; rr++) {
                p.setColor(withAlpha(ink, 0.12f));
                c.drawRect(x + 24, y + 40 + rr * 70, x + w - 26, y + 54 + rr * 70, p);
                c.drawRect(x + 24, y + 62 + rr * 70, x + 24 + (w - 50) * 0.6f, y + 72 + rr * 70, p);
            }
            if (i == 3) {
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(mainOrSay(l), 48, 3, w - 60, ws);
                drawWords(c, ws, x + 30, y + 60, ts, ink, 1, -1);
            }
            if (i == 4) for (int rr = 0; rr < 3; rr++) {
                p.setColor(withAlpha(accent, 0.25f));
                c.drawRect(x + 30, y + 40 + rr * 60, x + 30 + (w - 60) * (0.9f - rr * 0.2f), y + 70 + rr * 60, p);
            }
            c.restoreToCount(sv);
        }
        float after = s - click - 1.6f, ba = after > 0 ? 1 - clamp(after / 0.3f) : 1;
        if (ba > 0) {
            Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
            bp.setColor(withAlpha(s > click ? accent : mix(accent, bg, 0.3f), ba));
            if (fly > 0) bp.setShadowLayer(40 * fly, 0, 0, accent);
            r.set(bx, by, bx + bw, by + bh);
            c.drawRoundRect(r, bh / 2, bh / 2, bp);
            text(c, btn, bx + bw / 2, by + 50, 34, black, onAccent(), ba, Paint.Align.CENTER, bw);
            if (s < click + 0.4f) {
                float pk = ease(clamp((s - 0.1f) / 0.45f));
                pointer(c, W / 2f + (bx0 + bw * 0.6f - W / 2f) * pk, H * 0.7f + (by0 + 50 - H * 0.7f) * pk, 0.85f);
            }
        }
        if (after > 0.1f) {
            float p0 = ease(clamp((after - 0.1f) / 0.4f));
            String name = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
            float size = Math.min(120, fit(name, black, 120, W - 2 * M));
            blurText((1 - p0) * 8);
            text(c, name, W / 2f, H * 0.46f + size * 0.36f, size, black, ink, p0, Paint.Align.CENTER, W);
            blurText(0);
            if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.46f + 140, 36, medium, soft, rise(after - 0.4f, 0), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /* ---------- video-shotcraft ports, batch 6: letters, light and effects ---------- */

    private static final class Glyphs {
        final List<String> ch = new ArrayList<>();
        final List<Float> x = new ArrayList<>(), w = new ArrayList<>();
        float width;
    }

    /** Lays one line out glyph by glyph, matching text()'s tracking; x is relative to the line's left edge */
    private Glyphs glyphs(String str, float size, Typeface tf) {
        Glyphs g = new Glyphs();
        tp.setTypeface(tf);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        float sp = (size > 70 ? -0.045f : -0.02f) * size, x = 0;
        int i = 0;
        while (i < str.length()) {
            int n = Character.charCount(str.codePointAt(i));
            String ch = str.substring(i, i + n);
            float w = tp.measureText(ch);
            g.ch.add(ch);
            g.x.add(x);
            g.w.add(w);
            x += w + sp;
            i += n;
        }
        g.width = Math.max(0, x - (g.ch.isEmpty() ? 0 : sp));
        return g;
    }

    private void glyph(Canvas c, String ch, float x, float y, float size, Typeface tf, int color, float a) {
        if (a <= 0 || ch.equals(" ")) return;
        tp.setTypeface(tf);
        tp.setTextSize(size);
        tp.setLetterSpacing(0);
        tp.setTextAlign(Paint.Align.LEFT);
        tp.setColor(withAlpha(color, Math.min(1, a)));
        c.drawText(ch, x, y, tp);
    }

    /** Splits a title into at most `rows` lines that fit, for the per-letter shots */
    private List<String> letterLines(String str, float size, Typeface tf, float maxW, int rows, float[] outSize) {
        float sz = size;
        while (true) {
            List<String> lines = new ArrayList<>();
            String cur = "";
            for (String w : str.trim().split("\\s+")) {
                if (w.isEmpty()) continue;
                String t = cur.isEmpty() ? w : cur + " " + w;
                if (glyphs(t, sz, tf).width > maxW && !cur.isEmpty()) {
                    lines.add(cur);
                    cur = w;
                } else cur = t;
            }
            if (!cur.isEmpty()) lines.add(cur);
            boolean ok = lines.size() <= rows;
            for (String ln : lines) if (glyphs(ln, sz, tf).width > maxW) ok = false;
            if (ok || sz <= 40) {
                outSize[0] = sz;
                return lines;
            }
            sz -= 6;
        }
    }

    /** split-text-stagger: each letter rises out of its own masked line box, one after another */
    private void splitRise(Canvas c, Line l, float s) {
        float[] sz = new float[1];
        List<String> lines = letterLines(plainOf(mainOrSay(l)).toUpperCase(Locale.US), 120, black, W - 2 * M, 4, sz);
        float size = sz[0], lh = size * 1.08f, top = H * 0.44f - lines.size() * lh / 2;
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), M, top - 30, 28, mono, accentInk(), rise(s, 0), Paint.Align.LEFT, W - 2 * M);
        int n = 0;
        for (int ri = 0; ri < lines.size(); ri++) {
            Glyphs g = glyphs(lines.get(ri), size, black);
            float y = top + ri * lh + size * 0.86f;
            int sv = c.save();
            c.clipRect(0, top + ri * lh - size * 0.05f, W, top + ri * lh - size * 0.05f + lh);
            for (int i = 0; i < g.ch.size(); i++) {
                float k = clamp((s - 0.15f - n * 0.035f) / 0.4f), e = 1 - (float) Math.pow(1 - k, 4);
                n++;
                glyph(c, g.ch.get(i), M + g.x.get(i), y + (1 - e) * lh * 1.05f, size, black, ri == lines.size() - 1 ? accentInk() : ink, 1);
            }
            c.restoreToCount(sv);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + lines.size() * lh + 60, 38, medium, soft, rise(s - 0.3f - n * 0.035f, 0), Paint.Align.LEFT, W - 2 * M);
    }

    /** letterform-drift-assembly: letters drift in from scattered directions and slowly lock into the name */
    private void letterDrift(Canvas c, Line l, float s) {
        String word = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        float size = Math.min(150, fit(word, black, 150, W - 2 * M));
        Glyphs g = glyphs(word, size, black);
        float x0 = (W - g.width) / 2, y = H * 0.46f, k = clamp((s - 0.1f) / (1.6f * sTempo)), e = 1 - (float) Math.pow(1 - k, 3);
        for (int i = 0; i < g.ch.size(); i++) {
            double ang = rnd(i, 111) * Math.PI * 2;
            float dist = 300 + rnd(i, 112) * 500, dx = (float) Math.cos(ang) * dist * (1 - e), dy = (float) Math.sin(ang) * dist * (1 - e);
            float sc = 1 + (rnd(i, 113) * 1.5f - 0.3f) * (1 - e), gw = g.w.get(i);
            int sv = c.save();
            c.translate(x0 + g.x.get(i) + gw / 2 + dx, y + dy);
            c.scale(sc, sc);
            if (e < 0.95f) blurText((1 - e) * 6);
            glyph(c, g.ch.get(i), -gw / 2, 0, size, black, e > 0.97f ? accentInk() : ink, clamp(k * 4) * (0.5f + 0.5f * e));
            blurText(0);
            c.restoreToCount(sv);
        }
        if (k >= 1) {
            float lock = clamp((s - 0.1f - 1.6f * sTempo) / 0.3f);
            p.setColor(withAlpha(accent, lock));
            c.drawRect(x0, y + 30, x0 + g.width * ease(lock), y + 35, p);
            String rest = plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? mainOrSay(l) : "");
            if (!rest.isEmpty()) text(c, rest, W / 2f, y + 110, 38, medium, soft, rise(s - 1.9f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
        }
    }

    private float[] bez3(float t, float[] P0, float[] P1, float[] P2, float[] P3) {
        float u = 1 - t;
        float x = u * u * u * P0[0] + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t * t * t * P3[0];
        float y = u * u * u * P0[1] + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t * t * t * P3[1];
        float dx = 3 * u * u * (P1[0] - P0[0]) + 6 * u * t * (P2[0] - P1[0]) + 3 * t * t * (P3[0] - P2[0]);
        float dy = 3 * u * u * (P1[1] - P0[1]) + 6 * u * t * (P2[1] - P1[1]) + 3 * t * t * (P3[1] - P2[1]);
        return new float[]{x, y, (float) Math.atan2(dy, dx)};
    }

    /** text-on-path: letters stream along a rising growth curve, then lift off it into a level title */
    private void textOnPath(Canvas c, Line l, float s) {
        float[] sz = new float[1];
        List<String> lines = letterLines(plainOf(mainOrSay(l)), 84, black, W - 2 * M, 3, sz);
        float size = sz[0];
        float[] P0 = {M - 40, H * 0.82f}, P1 = {W * 0.45f, H * 0.8f}, P2 = {W * 0.6f, H * 0.35f}, P3 = {W + 60, H * 0.22f};
        float flow = clamp(s / (1.1f * sTempo));
        stroke.setColor(withAlpha(accent, 0.35f * (1 - clamp((s - 1.3f * sTempo) / 0.4f))));
        stroke.setStrokeWidth(3);
        Path cv = new Path();
        for (float t = 0; t <= flow; t += 0.02f) {
            float[] q = bez3(t, P0, P1, P2, P3);
            if (t == 0) cv.moveTo(q[0], q[1]);
            else cv.lineTo(q[0], q[1]);
        }
        c.drawPath(cv, stroke);
        float lh = size * 1.08f, top = H * 0.36f - lines.size() * lh / 2;
        List<String> chs = new ArrayList<>();
        List<float[]> tgt = new ArrayList<>();
        for (int ri = 0; ri < lines.size(); ri++) {
            Glyphs g = glyphs(lines.get(ri), size, black);
            for (int i = 0; i < g.ch.size(); i++) {
                chs.add(g.ch.get(i));
                tgt.add(new float[]{M + g.x.get(i), top + ri * lh + size * 0.86f});
            }
        }
        int n = chs.size();
        for (int i = 0; i < n; i++) {
            float along = flow * 1.15f - (i / (float) n) * 0.9f, lift = clamp((s - 1.1f * sTempo - i * 0.012f) / 0.4f);
            if (along <= 0 && lift <= 0) continue;
            float[] q = bez3(Math.min(0.98f, clamp(along) * 0.9f + 0.02f), P0, P1, P2, P3);
            float e = ease(lift), x = q[0] + (tgt.get(i)[0] - q[0]) * e, y = q[1] + (tgt.get(i)[1] - q[1]) * e;
            int sv = c.save();
            c.translate(x, y);
            c.rotate((float) Math.toDegrees(q[2] * (1 - e)));
            glyph(c, chs.get(i), 0, 0, size * (0.7f + 0.3f * e), black, i < n / 2 ? ink : accentInk(), clamp(along * 6));
            c.restoreToCount(sv);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M, top + lines.size() * lh + 70, 38, medium, soft, rise(s - 1.6f * sTempo, 0), Paint.Align.LEFT, W - 2 * M);
    }

    /** letter-drop-physics: letters fall one by one, bounce, and pile into the word */
    private void letterDrop(Canvas c, Line l, float s) {
        String word = plainOf(keyWord(mainOrSay(l))).toUpperCase(Locale.US);
        float size = Math.min(160, fit(word, black, 160, W - 2 * M));
        Glyphs g = glyphs(word, size, black);
        float x0 = (W - g.width) / 2, floor = H * 0.5f;
        p.setColor(withAlpha(ink, 0.15f));
        c.drawRect(M, floor + 14, W - M, floor + 17, p);
        for (int i = 0; i < g.ch.size(); i++) {
            float t = s - (0.15f + (rnd(i, 121) * 0.5f + i * 0.07f) * sTempo);
            if (t <= 0) continue;
            float fallT = 0.38f, y, sq = 0;
            if (t < fallT) y = floor - 900 * (1 - (t / fallT) * (t / fallT));
            else {
                float b = t - fallT;
                y = floor - Math.abs((float) Math.sin(b * 9)) * 110 * (float) Math.exp(-b * 3.5f);
                sq = b < 0.08f ? 0.18f * (1 - b / 0.08f) : 0;
            }
            float tilt = (rnd(i, 122) - 0.5f) * 0.5f * (float) Math.exp(-Math.max(0, t - fallT) * 4), gw = g.w.get(i);
            int sv = c.save();
            c.translate(x0 + g.x.get(i) + gw / 2, y);
            c.rotate((float) Math.toDegrees(tilt));
            c.scale(1 + sq, 1 - sq);
            glyph(c, g.ch.get(i), -gw / 2, 0, size, black, i % 3 == 1 ? accentInk() : ink, 1);
            c.restoreToCount(sv);
        }
        String rest = plainOf(mainOrSay(l).replaceFirst("\\*[^*]+\\*", "")).trim();
        if (rest.isEmpty()) rest = plainOf(l.sub);
        float done = 0.15f + (0.5f + g.ch.size() * 0.07f) * sTempo + 0.5f;
        if (!rest.isEmpty()) wrap(c, rest, M, floor + 80, 52, bold, soft, rise(s - done, 0), Layout.Alignment.ALIGN_CENTER, W - 2 * M, 3);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, H * 0.22f, 30, mono, accentInk(), rise(s, 0), Paint.Align.CENTER, W);
    }

    /** font-weight-pump: the title's strokes swell on each beat and spring back */
    private void weightPump(Canvas c, Line l, float s) {
        float[] sz = new float[1];
        List<String> lines = letterLines(plainOf(mainOrSay(l)).toUpperCase(Locale.US), 120, black, W - 2 * M - 30, 4, sz);
        float size = sz[0], lh = size * 1.1f, top = H * 0.45f - lines.size() * lh / 2;
        float beat = 0.5f * sTempo, bt = s - 0.35f;
        int bi = (int) Math.floor(bt / beat);
        float bf = bt - bi * beat, pump = bt > 0 ? (float) Math.exp(-bf / 0.09f) * (bi % 4 == 3 ? 1.6f : 1) : 0, a = rise(s, 0);
        for (int ri = 0; ri < lines.size(); ri++) {
            float y = top + ri * lh + size * 0.86f;
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.045f);
            tp.setColor(withAlpha(ink, a));
            c.drawText(lines.get(ri), M + 15, y, tp);
            if (pump > 0.01f) {
                tp.setStyle(Paint.Style.STROKE);
                tp.setStrokeJoin(Paint.Join.ROUND);
                tp.setStrokeWidth(size * 0.07f * pump);
                tp.setColor(withAlpha(ri == Math.floorMod(bi, lines.size()) ? accent : ink, a));
                c.drawText(lines.get(ri), M + 15, y, tp);
                tp.setStyle(Paint.Style.FILL);
            }
        }
        for (int i = 0; i < 16; i++) {
            float h = 10 + 60 * pump * (0.4f + 0.6f * rnd(i + bi * 16, 131)), bw = (W - 2 * M) / 16f;
            p.setColor(withAlpha(accent, 0.25f + 0.6f * Math.min(1, pump)));
            c.drawRect(M + i * bw, H * 0.86f - h, M + (i + 1) * bw - 8, H * 0.86f, p);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, M + 15, top + lines.size() * lh + 50, 36, medium, soft, rise(s, 0.4f), Paint.Align.LEFT, W - 2 * M);
    }

    /** karaoke-fill-sync: each word fills from left to right as it is read */
    private void karaokeFill(Canvas c, Line l, float s) {
        float[] sz = new float[1];
        List<String> lines = letterLines(plainOf(mainOrSay(l)), 104, black, W - 2 * M, 5, sz);
        float size = sz[0], lh = size * 1.12f, top = H * 0.45f - lines.size() * lh / 2;
        float sp = glyphs("a a", size, black).width - glyphs("aa", size, black).width;
        List<String> ws = new ArrayList<>();
        List<float[]> pos = new ArrayList<>();
        for (int ri = 0; ri < lines.size(); ri++) {
            float lx = (W - glyphs(lines.get(ri), size, black).width) / 2, x = 0;
            for (String w : lines.get(ri).split(" ")) {
                float ww = glyphs(w, size, black).width;
                ws.add(w);
                pos.add(new float[]{lx + x, top + ri * lh + size * 0.86f, ww});
                x += ww + sp;
            }
        }
        float per = Math.max(0.22f, 2.4f / Math.max(1, ws.size())) * sTempo;
        for (int i = 0; i < ws.size(); i++) {
            float[] q = pos.get(i);
            text(c, ws.get(i), q[0], q[1], size, black, withAlpha(ink, 0.22f), 1, Paint.Align.LEFT, W);
            float k = clamp((s - 0.25f - i * per) / per);
            if (k <= 0) continue;
            int sv = c.save();
            c.clipRect(q[0] - 4, q[1] - size, q[0] - 4 + (q[2] + 8) * k, q[1] + size * 0.3f);
            text(c, ws.get(i), q[0], q[1], size, black, i == ws.size() - 1 ? accentInk() : ink, 1, Paint.Align.LEFT, W);
            c.restoreToCount(sv);
            if (k < 1) {
                p.setColor(accent);
                c.drawRect(q[0] + q[2] * k, q[1] + 14, q[0] + q[2] * k + 6, q[1] + 20, p);
            }
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, top - 50, 28, mono, soft, rise(s, 0), Paint.Align.CENTER, W);
    }

    /** typewriter-error-retype: the wrong phrase is typed, held, backspaced, and the right one typed in its place */
    private void typoRetype(Canvas c, Line l, float s) {
        String wrong = plainOf(!l.label.isEmpty() ? l.label : !l.items.isEmpty() ? l.items.get(0).label : "just a slideshow");
        String right = plainOf(keyWord(mainOrSay(l)));
        String lead = plainOf(!l.kicker.isEmpty() ? l.kicker : mainOrSay(l).replaceFirst("\\*[^*]+\\*", "")).trim();
        float per = 0.055f * sTempo, start = 0.25f, tw = start + wrong.length() * per, hold = tw + 0.5f, del = hold + wrong.length() * 0.025f, tr = del + 0.15f;
        String shown;
        boolean isRight = false;
        if (s < tw) shown = wrong.substring(0, Math.max(0, Math.min(wrong.length(), (int) Math.floor((s - start) / per))));
        else if (s < hold) shown = wrong;
        else if (s < del) shown = wrong.substring(0, Math.max(0, wrong.length() - (int) Math.floor((s - hold) / 0.025f)));
        else if (s < tr) shown = "";
        else {
            shown = right.substring(0, Math.max(0, Math.min(right.length(), (int) Math.floor((s - tr) / per))));
            isRight = true;
        }
        if (!lead.isEmpty()) text(c, lead, W / 2f, H * 0.38f, 40, medium, soft, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        String full = isRight ? right : wrong;
        float size = Math.min(110, fit(full, black, 110, W - 2 * M - 30));
        float gw = glyphs(shown, size, black).width, x = W / 2f - glyphs(full, size, black).width / 2, y = H * 0.5f;
        if (s >= hold - 0.18f && s < hold && !isRight) {
            p.setColor(withAlpha(accent2, 0.3f));
            c.drawRect(x - 6, y - size * 0.85f, x + gw + 6, y + size * 0.25f, p);
        }
        text(c, shown, x, y, size, black, isRight ? accentInk() : withAlpha(ink, 0.55f), 1, Paint.Align.LEFT, W);
        if (!isRight && s >= tw && s < del) {
            stroke.setColor(withAlpha(accent2, 0.8f));
            stroke.setStrokeWidth(4);
            c.drawLine(x, y - size * 0.3f, x + gw, y - size * 0.3f, stroke);
        }
        boolean blink = ((int) Math.floor(s * 2.5f)) % 2 == 0 || (s > start && s < tr + right.length() * per);
        if (blink) {
            p.setColor(accent);
            c.drawRect(x + gw + 6, y - size * 0.78f, x + gw + 12, y + size * 0.17f, p);
        }
        if (isRight && !l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.62f, 36, medium, soft, rise(s - tr - right.length() * per, 0.1f), Paint.Align.CENTER, W - 2 * M);
    }

    /** brand-ink-open: a crosshair is drawn in ink, the name is pressed in letter by letter, a tagline types out */
    private void brandInk(Canvas c, Line l, float s) {
        String name = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        float size = Math.min(130, fit(name, black, 130, W - 2 * M));
        Glyphs g = glyphs(name, size, black);
        float cx = W / 2f, cy = H * 0.45f, d = ease(clamp(s / 0.5f)), ly = cy - size * 0.32f;
        stroke.setColor(withAlpha(ink, 0.35f));
        stroke.setStrokeWidth(2);
        c.drawLine(cx - W / 2f * d, ly, cx + W / 2f * d, ly, stroke);
        c.drawLine(cx, ly - 300 * d, cx, ly + 300 * d, stroke);
        c.drawCircle(cx, ly, 160 * d, stroke);
        float fade = clamp((s - 1.1f) / 0.4f);
        if (fade > 0) {
            p.setColor(withAlpha(bg, fade * 0.85f));
            c.drawRect(0, 0, W, H, p);
        }
        float x0 = cx - g.width / 2;
        for (int i = 0; i < g.ch.size(); i++) {
            float k = clamp((s - 0.45f - i * 0.06f) / 0.18f);
            if (k <= 0) continue;
            float sc = 1 + 0.4f * (1 - easeOut3(k)), gw = g.w.get(i);
            int sv = c.save();
            c.translate(x0 + g.x.get(i) + gw / 2, cy);
            c.scale(sc, sc);
            glyph(c, g.ch.get(i), -gw / 2, 0, size, black, ink, k);
            c.restoreToCount(sv);
        }
        String tag = plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? mainOrSay(l) : "");
        float ts = 0.55f + g.ch.size() * 0.06f + 0.2f;
        if (!tag.isEmpty() && s > ts) text(c, tag.substring(0, Math.min(tag.length(), (int) Math.floor((s - ts) / (0.04f * sTempo)))), cx, cy + 90, 32, mono, accentInk(), 1, Paint.Align.CENTER, W - 2 * M);
    }

    /** spotlight-sweep-reveal: a title barely visible in the dark is lit by a swinging follow-spot */
    private void sweepLight(Canvas c, Line l, float s) {
        List<KWord> ws = new ArrayList<>();
        float size = layWords(mainOrSay(l), 110, 4, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float height = rowsOf(ws) * size * 1.05f, top = H * 0.45f - height / 2;
        drawWords(c, ws, M, top, size, withAlpha(ink, 0.12f), 1, -1);
        float sw = (float) Math.sin(clamp(s / (1.8f * sTempo)) * Math.PI * 1.5 - Math.PI / 2);
        float settle = ease(clamp((s - 1.8f * sTempo) / 0.5f));
        float lx = W / 2f + sw * W * 0.42f * (1 - settle), ly = top + height / 2, R = 240 + settle * 500;
        Path cone = new Path();
        cone.moveTo(W / 2f - 20, -10);
        cone.lineTo(W / 2f + 20, -10);
        cone.lineTo(lx + R * 0.8f, ly);
        cone.lineTo(lx - R * 0.8f, ly);
        cone.close();
        p.setShader(new LinearGradient(0, 0, 0, ly, 0x00FFF0D2, 0x12FFF0D2, Shader.TileMode.CLAMP));
        c.drawPath(cone, p);
        p.setShader(null);
        for (int k = 0; k < 6; k++) {
            int sv = c.save();
            Path cl = new Path();
            cl.addCircle(lx, ly, R * (1 - k * 0.14f), Path.Direction.CW);
            c.clipPath(cl);
            drawWords(c, ws, M, top, size, ink, 0.3f, -1);
            c.restoreToCount(sv);
        }
        p.setShader(new RadialGradient(lx, ly, R, 0x1FFFF0D2, 0x00FFF0D2, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
        if (settle > 0.5f && !l.sub.isEmpty()) text(c, l.sub, W / 2f, top + height + 70, 38, medium, soft, rise(s - 2.1f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** sheen-sweep: a dark hero card, crowned once by a slow diagonal band of light */
    private void sheenCard(Canvas c, Line l, float s) {
        float cw = W - 2 * M, ch = 560, x = M, y = H * 0.46f - ch / 2, a = rise(s, 0);
        Paint cp = new Paint(Paint.ANTI_ALIAS_FLAG);
        cp.setShader(new LinearGradient(x, y, x + cw, y + ch, 0xFF1D1E24, 0xFF0D0E12, Shader.TileMode.CLAMP));
        cp.setAlpha((int) (255 * a));
        cp.setShadowLayer(60, 0, 24, withAlpha(0xFF000000, 0.5f * a));
        r.set(x, y + (1 - a) * 30, x + cw, y + ch + (1 - a) * 30);
        c.drawRoundRect(r, 34, 34, cp);
        stroke.setColor(0x14FFFFFF);
        stroke.setStrokeWidth(1.5f);
        r.set(x, y, x + cw, y + ch);
        c.drawRoundRect(r, 34, 34, stroke);
        tile(c, x + 40, y + 40, 90, l.items.isEmpty() ? "star" : iconOf(l.items.get(0)), a);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker).toUpperCase(Locale.US), x + cw - 40, y + 76, 22, mono, 0x80FFFFFF, a, Paint.Align.RIGHT, 300);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 3, cw - 80, ws);
        drawWords(c, ws, x + 40, y + ch - 60 - rowsOf(ws) * ts * 1.05f - (l.sub.isEmpty() ? 0 : 50), ts, 0xFFF5F4F0, a, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, x + 40, y + ch - 50, 32, medium, 0x99FFFFFF, a, Paint.Align.LEFT, cw - 80);
        float k = clamp((s - 0.6f) / (1.1f * sTempo));
        if (k > 0 && k < 1) {
            int sv = c.save();
            Path clip = new Path();
            clip.addRoundRect(new RectF(x, y, x + cw, y + ch), 34, 34, Path.Direction.CW);
            c.clipPath(clip);
            float bx = x - 300 + (cw + 600) * ease(k);
            c.rotate(20, bx, y + ch / 2);
            p.setShader(new LinearGradient(bx - 140, 0, bx + 140, 0, new int[]{0x00FFFFFF, 0x38FFFFFF, 0x00FFFFFF}, null, Shader.TileMode.CLAMP));
            c.drawRect(bx - 140, y - 200, bx + 140, y + ch + 200, p);
            p.setShader(null);
            c.restoreToCount(sv);
        }
    }

    /** attention-bounce: a row of app icons; one keeps hopping, each hop higher, until the camera moves to it */
    private void attentionBounce(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        int n = items.size();
        if (n == 0) return;
        int hero = Math.min(n - 1, n / 2);
        float size = Math.min(110, (W - 2 * M - (n - 1) * 24) / n), dockW = n * size + (n - 1) * 24 + 48, dockY = H * 0.62f;
        float zoom = ease(clamp((s - 1.9f * sTempo) / 0.6f)), hx = (W - dockW) / 2 + 24 + hero * (size + 24) + size / 2;
        int sv = c.save();
        c.translate(W / 2f, dockY);
        c.scale(1 + 0.35f * zoom, 1 + 0.35f * zoom);
        c.translate(-(W / 2f + (hx - W / 2f) * zoom), -dockY);
        roundFill(c, (W - dockW) / 2, dockY - size / 2 - 24, dockW, size + 48, 36, dark ? 0x14FFFFFF : 0x0F000000);
        for (int i = 0; i < n; i++) {
            float x = (W - dockW) / 2 + 24 + i * (size + 24), y = dockY - size / 2, sq = 0;
            if (i == hero) {
                float[] hops = {0.4f * sTempo, 0.95f * sTempo, 1.5f * sTempo};
                for (int j = 0; j < 3; j++) {
                    float t = s - hops[j], dur = 0.42f + j * 0.06f;
                    if (t > 0 && t < dur) y -= (float) Math.sin(t / dur * Math.PI) * (60 + j * 45);
                    if (t > dur && t < dur + 0.08f) sq = 0.12f * (1 - (t - dur) / 0.08f);
                }
            }
            int s2 = c.save();
            c.scale(1 + sq, 1 - sq, x + size / 2, y + size);
            tile(c, x, y, size, iconOf(items.get(i)), rise(s, 0.05f * i));
            c.restoreToCount(s2);
            if (i == hero) {
                p.setColor(accent);
                c.drawCircle(x + size / 2, dockY + size / 2 + 14, 5, p);
                if (s > 0.9f * sTempo) {
                    p.setColor(accent2);
                    c.drawCircle(x + size - 4, y + 4, 16, p);
                    text(c, String.valueOf(Math.min(9, 1 + (int) Math.floor((s - 0.9f) / 0.55f))), x + size - 4, y + 13, 22, bold, 0xFFFFFFFF, 1, Paint.Align.CENTER, 40);
                }
            }
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 76, 3, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, H * 0.24f, ts, ink, rise(s, 0), -1);
        if (zoom > 0.5f) text(c, plainOf(items.get(hero).label), W / 2f, dockY + size * 1.4f + 70, 44, black, accentInk(), rise(s - 2.2f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** flyline-arc: an arc of light shoots from one card to another, and the target lights up as it lands */
    private void flyline(Canvas c, Line l, float s) {
        float top = header(c, l, s);
        List<Item> items = itemsOf(l, 4);
        int n = items.size();
        float cw = (W - 2 * M - 24) / 2, ch = 190, per = 0.55f * sTempo, start = 0.5f;
        float[][] pos = new float[n][2];
        for (int i = 0; i < n; i++) {
            pos[i][0] = M + (i % 2) * (cw + 24);
            pos[i][1] = top + (i / 2) * (ch + 150) + (i % 2) * 100;
        }
        Paint ln = new Paint(Paint.ANTI_ALIAS_FLAG);
        ln.setStyle(Paint.Style.STROKE);
        ln.setStrokeWidth(4);
        ln.setStrokeCap(Paint.Cap.ROUND);
        ln.setColor(accent);
        ln.setShadowLayer(16, 0, 0, accent);
        for (int h = 0; h < n - 1; h++) {
            float k = clamp((s - start - h * per) / (per * 0.7f));
            if (k <= 0) continue;
            float ax = pos[h][0] + cw / 2, ay = pos[h][1] + ch / 2, bx = pos[h + 1][0] + cw / 2, by = pos[h + 1][1] + ch / 2;
            float mx = (ax + bx) / 2 + (h % 2 == 1 ? -160 : 160), my = Math.min(ay, by) - 120, e = easeOut3(k);
            Path pa = new Path();
            pa.moveTo(ax, ay);
            for (float t = 0.02f; t <= e; t += 0.02f) {
                float u = 1 - t;
                pa.lineTo(u * u * ax + 2 * u * t * mx + t * t * bx, u * u * ay + 2 * u * t * my + t * t * by);
            }
            c.drawPath(pa, ln);
            if (k < 1) {
                float u = 1 - e;
                p.setColor(0xFFFFFFFF);
                c.drawCircle(u * u * ax + 2 * u * e * mx + e * e * bx, u * u * ay + 2 * u * e * my + e * e * by, 8, p);
            }
        }
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float x = pos[i][0], y = pos[i][1], hitAt = start + (i - 1) * per + per * 0.7f;
            float lit = i == 0 ? clamp((s - start) / 0.2f) : clamp((s - hitAt) / 0.2f);
            float pulse = i > 0 && s > hitAt ? (float) Math.exp(-(s - hitAt) / 0.18f) : 0;
            if (pulse > 0.02f) {
                p.setShader(new RadialGradient(x + cw / 2, y + ch / 2, 220, withAlpha(accent, 0.45f * pulse), withAlpha(accent, 0), Shader.TileMode.CLAMP));
                c.drawRect(x - 200, y - 200, x + cw + 200, y + ch + 200, p);
                p.setShader(null);
            }
            float a = rise(s, 0.1f + i * 0.05f);
            cardBox(c, x, y, cw, ch, 24, a);
            if (lit > 0) {
                stroke.setColor(withAlpha(accent, lit));
                stroke.setStrokeWidth(3);
                r.set(x, y, x + cw, y + ch);
                c.drawRoundRect(r, 24, 24, stroke);
            }
            tile(c, x + 20, y + 20, 60, iconOf(it), a);
            text(c, plainOf(it.label), x + 20, y + 132, 32, black, ink, a, Paint.Align.LEFT, cw - 40);
            if (!subOf(it).isEmpty()) text(c, subOf(it), x + 20, y + 170, 24, medium, soft, a, Paint.Align.LEFT, cw - 40);
        }
    }

    /** glow-orb-ambient: three big soft orbs drift, and the centre card's rim glows wherever one comes close */
    private void glowOrbs(Canvas c, Line l, float s) {
        int[] cols = {accent, accent2, mix(accent, 0xFF7AA2FF, 0.5f)};
        float[][] orbs = new float[3][2];
        for (int i = 0; i < 3; i++) {
            float t = s * 0.35f + i * 2.1f;
            orbs[i][0] = W / 2f + (float) Math.cos(t) * 260 + (float) Math.sin(t * 1.7f) * 80;
            orbs[i][1] = H * 0.46f + (float) Math.sin(t * 0.8f) * 420;
            p.setShader(new RadialGradient(orbs[i][0], orbs[i][1], 340, withAlpha(cols[i], 0.55f), withAlpha(cols[i], 0), Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
        }
        p.setShader(null);
        float cw = W - 2 * M - 40, ch = 420, x = (W - cw) / 2, y = H * 0.46f - ch / 2, a = rise(s, 0.1f);
        roundFill(c, x, y, cw, ch, 32, withAlpha(dark ? 0xB8101014 : 0xBFFFFFFF, a));
        for (int i = 0; i < 3; i++) {
            float near = clamp(1 - (float) Math.hypot(orbs[i][0] - W / 2f, orbs[i][1] - H * 0.46f) / 520);
            if (near <= 0) continue;
            Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
            rim.setStyle(Paint.Style.STROKE);
            rim.setStrokeWidth(3);
            rim.setShader(new RadialGradient(orbs[i][0], orbs[i][1], 420, withAlpha(cols[i], near * a), withAlpha(cols[i], 0), Shader.TileMode.CLAMP));
            r.set(x, y, x + cw, y + ch);
            c.drawRoundRect(r, 32, 32, rim);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), x + 40, y + 70, 26, mono, accentInk(), a, Paint.Align.LEFT, cw - 80);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 74, 3, cw - 80, ws);
        drawWords(c, ws, x + 40, y + 100, ts, ink, a, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, x + 40, y + ch - 50, 32, medium, soft, a, Paint.Align.LEFT, cw - 80);
    }

    /** radial-ripple-phone-chips: rings breathe out from a phone whose feed scrolls, chips pop up on either side */
    private void phoneRipple(Canvas c, Line l, float s) {
        float cx = W / 2f, cy = H * 0.52f;
        stroke.setStrokeWidth(2);
        for (int i = 0; i < 4; i++) {
            float ph = (s * 0.5f + i / 4f) % 1f;
            stroke.setColor(withAlpha(accent, 0.35f * (1 - ph)));
            c.drawCircle(cx, cy, 220 + ph * 340, stroke);
        }
        float pw = 300, ph = 600, px = cx - pw / 2, py = cy - ph / 2;
        shadowFill(c, px - 12, py - 12, pw + 24, ph + 24, 52, 0xFF0E0F12, 50, 0);
        int sv = c.save();
        Path clip = new Path();
        clip.addRoundRect(new RectF(px, py, px + pw, py + ph), 42, 42, Path.Direction.CW);
        c.clipPath(clip);
        c.drawColor(dark ? 0xFF1A1B20 : 0xFFF6F4EF);
        float scroll = (s * 40) % 170;
        for (int rr = -1; rr < 5; rr++) {
            float y = py + 70 + rr * 170 - scroll;
            roundFill(c, px + 18, y, pw - 36, 150, 18, dark ? 0x12FFFFFF : 0x0D000000);
            p.setColor(withAlpha(rr % 2 != 0 ? accent2 : accent, 0.6f));
            c.drawCircle(px + 50, y + 34, 16, p);
            p.setColor(dark ? 0x2EFFFFFF : 0x24000000);
            c.drawRect(px + 78, y + 26, px + 198, y + 38, p);
            c.drawRect(px + 34, y + 70, px + pw - 56, y + 80, p);
            c.drawRect(px + 34, y + 92, px + pw - 96, y + 102, p);
        }
        roundFill(c, cx - 50, py + 10, 100, 26, 13, 0xFF0E0F12);
        c.restoreToCount(sv);
        List<Item> items = itemsOf(l, 4);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            boolean left = i % 2 == 0;
            float k = easeBack(clamp((s - 0.4f - i * 0.25f) / 0.4f));
            if (k <= 0) continue;
            String label = plainOf(it.label);
            tp.setTypeface(bold);
            tp.setTextSize(28);
            tp.setLetterSpacing(-0.02f);
            float w = tp.measureText(label) + 90, bob = (float) Math.sin(s * 1.6f + i) * 8;
            float x = Math.max(16, Math.min(W - 16 - w, left ? px - 40 - w * 0.55f : px + pw + 40 - w * 0.45f)), y = py + 90 + i * 130 + bob;
            int s2 = c.save();
            c.scale(k, k, x + w / 2, y + 30);
            shadowFill(c, x, y, w, 60, 30, panelFill(), 20, 0);
            c.restoreToCount(s2);
            if (k > 0.3f) {
                icon(c, iconOf(it), x + 18, y + 15, 30, accent);
                text(c, label, x + 60, y + 41, 28, bold, ink, clamp(k), Paint.Align.LEFT, w);
            }
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
    }

    /** scanline-assemble-flyin: a blueprint with dashed slots; as a scanline passes each slot, its piece flies in */
    private void scanAssemble(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        stroke.setColor(withAlpha(accent, 0.08f));
        stroke.setStrokeWidth(1);
        for (float x = 0; x < W; x += 40) c.drawLine(x, 0, x, H, stroke);
        for (float y = 0; y < H; y += 40) c.drawLine(0, y, W, y, stroke);
        List<float[]> slots = new ArrayList<>();
        slots.add(new float[]{M, 160, W - 2 * M, 200});
        for (int i = 0; i < items.size(); i++) slots.add(new float[]{M + (i % 2) * ((W - 2 * M) / 2 + 10), 400 + (i / 2) * 230, (W - 2 * M) / 2 - 10, 200});
        slots.add(new float[]{M, 400 + ((items.size() + 1) / 2) * 230, W - 2 * M, 100});
        float scanY = 100 + clamp((s - 0.2f) / (1.5f * sTempo)) * (H - 140);
        for (int i = 0; i < slots.size(); i++) {
            float[] q = slots.get(i);
            float x = q[0], y = q[1], w = q[2], h = q[3];
            Paint dash = new Paint(Paint.ANTI_ALIAS_FLAG);
            dash.setStyle(Paint.Style.STROKE);
            dash.setStrokeWidth(2);
            dash.setColor(withAlpha(accent, 0.4f));
            dash.setPathEffect(new android.graphics.DashPathEffect(new float[]{8, 8}, 0));
            r.set(x, y, x + w, y + h);
            c.drawRoundRect(r, 20, 20, dash);
            float hitT = 0.2f + (y + h - 100) / (H - 140) * 1.5f * sTempo, k = clamp((s - hitT) / 0.35f);
            if (k <= 0) continue;
            float e = easeBack(k), from = i % 2 == 1 ? 1 : -1;
            int sv = c.save();
            c.translate(from * (1 - e) * W, (1 - e) * -80);
            if (i == 0) {
                cardBox(c, x, y, w, h, 20, clamp(k * 2));
                if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), x + 30, y + 54, 24, mono, accentInk(), 1, Paint.Align.LEFT, w - 60);
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(mainOrSay(l), 56, 2, w - 60, ws);
                drawWords(c, ws, x + 30, y + 74, ts, ink, 1, -1);
            } else if (i == slots.size() - 1) {
                roundFill(c, x, y, w, h, 20, accent);
                text(c, plainOf(!l.sub.isEmpty() ? l.sub : !l.label.isEmpty() ? l.label : "Get started"), x + w / 2, y + h / 2 + 12, 34, black, onAccent(), 1, Paint.Align.CENTER, w - 40);
            } else {
                Item it = items.get(i - 1);
                cardBox(c, x, y, w, h, 20, 1);
                tile(c, x + 20, y + 20, 56, iconOf(it), 1);
                text(c, plainOf(it.label), x + 20, y + 130, 30, black, ink, 1, Paint.Align.LEFT, w - 40);
                if (!subOf(it).isEmpty()) text(c, subOf(it), x + 20, y + 168, 22, medium, soft, 1, Paint.Align.LEFT, w - 40);
            }
            c.restoreToCount(sv);
        }
        if (s > 0.2f && s < 0.25f + 1.5f * sTempo) {
            p.setShader(new LinearGradient(0, scanY - 60, 0, scanY, withAlpha(accent, 0), withAlpha(accent, 0.25f), Shader.TileMode.CLAMP));
            c.drawRect(0, scanY - 60, W, scanY, p);
            p.setShader(null);
            p.setColor(mix(accent, 0xFFFFFFFF, 0.4f));
            c.drawRect(0, scanY - 1.5f, W, scanY + 1.5f, p);
        }
    }

    /* ---------- video-shotcraft ports, batch 7: UI, rhythm, transitions and the finale ---------- */

    /** changelog-scroll-brake: a long list rushes up the screen, slams on the brakes, and lands on the one that matters */
    private void scrollBrake(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        Item target = items.get(items.size() - 1);
        float rowH = 110;
        int total = 26, ti = total - 4;
        float k = clamp((s - 0.15f) / (1.3f * sTempo));
        float e = k < 0.75f ? k / 0.75f * 0.97f : 0.97f + 0.03f * (1 - (float) Math.pow(1 - (k - 0.75f) / 0.25f, 3));
        float over = k >= 0.75f && k < 1 ? (float) Math.sin((k - 0.75f) / 0.25f * Math.PI) * 30 : 0;
        float landY = H * 0.5f, offset = ti * rowH * e - over, blur = k < 0.75f ? Math.min(10, 12 / 0.75f * (1 - k * 0.6f)) : 0;
        float dim = k >= 1 ? 1 - 0.75f * clamp((s - 0.15f - 1.3f * sTempo) / 0.3f) : 1;
        int sv = c.save();
        c.clipRect(0, 220, W, H - 80);
        for (int i = 0; i < total; i++) {
            Item it = i == ti ? target : items.get(i % items.size());
            float y = landY + (i - ti) * rowH + (ti * rowH - offset);
            if (y < 100 || y > H + 100) continue;
            boolean isT = i == ti && k >= 1;
            float a = isT ? 1 : dim;
            if (isT) roundFill(c, M - 16, y - 70, W - 2 * M + 32, rowH - 14, 18, withAlpha(accent, 0.18f));
            blurText(blur);
            text(c, String.format(Locale.US, "v%.1f", 3 + (total - i) * 0.1f), M, y, 24, mono, soft, a, Paint.Align.LEFT, 100);
            text(c, plainOf(it.label), M + 110, y, 34, isT ? black : bold, isT ? accentInk() : ink, a, Paint.Align.LEFT, W - 2 * M - 120);
            blurText(0);
            p.setColor(withAlpha(ink, 0.08f * a));
            c.drawRect(M, y + 28, W - M, y + 29.5f, p);
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 100, ts, ink, rise(s, 0), -1);
        if (k >= 1) {
            float lk = easeBack(clamp((s - 0.15f - 1.3f * sTempo) / 0.3f));
            corners(c, W / 2f, landY - 20, (W - 2 * M + 50) * (1.3f - 0.3f * lk), (rowH + 10) * (1.3f - 0.3f * lk), 28, withAlpha(accent, clamp(lk)), 5);
            if (target.sub != null && !target.sub.isEmpty()) text(c, plainOf(target.sub), W / 2f, H * 0.9f, 34, medium, ink, rise(s - 0.15f - 1.3f * sTempo - 0.2f, 0), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** diagram-cascade-build: a prompt is typed, then a tree grows level by level, lines first and nodes after */
    private void diagramBuild(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        String prompt = plainOf(!l.label.isEmpty() ? l.label : mainOrSay(l));
        float per = Math.min(0.035f, 0.9f / Math.max(1, prompt.length())) * sTempo;
        int typed = Math.max(0, Math.min(prompt.length(), (int) Math.floor((s - 0.15f) / per)));
        float done = 0.15f + prompt.length() * per + 0.2f;
        roundFill(c, M, 130, W - 2 * M, 90, 45, panelFill());
        icon(c, "sparkle", M + 28, 158, 34, accent);
        text(c, prompt.substring(0, typed), M + 80, 188, 30, medium, dark ? ink : DARK_INK, 1, Paint.Align.LEFT, W - 2 * M - 110);
        List<float[]> nodes = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        nodes.add(new float[]{W / 2f, 380, 0, -1});
        labels.add(plainOf(keyWord(mainOrSay(l))));
        int kids = Math.min(2, items.size());
        for (int i = 0; i < kids; i++) {
            nodes.add(new float[]{W * (0.28f + 0.44f * i), 640, 1, 0});
            labels.add(plainOf(items.get(i).label));
        }
        int gN = Math.max(0, Math.min(4, items.size() - 2));
        for (int i = 0; i < gN; i++) {
            nodes.add(new float[]{M + 70 + i * ((W - 2 * M - 140) / Math.max(1, gN - 1)), 920, 2, 1 + (i < gN / 2f ? 0 : Math.min(1, kids - 1))});
            labels.add(plainOf(items.get(i + 2).label));
        }
        float t3 = done + 3 * 0.45f * sTempo;
        float breathe = s > t3 ? 1 + 0.02f * (float) Math.sin(clamp((s - t3) / 0.5f) * Math.PI) : 1;
        int sv = c.save();
        c.scale(breathe, breathe, W / 2f, 650);
        stroke.setColor(withAlpha(ink, 0.35f));
        stroke.setStrokeWidth(2.5f);
        for (float[] nd : nodes) {
            if (nd[3] < 0) continue;
            float[] pa = nodes.get((int) nd[3]);
            float k = ease(clamp((s - (done + nd[2] * 0.45f * sTempo) + 0.2f) / 0.3f));
            if (k <= 0) continue;
            float my = (pa[1] + nd[1]) / 2, ex = pa[0] + (nd[0] - pa[0]) * k, ey = pa[1] + 40 + (nd[1] - 40 - pa[1] - 40) * k;
            Path ph = new Path();
            ph.moveTo(pa[0], pa[1] + 40);
            ph.cubicTo(pa[0], my, ex, my, ex, ey);
            c.drawPath(ph, stroke);
        }
        for (int i = 0; i < nodes.size(); i++) {
            float[] nd = nodes.get(i);
            int lv = (int) nd[2];
            float k = easeBack(clamp((s - (done + lv * 0.45f * sTempo) - 0.1f) / 0.35f));
            if (k <= 0) continue;
            tp.setTypeface(bold);
            tp.setTextSize(lv > 0 ? 26 : 34);
            tp.setLetterSpacing(-0.02f);
            float w = Math.min(lv == 2 ? 150 : 300, tp.measureText(labels.get(i)) + 48), h = lv > 0 ? 64 : 80;
            int s2 = c.save();
            c.translate(nd[0], nd[1]);
            c.scale(k, k);
            roundFill(c, -w / 2, -h / 2, w, h, 18, lv == 0 ? accent : panelFill());
            c.restoreToCount(s2);
            text(c, labels.get(i), nd[0], nd[1] + (lv > 0 ? 9 : 12), lv > 0 ? 26 : 34, bold, lv == 0 ? onAccent() : ink, clamp(k), Paint.Align.CENTER, w - 16);
        }
        c.restoreToCount(sv);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.9f, 34, medium, soft, rise(s - t3, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** cursor-cast-ensemble: named team cursors fly onto the board, drift, and one of them drops a sticky note */
    private void collabCursors(Canvas c, Line l, float s) {
        List<Item> people = itemsOf(l, 5);
        if (people.isEmpty()) return;
        int[] cols = {accent, accent2, 0xFF7AA2FF, 0xFFB28DFF, 0xFF4FD1A5};
        p.setColor(withAlpha(ink, 0.06f));
        for (float y = 30; y < H; y += 36) for (float x = 18; x < W; x += 36) c.drawRect(x, y, x + 2.5f, y + 2.5f, p);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 74, 3, W - 2 * M, ws);
        drawWords(c, ws, M, 150, ts, ink, rise(s, 0), -1);
        float stickyAt = 1.6f * sTempo, sk = easeBack(clamp((s - stickyAt) / 0.35f)), sx = W * 0.3f, sy = H * 0.55f;
        if (sk > 0) {
            int sv = c.save();
            c.translate(sx + 150, sy + 110);
            c.rotate(-2.3f);
            c.scale(sk, sk);
            shadowFill(c, -150, -110, 300, 220, 4, mix(0xFFFFD166, bg, 0.1f), 20, 8);
            c.restoreToCount(sv);
            String note = plainOf(!l.sub.isEmpty() ? l.sub : people.get(0).sub != null && !people.get(0).sub.isEmpty() ? people.get(0).sub : "Ship it");
            String[] words = note.split(" ");
            int n = (int) Math.floor(clamp((s - stickyAt - 0.3f) / 0.8f) * words.length);
            if (sk > 0.8f && n > 0) {
                StringBuilder b = new StringBuilder();
                for (int i = 0; i < n; i++) b.append(i > 0 ? " " : "").append(words[i]);
                wrap(c, b.toString(), sx + 30, sy + 30, 36, bold, 0xFF1A1814, 1, Layout.Alignment.ALIGN_NORMAL, 240, 4);
            }
        }
        for (int i = 0; i < people.size(); i++) {
            int col = cols[i % cols.length];
            float k = easeOut3(clamp((s - 0.2f - i * 0.12f) / 0.6f));
            if (k <= 0) continue;
            float homeX = M + 60 + ((i * 173) % (W - 2 * M - 220)), homeY = H * 0.5f + ((i * 211) % 420);
            float x = homeX + (float) Math.sin(s * 0.9f + i * 1.7f) * 30, y = homeY + (float) Math.cos(s * 0.7f + i) * 24;
            if (i == 0) {
                float m = ease(clamp((s - stickyAt + 0.45f) / 0.45f));
                x += (sx + 260 - x) * m;
                y += (sy + 190 - y) * m;
            }
            float ox = i % 2 == 1 ? W + 100 : -100, fx = ox + (x - ox) * k, fy = y + (1 - k) * 300;
            Path ar = new Path();
            ar.moveTo(fx, fy);
            ar.lineTo(fx, fy + 34);
            ar.lineTo(fx + 9, fy + 26);
            ar.lineTo(fx + 24, fy + 25);
            ar.close();
            p.setColor(col);
            c.drawPath(ar, p);
            stroke.setColor(0xFFFFFFFF);
            stroke.setStrokeWidth(2);
            c.drawPath(ar, stroke);
            String name = plainOf(people.get(i).label);
            tp.setTypeface(bold);
            tp.setTextSize(22);
            tp.setLetterSpacing(-0.02f);
            float w = tp.measureText(name) + 24;
            roundFill(c, fx + 14, fy + 30, w, 36, 18, col);
            text(c, name, fx + 26, fy + 55, 22, bold, 0xFFFFFFFF, 1, Paint.Align.LEFT, w);
        }
    }

    /** segmented-thumb: a pill switch floats in, and its thumb slides from option to option */
    private void segmentedThumb(Canvas c, Line l, float s) {
        List<Item> opts = itemsOf(l, 3);
        int n = opts.size();
        if (n == 0) return;
        tp.setTypeface(bold);
        tp.setTextSize(40);
        tp.setLetterSpacing(-0.02f);
        float[] widths = new float[n], xs = new float[n];
        float acc = 8;
        for (int i = 0; i < n; i++) {
            widths[i] = tp.measureText(plainOf(opts.get(i).label)) + 110;
            xs[i] = acc;
            acc += widths[i];
        }
        float tw = acc + 8, zoom = Math.min(1.25f, (W - 60) / tw), cx = W / 2f, cy = H * 0.5f;
        float inK = easeBack(clamp((s - 0.1f) / 0.45f)), per = 0.75f * sTempo, step = Math.max(0, Math.min(n - 1, (s - 0.8f) / per));
        int si = (int) step;
        float fr = step - si, mv = fr < 0.4f ? 0 : ease(clamp((fr - 0.4f) / 0.35f)), idx = Math.min(n - 1, si + mv);
        int ii = (int) idx, nx = Math.min(n - 1, ii + 1);
        float ff = idx - ii, thumbX = xs[ii] + (xs[nx] - xs[ii]) * ff, thumbW = widths[ii] + (widths[nx] - widths[ii]) * ff, stretch = 1 + 0.1f * (float) Math.sin(ff * Math.PI);
        int sv = c.saveLayerAlpha(0, 0, W, H, (int) (255 * clamp(inK)));
        c.translate(cx, cy + (1 - inK) * 60);
        float z = zoom * (0.9f + 0.1f * inK);
        c.scale(z, z);
        c.translate(-tw / 2, -50);
        shadowFill(c, 0, 0, tw, 100, 50, dark ? 0x14FFFFFF : 0x0F000000, 30, 0);
        shadowFill(c, thumbX - (stretch - 1) * thumbW / 2, 8, thumbW * stretch, 84, 42, panelFill(), 18, 6);
        for (int i = 0; i < n; i++) {
            float on = 1 - Math.min(1, Math.abs(idx - i));
            icon(c, iconOf(opts.get(i)), xs[i] + 28, 32, 36, on > 0.5f ? accent : soft);
            text(c, plainOf(opts.get(i).label), xs[i] + 76, 64, 40, bold, mix(soft, ink, on), 1, Paint.Align.LEFT, widths[i]);
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 76, 3, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, H * 0.24f, ts, ink, rise(s, 0), -1);
        Item cur = opts.get(Math.round(idx));
        if (cur.sub != null && !cur.sub.isEmpty()) text(c, plainOf(cur.sub), W / 2f, cy + 130, 36, medium, soft, 1, Paint.Align.CENTER, W - 2 * M);
    }

    /** autolayout-gap-dial: one gap value drives a row's spacing, the measure lines and the readout together */
    private void gapDial(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        int n = items.size();
        if (n == 0) return;
        float k = clamp((s - 0.4f) / (1.4f * sTempo));
        float gap = 8 + 52 * (k < 0.5f ? 2 * k * k : 1 - (float) Math.pow(-2 * k + 2, 2) / 2);
        float bw = (W - 2 * M - 180) / n, rowW = n * bw + (n - 1) * gap, x0 = (W - rowW) / 2, y = H * 0.5f;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 76, 3, W - 2 * M, ws);
        drawWords(c, ws, M, 150, ts, ink, rise(s, 0), -1);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float x = x0 + i * (bw + gap), a = rise(s, 0.05f + i * 0.05f);
            cardBox(c, x, y, bw, 150, 20, a);
            icon(c, iconOf(it), x + bw / 2 - 22, y + 30, 44, accent);
            text(c, plainOf(it.label), x + bw / 2, y + 120, 24, bold, ink, a, Paint.Align.CENTER, bw - 12);
            if (i < n - 1 && s > 0.3f) {
                float gx = x + bw;
                stroke.setColor(accent2);
                stroke.setStrokeWidth(2);
                c.drawLine(gx + 2, y + 75, gx + gap - 2, y + 75, stroke);
                c.drawLine(gx + 2, y + 65, gx + 2, y + 85, stroke);
                c.drawLine(gx + gap - 2, y + 65, gx + gap - 2, y + 85, stroke);
            }
        }
        roundFill(c, W / 2f - 60, y - 70, 120, 46, 23, accent2);
        text(c, String.valueOf(Math.round(gap)), W / 2f, y - 37, 28, mono, DARK_INK, 1, Paint.Align.CENTER, 120);
        float dy = H * 0.76f, R = 80;
        double ang = -Math.PI * 0.75 + Math.PI * 1.5 * ((gap - 8) / 52);
        Paint dial = new Paint(Paint.ANTI_ALIAS_FLAG);
        dial.setStyle(Paint.Style.STROKE);
        dial.setStrokeCap(Paint.Cap.ROUND);
        dial.setStrokeWidth(12);
        dial.setColor(withAlpha(ink, 0.15f));
        r.set(W / 2f - R, dy - R, W / 2f + R, dy + R);
        c.drawArc(r, 135, 270, false, dial);
        dial.setColor(accent);
        c.drawArc(r, 135, (float) Math.toDegrees(ang + Math.PI * 1.5) - 135, false, dial);
        p.setColor(panelFill());
        c.drawCircle(W / 2f, dy, R - 22, p);
        p.setColor(accent);
        c.drawCircle(W / 2f + (float) Math.cos(ang + Math.PI * 1.5) * (R - 36), dy + (float) Math.sin(ang + Math.PI * 1.5) * (R - 36), 8, p);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, dy + 150, 34, medium, soft, rise(s - 1.6f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** magician-card-flourish: a star flash, a card spun out of the light toward the lens, a hard freeze and a sheen */
    private void magicianCard(Canvas c, Line l, float s) {
        float flash = clamp(1 - Math.abs(s - 0.25f) / 0.18f), cx = W / 2f, cy = H * 0.48f;
        if (flash > 0) {
            Path star = new Path();
            for (int i = 0; i < 8; i++) {
                float r0 = i % 2 == 1 ? 30 : 160 * flash;
                double a = i / 8.0 * Math.PI * 2 + s * 2;
                if (i == 0) star.moveTo(cx + (float) Math.cos(a) * r0, cy + (float) Math.sin(a) * r0);
                else star.lineTo(cx + (float) Math.cos(a) * r0, cy + (float) Math.sin(a) * r0);
            }
            star.close();
            Paint sp = new Paint(Paint.ANTI_ALIAS_FLAG);
            sp.setColor(withAlpha(accent, flash));
            sp.setShadowLayer(40, 0, 0, accent);
            c.drawPath(star, sp);
        }
        float k = clamp((s - 0.3f) / 0.5f);
        if (k <= 0) return;
        float e = 1 - (float) Math.pow(1 - k, 4), spin = (1 - e) * (float) Math.PI * 4;
        float ax = cx + (float) Math.sin(e * Math.PI) * 120 * (1 - e), ay = cy + (1 - e) * 140, sc = 0.2f + 0.8f * e;
        float cw = W - 2 * M - 40, ch = 560, cs = (float) Math.cos(spin);
        int sv = c.save();
        c.translate(ax, ay);
        c.scale(sc * (Math.abs(cs) < 0.02f ? 0.02f : cs), sc);
        c.rotate((float) Math.toDegrees((1 - e) * 0.6f));
        shadowFill(c, -cw / 2, -ch / 2, cw, ch, 30, cs < 0 ? accent : panelFill(), 50, 20);
        if (cs > 0) {
            stroke.setColor(withAlpha(accent, 0.6f));
            stroke.setStrokeWidth(3);
            c.drawRoundRect(r, 30, 30, stroke);
            tile(c, -cw / 2 + 36, -ch / 2 + 36, 96, l.items.isEmpty() ? "star" : iconOf(l.items.get(0)), 1);
            if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker).toUpperCase(Locale.US), cw / 2 - 36, -ch / 2 + 74, 22, mono, soft, 1, Paint.Align.RIGHT, 260);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 68, 3, cw - 72, ws);
            drawWords(c, ws, -cw / 2 + 36, ch / 2 - 60 - rowsOf(ws) * ts * 1.05f - (l.sub.isEmpty() ? 0 : 46), ts, ink, 1, -1);
            if (!l.sub.isEmpty()) text(c, l.sub, -cw / 2 + 36, ch / 2 - 50, 30, medium, soft, 1, Paint.Align.LEFT, cw - 72);
            float sh = clamp((s - 0.95f) / 0.6f);
            if (sh > 0 && sh < 1) {
                Path clip = new Path();
                clip.addRoundRect(new RectF(-cw / 2, -ch / 2, cw / 2, ch / 2), 30, 30, Path.Direction.CW);
                c.clipPath(clip);
                float bx = -cw / 2 - 200 + (cw + 400) * ease(sh);
                p.setShader(new LinearGradient(bx - 100, 0, bx + 100, 0, new int[]{0x00FFFFFF, 0x4DFFFFFF, 0x00FFFFFF}, null, Shader.TileMode.CLAMP));
                c.drawRect(-cw / 2, -ch / 2, cw / 2, ch / 2, p);
                p.setShader(null);
            }
        }
        c.restoreToCount(sv);
    }

    /** beat-step-list-theme-cycle: a word list steps up one row per beat; the fixed pill catches each word in a new colour */
    private void beatListCycle(Canvas c, Line l, float s) {
        List<Item> its = itemsOf(l, 6);
        int n = its.size();
        if (n == 0) return;
        float beat = 0.42f * sTempo, step = Math.max(0, Math.min(n - 1, (s - 0.35f) / beat));
        int si = (int) step;
        float fr = step - si, mv = fr < 0.25f ? ease(fr / 0.25f) : 1, pos = Math.min(n - 1, si + mv);
        int[] themes = {accent, accent2, mix(accent, 0xFF7AA2FF, 0.6f), mix(accent2, 0xFFFFD166, 0.5f), mix(accent, 0xFF4FD1A5, 0.6f), accent};
        int ci = Math.min(n - 1, Math.round(pos));
        c.drawColor(withAlpha(themes[ci % themes.length], 0.14f));
        String lead = plainOf(!l.kicker.isEmpty() ? l.kicker : mainOrSay(l).replaceFirst("\\*[^*]+\\*", "")).trim();
        float cy = H * 0.52f, rowH = 110;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(lead, 70, 2, W - 2 * M, ws);
        drawWords(c, ws, M, cy - 140 - rowsOf(ws) * ts * 1.05f, ts, ink, rise(s, 0), -1);
        String cur = plainOf(its.get(ci).label);
        tp.setTypeface(black);
        tp.setTextSize(74);
        tp.setLetterSpacing(-0.045f);
        roundFill(c, M - 10, cy - 56, Math.min(W - 2 * M, tp.measureText(cur) + 80), 112, 56, themes[ci % themes.length]);
        int sv = c.save();
        c.clipRect(0, cy - rowH * 1.6f, W, cy + rowH * 2.4f);
        for (int i = 0; i < n; i++) {
            float d = i - pos, y = cy + d * rowH + 26;
            boolean on = Math.abs(d) < 0.5f;
            text(c, plainOf(its.get(i).label), M + 30, y, 74, black, on ? onAccent() : withAlpha(ink, Math.max(0, 0.35f - Math.abs(d) * 0.12f)), 1, Paint.Align.LEFT, W - 2 * M - 40);
        }
        c.restoreToCount(sv);
    }

    /** jump-cut-punch-in: three hard cuts, each punching in tighter on the same card */
    private void jumpPunch(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        if (items.isEmpty()) return;
        float per = 0.45f * sTempo, start = 0.45f;
        int cut = Math.max(0, Math.min(3, (int) Math.floor((s - start) / per) + 1));
        float[] zooms = {1, 1.3f, 1.7f, 2.2f};
        int target = Math.min(items.size() - 1, 1);
        float cw = (W - 2 * M - 20) / 2, ch = 260, top = 380;
        float tx = M + (target % 2) * (cw + 20) + cw / 2, ty = top + (target / 2) * (ch + 20) + ch / 2;
        float z = zooms[cut] * (1 + 0.01f * (s - start - (cut - 1) * per));
        int sv = c.save();
        c.translate(W / 2f, H * 0.5f);
        c.scale(z, z);
        c.translate(-(cut > 0 ? tx : W / 2f), -(cut > 0 ? ty : H * 0.5f));
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 66, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 170, ts, ink, 1, -1);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float x = M + (i % 2) * (cw + 20), y = top + (i / 2) * (ch + 20);
            cardBox(c, x, y, cw, ch, 22, 1);
            if (i == target && cut > 0) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(3);
                r.set(x, y, x + cw, y + ch);
                c.drawRoundRect(r, 22, 22, stroke);
            }
            tile(c, x + 20, y + 20, 56, iconOf(it), 1);
            text(c, plainOf(it.number == null ? "" : it.number), x + cw - 20, y + 64, 40, black, i == target ? accentInk() : soft, 1, Paint.Align.RIGHT, cw - 100);
            text(c, plainOf(it.label), x + 20, y + ch - 30, 30, black, ink, 1, Paint.Align.LEFT, cw - 40);
        }
        c.restoreToCount(sv);
        float since = s - start - (cut - 1) * per;
        if (cut > 0 && since < 0.05f) c.drawColor(0x99000000);
    }

    /** versus-slam: two halves rush in from either side and smash together along a slanted seam, a VS stamp lands */
    private void versusSlam(Canvas c, Line l, float s) {
        Item a = l.items.size() > 0 ? l.items.get(0) : null, b = l.items.size() > 1 ? l.items.get(1) : null;
        float hit = 0.5f, k = clamp(s / hit), e = k * k * k, after = s - hit;
        float shake = after > 0 ? 14 * (float) Math.exp(-after / 0.08f) * (float) Math.sin(after * 80) : 0, slant = 120;
        int sv = c.save();
        c.translate(shake, shake * 0.4f);
        for (int side = 0; side < 2; side++) {
            boolean left = side == 0;
            int s2 = c.save();
            c.translate((1 - e) * (left ? -W : W), 0);
            Path pa = new Path();
            if (left) {
                pa.moveTo(0, 0);
                pa.lineTo(W / 2f + slant / 2, 0);
                pa.lineTo(W / 2f - slant / 2, H);
                pa.lineTo(0, H);
            } else {
                pa.moveTo(W / 2f + slant / 2, 0);
                pa.lineTo(W, 0);
                pa.lineTo(W, H);
                pa.lineTo(W / 2f - slant / 2, H);
            }
            pa.close();
            p.setColor(left ? mix(bg, accent, 0.28f) : mix(bg, accent2, 0.28f));
            c.drawPath(pa, p);
            c.clipPath(pa);
            Item it = left ? a : b;
            float x = left ? M : W / 2f + 40, y = left ? H * 0.32f : H * 0.6f, w = W / 2f - 80;
            tile(c, x, y - 150, 90, it != null ? iconOf(it) : left ? "cross" : "check", 1);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it != null ? it.label : left ? "Before" : "After"), 54, 3, w, ws);
            drawWords(c, ws, x, y, ts, ink, 1, -1);
            if (it != null && !subOf(it).isEmpty()) text(c, subOf(it), x, y + rowsOf(ws) * ts * 1.05f + 40, 28, medium, soft, 1, Paint.Align.LEFT, w);
            c.restoreToCount(s2);
        }
        if (after > 0) {
            stroke.setColor(0xFFFFFFFF);
            stroke.setStrokeWidth(4);
            c.drawLine(W / 2f + slant / 2, 0, W / 2f - slant / 2, H, stroke);
            float st = easeBack(clamp((after - 0.05f) / 0.3f));
            int s3 = c.save();
            c.translate(W / 2f, H * 0.47f);
            c.scale(2 - st, 2 - st);
            p.setColor(withAlpha(DARK_INK, clamp(st * 2)));
            c.drawCircle(0, 0, 80, p);
            stroke.setColor(withAlpha(accent, clamp(st * 2)));
            stroke.setStrokeWidth(5);
            c.drawCircle(0, 0, 80, stroke);
            c.restoreToCount(s3);
            text(c, "VS", W / 2f, H * 0.47f + 22, 64, black, accent, clamp(st * 2), Paint.Align.CENTER, 200);
        }
        c.restoreToCount(sv);
        if (after > 0 && after < 0.07f) c.drawColor(withAlpha(0xFFFFFFFF, 0.6f * (1 - after / 0.07f)));
        if (!l.main.isEmpty() && after > 0.5f) {
            float ra = rise(after - 0.5f, 0);
            p.setColor(withAlpha(DARK_INK, 0.7f * ra));
            c.drawRect(0, H * 0.9f - 20, W, H * 0.9f + 90, p);
            wrap(c, plainOf(mainOrSay(l)), M, H * 0.9f, 46, black, 0xFFFFFFFF, ra, Layout.Alignment.ALIGN_CENTER, W - 2 * M, 2);
        }
    }

    /** letterform-zoom: a giant chapter word is a window; the camera dives into one letter and the next page takes over */
    private void letterformZoom(Canvas c, Line l, float s) {
        String word = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l))).toUpperCase(Locale.US);
        float size = Math.min(300, fit(word, black, 300, W - 40));
        Glyphs g = glyphs(word, size, black);
        if (g.ch.isEmpty()) return;
        float x0 = (W - g.width) / 2, by = H * 0.5f + size * 0.35f, k = clamp((s - 0.6f) / (0.9f * sTempo)), z = (float) Math.pow(60, k * k);
        int t = g.ch.size() / 2;
        float fx = x0 + g.x.get(t) + g.w.get(t) * 0.3f, fy = by - size * 0.35f;
        if (z > 40) {
            c.drawColor(mix(bg, accent, 0.18f));
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 80, 4, W - 2 * M, ws);
            drawWords(c, ws, M, H * 0.32f, ts, ink, 1, -1);
            if (!l.sub.isEmpty()) text(c, l.sub, M, H * 0.32f + rowsOf(ws) * ts * 1.05f + 70, 38, medium, soft, 1, Paint.Align.LEFT, W - 2 * M);
            return;
        }
        int sv = c.save();
        c.scale(z, z, fx, fy);
        p.setColor(DARK_INK);
        c.drawRect(-W, -H, W * 2, H * 2, p);
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        tp.setColor(accent);
        tp.setTextAlign(Paint.Align.LEFT);
        c.drawText(word, x0, by, tp);
        c.restoreToCount(sv);
        if (k <= 0) text(c, plainOf(l.label.isEmpty() ? "Chapter" : l.label), W / 2f, H * 0.3f, 30, mono, 0x99FFFFFF, rise(s, 0), Paint.Align.CENTER, W);
    }

    /** avatar-bracket-carousel: "Your ___" with focus brackets cycling through who or what fills the blank */
    private void avatarBracket(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        int n = items.size();
        if (n == 0) return;
        Matcher m = Pattern.compile("^(.*?)\\*[^*]+\\*(.*)$").matcher(mainOrSay(l));
        boolean has = m.find();
        String lead = plainOf(!l.kicker.isEmpty() ? l.kicker : has && !m.group(1).trim().isEmpty() ? m.group(1) : "Your").trim();
        String tail = has ? plainOf(m.group(2)).replaceFirst("^[\\s,.:;-]+", "").trim() : "";
        float per = 0.6f * sTempo;
        int idx = Math.min(n - 1, (int) Math.floor(Math.max(0, s - 0.3f) / per));
        float fr = clamp((s - 0.3f - idx * per) / 0.25f), cy = H * 0.45f, box = 220, pulse = 1 + 0.08f * (1 - ease(fr));
        text(c, lead, W / 2f, cy - 150, 80, black, ink, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
        corners(c, W / 2f, cy, box * pulse, box * pulse, 40, withAlpha(accent, rise(s, 0.1f)), 6);
        Item it = items.get(idx);
        int sv = c.save();
        float sc = 0.6f + 0.4f * easeBack(fr);
        c.translate(W / 2f, cy);
        c.scale(sc, sc);
        p.setColor(mix(bg, accent, 0.3f));
        c.drawCircle(0, 0, 80, p);
        icon(c, iconOf(it), -45, -45, 90, ink);
        c.restoreToCount(sv);
        text(c, plainOf(it.label), W / 2f, cy + box / 2 + 80, 64, black, accentInk(), clamp(fr), Paint.Align.CENTER, W - 2 * M);
        if (!tail.isEmpty()) text(c, tail, W / 2f, cy + box / 2 + 170, 56, black, ink, rise(s, 0.15f), Paint.Align.CENTER, W - 2 * M);
        for (int i = 0; i < n; i++) {
            p.setColor(i == idx ? accent : withAlpha(ink, 0.2f));
            c.drawCircle(W / 2f + (i - (n - 1) / 2f) * 26, H * 0.86f, i == idx ? 7 : 5, p);
        }
    }

    /** bezier-source-converge-merge: several sources draw curves into one hub, pulses flow along them, the hub swells */
    private void bezierMerge(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        int n = items.size();
        float hx = W / 2f, hy = H * 0.74f, draw = clamp((s - 0.3f) / (0.8f * sTempo));
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 120, ts, ink, rise(s, 0), -1);
        float absorbed = clamp((s - 0.3f - 0.8f * sTempo - 0.6f) / 0.4f);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float sx = M + 50 + i * ((W - 2 * M - 100) / Math.max(1, n - 1)), sy = 370 + (i % 2) * 90;
            float[] P0 = {sx, sy}, P1 = {sx, sy + 220}, P2 = {hx, hy - 220}, P3 = {hx, hy};
            stroke.setColor(withAlpha(accent, 0.5f * (1 - absorbed)));
            stroke.setStrokeWidth(2);
            Path pa = new Path();
            pa.moveTo(sx, sy);
            for (float t = 0.02f; t <= draw; t += 0.02f) {
                float[] q = bez3(t, P0, P1, P2, P3);
                pa.lineTo(q[0], q[1]);
            }
            c.drawPath(pa, stroke);
            if (draw >= 1 && absorbed < 1) for (int d = 0; d < 2; d++) {
                float[] q = bez3((s * 0.8f + i * 0.17f + d * 0.5f) % 1f, P0, P1, P2, P3);
                p.setColor(withAlpha(accent, 1 - absorbed));
                c.drawCircle(q[0], q[1], 6, p);
            }
            float pull = ease(absorbed), nx = sx + (hx - sx) * pull, ny = sy + (hy - sy) * pull, a = rise(s, 0.1f + i * 0.05f) * (1 - pull);
            tile(c, nx - 36, ny - 36, 72, iconOf(it), a);
            text(c, plainOf(it.label), nx, ny - 54, 24, bold, soft, a, Paint.Align.CENTER, 140);
        }
        float swell = 1 + 0.25f * (float) Math.sin(absorbed * Math.PI) + 0.1f * absorbed;
        Paint hub = new Paint(Paint.ANTI_ALIAS_FLAG);
        hub.setColor(accent);
        if (absorbed > 0.02f) hub.setShadowLayer(40 * absorbed, 0, 0, accent);
        c.drawCircle(hx, hy, 70 * swell, hub);
        icon(c, l.icon == null || l.icon.isEmpty() ? "sparkle" : l.icon, hx - 34, hy - 34, 68, onAccent());
        if (absorbed >= 1 && !l.sub.isEmpty()) text(c, l.sub, W / 2f, hy + 160, 36, medium, soft, rise(s - 0.3f - 0.8f * sTempo - 1.0f, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** cloner-depth-echo: one card copies itself into a column of clones receding in depth, then they move together */
    private void clonerEcho(Canvas c, Line l, float s) {
        int copies = 7;
        float k = ease(clamp((s - 0.4f) / 0.6f)), march = s > 1.4f ? ease(clamp((s - 1.4f) / 0.6f)) : 0;
        float cw = W - 2 * M - 60, ch = 300, cx = W / 2f, cy = H * 0.56f;
        for (int i = copies; i >= 0; i--) {
            float d = i * k, sc = 1 / (1 + d * 0.22f), y = cy - d * 70 * sc - march * 40, x = cx + d * 18 * sc;
            float a = i == 0 ? rise(s, 0) : clamp(k * 1.5f) * (1 - i / (float) (copies + 2));
            if (a <= 0) continue;
            int sv = c.save();
            c.translate(x, y);
            c.scale(sc * (1 + march * 0.05f), sc * (1 + march * 0.05f));
            roundFill(c, -cw / 2, -ch / 2, cw, ch, 26, withAlpha(i == 0 ? panelFill() : mix(bg, accent, 0.12f + 0.05f * (copies - i) / copies), a));
            stroke.setColor(withAlpha(accent, (i == 0 ? 0.8f : 0.35f) * a));
            stroke.setStrokeWidth(2);
            c.drawRoundRect(r, 26, 26, stroke);
            c.restoreToCount(sv);
        }
        float lift = march * 40;
        tile(c, cx - cw / 2 + 30, cy - ch / 2 + 30 - lift, 80, l.items.isEmpty() ? "rocket" : iconOf(l.items.get(0)), rise(s, 0));
        text(c, plainOf(!l.number.isEmpty() ? l.number : "×" + (copies + 1)), cx + cw / 2 - 30, cy - ch / 2 + 100 - lift, 70, black, accentInk(), rise(s, 0.1f), Paint.Align.RIGHT, 300);
        List<KWord> w0 = new ArrayList<>();
        float t0 = layWords(plainOf(!l.label.isEmpty() ? l.label : mainOrSay(l)), 44, 2, cw - 60, w0);
        drawWords(c, w0, cx - cw / 2 + 30, cy + ch / 2 - 40 - rowsOf(w0) * t0 * 1.05f - lift, t0, ink, rise(s, 0), -1);
        if (!l.label.isEmpty()) {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
            drawWords(c, ws, M, 150, ts, ink, rise(s, 0), -1);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.9f, 36, medium, soft, rise(s - 1.6f, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** product-card-progressive-assemble: a card builds itself field by field — art, title, tag, price, notes, button */
    private void productAssemble(Canvas c, Line l, float s) {
        float x = M - 10, w = W - 2 * M + 20, y = 140, h = H - 300;
        cardBox(c, x, y, w, h, 30, rise(s, 0));
        float a0 = ease(pstep(s, 0));
        if (a0 > 0) {
            int sv = c.save();
            Path clip = new Path();
            clip.addRoundRect(new RectF(x + 24, y + 24, x + w - 24, y + 24 + 300 * a0), 22, 22, Path.Direction.CW);
            c.clipPath(clip);
            p.setShader(new LinearGradient(x, y, x + w, y + 300, mix(bg, accent, 0.5f), mix(bg, accent2, 0.4f), Shader.TileMode.CLAMP));
            c.drawRect(x + 24, y + 24, x + w - 24, y + 324, p);
            p.setShader(null);
            icon(c, l.items.isEmpty() ? "star" : iconOf(l.items.get(0)), x + w / 2 - 70, y + 104, 140, 0xD9FFFFFF);
            c.restoreToCount(sv);
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 56, 2, w - 60, ws);
        float a1 = ease(pstep(s, 1));
        drawWords(c, ws, x + 30, y + 350 + (1 - a1) * 20, ts, ink, a1, -1);
        float yy = y + 360 + rowsOf(ws) * ts * 1.05f + 20;
        if (!l.kicker.isEmpty()) {
            float pa = easeBack(pstep(s, 2));
            String kk = plainOf(l.kicker);
            tp.setTypeface(bold);
            tp.setTextSize(24);
            tp.setLetterSpacing(-0.02f);
            float pw = tp.measureText(kk) + 36;
            int sv = c.save();
            c.scale(Math.max(0.001f, pa), Math.max(0.001f, pa), x + 30 + pw / 2, yy + 20);
            roundFill(c, x + 30, yy, pw, 40, 20, withAlpha(accent, 0.2f));
            c.restoreToCount(sv);
            text(c, kk, x + 48, yy + 29, 24, bold, accentInk(), clamp(pa), Paint.Align.LEFT, pw);
            yy += 70;
        }
        if (!l.number.isEmpty()) {
            float pk = pstep(s, 3);
            String old = plainOf(l.label);
            float ow = 0;
            if (!old.isEmpty()) {
                text(c, old, x + 30, yy + 50, 40, bold, soft, clamp(pk * 3), Paint.Align.LEFT, 300);
                ow = glyphs(old, 40, bold).width;
                float strike = clamp((pk - 0.3f) / 0.4f);
                stroke.setColor(accent2);
                stroke.setStrokeWidth(4);
                if (strike > 0) c.drawLine(x + 28, yy + 38, x + 28 + (ow + 4) * strike, yy + 38, stroke);
            }
            float nk = easeBack(clamp((pk - 0.6f) / 0.4f));
            if (nk > 0) {
                int sv = c.save();
                float ox = old.isEmpty() ? x + 30 : x + 60 + ow;
                c.translate(ox, yy + 54);
                c.scale(nk, nk);
                text(c, plainOf(l.number), 0, 0, 64, black, accentInk(), 1, Paint.Align.LEFT, 400);
                c.restoreToCount(sv);
            }
            yy += 90;
        }
        for (int i = 0; i < Math.min(3, l.items.size()); i++) {
            Item it = l.items.get(i);
            float k = pstep(s, 4 + i * 0.6f);
            String line = plainOf(it.label + (it.sub != null && !it.sub.isEmpty() ? " — " + it.sub : ""));
            if (i == 0 && k > 0.5f) {
                tp.setTypeface(medium);
                tp.setTextSize(30);
                tp.setLetterSpacing(-0.02f);
                float lw = Math.min(w - 60, tp.measureText(line));
                p.setColor(withAlpha(accent, 0.3f));
                c.drawRect(x + 28, yy + 14, x + 28 + lw * clamp((k - 0.5f) / 0.5f), yy + 36, p);
            }
            text(c, line, x + 30, yy + 32 + i * 50, 30, medium, ink, k, Paint.Align.LEFT, w - 60);
        }
        float bk = easeBack(pstep(s, 6.2f));
        if (bk > 0) {
            int sv = c.save();
            c.scale(bk, bk, x + w / 2, y + h - 70);
            roundFill(c, x + 30, y + h - 110, w - 60, 80, 40, accent);
            c.restoreToCount(sv);
            text(c, plainOf(l.sub.isEmpty() ? "Get it now" : l.sub), x + w / 2, y + h - 58, 34, black, onAccent(), clamp(bk), Paint.Align.CENTER, w - 80);
        }
    }

    private float pstep(float s, float i) {
        return clamp((s - 0.2f - i * 0.28f * sTempo) / 0.3f);
    }

    /** outro-group-photo-launch: every element flies in from all sides to frame the name, gold dust falls */
    private void groupPhoto(Canvas c, Line l, float s) {
        String name = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        float cy = H * 0.46f;
        p.setShader(new RadialGradient(W / 2f, -100, 900, withAlpha(0xFFFFF4DC, 0.18f * rise(s, 0)), 0x00FFF4DC, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
        List<Item> items = itemsOf(l, 8);
        if (items.isEmpty()) return;
        int ring = Math.max(6, items.size());
        for (int i = 0; i < ring; i++) {
            Item it = items.get(i % items.size());
            double ang = (double) i / ring * Math.PI * 2 - Math.PI / 2;
            float tx = W / 2f + (float) Math.cos(ang) * 260, ty = cy + (float) Math.sin(ang) * 400;
            float k = easeOut3(clamp((s - 0.1f - i * 0.06f) / 0.6f));
            float fx = W / 2f + (float) Math.cos(ang) * 1200, fy = cy + (float) Math.sin(ang) * 1600;
            float x = fx + (tx - fx) * k, y = fy + (ty - fy) * k + (float) Math.sin(s * 1.5f + i) * 6 * k;
            float rot = (1 - k) * (i % 2 == 1 ? 1 : -1) * 1.2f + (float) Math.sin(i) * 0.08f;
            int sv = c.save();
            c.translate(x, y);
            c.rotate((float) Math.toDegrees(rot));
            if (i % 3 == 0) tile(c, -50, -50, 100, iconOf(it), 1);
            else {
                String label = plainOf(it.label);
                tp.setTypeface(bold);
                tp.setTextSize(26);
                tp.setLetterSpacing(-0.02f);
                float w = Math.min(220, tp.measureText(label) + 70);
                shadowFill(c, -w / 2, -28, w, 56, 28, panelFill(), 20, 0);
                icon(c, iconOf(it), -w / 2 + 14, -14, 28, accent);
                text(c, label, -w / 2 + 50, 9, 26, bold, ink, 1, Paint.Align.LEFT, w - 60);
            }
            c.restoreToCount(sv);
        }
        float nk = easeBack(clamp((s - 0.7f) / 0.45f)), size = Math.min(110, fit(name, black, 110, 360));
        if (nk > 0) {
            int sv = c.save();
            c.translate(W / 2f, cy);
            c.scale(nk, nk);
            tp.setShadowLayer(30, 0, 0, accent);
            text(c, name, 0, size * 0.36f, size, black, ink, 1, Paint.Align.CENTER, 400);
            tp.clearShadowLayer();
            c.restoreToCount(sv);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, cy + 90, 32, medium, accentInk(), rise(s - 1.1f, 0), Paint.Align.CENTER, 380);
        float dust = clamp((s - 0.8f) / 0.4f);
        for (int i = 0; i < 60; i++) {
            float t = (s * 0.25f + rnd(i, 141)) % 1f, x = rnd(i, 142) * W + (float) Math.sin(s * 2 + i) * 10, y = t * H;
            p.setColor(withAlpha(0xFFFFD27A, 0.7f * (float) Math.sin(t * Math.PI) * dust));
            c.drawRect(x, y, x + 3, y + 3, p);
        }
    }

    /* ---------- video-shotcraft ports, batch 8: camera moves and building pages ---------- */

    /** A plain mock page: header bar, a title and a 2x2 grid of blocks; returns {blockW, blockH, gridTop} */
    private float[] mockPage(Canvas c, float x, float y, float w, float h, Line l, float a, int hi) {
        roundFill(c, x, y, w, h, 24, withAlpha(panelFill(), a));
        p.setColor(withAlpha(ink, 0.06f * a));
        c.drawRect(x, y + 56, x + w, y + 57.5f, p);
        int[] dots = {0xFFFF5F57, 0xFFFEBC2E, 0xFF28C840};
        for (int i = 0; i < 3; i++) {
            p.setColor(withAlpha(dots[i], a));
            c.drawCircle(x + 26 + i * 18, y + 28, 6, p);
        }
        List<Item> items = itemsOf(l, 4);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), Math.min(54, w / 10), 2, w - 60, ws);
        float th = rowsOf(ws) * ts * 1.05f;
        drawWords(c, ws, x + 30, y + 90, ts, ink, a, -1);
        float bw = (w - 76) / 2, bh = Math.min(150, (h - 140 - th) / 2 - 16), top = y + 120 + th;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float bx = x + 30 + (i % 2) * (bw + 16), by = top + (i / 2) * (bh + 16);
            roundFill(c, bx, by, bw, bh, 16, withAlpha(i == hi ? withAlpha(accent, 0.22f) : withAlpha(ink, 0.05f), a));
            icon(c, iconOf(it), bx + 18, by + 18, 36, i == hi ? accent : withAlpha(ink, 0.5f * a));
            text(c, plainOf(it.label), bx + 18, by + bh - 22, 26, bold, ink, a, Paint.Align.LEFT, bw - 36);
        }
        return new float[]{bw, bh, top};
    }

    /** basic-3d-scene: cards float at different depths and angles; the camera flies to face each one in turn */
    private void spaceSteps(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        int n = items.size();
        if (n == 0) return;
        float[][] poses = new float[n][4];
        for (int i = 0; i < n; i++) poses[i] = new float[]{(i % 2 == 1 ? 1 : -1) * 260 + i * 40, i * 520 - 200, 1 - (i % 3) * 0.18f, (i % 2 == 1 ? -1 : 1) * 0.25f};
        float per = 0.75f * sTempo, st = Math.max(0, Math.min(n - 1, (s - 0.3f) / per));
        int si = (int) st;
        float fr = st - si, k = fr < 0.35f ? 0 : ease(clamp((fr - 0.35f) / 0.55f));
        float[] a0 = poses[si], a1 = poses[Math.min(n - 1, si + 1)];
        float camX = a0[0] + (a1[0] - a0[0]) * k, camY = a0[1] + (a1[1] - a0[1]) * k, camZ = a0[2] + (a1[2] - a0[2]) * k, camR = a0[3] + (a1[3] - a0[3]) * k;
        float pull = 1 - 0.25f * (float) Math.sin(k * Math.PI);
        int sv = c.save();
        c.translate(W / 2f, H * 0.5f);
        c.scale(pull / camZ, pull / camZ);
        c.rotate((float) Math.toDegrees(-camR));
        c.translate(-camX, -camY);
        float cw = 520, ch = 420;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float[] q = poses[i];
            float near = 1 - Math.min(1, Math.abs(i - (si + k))), na = 0.35f + 0.65f * near;
            int s2 = c.save();
            c.translate(q[0], q[1]);
            c.rotate((float) Math.toDegrees(q[3]));
            c.scale(q[2], q[2]);
            roundFill(c, -cw / 2, -ch / 2, cw, ch, 28, withAlpha(near > 0.5f ? mix(panelFill(), accent, 0.1f) : panelFill(), rise(s, 0.05f * i) * na));
            stroke.setColor(withAlpha(accent, near));
            stroke.setStrokeWidth(3);
            c.drawRoundRect(r, 28, 28, stroke);
            text(c, String.format(Locale.US, "%02d", i + 1), -cw / 2 + 36, -ch / 2 + 60, 26, mono, accentInk(), na, Paint.Align.LEFT, 100);
            tile(c, -cw / 2 + 36, -ch / 2 + 90, 90, iconOf(it), na);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it.label), 52, 2, cw - 72, ws);
            boolean hasSub = it.sub != null && !it.sub.isEmpty();
            drawWords(c, ws, -cw / 2 + 36, ch / 2 - 60 - rowsOf(ws) * ts * 1.05f - (hasSub ? 40 : 0), ts, ink, na, -1);
            if (hasSub) text(c, plainOf(it.sub), -cw / 2 + 36, ch / 2 - 50, 28, medium, soft, na, Paint.Align.LEFT, cw - 72);
            c.restoreToCount(s2);
        }
        c.restoreToCount(sv);
        if (!l.main.isEmpty()) {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 56, 2, W - 2 * M, ws);
            drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        }
    }

    /** cursor-flyover: the whole page from above, then the camera flies to each area as a cursor points and clicks */
    private void cursorTour(Canvas c, Line l, float s) {
        float pw = W - 80, ph = H - 300, px = 40, py = 200, per = 0.7f * sTempo, start = 0.6f;
        List<Item> items = itemsOf(l, 4);
        int n = items.size();
        if (n == 0) return;
        List<KWord> tmp = new ArrayList<>();
        float tts = layWords(mainOrSay(l), Math.min(54, pw / 10), 2, pw - 60, tmp);
        float th = rowsOf(tmp) * tts * 1.05f, bw = (pw - 76) / 2, bh = Math.min(150, (ph - 140 - th) / 2 - 16);
        float st = Math.max(-1, Math.min(n - 1, (s - start) / per));
        int si = (int) Math.floor(st);
        float fr = st - si, k = st < 0 ? 0 : fr < 0.45f ? ease(fr / 0.45f) : 1;
        float[] from = si <= 0 ? new float[]{W / 2f, H / 2f} : tourCentre(si - 1, px, py, bw, bh, th);
        float[] to = si < 0 ? new float[]{W / 2f, H / 2f} : tourCentre(si, px, py, bw, bh, th);
        float fz = si <= 0 ? 1 : 1.9f, tz = si < 0 ? 1 : 1.9f;
        float fx = from[0] + (to[0] - from[0]) * k, fy = from[1] + (to[1] - from[1]) * k;
        float z = fz + (tz - fz) * k - 0.25f * (float) Math.sin(k * Math.PI) * (si > 0 ? 1 : 0);
        int sv = c.save();
        c.translate(W / 2f, H / 2f);
        c.scale(z, z);
        c.translate(-fx, -fy);
        mockPage(c, px, py, pw, ph, l, rise(s, 0), si >= 0 && fr > 0.55f ? si : -1);
        c.restoreToCount(sv);
        if (si >= 0) {
            float cx = W / 2f + 40, cy = H / 2f + 30;
            if (fr > 0.55f) {
                float rp = clamp((fr - 0.55f) / 0.35f);
                stroke.setColor(withAlpha(accent, 1 - rp));
                stroke.setStrokeWidth(4);
                c.drawCircle(cx, cy, 10 + rp * 60, stroke);
            }
            pointer(c, cx, cy, fr > 0.55f && fr < 0.75f ? 0.85f : 1);
            Item it = items.get(si);
            if (it.sub != null && !it.sub.isEmpty() && fr > 0.6f) text(c, plainOf(it.sub), W / 2f, H * 0.86f, 36, bold, ink, clamp((fr - 0.6f) / 0.15f), Paint.Align.CENTER, W - 2 * M);
        }
    }

    private float[] tourCentre(int i, float px, float py, float bw, float bh, float th) {
        return new float[]{px + 30 + (i % 2) * (bw + 16) + bw / 2, py + 120 + th + (i / 2) * (bh + 16) + bh / 2};
    }

    /** multiplane parallax: the page split into three depth layers that slide past at different speeds */
    private void parallaxLayers(Canvas c, Line l, float s) {
        float drive = (ease(clamp(s / (2.2f * sTempo))) - 0.5f) * 600;
        for (int i = 0; i < 5; i++) {
            float x = ((i * 260 - drive * 0.35f) % (W + 400) + W + 400) % (W + 400) - 200, y = 300 + i * 220;
            p.setShader(new RadialGradient(x, y, 220, withAlpha(i % 2 == 1 ? accent : accent2, 0.25f), withAlpha(accent, 0), Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
        }
        p.setShader(null);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 96, 3, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float hh = rowsOf(ws) * ts * 1.05f;
        drawWords(c, ws, M - drive * 0.21f, H * 0.42f - hh / 2, ts, ink, rise(s, 0), -1);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f - drive * 0.2f, H * 0.42f + hh / 2 + 60, 36, medium, soft, rise(s, 0.2f), Paint.Align.CENTER, W - 2 * M);
        List<Item> items = itemsOf(l, 6);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float x = W / 2f + (i - (items.size() - 1) / 2f) * 260 - drive * 1.4f, y = i % 2 == 1 ? H * 0.16f : H * 0.8f;
            String label = plainOf(it.label);
            tp.setTypeface(bold);
            tp.setTextSize(30);
            tp.setLetterSpacing(-0.02f);
            float w = tp.measureText(label) + 90;
            shadowFill(c, x - w / 2, y, w, 70, 35, panelFill(), 24, 0);
            icon(c, iconOf(it), x - w / 2 + 20, y + 17, 36, accent);
            text(c, label, x - w / 2 + 66, y + 46, 30, bold, ink, 1, Paint.Align.LEFT, w);
        }
    }

    /** tilt-reveal: the page starts lying flat; the camera tilts up and rows pour into view */
    private void tiltReveal(Canvas c, Line l, float s) {
        float k = ease(clamp((s - 0.15f) / (1.0f * sTempo))), top = 140, rowH = 170, flat = 1 - k, sy = 0.15f + 0.85f * k;
        List<Item> items = itemsOf(l, 5);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 80, 2, W - 2 * M, ws);
        float th = rowsOf(ws) * ts * 1.05f, total = th + 60 + items.size() * rowH;
        int sv = c.save();
        c.translate(W / 2f, top);
        c.scale(1 - flat * 0.85f * 0.15f, sy);
        c.translate(-W / 2f, -top);
        drawWords(c, ws, M, top, ts, ink, rise(s, 0), -1);
        c.restoreToCount(sv);
        float y = top + th + 60;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float yy = top + (y - top) * sy, sc = 1 - flat * 0.85f * clamp((y - top) / total + 0.15f), a = clamp(k * 1.4f - i * 0.12f);
            int s2 = c.save();
            c.translate(W / 2f, yy);
            c.scale(sc, sy);
            c.translate(-W / 2f, -y);
            cardBox(c, M, y, W - 2 * M, rowH - 20, 24, a);
            tile(c, M + 24, y + 24, 70, iconOf(it), a);
            text(c, plainOf(it.label), M + 120, y + 70, 38, black, ink, a, Paint.Align.LEFT, W - 2 * M - 300);
            text(c, subOf(it), W - M - 24, y + 70, 30, mono, accentInk(), a, Paint.Align.RIGHT, 200);
            c.restoreToCount(s2);
            y += rowH;
        }
    }

    /** exploded-view: a card's layers fly apart in depth, hang for a beat, then slam back together */
    private void explodedView(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        if (items.isEmpty()) return;
        float out = ease(clamp((s - 0.3f) / 0.5f)), back = easeBack(clamp((s - 1.7f * sTempo) / 0.4f)), sep = out * (1 - back);
        float cw = W - 2 * M - 40, ch = 560, cx = W / 2f, cy = H * 0.52f, a = rise(s, 0);
        for (int i = 0; i < 4; i++) {
            float d = i - 1.5f, sc = 1 - 0.06f * Math.abs(d) * sep + 0.04f * d * sep;
            int sv = c.save();
            c.translate(cx + d * 80 * sep, cy - d * 240 * sep);
            c.scale(sc, sc);
            c.skew(0, -0.12f * sep);
            if (sep > 0.05f && i > 0) {
                Paint dash = new Paint(Paint.ANTI_ALIAS_FLAG);
                dash.setStyle(Paint.Style.STROKE);
                dash.setStrokeWidth(2);
                dash.setColor(withAlpha(accent, 0.4f * sep));
                dash.setPathEffect(new android.graphics.DashPathEffect(new float[]{6, 8}, 0));
                c.drawRect(-cw / 2, -ch / 2, cw / 2, ch / 2, dash);
            }
            if (i == 0) roundFill(c, -cw / 2, -ch / 2, cw, ch, 30, withAlpha(panelFill(), a));
            else if (i == 1) {
                roundFill(c, -cw / 2 + 30, -ch / 2 + 30, cw - 60, 200, 20, withAlpha(accent, 0.18f * a));
                icon(c, iconOf(items.get(0)), -50, -ch / 2 + 80, 100, accent);
            } else if (i == 2) {
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(mainOrSay(l), 54, 2, cw - 60, ws);
                drawWords(c, ws, -cw / 2 + 30, -ch / 2 + 260, ts, ink, a, -1);
            } else {
                for (int j = 1; j < items.size(); j++) {
                    float bx = -cw / 2 + 30 + (j - 1) * ((cw - 60) / 3);
                    roundFill(c, bx, ch / 2 - 130, (cw - 60) / 3 - 12, 100, 16, withAlpha(ink, 0.06f * a));
                    text(c, plainOf(items.get(j).label), bx + 16, ch / 2 - 60, 24, bold, ink, a, Paint.Align.LEFT, (cw - 60) / 3 - 40);
                }
            }
            c.restoreToCount(sv);
        }
        if (back > 0.5f && !l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.92f, 36, medium, soft, clamp((back - 0.5f) * 2), Paint.Align.CENTER, W - 2 * M);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W / 2f, 140, 30, mono, accentInk(), rise(s, 0), Paint.Align.CENTER, W);
    }

    /** pull-back-isolation: start pressed against one card, then pull back until it stands alone among faded others */
    private void pullBack(Canvas c, Line l, float s) {
        float k = easeOut3(clamp(s / (1.5f * sTempo))), z = 2.2f - 1.3f * k;
        int cols = 3, rows = 5;
        float cw = 300, ch = 230, gap = 30, tw = cols * cw + (cols - 1) * gap, th = rows * ch + (rows - 1) * gap;
        int sv = c.save();
        c.translate(W / 2f, H * 0.48f);
        c.scale(z, z);
        c.translate(-tw / 2, -th / 2);
        for (int rr = 0; rr < rows; rr++) for (int q = 0; q < cols; q++) {
            boolean hero = q == 1 && rr == 2;
            float x = q * (cw + gap), y = rr * (ch + gap), a = hero ? 1 : 0.15f + 0.4f * (1 - k);
            roundFill(c, x, y, cw, ch, 22, hero ? panelFill() : withAlpha(ink, 0.12f * a));
            if (hero) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(3);
                c.drawRoundRect(r, 22, 22, stroke);
                tile(c, x + 20, y + 20, 56, l.items.isEmpty() ? "star" : iconOf(l.items.get(0)), 1);
                text(c, plainOf(l.number), x + cw - 20, y + 64, 44, black, accentInk(), 1, Paint.Align.RIGHT, cw - 100);
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(plainOf(!l.label.isEmpty() ? l.label : keyWord(mainOrSay(l))), 34, 2, cw - 40, ws);
                drawWords(c, ws, x + 20, y + ch - 24 - rowsOf(ws) * ts * 1.05f, ts, ink, 1, -1);
            } else {
                p.setColor(withAlpha(ink, 0.12f * a));
                c.drawRect(x + 20, y + 30, x + 20 + cw * 0.4f, y + 44, p);
                c.drawRect(x + 20, y + ch - 50, x + 20 + cw * 0.6f, y + ch - 36, p);
            }
        }
        c.restoreToCount(sv);
        if (k > 0.7f) {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, 120, ts, ink, clamp((k - 0.7f) / 0.3f), -1);
            if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.9f, 36, medium, soft, clamp((k - 0.8f) / 0.2f), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** terminal-3d: three terminal windows hang in space; the camera hops between them as each types and answers */
    private void terminalHop(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        if (n == 0) return;
        float per = 1.0f * sTempo, st = Math.max(0, Math.min(n - 1, s / per));
        int si = (int) st;
        float fr = st - si, k = fr < 0.7f ? 0 : ease((fr - 0.7f) / 0.3f);
        int ni = Math.min(n - 1, si + 1);
        float ax = (si % 2 == 1 ? 1 : -1) * 180, ay = si * 640, ar = (si % 2 == 1 ? 1 : -1) * 0.08f;
        float bx = (ni % 2 == 1 ? 1 : -1) * 180, by = ni * 640, br = (ni % 2 == 1 ? 1 : -1) * 0.08f;
        float cx = ax + (bx - ax) * k, cy = ay + (by - ay) * k, cr = ar + (br - ar) * k, z = 1 - 0.35f * (float) Math.sin(k * Math.PI);
        int sv = c.save();
        c.translate(W / 2f, H * 0.5f);
        c.scale(z, z);
        c.rotate((float) Math.toDegrees(-cr));
        c.translate(-cx, -cy);
        float ww = W - 2 * M + 20, wh = 520;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            int s2 = c.save();
            c.translate((i % 2 == 1 ? 1 : -1) * 180, i * 640);
            c.rotate((float) Math.toDegrees((i % 2 == 1 ? 1 : -1) * 0.08f));
            c.translate(-ww / 2, -wh / 2);
            Paint win = new Paint(Paint.ANTI_ALIAS_FLAG);
            win.setColor(0xFF0F1013);
            win.setShadowLayer(40, 0, 0, withAlpha(accent, 0.25f));
            r.set(0, 0, ww, wh);
            c.drawRoundRect(r, 22, 22, win);
            int[] dots = {0xFFFF5F57, 0xFFFEBC2E, 0xFF28C840};
            for (int j = 0; j < 3; j++) {
                p.setColor(dots[j]);
                c.drawCircle(26 + j * 20, 28, 7, p);
            }
            float local = s - i * per;
            String cmd = "$ " + plainOf(it.label);
            int typed = Math.max(0, Math.min(cmd.length(), (int) Math.floor(local / 0.03f)));
            text(c, cmd.substring(0, typed), 30, 110, 30, mono, 0xFFE8E6E1, 1, Paint.Align.LEFT, ww - 60);
            String[] outs = {plainOf(it.sub == null || it.sub.isEmpty() ? "done" : it.sub), plainOf(it.number == null || it.number.isEmpty() ? "✓ ok" : "→ " + it.number)};
            for (int j = 0; j < 2; j++) if (local - cmd.length() * 0.03f - 0.1f - j * 0.12f > 0) text(c, outs[j], 30, 170 + j * 50, 28, mono, j == 1 ? accent : 0xA6E8E6E1, 1, Paint.Align.LEFT, ww - 60);
            if (typed < cmd.length() && ((int) Math.floor(s * 3)) % 2 == 0) {
                tp.setTypeface(mono);
                tp.setTextSize(30);
                tp.setLetterSpacing(-0.02f);
                float cxx = 30 + tp.measureText(cmd.substring(0, typed)) + 4;
                p.setColor(accent);
                c.drawRect(cxx, 84, cxx + 14, 116, p);
            }
            c.restoreToCount(s2);
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 56, 2, W - 2 * M, ws);
        p.setColor(withAlpha(bg, 0.7f));
        c.drawRect(0, 70, W, 150 + rowsOf(ws) * ts * 1.05f, p);
        drawWords(c, ws, M, 100, ts, ink, rise(s, 0), -1);
    }

    /** assemble-then-type-flyin: grey skeleton bars build the page first, then the real words type in over them */
    private void skeletonType(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        float x = M - 10, w = W - 2 * M + 20;
        List<float[]> geo = new ArrayList<>();
        List<String> strs = new ArrayList<>();
        geo.add(new float[]{x, 160, w * 0.8f, 70, 58});
        strs.add(plainOf(mainOrSay(l)));
        geo.add(new float[]{x, 250, w * 0.55f, 40, 32});
        strs.add(plainOf(!l.sub.isEmpty() ? l.sub : l.kicker));
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            geo.add(new float[]{x, 360 + i * 150, w, 120, 32});
            strs.add(plainOf(it.label + (it.sub != null && !it.sub.isEmpty() ? " — " + it.sub : "")));
        }
        for (int i = 0; i < geo.size(); i++) {
            float[] g = geo.get(i);
            float bx = g[0], by = g[1], bw = g[2], bh = g[3], size = g[4];
            String str = strs.get(i);
            float sk = easeBack(clamp((s - 0.1f - i * 0.08f) / 0.35f));
            if (sk <= 0) continue;
            float tStart = 0.8f + i * 0.25f * sTempo;
            int typed = s > tStart ? Math.min(str.length(), (int) Math.floor((s - tStart) / 0.025f)) : 0;
            float fadeBar = typed > 0 ? clamp(typed / (float) Math.max(1, str.length())) : 0;
            int sv = c.save();
            c.scale(sk, sk, bx, by + bh / 2);
            if (i >= 2) cardBox(c, bx, by, bw, bh, 22, 1);
            float barH = Math.min(bh - 20, size * 0.9f), barY = by + (bh - barH) / 2;
            roundFill(c, i >= 2 ? bx + 100 : bx, barY, (i >= 2 ? bw - 140 : bw) * (1 - 0.3f * fadeBar), barH, 10, withAlpha(ink, 0.12f * (1 - fadeBar)));
            c.restoreToCount(sv);
            if (i >= 2) tile(c, bx + 22, by + 25, 66, iconOf(items.get(i - 2)), sk);
            if (typed > 0) text(c, str.substring(0, typed), i >= 2 ? bx + 110 : bx, by + bh / 2 + size * 0.36f, size, i == 0 ? black : i == 1 ? medium : bold, i == 1 ? soft : ink, 1, Paint.Align.LEFT, i >= 2 ? bw - 140 : w);
        }
    }

    /** brand-frame-snap: a thick brand-colour frame grows round the screen, a window drops in, a switch flips its colour */
    private void brandFrame(Canvas c, Line l, float s) {
        float grow = ease(clamp(s / 0.45f)), flip = ease(clamp((s - 1.4f * sTempo) / 0.3f)), t = 26;
        int col = mix(accent, accent2, flip);
        p.setColor(col);
        float gw = W * grow, gh = H * grow;
        c.drawRect((W - gw) / 2, 0, (W + gw) / 2, t, p);
        c.drawRect((W - gw) / 2, H - t, (W + gw) / 2, H, p);
        c.drawRect(0, (H - gh) / 2, t, (H + gh) / 2, p);
        c.drawRect(W - t, (H - gh) / 2, W, (H + gh) / 2, p);
        float drop = easeBack(clamp((s - 0.45f) / 0.45f));
        if (drop <= 0) return;
        float ww = W - 2 * M - 20, wh = H * 0.62f, wx = (W - ww) / 2, wy = H * 0.24f - (1 - drop) * 300, a = clamp(drop * 2);
        shadowFill(c, wx, wy, ww, wh, 26, withAlpha(panelFill(), a), 50, 20);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 3, ww - 60, ws);
        drawWords(c, ws, wx + 30, wy + 120, ts, ink, a, -1);
        List<Item> items = itemsOf(l, 3);
        for (int i = 0; i < items.size(); i++) {
            float yy = wy + 140 + rowsOf(ws) * ts * 1.05f + 40 + i * 90;
            icon(c, iconOf(items.get(i)), wx + 30, yy, 40, col);
            text(c, plainOf(items.get(i).label), wx + 86, yy + 32, 32, bold, ink, a, Paint.Align.LEFT, ww - 120);
        }
        float sx = wx + ww - 140, sy = wy + 30;
        roundFill(c, sx, sy, 110, 52, 26, mix(withAlpha(ink, 0.15f), col, flip));
        p.setColor(0xFFFFFFFF);
        c.drawCircle(sx + 26 + 58 * flip, sy + 26, 20, p);
        if (s > 1.0f * sTempo && s < 1.4f * sTempo + 0.2f) {
            float pk = ease(clamp((s - 1.0f * sTempo) / 0.35f));
            pointer(c, W - 40 + (sx + 70 - W + 40) * pk, H * 0.7f + (sy + 34 - H * 0.7f) * pk, 0.8f);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), wx + 30, wy + 64, 26, mono, col, a, Paint.Align.LEFT, ww - 200);
    }

    /** scanline-annotate-focus: a scanline runs down the page; each block it passes gets brackets and a tag */
    private void scanAnnotate(Canvas c, Line l, float s) {
        float pw = W - 2 * M + 20, ph = H - 260, px = M - 10, py = 150;
        float[] m = mockPage(c, px, py, pw, ph, l, rise(s, 0), -1);
        List<Item> items = itemsOf(l, 4);
        float scan = clamp((s - 0.3f) / (1.6f * sTempo)), sy = py + scan * ph;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float bx = px + 30 + (i % 2) * (m[0] + 16), by = m[2] + (i / 2) * (m[1] + 16);
            if (sy < by + m[1]) continue;
            float k = easeBack(clamp((s - 0.3f - (by + m[1] - py) / ph * 1.6f * sTempo) / 0.3f));
            corners(c, bx + m[0] / 2, by + m[1] / 2, (m[0] + 12) * (1.25f - 0.25f * k), (m[1] + 12) * (1.25f - 0.25f * k), 22, withAlpha(accent, clamp(k)), 4);
            String tag = plainOf(it.number != null && !it.number.isEmpty() ? it.number : it.sub != null && !it.sub.isEmpty() ? it.sub : "#" + (i + 1));
            tp.setTypeface(mono);
            tp.setTextSize(20);
            tp.setLetterSpacing(-0.02f);
            float tw = tp.measureText(tag) + 24;
            roundFill(c, bx + m[0] - tw, by - 18, tw, 32, 8, withAlpha(accent, clamp(k)));
            text(c, tag, bx + m[0] - tw / 2, by + 4, 20, mono, onAccent(), clamp(k), Paint.Align.CENTER, tw);
        }
        if (scan > 0 && scan < 1) {
            p.setShader(new LinearGradient(0, sy - 80, 0, sy, withAlpha(accent, 0), withAlpha(accent, 0.2f), Shader.TileMode.CLAMP));
            c.drawRect(px, sy - 80, px + pw, sy, p);
            p.setShader(null);
            p.setColor(accent);
            c.drawRect(px - 10, sy - 1.5f, px + pw + 10, sy + 1.5f, p);
        }
    }

    /** panel-to-canvas-materialize: rows in a panel get ticked, a button is pressed, and the rows arc up into cards */
    private void panelToCanvas(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        float py = H * 0.6f, ph = H * 0.36f, px = M - 10, pw = W - 2 * M + 20;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        float th = rowsOf(ws) * ts * 1.05f;
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        roundFill(c, M - 10, 140 + th, W - 2 * M + 20, py - 170 - th, 24, withAlpha(ink, 0.05f));
        cardBox(c, px, py, pw, ph, 26, rise(s, 0.05f));
        float press = 0.4f + n * 0.3f * sTempo;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float ry = py + 30 + i * 90, tick = clamp((s - 0.4f - i * 0.3f * sTempo) / 0.15f), f = clamp((s - press - 0.15f - i * 0.12f) / 0.55f);
            if (f < 0.02f) {
                stroke.setColor(withAlpha(ink, 0.3f));
                stroke.setStrokeWidth(2);
                r.set(px + 24, ry + 14, px + 60, ry + 50);
                c.drawRoundRect(r, 8, 8, stroke);
                if (tick > 0) {
                    roundFill(c, px + 24, ry + 14, 36, 36, 8, accent);
                    icon(c, "check", px + 30, ry + 20, 24, onAccent());
                }
                text(c, plainOf(it.label), px + 80, ry + 44, 32, bold, ink, 1, Paint.Align.LEFT, pw - 120);
            } else {
                float e = ease(f), cw = (W - 2 * M - 40) / 3, ch = 210, tx = M + i * (cw + 20), ty = 170 + th + 40;
                float x = px + 24 + (tx - px - 24) * e, y = ry + (ty - ry) * e - (float) Math.sin(e * Math.PI) * 180;
                float w = pw - 48 + (cw - pw + 48) * e, h = 60 + (ch - 60) * e;
                cardBox(c, x, y, w, h, 16 + 8 * e, 1);
                if (e > 0.6f) {
                    tile(c, x + 16, y + 16, 50, iconOf(it), clamp((e - 0.6f) / 0.4f));
                    text(c, plainOf(it.label), x + 16, y + h - 24, 26, black, ink, clamp((e - 0.6f) / 0.4f), Paint.Align.LEFT, w - 32);
                } else text(c, plainOf(it.label), x + 20, y + h / 2 + 10, 28, bold, ink, 1, Paint.Align.LEFT, w - 40);
            }
        }
        float by = py + ph - 100;
        boolean pressed = s > press && s < press + 0.15f;
        int sv = c.save();
        float ps = pressed ? 0.94f : 1;
        c.scale(ps, ps, W / 2f, by + 36);
        roundFill(c, W / 2f - (pw - 48) / 2, by, pw - 48, 72, 36, accent);
        c.restoreToCount(sv);
        text(c, plainOf(!l.sub.isEmpty() ? l.sub : !l.label.isEmpty() ? l.label : "Create cards"), W / 2f, by + 48, 30, black, onAccent(), 1, Paint.Align.CENTER, pw - 80);
    }

    /** crane-rise-reveal: start close on one detail, then the crane rises and pulls out to show the whole board */
    private void craneRise(Canvas c, Line l, float s) {
        float k = ease(clamp((s - 0.35f) / (1.4f * sTempo))), z = 2.6f - 1.6f * k;
        List<Item> items = itemsOf(l, 6);
        float cw = (W - 2 * M - 24) / 2, ch = 230, top = 330, hx = M + cw / 2, hy = top + ch / 2;
        float fx = hx + (W / 2f - hx) * k, fy = hy + (H * 0.55f - hy) * k;
        int sv = c.save();
        c.translate(W / 2f, H * 0.5f);
        c.scale(z, z);
        c.translate(-fx, -fy);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 130, ts, ink, k, -1);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float x = M + (i % 2) * (cw + 24), y = top + (i / 2) * (ch + 24), a = i == 0 ? 1 : clamp(k * 1.5f);
            cardBox(c, x, y, cw, ch, 22, a);
            if (i == 0) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(2);
                r.set(x, y, x + cw, y + ch);
                c.drawRoundRect(r, 22, 22, stroke);
            }
            tile(c, x + 20, y + 20, 60, iconOf(it), a);
            text(c, plainOf(it.label), x + 20, y + ch - 50, 34, black, ink, a, Paint.Align.LEFT, cw - 40);
            if (!subOf(it).isEmpty()) text(c, subOf(it), x + 20, y + ch - 16, 22, medium, soft, a, Paint.Align.LEFT, cw - 40);
        }
        c.restoreToCount(sv);
    }

    /** dataviz-landscape-open: bars rise from a ground plane that recedes to the horizon as the camera flies in low */
    private void datavizLandscape(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 8);
        int n = items.size();
        if (n == 0) return;
        float[] vals = new float[n];
        float max = 1;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            vals[i] = Math.max(1, (float) numberOf(it.number != null && !it.number.isEmpty() ? it.number : it.label));
            max = Math.max(max, vals[i]);
        }
        float hor = H * 0.42f, cx = W / 2f, camZ = 1400 - ease(clamp(s / (1.6f * sTempo))) * 900;
        stroke.setColor(withAlpha(accent, 0.18f));
        stroke.setStrokeWidth(1.5f);
        for (int gz = 0; gz < 20; gz++) {
            float d = camZ - 400 + gz * 160 + (s * 120) % 160;
            if (d <= 50) continue;
            float y = hor + 60000 / d;
            if (y <= H) c.drawLine(0, y, W, y, stroke);
        }
        for (int gx = -6; gx <= 6; gx++) c.drawLine(cx + gx * 20, hor, cx + gx * 600, H + 400, stroke);
        for (int i = n - 1; i >= 0; i--) {
            float d = camZ - 400 + 400 + i * 260;
            if (d <= 60) continue;
            float sc = 600 / d, x = cx + (i % 2 == 1 ? 1 : -1) * (120 + (i % 3) * 60) * sc * 2.2f - (n - i) * 2, by = hor + 60000 / d;
            float grow = ease(clamp((s - 0.3f - i * 0.08f) / 0.6f)), h = vals[i] / max * 900 * sc * grow, w = 160 * sc;
            p.setShader(new LinearGradient(0, by - h, 0, by, i == n - 1 ? accent : mix(accent, 0xFFFFFFFF, 0.2f), withAlpha(accent, 0.15f), Shader.TileMode.CLAMP));
            c.drawRect(x - w / 2, by - h, x + w / 2, by, p);
            p.setShader(null);
            p.setColor(0x26FFFFFF);
            c.drawRect(x - w / 2, by - h, x + w / 2, by - h + 3, p);
            Item it = items.get(i);
            if (sc > 0.35f) text(c, plainOf(it.label + (it.number != null && !it.number.isEmpty() ? " · " + it.number : "")), x, by + 34 * sc + 10, Math.max(16, 30 * sc), bold, soft, grow, Paint.Align.CENTER, 300);
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 120, ts, ink, rise(s, 0), -1);
        if (!l.sub.isEmpty()) text(c, l.sub, M, 120 + rowsOf(ws) * ts * 1.05f + 50, 34, medium, soft, rise(s, 0.2f), Paint.Align.LEFT, W - 2 * M);
    }

    /** icon-flip-bloom-logo: an icon wobbles, flips edge-on, and blooms into a petal mark as the name sweeps in */
    private void iconBloom(Canvas c, Line l, float s) {
        String name = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        float cx = W / 2f, cy = H * 0.42f;
        float wob = s < 0.5f ? (float) Math.sin(s * 30) * 0.15f * (float) Math.sin(s / 0.5f * Math.PI) : 0;
        float flip = clamp((s - 0.5f) / 0.25f), bloom = easeBack(clamp((s - 0.75f) / 0.5f));
        if (bloom <= 0) {
            int sv = c.save();
            c.translate(cx, cy);
            c.rotate((float) Math.toDegrees(wob));
            c.scale(Math.max(0.03f, (float) Math.cos(flip * Math.PI / 2)), 1);
            tile(c, -80, -80, 160, l.icon != null && !l.icon.isEmpty() ? l.icon : l.items.isEmpty() ? "sparkle" : iconOf(l.items.get(0)), 1);
            c.restoreToCount(sv);
        } else {
            for (int i = 0; i < 6; i++) {
                int sv = c.save();
                c.translate(cx, cy);
                c.rotate((float) Math.toDegrees(i / 6.0 * Math.PI * 2 + (1 - bloom) * 1.2));
                p.setColor(withAlpha(i % 2 == 1 ? accent : mix(accent, accent2, 0.5f), 0.9f));
                r.set(-26 * bloom, -60 * bloom - 62 * bloom, 26 * bloom, -60 * bloom + 62 * bloom);
                c.drawOval(r, p);
                c.restoreToCount(sv);
            }
            p.setColor(bg);
            c.drawCircle(cx, cy, 22 * bloom, p);
        }
        float sweep = clamp((s - 1.0f) / 0.5f);
        if (sweep > 0) {
            float size = Math.min(110, fit(name, black, 110, W - 2 * M));
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.045f);
            float nw = tp.measureText(name);
            int sv = c.save();
            c.clipRect(cx - nw / 2 - 10, cy + 120, cx - nw / 2 - 10 + (nw + 20) * ease(sweep), cy + 120 + size * 1.4f);
            text(c, name, cx, cy + 150 + size * 0.75f, size, black, ink, 1, Paint.Align.CENTER, W);
            c.restoreToCount(sv);
            String tag = plainOf(!l.sub.isEmpty() ? l.sub : !l.kicker.isEmpty() ? mainOrSay(l) : "");
            if (!tag.isEmpty()) text(c, tag, cx, cy + 260 + size * 0.75f, 34, medium, accentInk(), rise(s - 1.4f, 0), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** input-morphs-into-logo: a message field with the line typed in shrinks and folds into the logo mark */
    private void inputMorph(Canvas c, Line l, float s) {
        String msg = plainOf(!l.label.isEmpty() ? l.label : mainOrSay(l));
        int typed = Math.min(msg.length(), Math.max(0, (int) Math.floor((s - 0.15f) / (0.9f / Math.max(10, msg.length())))));
        float morph = ease(clamp((s - 1.25f) / 0.45f));
        String name = plainOf(!l.kicker.isEmpty() ? l.kicker : keyWord(mainOrSay(l)));
        float fw = W - 2 * M, fh = 110, cx = W / 2f, cy = H * 0.48f, w = fw + (130 - fw) * morph, h = fh + (130 - fh) * morph, rad = 24 + 20 * morph;
        int sv = c.save();
        c.translate(cx, cy);
        c.rotate((float) Math.toDegrees(morph * Math.PI * 0.25 * (1 - morph) * 2));
        shadowFill(c, -w / 2, -h / 2, w, h, rad, mix(panelFill(), accent, morph), 30, 0);
        c.restoreToCount(sv);
        if (morph < 0.4f) {
            float fa = 1 - morph / 0.4f;
            text(c, msg.substring(0, typed), cx - fw / 2 + 30, cy + 12, 32, medium, dark ? ink : DARK_INK, fa, Paint.Align.LEFT, fw - 120);
            p.setColor(withAlpha(accent, fa));
            c.drawCircle(cx + fw / 2 - 50, cy, 30, p);
            icon(c, "share", cx + fw / 2 - 66, cy - 16, 32, onAccent());
        } else icon(c, l.icon == null || l.icon.isEmpty() ? "sparkle" : l.icon, cx - 40, cy - 40, 80, onAccent());
        if (morph > 0.6f) {
            float size = Math.min(100, fit(name, black, 100, W - 2 * M));
            text(c, name, cx, cy + 160, size, black, ink, clamp((morph - 0.6f) / 0.4f), Paint.Align.CENTER, W - 2 * M);
            if (!l.sub.isEmpty()) text(c, l.sub, cx, cy + 230, 34, medium, soft, rise(s - 1.9f, 0), Paint.Align.CENTER, W - 2 * M);
        }
    }

    /** trailer-bumper: three lightning-fast cuts, a breath of black, then the title slams in */
    private void trailerBumper(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        float cut = 0.3f * sTempo;
        int idx = (int) Math.floor(s / cut);
        if (idx < items.size()) {
            Item it = items.get(idx);
            float t = s - idx * cut, z = 1.15f - 0.15f * (t / cut);
            c.drawColor(idx % 2 == 1 ? mix(bg, accent, 0.3f) : mix(bg, accent2, 0.25f));
            int sv = c.save();
            c.translate(W / 2f, H / 2f);
            c.scale(z, z);
            tile(c, -110, -260, 220, iconOf(it), 1);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it.label), 90, 2, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, -W / 2f + M, 20, ts, ink, 1, -1);
            c.restoreToCount(sv);
            return;
        }
        float after = s - items.size() * cut;
        c.drawColor(0xFF000000);
        if (after < 0.2f) return;
        float k = clamp((after - 0.2f) / 0.12f), sc = 1.6f - 0.6f * (1 - (float) Math.pow(1 - k, 3));
        int sv = c.save();
        c.translate(W / 2f, H / 2f);
        c.scale(sc, sc);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(plainOf(mainOrSay(l)).toUpperCase(Locale.US), 110, 3, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, -W / 2f + M, -rowsOf(ws) * ts * 1.05f / 2, ts, 0xFFFFFFFF, k, -1);
        c.restoreToCount(sv);
        if (!l.sub.isEmpty()) text(c, l.sub.toUpperCase(Locale.US), W / 2f, H * 0.7f, 28, mono, accent, rise(after - 0.6f, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /* ---------- video-shotcraft ports, batch 9: transitions, stacks and walls ---------- */

    /** card-flock-tumble: cards tumble in edge-first into a staircase, spin, then get sucked into a puff of smoke */
    private void cardTumble(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        float cw = 380, ch = 260, suck = clamp((s - 2.0f * sTempo) / 0.3f), ring = clamp((s - 2.0f * sTempo - 0.3f) / 0.7f);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float k = clamp((s - 0.2f - i * 0.18f) / 0.75f);
            if (k <= 0) continue;
            float e = 1 - (float) Math.pow(1 - k, 3), u = 1 - e;
            float tx = W / 2f + (i - (n - 1) / 2f) * 120, ty = H * 0.62f - i * 170, sx = -300, sy = H + 200, mx = W * 0.2f, my = H * 0.3f;
            float x = u * u * sx + 2 * u * e * mx + e * e * tx, y = u * u * sy + 2 * u * e * my + e * e * ty;
            float spin = (1 - e) * (float) Math.PI * 3 + (float) Math.sin(s * 1.2f + i) * 0.15f * e, sc = 1;
            if (suck > 0) {
                x += (W / 2f - x) * ease(suck);
                y += (H * 0.45f - y) * ease(suck);
                sc = 1 - suck;
            }
            if (sc <= 0.01f) continue;
            float cs = (float) Math.cos(spin);
            int sv = c.save();
            c.translate(x, y);
            c.scale((Math.abs(cs) < 0.02f ? 0.02f : cs) * sc, sc);
            c.rotate((float) Math.toDegrees((1 - e) * 0.8f - 0.05f * i));
            shadowFill(c, -cw / 2, -ch / 2, cw, ch, 22, i == n - 1 ? mix(panelFill(), accent, 0.15f) : panelFill(), 30, 0);
            if (cs > 0) {
                tile(c, -cw / 2 + 24, -ch / 2 + 24, 64, iconOf(it), 1);
                text(c, plainOf(it.label), -cw / 2 + 24, ch / 2 - 30, 36, black, ink, 1, Paint.Align.LEFT, cw - 48);
            }
            c.restoreToCount(sv);
        }
        if (ring > 0 && ring < 1) for (int i = 0; i < 26; i++) {
            double a = i / 26.0 * Math.PI * 2;
            float rr = 40 + easeOut3(ring) * 300 + rnd(i, 151) * 30;
            float px = W / 2f + (float) Math.cos(a) * rr, py = H * 0.45f + (float) Math.sin(a) * rr * 0.6f;
            p.setShader(new RadialGradient(px, py, 70, withAlpha(ink, 0.25f * (1 - ring)), withAlpha(ink, 0), Shader.TileMode.CLAMP));
            c.drawRect(px - 70, py - 70, px + 70, py + 70, p);
        }
        p.setShader(null);
        if (ring > 0.3f) {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 84, 3, W - 2 * M, ws);
            centreRows(ws, W - 2 * M);
            drawWords(c, ws, M, H * 0.45f - rowsOf(ws) * ts * 1.05f / 2, ts, ink, clamp((ring - 0.3f) / 0.4f), -1);
        } else if (s < 2.0f * sTempo) {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
            drawWords(c, ws, M, 120, ts, ink, rise(s, 0), -1);
        }
    }

    /** barn-door-split: the old page splits into two doors that swing out, the new page rises from the gap */
    private void barnDoor(Canvas c, Line l, float s) {
        float open = clamp((s - 0.5f) / 0.55f), e = open * open * (3 - 2 * open), rise2 = easeOut3(clamp((s - 0.65f) / 0.6f));
        int sv = c.save();
        float sc = 0.9f + 0.1f * rise2;
        c.scale(sc, sc, W / 2f, H / 2f);
        c.translate(0, (1 - rise2) * 80);
        c.drawColor(mix(bg, accent, 0.15f));
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 96, 4, W - 2 * M, ws);
        drawWords(c, ws, M, H * 0.36f, ts, ink, rise2, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, M, H * 0.36f + rowsOf(ws) * ts * 1.05f + 70, 38, medium, soft, rise2, Paint.Align.LEFT, W - 2 * M);
        c.restoreToCount(sv);
        if (open >= 1) return;
        String old = plainOf(l.kicker.isEmpty() ? "Before" : l.kicker);
        float size = Math.min(160, fit(old, black, 160, W - 2 * M));
        for (int side = -1; side <= 1; side += 2) {
            int s2 = c.save();
            c.translate(side * e * (W / 2f + 40), 0);
            if (side < 0) c.clipRect(0, 0, W / 2f, H);
            else c.clipRect(W / 2f, 0, W, H);
            c.drawColor(mix(bg, 0xFF000000, 0.2f));
            text(c, old, W / 2f, H / 2f + size * 0.36f, size, black, withAlpha(ink, 0.9f), 1, Paint.Align.CENTER, W);
            c.drawColor(withAlpha(0xFF000000, 0.35f * e));
            c.restoreToCount(s2);
        }
        p.setColor(withAlpha(0xFFFFFFFF, 0.5f * (float) Math.sin(e * Math.PI)));
        c.drawRect(W / 2f - 2, 0, W / 2f + 2, H, p);
    }

    /** ink-bleed-reveal: blots of ink spread across the page and the new scene shows through them */
    private void inkBleed(Canvas c, Line l, float s) {
        float k = clamp((s - 0.2f) / (1.1f * sTempo));
        String before = plainOf(l.kicker);
        if (!before.isEmpty()) text(c, before, W / 2f, H * 0.45f, Math.min(120, fit(before, serif, 120, W - 2 * M)), serif, withAlpha(ink, 0.6f), 1 - k, Paint.Align.CENTER, W);
        Path blots = new Path();
        boolean any = false;
        for (int i = 0; i < 9; i++) {
            float bx = rnd(i, 161) * W, by = rnd(i, 162) * H, rr = Math.max(0, k * 1.6f - rnd(i, 163) * 0.6f) * 520;
            if (rr <= 0) continue;
            for (int j = 0; j < 14; j++) {
                double a = j / 14.0 * Math.PI * 2;
                float rj = rr * (0.8f + 0.3f * rnd(i * 20 + j, 164)), x = bx + (float) Math.cos(a) * rj, y = by + (float) Math.sin(a) * rj;
                if (j == 0) blots.moveTo(x, y);
                else blots.lineTo(x, y);
            }
            blots.close();
            any = true;
        }
        if (!any) return;
        int sv = c.save();
        c.clipPath(blots);
        c.drawColor(mix(bg, accent, 0.2f));
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 96, 4, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float hh = rowsOf(ws) * ts * 1.05f;
        drawWords(c, ws, M, H * 0.42f - hh / 2, ts, ink, 1, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.42f + hh / 2 + 70, 38, medium, soft, 1, Paint.Align.CENTER, W - 2 * M);
        c.restoreToCount(sv);
    }

    /** portal-wipe: one card in a grid swells into a full-screen window, and its world takes over */
    private void portalWipe(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        float cw = (W - 2 * M - 24) / 2, ch = 220, top = 300, k = ease(clamp((s - 0.9f * sTempo) / 0.7f));
        int target = Math.min(items.size() - 1, 1);
        for (int i = 0; i < items.size(); i++) {
            if (i == target) continue;
            Item it = items.get(i);
            float x = M + (i % 2) * (cw + 24), y = top + (i / 2) * (ch + 24), a = rise(s, 0.05f * i) * (1 - k);
            cardBox(c, x, y, cw, ch, 22, a);
            tile(c, x + 20, y + 20, 56, iconOf(it), a);
            text(c, plainOf(it.label), x + 20, y + ch - 30, 30, black, ink, a, Paint.Align.LEFT, cw - 40);
        }
        List<KWord> w0 = new ArrayList<>();
        float t0 = layWords(mainOrSay(l), 60, 2, W - 2 * M, w0);
        drawWords(c, w0, M, 130, t0, ink, rise(s, 0) * (1 - k), -1);
        float tx = M + (target % 2) * (cw + 24), ty = top + (target / 2) * (ch + 24);
        float x = tx * (1 - k), y = ty * (1 - k), w = cw + (W - cw) * k, h = ch + (H - ch) * k, rad = 22 * (1 - k);
        Item it = items.get(target);
        int sv = c.save();
        Path clip = new Path();
        clip.addRoundRect(new RectF(x, y, x + w, y + h), rad, rad, Path.Direction.CW);
        c.clipPath(clip);
        p.setColor(mix(bg, accent, 0.22f));
        c.drawRect(x, y, x + w, y + h, p);
        c.translate(x, y);
        c.scale(w / W, h / H);
        tile(c, M, 260, 120, iconOf(it), 1);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(plainOf(it.label), 100, 3, W - 2 * M, ws);
        drawWords(c, ws, M, 430, ts, ink, 1, -1);
        String sub = plainOf(it.sub != null && !it.sub.isEmpty() ? it.sub : l.sub);
        if (!sub.isEmpty()) text(c, sub, M, 470 + rowsOf(ws) * ts * 1.05f + 40, 40, medium, soft, 1, Paint.Align.LEFT, W - 2 * M);
        c.restoreToCount(sv);
        if (k < 1) {
            stroke.setColor(withAlpha(accent, 0.8f));
            stroke.setStrokeWidth(3);
            r.set(x, y, x + w, y + h);
            c.drawRoundRect(r, rad, rad, stroke);
        }
    }

    /** whip-brake: a corridor of cards whips past, blurred, then brakes hard on the one that matters */
    private void whipBrake(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        int n = 9, target = 7;
        float cw = 480, gap = 40, ch = 640, k = clamp((s - 0.15f) / (1.0f * sTempo));
        float e = k < 0.7f ? k / 0.7f * 0.94f : 0.94f + 0.06f * (1 - (float) Math.pow(1 - (k - 0.7f) / 0.3f, 4));
        float over = k > 0.7f && k < 1 ? (float) Math.sin((k - 0.7f) / 0.3f * Math.PI) * 24 : 0;
        float off = target * (cw + gap) * e + over, blur = k < 0.7f ? 14 * (float) Math.sin(k / 0.7f * Math.PI) : 0, cy = H * 0.52f;
        for (int i = 0; i < n; i++) {
            float x = W / 2f - cw / 2 + i * (cw + gap) - off;
            if (x > W + 50 || x + cw < -50) continue;
            Item it = i == target ? items.get(0) : items.get((i + 1) % items.size());
            boolean isT = i == target && k >= 1;
            Paint cp = new Paint(Paint.ANTI_ALIAS_FLAG);
            cp.setColor(isT ? mix(panelFill(), accent, 0.12f) : panelFill());
            if (blur > 1) cp.setMaskFilter(new android.graphics.BlurMaskFilter(blur, android.graphics.BlurMaskFilter.Blur.NORMAL));
            r.set(x, cy - ch / 2, x + cw, cy + ch / 2);
            c.drawRoundRect(r, 30, 30, cp);
            if (isT) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(4);
                c.drawRoundRect(r, 30, 30, stroke);
            }
            tile(c, x + 36, cy - ch / 2 + 36, 100, iconOf(it), 1);
            blurText(blur);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it.label), 60, 3, cw - 72, ws);
            boolean hasSub = it.sub != null && !it.sub.isEmpty();
            drawWords(c, ws, x + 36, cy + ch / 2 - 60 - rowsOf(ws) * ts * 1.05f - (hasSub ? 40 : 0), ts, ink, 1, -1);
            if (hasSub) text(c, plainOf(it.sub), x + 36, cy + ch / 2 - 50, 30, medium, soft, 1, Paint.Align.LEFT, cw - 72);
            blurText(0);
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
    }

    /** light-leak-burn: a warm film light leak sweeps in, burns out the old frame, and the new one is there as it fades */
    private void lightLeak(Canvas c, Line l, float s) {
        float k = clamp((s - 0.3f) / (0.9f * sTempo)), peak = (float) Math.sin(k * Math.PI);
        if (k <= 0.5f) {
            String old = plainOf(!l.kicker.isEmpty() ? l.kicker : l.label);
            if (!old.isEmpty()) {
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(old, 90, 3, W - 2 * M, ws);
                centreRows(ws, W - 2 * M);
                drawWords(c, ws, M, H * 0.45f - rowsOf(ws) * ts * 1.05f / 2, ts, withAlpha(ink, 0.8f), 1, -1);
            }
        } else {
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(mainOrSay(l), 96, 4, W - 2 * M, ws);
            drawWords(c, ws, M, H * 0.36f, ts, ink, 1, -1);
            if (!l.sub.isEmpty()) text(c, l.sub, M, H * 0.36f + rowsOf(ws) * ts * 1.05f + 70, 38, medium, soft, 1, Paint.Align.LEFT, W - 2 * M);
        }
        if (k > 0 && k < 1) {
            float lx = W * (1.2f - 1.4f * k), ly = H * (-0.2f + 1.4f * k);
            Paint lp = new Paint(Paint.ANTI_ALIAS_FLAG);
            lp.setShader(new RadialGradient(lx, ly, 900, new int[]{withAlpha(0xFFFFECC8, 0.95f * peak), withAlpha(0xFFFF9646, 0.7f * peak), 0x00FF5A28}, new float[]{0, 0.3f, 1}, Shader.TileMode.CLAMP));
            lp.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.SCREEN));
            c.drawRect(0, 0, W, H, lp);
        }
    }

    /** doc-park-left-pill-deal: a document slides left to park, mostly off screen, and the takeaways are dealt as pills */
    private void docPark(Canvas c, Line l, float s) {
        float park = ease(clamp((s - 0.6f) / 0.5f)), dw = W - 2 * M, dh = H * 0.6f;
        float dx = M + (-dw * 0.62f - M + 20) * park, dy = H * 0.2f, sc = 1 - 0.08f * park;
        int sv = c.save();
        c.scale(sc, sc, dx + dw / 2, dy + dh / 2);
        shadowFill(c, dx, dy, dw, dh, 20, 0xFFF7F5EF, 40, 0);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(plainOf(mainOrSay(l)), 44, 3, dw - 60, ws);
        drawWords(c, ws, dx + 30, dy + 40, ts, 0xFF16171A, 1, -1);
        float th = rowsOf(ws) * ts * 1.05f;
        for (int rr = 0; rr < 12; rr++) {
            p.setColor(rr % 4 == 2 ? withAlpha(accent, 0.35f) : 0x1F16171A);
            float yy = dy + 80 + th + rr * 38;
            c.drawRect(dx + 30, yy, dx + 30 + (dw - 60) * (0.6f + 0.4f * rnd(rr, 171)), yy + 14, p);
        }
        c.restoreToCount(sv);
        List<Item> items = itemsOf(l, 4);
        float px = W * 0.4f, pw = W - px - 30;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float k = easeBack(clamp((s - 1.1f - i * 0.35f * sTempo) / 0.4f));
            if (k <= 0) continue;
            float y = H * 0.26f + i * 130;
            int s2 = c.save();
            c.translate(px + pw / 2, y + 50);
            c.scale(k, k);
            c.rotate((float) Math.toDegrees((1 - k) * 0.2f));
            shadowFill(c, -pw / 2, -50, pw, 100, 50, panelFill(), 20, 0);
            c.restoreToCount(s2);
            if (k > 0.5f) {
                icon(c, iconOf(it), px + 24, y + 32, 36, accent);
                text(c, plainOf(it.label), px + 76, y + 62, 30, bold, ink, clamp(k), Paint.Align.LEFT, pw - 100);
            }
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), W - 30, 140, 28, mono, accentInk(), rise(s - 1, 0), Paint.Align.RIGHT, W);
    }

    /** research-card-stack-scroll: dark cards fly in along a slight diagonal and pile up in the centre */
    private void researchStack(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        float per = 0.32f * sTempo, cw = W - 2 * M - 40, ch = 300;
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float k = easeOut3(clamp((s - 0.2f - i * per) / 0.45f));
            if (k <= 0) continue;
            float d = Math.max(0, Math.min(4, (s - 0.2f - i * per) / per - 1));
            float x = W / 2f - cw / 2 + d * 14, y = H * 0.48f - ch / 2 - 40 * (1 - k) + d * 18, sc = (0.94f + 0.06f * k) * (1 - d * 0.03f), a = clamp(k * 2);
            int sv = c.save();
            c.scale(sc, sc, x + cw / 2, y + ch / 2);
            shadowFill(c, x, y, cw, ch, 22, withAlpha(mix(0xFF17181C, 0xFF000000, d * 0.12f), a), 30, 0);
            text(c, "0" + (i + 1) + " · " + plainOf(it.number == null || it.number.isEmpty() ? "paper" : it.number), x + 30, y + 52, 22, mono, accent, a, Paint.Align.LEFT, cw - 60);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it.label), 44, 2, cw - 60, ws);
            drawWords(c, ws, x + 30, y + 80, ts, 0xFFF2F0EA, a, -1);
            if (it.sub != null && !it.sub.isEmpty()) text(c, plainOf(it.sub), x + 30, y + ch - 40, 26, medium, 0x99F2F0EA, a, Paint.Align.LEFT, cw - 60);
            c.restoreToCount(sv);
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 120, ts, ink, rise(s, 0), -1);
    }

    /** row-embed: rows drop out of the air, tilt flat, and snap into the page with a lit seam */
    private void rowEmbed(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 5);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 130, ts, ink, rise(s, 0), -1);
        float top = 160 + rowsOf(ws) * ts * 1.05f + 40, rowH = 140;
        Paint dash = new Paint(Paint.ANTI_ALIAS_FLAG);
        dash.setStyle(Paint.Style.STROKE);
        dash.setStrokeWidth(1.5f);
        dash.setColor(withAlpha(ink, 0.15f));
        dash.setPathEffect(new android.graphics.DashPathEffect(new float[]{8, 8}, 0));
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float y = top + i * (rowH + 14);
            r.set(M, y, W - M, y + rowH);
            c.drawRoundRect(r, 20, 20, dash);
            float k = clamp((s - 0.3f - i * 0.22f * sTempo) / 0.4f);
            if (k <= 0) continue;
            float e = easeOut3(k), lift = (1 - e) * 120, tilt = 0.25f + 0.75f * e;
            int sv = c.save();
            c.translate(W / 2f, y + rowH / 2 - lift);
            c.scale(1 + 0.08f * (1 - e), tilt);
            c.translate(-W / 2f, -(y + rowH / 2));
            shadowFill(c, M, y, W - 2 * M, rowH, 20, withAlpha(panelFill(), clamp(k * 2)), 30 * (1 - e) + 6, 20 * (1 - e));
            c.restoreToCount(sv);
            if (e > 0.6f) {
                tile(c, M + 24, y + 30, 80, iconOf(it), 1);
                text(c, plainOf(it.label), M + 130, y + 70, 36, black, ink, 1, Paint.Align.LEFT, W - 2 * M - 300);
                if (it.sub != null && !it.sub.isEmpty()) text(c, plainOf(it.sub), M + 130, y + 108, 24, medium, soft, 1, Paint.Align.LEFT, W - 2 * M - 300);
                if (it.number != null && !it.number.isEmpty()) text(c, plainOf(it.number), W - M - 24, y + 84, 40, black, accentInk(), 1, Paint.Align.RIGHT, 200);
            }
            if (k >= 1) {
                float seam = clamp((s - 0.7f - i * 0.22f * sTempo) / 0.2f);
                p.setColor(withAlpha(accent, Math.max(0, 1 - Math.max(0, seam - 0.5f) * 1.2f)));
                c.drawRect(M + 20, y + rowH - 4, M + 20 + (W - 2 * M - 40) * Math.min(1, seam * 2), y + rowH, p);
            }
        }
    }

    /** value-stagger-gradient: bars grow in a stagger whose height and colour also step; then a pulse spreads from the centre */
    private void valueBars(Canvas c, Line l, float s) {
        int n = 16;
        float bw = (W - 2 * M) / n - 8, base = H * 0.64f;
        for (int i = 0; i < n; i++) {
            float k = easeBack(clamp((s - 0.2f - i * 0.05f) / 0.4f)), frac = i / (float) (n - 1), h0 = 80 + 380 * frac;
            float pt = s - 1.4f * sTempo - Math.abs(i - (n - 1) / 2f) / n * 0.8f;
            float pulse = pt > 0 && pt < 0.4f ? (float) Math.sin(pt / 0.4f * Math.PI) * 0.25f : 0;
            float h = h0 * k * (1 + pulse), x = M + i * (bw + 8);
            int col = mix(accent2, accent, frac);
            if (h > 0) {
                Path bar = new Path();
                bar.addRoundRect(new RectF(x, base - h, x + bw, base), new float[]{8, 8, 8, 8, 0, 0, 0, 0}, Path.Direction.CW);
                p.setShader(new LinearGradient(0, base - h, 0, base, col, withAlpha(col, 0.35f), Shader.TileMode.CLAMP));
                c.drawPath(bar, p);
                p.setShader(null);
                p.setColor(withAlpha(col, 0.15f * clamp(k)));
                c.drawRect(x, base + 6, x + bw, base + 6 + h * 0.25f, p);
            }
        }
        p.setColor(withAlpha(ink, 0.2f));
        c.drawRect(M, base, W - M, base + 2, p);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 76, 3, W - 2 * M, ws);
        drawWords(c, ws, M, 130, ts, ink, rise(s, 0), -1);
        String code = plainOf(!l.sub.isEmpty() ? l.sub : l.label);
        if (!code.isEmpty()) {
            roundFill(c, M, H * 0.8f, W - 2 * M, 90, 18, 0xFF121317);
            text(c, code, M + 30, H * 0.8f + 56, 30, mono, accent, rise(s, 0.4f), Paint.Align.LEFT, W - 2 * M - 60);
        }
    }

    /** integration-hub-map: logos around a hub flip in fast, then slow to a stop as the last ones land */
    private void hubMap(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 8);
        int n = items.size();
        float cx = W / 2f, cy = H * 0.52f, R = 250;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        Paint dash = new Paint(Paint.ANTI_ALIAS_FLAG);
        dash.setStyle(Paint.Style.STROKE);
        dash.setStrokeWidth(2);
        dash.setPathEffect(new android.graphics.DashPathEffect(new float[]{6, 8}, -s * 30));
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            double ang = (double) i / n * Math.PI * 2 - Math.PI / 2;
            float x = cx + (float) Math.cos(ang) * R, y = cy + (float) Math.sin(ang) * R * 1.15f;
            float t0 = 0.3f + 1.4f * sTempo * (1 - (float) Math.sqrt(1 - i / (float) n)), k = clamp((s - t0) / 0.35f);
            if (k <= 0) continue;
            dash.setColor(withAlpha(accent, 0.3f * k));
            c.drawLine(cx, cy, x, y, dash);
            float flip = (float) Math.cos((1 - ease(k)) * Math.PI);
            int sv = c.save();
            c.translate(x, y);
            c.scale(Math.max(0.02f, Math.abs(flip)), 1);
            tile(c, -45, -45, 90, iconOf(it), 1);
            c.restoreToCount(sv);
            text(c, plainOf(it.label), x, y + 74, 24, bold, soft, k, Paint.Align.CENTER, 160);
        }
        Paint hub = new Paint(Paint.ANTI_ALIAS_FLAG);
        hub.setColor(accent);
        hub.setShadowLayer(40, 0, 0, accent);
        c.drawCircle(cx, cy, 80, hub);
        icon(c, l.icon == null || l.icon.isEmpty() ? "sparkle" : l.icon, cx - 40, cy - 40, 80, onAccent());
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.92f, 34, medium, soft, rise(s - 1.8f * sTempo, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** neon-frame-forerun: a neon frame races round from one point to mark the space, the page brightens, parts drop in */
    private void neonForerun(Canvas c, Line l, float s) {
        float x = M - 10, y = 160, w = W - 2 * M + 20, h = H - 320, k = ease(clamp((s - 0.1f) / 0.6f));
        Path up = new Path(), down = new Path();
        up.moveTo(x, y + h / 2);
        up.lineTo(x, y);
        up.lineTo(x + w, y);
        up.lineTo(x + w, y + h / 2);
        down.moveTo(x, y + h / 2);
        down.lineTo(x, y + h);
        down.lineTo(x + w, y + h);
        down.lineTo(x + w, y + h / 2);
        Paint neon = new Paint(Paint.ANTI_ALIAS_FLAG);
        neon.setStyle(Paint.Style.STROKE);
        neon.setStrokeWidth(4);
        neon.setColor(accent);
        neon.setShadowLayer(22 * (1 - 0.6f * clamp((s - 1.6f * sTempo) / 0.5f)) + 0.1f, 0, 0, accent);
        for (Path pa : new Path[]{up, down}) {
            android.graphics.PathMeasure pm = new android.graphics.PathMeasure(pa, false);
            Path seg = new Path();
            pm.getSegment(0, pm.getLength() * k, seg, true);
            c.drawPath(seg, neon);
        }
        float lit = ease(clamp((s - 0.7f) / 0.4f));
        p.setColor(withAlpha(dark ? 0xFFFFFFFF : 0xFF000000, 0.05f * lit));
        c.drawRect(x, y, x + w, y + h, p);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 3, w - 60, ws);
        float th = rowsOf(ws) * ts * 1.05f;
        List<Item> items = itemsOf(l, 4);
        for (int i = 0; i <= items.size(); i++) {
            float d = easeOut3(clamp((s - 0.9f - i * 0.12f) / 0.4f));
            if (d <= 0) continue;
            int sv = c.saveLayerAlpha(0, 0, W, H, (int) (255 * clamp(d * 1.5f)));
            float sc = 1.25f - 0.25f * d;
            c.scale(sc, sc, W / 2f, H / 2f);
            c.translate(0, -(1 - d) * 40);
            if (i == 0) drawWords(c, ws, x + 30, y + 50, ts, ink, 1, -1);
            else {
                Item it = items.get(i - 1);
                float bw = (w - 76) / 2, bh = 180, bx = x + 30 + ((i - 1) % 2) * (bw + 16), by = y + 90 + th + ((i - 1) / 2) * (bh + 16);
                cardBox(c, bx, by, bw, bh, 18, 1);
                tile(c, bx + 18, by + 18, 54, iconOf(it), 1);
                text(c, plainOf(it.label), bx + 18, by + bh - 26, 28, black, ink, 1, Paint.Align.LEFT, bw - 36);
            }
            c.restoreToCount(sv);
        }
    }

    /** page-waterfall-wall: three columns of pages scroll in opposite directions on a wall leaning back */
    private void waterfallWall(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        float colW = 210, gap = 20, push = 1 + 0.06f * clamp(s / 3), cardH = 280;
        int sv = c.save();
        c.translate(W / 2f, H * 0.55f);
        c.scale(push, push * 0.9f);
        for (int q = 0; q < 3; q++) {
            float x = -1.5f * colW - gap + q * (colW + gap), dir = q % 2 == 1 ? -1 : 1, speed = q == 1 ? 90 : 60;
            float offset = ((s * speed * dir) % (cardH + gap) + (cardH + gap)) % (cardH + gap);
            for (int rr = -4; rr < 4; rr++) {
                float y = rr * (cardH + gap) + offset - cardH / 2;
                Item it = items.get(Math.floorMod(q * 3 + rr + 12, items.size()));
                roundFill(c, x, y, colW, cardH, 18, (q + rr) % 2 != 0 ? panelFill() : mix(panelFill(), accent, 0.12f));
                icon(c, iconOf(it), x + 20, y + 20, 40, accent);
                p.setColor(withAlpha(ink, 0.1f));
                for (int b = 0; b < 4; b++) c.drawRect(x + 20, y + 90 + b * 28, x + colW - 20 - b * 20, y + 102 + b * 28, p);
                text(c, plainOf(it.label), x + 20, y + cardH - 26, 24, bold, ink, 1, Paint.Align.LEFT, colW - 40);
            }
        }
        c.restoreToCount(sv);
        p.setShader(new LinearGradient(0, 0, 0, H, new int[]{bg, withAlpha(bg, 0.97f), withAlpha(bg, 0), withAlpha(bg, 0), withAlpha(bg, 0.95f)}, new float[]{0, 0.17f, 0.32f, 0.75f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 76, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.93f, 36, medium, soft, rise(s, 0.3f), Paint.Align.CENTER, W - 2 * M);
    }

    /** list-reveal: menu items slide to find their places while the whole list drifts slowly on its own */
    private void listDrift(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        float driftX = (float) Math.sin(s * 0.6f) * 18, driftY = -s * 14;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 140, ts, ink, rise(s, 0), -1);
        float top = 180 + rowsOf(ws) * ts * 1.05f + 50;
        int sv = c.save();
        c.translate(driftX, driftY);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float k = easeOut3(clamp((s - 0.25f - i * 0.1f) / 0.5f));
            if (k <= 0) continue;
            float from = (i % 2 == 1 ? 1 : -1) * 260, x = M + from * (1 - k), y = top + i * 112, a = clamp(k * 1.5f);
            if (i == 0) roundFill(c, x - 14, y - 10, W - 2 * M + 28, 92, 20, withAlpha(accent, 0.18f * a));
            icon(c, iconOf(it), x, y + 16, 44, i == 0 ? accent : soft);
            text(c, plainOf(it.label), x + 70, y + 54, 40, bold, ink, a, Paint.Align.LEFT, W - 2 * M - 200);
            if (!subOf(it).isEmpty()) text(c, subOf(it), W - M + (1 - k) * from * -0.3f, y + 54, 26, mono, soft, a, Paint.Align.RIGHT, 200);
            p.setColor(withAlpha(ink, 0.08f * k));
            c.drawRect(x, y + 90, x + W - 2 * M, y + 91.5f, p);
        }
        c.restoreToCount(sv);
    }

    /* ---------- video-shotcraft ports, batches 10-11: camera dives, live data, impacts, hidden cuts ---------- */

    /** overhead-tabletop-drop: cards lie on a table seen from above; the camera glides past, pauses, then drops into one */
    private void tabletopDrop(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        if (n == 0) return;
        int target = Math.min(n - 1, 1);
        float cw = 420, ch = 560, gap = 60;
        float glide = ease(clamp((s - 0.2f) / (1.0f * sTempo))), drop = ease(clamp((s - 0.2f - 1.0f * sTempo - 0.25f) / 0.6f));
        float camX = (target - 1 + glide) * (cw + gap), flat = 0.45f + 0.55f * drop, z = 0.7f + 0.75f * drop;
        c.drawColor(mix(bg, 0xFF000000, 0.25f));
        int sv = c.save();
        c.translate(W / 2f, H * 0.55f);
        c.scale(z, z * flat);
        c.translate(-camX, -ch / 2);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float x = i * (cw + gap) - cw / 2;
            shadowFill(c, x, 0, cw, ch, 26, i == target ? mix(panelFill(), accent, 0.1f) : panelFill(), 40, 30);
            tile(c, x + 30, 30, 90, iconOf(it), 1);
            List<KWord> ws = new ArrayList<>();
            float ts = layWords(plainOf(it.label), 54, 3, cw - 60, ws);
            boolean hasSub = it.sub != null && !it.sub.isEmpty();
            drawWords(c, ws, x + 30, ch - 60 - rowsOf(ws) * ts * 1.05f - (hasSub ? 40 : 0), ts, ink, 1, -1);
            if (hasSub) text(c, plainOf(it.sub), x + 30, ch - 50, 28, medium, soft, 1, Paint.Align.LEFT, cw - 60);
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0) * (1 - drop), -1);
    }

    /** drone-dive-landing: the dashboard lies flat far below; the camera dives, levels out and lands on it */
    private void droneDive(Canvas c, Line l, float s) {
        float k = clamp((s - 0.2f) / (1.4f * sTempo));
        float e = k < 0.6f ? (k / 0.6f) * (k / 0.6f) * 0.8f : 0.8f + 0.2f * (1 - (float) Math.pow(1 - (k - 0.6f) / 0.4f, 4));
        float flat = 0.25f + 0.75f * e, z = 0.35f + 0.7f * e;
        int sv = c.save();
        c.translate(W / 2f, H * 0.5f);
        c.scale(z, z * flat);
        c.rotate((float) Math.toDegrees((1 - e) * 0.35f));
        c.translate(-W / 2f, -H / 2f);
        mockPage(c, 40, 150, W - 80, H - 300, l, 1, e > 0.85f ? 0 : -1);
        c.restoreToCount(sv);
        if (e > 0.9f && !l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.92f, 36, medium, soft, clamp((e - 0.9f) / 0.1f), Paint.Align.CENTER, W - 2 * M);
    }

    /** bullet-time-freeze-orbit: bars growing on a panel freeze mid-burst while the camera swings around them */
    private void bulletTime(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 7);
        int n = items.size();
        if (n == 0) return;
        float[] vals = new float[n];
        float max = 1;
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float v = (float) numberOf(it.number == null ? "" : it.number);
            vals[i] = v > 0 ? v : 3 + i * 1.5f;
            max = Math.max(max, vals[i]);
        }
        float freeze = 0.9f * sTempo, t = Math.min(s, freeze) + Math.max(0, s - freeze - 1.4f);
        float orbit = s > freeze ? (float) Math.sin(clamp((s - freeze) / 1.4f) * Math.PI) * 0.5f : 0;
        float pw = W - 2 * M, ph = 560;
        int sv = c.save();
        c.translate(W / 2f, H * 0.52f);
        android.graphics.Matrix mx = new android.graphics.Matrix();
        mx.setValues(new float[]{(float) Math.cos(orbit) * (1 - 0.08f * Math.abs(orbit)), -(float) Math.sin(orbit) * 0.3f, 0, (float) Math.sin(orbit) * 0.15f, 1, 0, 0, 0, 1});
        c.concat(mx);
        roundFill(c, -pw / 2, -ph / 2, pw, ph, 26, dark ? 0x0FFFFFFF : 0x0D000000);
        float bw = (pw - 80) / n;
        for (int i = 0; i < n; i++) {
            float g = ease(clamp((t - 0.1f - i * 0.07f) / 0.6f)), h = vals[i] / max * (ph - 160) * g, x = -pw / 2 + 40 + i * bw, y = ph / 2 - 60;
            p.setColor(i == n - 1 ? accent : mix(accent, bg, 0.4f));
            c.drawRect(x + 6, y - h, x + bw - 6, y, p);
            for (int q = 0; q < 6; q++) {
                float pt = clamp((t - 0.2f - i * 0.07f - q * 0.05f) / 0.8f);
                if (pt <= 0) continue;
                p.setColor(withAlpha(accent, 0.8f * (1 - pt)));
                c.drawCircle(x + bw / 2 + (rnd(i * 9 + q, 181) - 0.5f) * 50, y - h - pt * 140, 4, p);
            }
            text(c, plainOf(items.get(i).label), x + bw / 2, y + 36, 20, mono, soft, 1, Paint.Align.CENTER, bw);
        }
        c.restoreToCount(sv);
        if (s > freeze && s < freeze + 1.4f) text(c, "❚❚ frozen", W - M, 150, 24, mono, accentInk(), 1, Paint.Align.RIGHT, 300);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
    }

    private float oscSig(float t, float spike) {
        return (float) (Math.sin(t * 7) * 0.5 + Math.sin(t * 13.3) * 0.25 + (Math.abs(t - spike) < 0.15f ? 2.2 * Math.sin((t - spike + 0.15) / 0.3 * Math.PI) : 0));
    }

    /** oscilloscope-stream: a live trace scrolls left from a fixed write head, spikes once, then brakes to a stop */
    private void oscilloscope(Canvas c, Line l, float s) {
        float stopAt = 2.0f * sTempo, tt = s < stopAt ? s : stopAt + (1 - (float) Math.exp(-(s - stopAt) * 4)) / 4, spike = 1.1f * sTempo;
        float x0 = M, x1 = W - M, cy = H * 0.52f, amp = 110;
        stroke.setColor(withAlpha(accent, 0.12f));
        stroke.setStrokeWidth(1);
        for (float gx = x0; gx <= x1; gx += 40) c.drawLine(gx, cy - 260, gx, cy + 260, stroke);
        for (int gy = -6; gy <= 6; gy++) c.drawLine(x0, cy + gy * 40, x1, cy + gy * 40, stroke);
        Path tr = new Path();
        boolean started = false;
        for (float x = x0; x <= x1; x += 3) {
            float t = tt - (x1 - x) / 260;
            if (t < 0) continue;
            float y = cy - oscSig(t, spike) * amp;
            if (!started) {
                tr.moveTo(x, y);
                started = true;
            } else tr.lineTo(x, y);
        }
        Paint tp2 = new Paint(Paint.ANTI_ALIAS_FLAG);
        tp2.setStyle(Paint.Style.STROKE);
        tp2.setStrokeWidth(3);
        tp2.setColor(accent);
        tp2.setShadowLayer(12, 0, 0, accent);
        c.drawPath(tr, tp2);
        p.setColor(0xFFFFFFFF);
        c.drawCircle(x1, cy - oscSig(tt, spike) * amp, 7, p);
        boolean hot = Math.abs(tt - spike) < 0.3f;
        String reading = plainOf(l.number);
        if (!reading.isEmpty()) {
            String shown = reading;
            if (!hot) {
                Matcher m = Pattern.compile("[\\d.,]+").matcher(reading);
                if (m.find()) shown = reading.substring(0, m.start()) + Math.round(numberOf(reading) * (0.4 + 0.1 * Math.sin(tt * 5))) + reading.substring(m.end());
            }
            text(c, shown, W - M, cy - 300, hot ? 80 : 56, black, hot ? accentInk() : soft, 1, Paint.Align.RIGHT, W);
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        if (!l.label.isEmpty()) text(c, plainOf(l.label), M, cy + 330, 32, medium, soft, rise(s, 0.2f), Paint.Align.LEFT, W - 2 * M);
    }

    private android.graphics.Bitmap swarmMask;
    private String swarmKey = "";
    private final List<float[]> swarmSpots = new ArrayList<>();

    /** unit-dot-swarm-regroup: dots scatter, cluster into groups, line up as bars, then form the number */
    private void dotSwarm(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        String big = plainOf(l.number.isEmpty() ? "100" : l.number);
        float size = Math.min(220, fit(big, black, 220, W - 2 * M));
        if (!big.equals(swarmKey)) {
            swarmKey = big;
            swarmSpots.clear();
            if (swarmMask == null) swarmMask = android.graphics.Bitmap.createBitmap(360, 640, android.graphics.Bitmap.Config.ALPHA_8);
            swarmMask.eraseColor(0);
            Canvas mc = new Canvas(swarmMask);
            TextPaint mp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            mp.setTypeface(black);
            mp.setTextSize(size / 2);
            mp.setTextAlign(Paint.Align.CENTER);
            mc.drawText(big, 180, 320 + size * 0.18f, mp);
            for (int y = 0; y < 640; y += 5) for (int x = 0; x < 360; x += 5) if (((swarmMask.getPixel(x, y) >>> 24) & 0xFF) > 128) swarmSpots.add(new float[]{x * 2, y * 2});
        }
        float p1 = ease(clamp((s - 0.4f) / 0.5f)), p2 = ease(clamp((s - 1.1f) / 0.5f)), p3 = ease(clamp((s - 1.8f) / 0.6f));
        int groups = Math.max(1, items.size()), N = 180;
        for (int i = 0; i < N; i++) {
            int g = i % groups;
            float sx = rnd(i, 191) * W, sy = 200 + rnd(i, 192) * (H - 400);
            float cx = W * ((g + 0.5f) / groups), cyc = H * 0.5f;
            double ang = rnd(i, 193) * Math.PI * 2;
            float rr = (float) Math.sqrt(rnd(i, 194)) * 90, kx = cx + (float) Math.cos(ang) * rr, ky = cyc + (float) Math.sin(ang) * rr;
            int per = i / groups;
            float colW = (W - 2 * M) / groups, bx = M + g * colW + 30 + (per % 8) * 14, by = H * 0.72f - (per / 8) * 14;
            float[] sp = swarmSpots.isEmpty() ? new float[]{W / 2f, H / 2f} : swarmSpots.get((i * 7) % swarmSpots.size());
            float x = sx + (kx - sx) * p1, y = sy + (ky - sy) * p1;
            x += (bx - x) * p2;
            y += (by - y) * p2;
            x += (sp[0] - x) * p3;
            y += (sp[1] - y) * p3;
            p.setColor(g == groups - 1 ? accent : mix(accent, ink, 0.4f + 0.2f * g));
            c.drawCircle(x, y, 5, p);
        }
        if (p2 > 0.5f && p3 < 0.5f) for (int g = 0; g < items.size(); g++) text(c, plainOf(items.get(g).label), M + g * ((W - 2 * M) / groups) + 80, H * 0.72f + 50, 24, bold, soft, 1 - p3 * 2, Paint.Align.CENTER, 200);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        if (p3 > 0.8f && !l.label.isEmpty()) text(c, plainOf(l.label), W / 2f, H * 0.86f, 34, medium, soft, clamp((p3 - 0.8f) / 0.2f), Paint.Align.CENTER, W - 2 * M);
    }

    /** tape-scroll-fixed-pointer: a long scale slides past a pointer that never moves; the distance is the value */
    private void tapePointer(Canvas c, Line l, float s) {
        float target = (float) numberOf(l.number.isEmpty() ? "50" : l.number);
        float k = clamp((s - 0.3f) / (1.5f * sTempo)), e = k < 0.8f ? k / 0.8f * 1.04f : 1.04f - 0.04f * ease((k - 0.8f) / 0.2f), v = target * e;
        float cy = H * 0.5f, px = W * 0.4f, unit = 14;
        int lo = (int) Math.floor(v - cy / unit) - 1, hi = (int) Math.ceil(v + (H - cy) / unit) + 1;
        for (int iv = Math.max(0, lo); iv <= hi; iv++) {
            float y = cy - (iv - v) * unit, fade = 1 - Math.min(1, Math.abs(y - cy) / (H * 0.5f));
            boolean major = iv % 10 == 0;
            p.setColor(withAlpha(ink, (major ? 0.7f : 0.3f) * fade));
            c.drawRect(px - (major ? 60 : 30), y, px, y + (major ? 3 : 1.5f), p);
            if (major) text(c, String.valueOf(iv), px - 80, y + 10, 26, mono, withAlpha(ink, 0.7f * fade), 1, Paint.Align.RIGHT, 160);
        }
        Path ptr = new Path();
        ptr.moveTo(px + 10, cy);
        ptr.lineTo(px + 50, cy - 22);
        ptr.lineTo(px + 50, cy + 22);
        ptr.close();
        p.setColor(accent);
        c.drawPath(ptr, p);
        String shown = plainOf(l.number).replaceFirst("[\\d.,]+", String.valueOf(Math.round(v)));
        if (shown.isEmpty()) shown = String.valueOf(Math.round(v));
        text(c, shown, px + 70, cy + 24, Math.min(72, fit(shown, black, 72, W - px - 90)), black, accentInk(), 1, Paint.Align.LEFT, W - px - 80);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        p.setColor(withAlpha(bg, 0.85f));
        c.drawRect(0, 80, W, 160 + rowsOf(ws) * ts * 1.05f, p);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        if (!l.label.isEmpty()) text(c, plainOf(l.label), px + 70, cy + 70, 28, medium, soft, rise(s, 0.2f), Paint.Align.LEFT, W - px - 80);
    }

    /** anime-impact: the camera slams onto a card and for a few frames the picture inverts with speed lines */
    private void animeImpact(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        if (items.isEmpty()) return;
        int target = Math.min(items.size() - 1, 1);
        float hit = 0.9f * sTempo, k = ease(clamp((s - 0.4f) / (hit - 0.4f)));
        float cw = (W - 2 * M - 24) / 2, ch = 260, top = 360;
        float tx = M + (target % 2) * (cw + 24) + cw / 2, ty = top + (target / 2) * (ch + 24) + ch / 2;
        float after = s - hit, shake = after > 0 ? 6 * (float) Math.exp(-after / 0.06f) * (float) Math.sin(after * 120) : 0, z = 1 + 0.9f * k;
        int sv = c.save();
        c.translate(W / 2f + shake, H / 2f);
        c.scale(z, z);
        c.translate(-(W / 2f + (tx - W / 2f) * k), -(H / 2f + (ty - H / 2f) * k));
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 150, ts, ink, 1, -1);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float x = M + (i % 2) * (cw + 24), y = top + (i / 2) * (ch + 24);
            cardBox(c, x, y, cw, ch, 22, 1);
            if (i == target) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(3);
                r.set(x, y, x + cw, y + ch);
                c.drawRoundRect(r, 22, 22, stroke);
            }
            tile(c, x + 20, y + 20, 60, iconOf(it), 1);
            text(c, plainOf(it.number == null ? "" : it.number), x + cw - 20, y + 66, 44, black, i == target ? accentInk() : soft, 1, Paint.Align.RIGHT, cw - 100);
            text(c, plainOf(it.label), x + 20, y + ch - 30, 32, black, ink, 1, Paint.Align.LEFT, cw - 40);
        }
        c.restoreToCount(sv);
        if (after > 0 && after < 0.1f) {
            Paint inv = new Paint();
            inv.setColor(0xFFFFFFFF);
            // a negative of the frame where the system can blend that way; a white flash otherwise
            if (Build.VERSION.SDK_INT >= 29) inv.setBlendMode(android.graphics.BlendMode.DIFFERENCE);
            else inv.setColor(0x99FFFFFF);
            c.drawRect(0, 0, W, H, inv);
            stroke.setColor(0xD9000000);
            for (int i = 0; i < 60; i++) {
                double a = rnd(i, 201) * Math.PI * 2;
                float r0 = 160 + rnd(i, 202) * 120;
                stroke.setStrokeWidth(1 + rnd(i, 203) * 4);
                c.drawLine(W / 2f + (float) Math.cos(a) * r0, H / 2f + (float) Math.sin(a) * r0, W / 2f + (float) Math.cos(a) * 1200, H / 2f + (float) Math.sin(a) * 1200, stroke);
            }
            p.setColor(0x2EFF0050);
            c.drawRect(-8, 0, W - 8, H, p);
            p.setColor(0x2E00DCFF);
            c.drawRect(8, 0, W + 8, H, p);
        }
    }

    /** impact-burst-kit: a card slams into an empty slot; the shockwave visibly shoves the neighbours aside */
    private void impactBurst(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        if (n == 0) return;
        int hero = n / 2;
        float hit = 0.7f, cw = 200, ch = 280, gap = 24, total = n * cw + (n - 1) * gap, x0 = (W - total) / 2, y = H * 0.48f, after = s - hit;
        float shake = after > 0 ? 10 * (float) Math.exp(-after / 0.07f) * (float) Math.sin(after * 90) : 0;
        int sv = c.save();
        c.translate(shake * 0.3f, shake);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float x = x0 + i * (cw + gap);
            if (i == hero) {
                Paint dash = new Paint(Paint.ANTI_ALIAS_FLAG);
                dash.setStyle(Paint.Style.STROKE);
                dash.setStrokeWidth(2);
                dash.setColor(withAlpha(ink, 0.3f));
                dash.setPathEffect(new android.graphics.DashPathEffect(new float[]{8, 8}, 0));
                r.set(x, y, x + cw, y + ch);
                c.drawRoundRect(r, 20, 20, dash);
                float k = clamp((s - 0.25f) / (hit - 0.25f));
                float sc = after > 0 ? 1 + 0.06f * (float) Math.exp(-after / 0.1f) * (float) Math.cos(after * 30) : 2.4f - 1.4f * k * k;
                int s2 = c.save();
                c.scale(sc, sc, x + cw / 2, y + ch / 2);
                shadowFill(c, x, y, cw, ch, 20, withAlpha(accent, clamp(k * 3)), 30, 0);
                c.restoreToCount(s2);
                if (after > 0) {
                    icon(c, iconOf(it), x + cw / 2 - 40, y + 50, 80, onAccent());
                    text(c, plainOf(it.label), x + cw / 2, y + ch - 40, 30, black, onAccent(), 1, Paint.Align.CENTER, cw - 20);
                }
                continue;
            }
            float dir = i < hero ? -1 : 1, push = after > 0.05f ? 40 * (float) Math.exp(-(after - 0.05f) / 0.15f) * (float) Math.cos((after - 0.05f) * 20) : 0, a = rise(s, 0.05f * i);
            cardBox(c, x + dir * push, y, cw, ch, 20, a);
            icon(c, iconOf(it), x + dir * push + cw / 2 - 30, y + 50, 60, accent);
            text(c, plainOf(it.label), x + dir * push + cw / 2, y + ch - 40, 26, bold, ink, a, Paint.Align.CENTER, cw - 20);
        }
        if (after > 0 && after < 0.6f) {
            stroke.setColor(withAlpha(accent, 1 - clamp(after / 0.6f)));
            stroke.setStrokeWidth(6);
            c.drawCircle(W / 2f, y + ch / 2, easeOut3(clamp(after / 0.45f)) * 420, stroke);
            for (int i = 0; i < 14; i++) {
                double a = rnd(i, 211) * Math.PI * 2;
                float d = easeOut3(clamp(after / 0.5f)) * (200 + rnd(i, 212) * 200), px = W / 2f + (float) Math.cos(a) * d, py = y + ch / 2 + (float) Math.sin(a) * d;
                p.setColor(withAlpha(i % 2 == 1 ? accent : ink, 1 - clamp(after / 0.5f)));
                c.drawRect(px, py, px + 8, py + 8, p);
            }
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 140, ts, ink, rise(s, 0), -1);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.85f, 36, medium, soft, rise(s - 1.1f, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** kanada-perspective-snap: a card whips in from the side in wild perspective and snaps flat in the centre */
    private void kanadaSnap(Canvas c, Line l, float s) {
        float k = clamp((s - 0.15f) / 0.55f), e = 1 - (float) Math.pow(1 - k, 4);
        float snap = k >= 1 ? (float) Math.exp(-(s - 0.7f) / 0.08f) * (float) Math.cos((s - 0.7f) * 40) : 0, persp = (1 - e) * 0.9f + snap * 0.12f;
        float cw = W - 2 * M - 20, ch = 640, cx = W / 2f - (1 - e) * 600, cy = H * 0.5f;
        int sv = c.save();
        c.translate(cx, cy);
        c.rotate((float) Math.toDegrees((1 - e) * -0.5f));
        android.graphics.Matrix mx = new android.graphics.Matrix();
        mx.setValues(new float[]{1 - persp * 0.5f, 0, 0, persp * 0.35f, 1 + persp * 0.3f, 0, 0, 0, 1});
        c.concat(mx);
        shadowFill(c, -cw / 2, -ch / 2, cw, ch, 30, panelFill(), 60, 0);
        p.setShader(new LinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2, withAlpha(accent, 0.35f), withAlpha(accent2, 0.15f), Shader.TileMode.CLAMP));
        r.set(-cw / 2 + 24, -ch / 2 + 24, cw / 2 - 24, -ch / 2 + 284);
        c.drawRoundRect(r, 20, 20, p);
        p.setShader(null);
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker).toUpperCase(Locale.US), -cw / 2 + 48, -ch / 2 + 80, 24, mono, accentInk(), 1, Paint.Align.LEFT, cw - 96);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 3, cw - 80, ws);
        drawWords(c, ws, -cw / 2 + 40, -ch / 2 + 320, ts, ink, 1, -1);
        if (!l.sub.isEmpty()) text(c, l.sub, -cw / 2 + 40, ch / 2 - 50, 32, medium, soft, 1, Paint.Align.LEFT, cw - 80);
        c.restoreToCount(sv);
        if (k < 1) {
            stroke.setColor(withAlpha(ink, 0.15f * (1 - e)));
            stroke.setStrokeWidth(2);
            for (int i = 0; i < 12; i++) {
                float yy = 200 + rnd(i, 221) * (H - 400);
                c.drawLine(cx - 400, yy, cx - 900, yy, stroke);
            }
        }
    }

    /** glow-wake-sleep-panel: a light sweeps over a tilted panel, waking each part as it passes */
    private void glowWake(Canvas c, Line l, float s) {
        float lx = -100 + clamp((s - 0.2f) / (1.8f * sTempo)) * (W + 300);
        int sv = c.save();
        android.graphics.Matrix mx = new android.graphics.Matrix();
        mx.setValues(new float[]{1, 0.18f, -0.18f * H * 0.52f, -0.12f, 1, 0.12f * W / 2f, 0, 0, 1});
        c.concat(mx);
        float pw = W - 100, ph = H * 0.6f, px = 50, py = H * 0.22f;
        roundFill(c, px, py, pw, ph, 24, mix(bg, 0xFF000000, 0.3f));
        List<Item> items = itemsOf(l, 5);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 56, 2, pw - 60, ws);
        float th = rowsOf(ws) * ts * 1.05f;
        drawWords(c, ws, px + 30, py + 40, ts, withAlpha(ink, 0.2f + 0.8f * wakeLit(px + pw / 3, lx)), 1, -1);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float y = py + 80 + th + i * 90, x = px + 30, a = wakeLit(x + 200, lx);
            roundFill(c, x, y, pw - 60, 72, 14, withAlpha(ink, 0.05f + 0.08f * a));
            icon(c, iconOf(it), x + 18, y + 18, 36, withAlpha(accent, 0.2f + 0.8f * a));
            text(c, plainOf(it.label), x + 70, y + 46, 28, bold, withAlpha(ink, 0.2f + 0.8f * a), 1, Paint.Align.LEFT, pw - 160);
        }
        Paint edge = new Paint(Paint.ANTI_ALIAS_FLAG);
        edge.setStyle(Paint.Style.STROKE);
        edge.setStrokeWidth(4);
        edge.setShader(new LinearGradient(lx - 220, 0, lx + 220, 0, new int[]{withAlpha(accent, 0), mix(accent, 0xFFB28DFF, 0.5f), withAlpha(accent, 0)}, null, Shader.TileMode.CLAMP));
        r.set(px, py, px + pw, py + ph);
        c.drawRoundRect(r, 24, 24, edge);
        c.restoreToCount(sv);
        p.setShader(new RadialGradient(lx, H * 0.45f, 380, 0x1AFFFFFF, 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
    }

    private static float wakeLit(float x, float lx) {
        return clamp(1 - Math.abs(x - lx) / 260) + (x < lx ? 0.18f : 0);
    }

    /** slide-spotlight-pan: a page slides steadily left while a spotlight moves right across it */
    private void slideSpotlight(Canvas c, Line l, float s) {
        float lx = 80 + clamp(s / (2.4f * sTempo)) * (W - 160);
        int sv = c.save();
        c.translate(-s * 60 + 60, 0);
        mockPage(c, 20, 160, W + 120, H - 320, l, 1, -1);
        c.restoreToCount(sv);
        p.setShader(new RadialGradient(lx, H * 0.42f, 420, new int[]{0x00000000, 0x00000000, 0xD1000000}, new float[]{0, 0.15f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setShader(new LinearGradient(lx - 200, 0, lx + 200, 0, new int[]{0x00B28DFF, 0xE6B28DFF, 0x00B28DFF}, null, Shader.TileMode.CLAMP));
        line.setShadowLayer(18, 0, 0, 0xFFB28DFF);
        c.drawRect(0, 158, W, 162, line);
        p.setShader(null);
    }

    /** palette-theme-ripple: a command is typed in a palette, and the gallery behind turns dark in a ripple */
    private void paletteRipple(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        String cmd = plainOf(l.label.isEmpty() ? "Switch to dark" : l.label);
        float per = 0.05f * sTempo;
        int typed = Math.max(0, Math.min(cmd.length(), (int) Math.floor((s - 0.4f) / per)));
        float go = 0.4f + cmd.length() * per + 0.3f, rip = clamp((s - go) / 0.7f), cx = W / 2f, cy = H * 0.55f;
        paletteGrid(c, l, items, false);
        if (rip > 0) {
            int sv = c.save();
            Path clip = new Path();
            clip.addCircle(cx, cy, ease(rip) * (float) Math.hypot(W, H), Path.Direction.CW);
            c.clipPath(clip);
            paletteGrid(c, l, items, true);
            c.restoreToCount(sv);
        }
        if (s < go + 0.2f) {
            float pa = rise(s - 0.2f, 0) * (1 - clamp((s - go) / 0.2f));
            shadowFill(c, M - 10, cy - 60, W - 2 * M + 20, 120, 24, withAlpha(0xFFFFFFFF, pa), 50, 0);
            icon(c, "search", M + 20, cy - 18, 36, withAlpha(0xFF666666, pa));
            text(c, cmd.substring(0, typed), M + 70, cy + 12, 34, medium, 0xFF17181B, pa, Paint.Align.LEFT, W - 2 * M - 100);
        }
    }

    private void paletteGrid(Canvas c, Line l, List<Item> items, boolean night) {
        c.drawColor(night ? 0xFF111216 : 0xFFF4F2ED);
        float cw = (W - 2 * M - 20) / 2;
        for (int i = 0; i < items.size(); i++) {
            float x = M + (i % 2) * (cw + 20), y = 330 + (i / 2) * 250;
            roundFill(c, x, y, cw, 230, 20, night ? 0xFF1D1F25 : 0xFFFFFFFF);
            roundFill(c, x + 14, y + 14, cw - 28, 140, 14, withAlpha(i % 2 == 1 ? accent : accent2, night ? 0.5f : 0.35f));
            text(c, plainOf(items.get(i).label), x + 18, y + 196, 26, bold, night ? 0xFFEEEEF0 : 0xFF17181B, 1, Paint.Align.LEFT, cw - 36);
        }
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 120, ts, night ? 0xFFEEEEF0 : 0xFF17181B, 1, -1);
    }

    /** invisible-cut: something blurry sweeps right past the lens and, hidden behind it, the scene swaps */
    private void invisibleCut(Canvas c, Line l, float s) {
        float sw = clamp((s - 0.7f) / 0.45f), fx = W * 1.6f - sw * W * 2.2f;
        boolean swapped = fx < W * 0.5f;
        if (swapped) c.drawColor(mix(bg, accent, 0.15f));
        String str = swapped ? mainOrSay(l) : plainOf(!l.kicker.isEmpty() ? l.kicker : !l.label.isEmpty() ? l.label : "Before");
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(str, swapped ? 92 : 80, 4, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        float hh = rowsOf(ws) * ts * 1.05f;
        drawWords(c, ws, M, H * 0.45f - hh / 2, ts, swapped ? ink : withAlpha(ink, 0.75f), 1, -1);
        if (swapped && !l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.45f + hh / 2 + 60, 36, medium, soft, rise(s - 1.1f, 0), Paint.Align.CENTER, W - 2 * M);
        if (sw > 0 && sw < 1) {
            Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
            bp.setColor(mix(accent, 0xFF000000, 0.4f));
            bp.setMaskFilter(new android.graphics.BlurMaskFilter(30, android.graphics.BlurMaskFilter.Blur.NORMAL));
            int sv = c.save();
            c.rotate(11.5f, fx, H / 2f);
            r.set(fx - W * 0.75f, H / 2f - H * 0.9f, fx + W * 0.75f, H / 2f + H * 0.9f);
            c.drawOval(r, bp);
            c.restoreToCount(sv);
        }
    }

    /** wireframe-draw-on: the screen is drawn as blueprint lines, then a glowing line sweeps across and makes it real */
    private void wireframeDraw(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        float draw = clamp((s - 0.1f) / 0.9f), sweep = clamp((s - 1.1f) / (0.7f * sTempo)), sx = sweep * (W + 40) - 20;
        List<float[]> boxes = new ArrayList<>();
        boxes.add(new float[]{M, 150, W - 2 * M, 150});
        for (int i = 0; i < items.size(); i++) boxes.add(new float[]{M + (i % 2) * ((W - 2 * M) / 2 + 8), 330 + (i / 2) * 260, (W - 2 * M) / 2 - 8, 240});
        boxes.add(new float[]{M, 330 + ((items.size() + 1) / 2) * 260, W - 2 * M, 90});
        p.setColor(0x147AA2FF);
        for (float y = 20; y < H; y += 30) for (float x = 15; x < W; x += 30) c.drawRect(x, y, x + 2, y + 2, p);
        int sv = c.save();
        c.clipRect(0, 0, Math.max(0, sx), H);
        for (int i = 0; i < boxes.size(); i++) {
            float[] b = boxes.get(i);
            if (i == 0) {
                List<KWord> ws = new ArrayList<>();
                float ts = layWords(mainOrSay(l), 56, 2, b[2] - 20, ws);
                drawWords(c, ws, b[0] + 10, b[1] + 30, ts, ink, 1, -1);
            } else if (i == boxes.size() - 1) {
                roundFill(c, b[0], b[1], b[2], b[3], 20, accent);
                text(c, plainOf(l.sub.isEmpty() ? "Get started" : l.sub), b[0] + b[2] / 2, b[1] + b[3] / 2 + 12, 32, black, onAccent(), 1, Paint.Align.CENTER, b[2]);
            } else {
                Item it = items.get(i - 1);
                cardBox(c, b[0], b[1], b[2], b[3], 20, 1);
                tile(c, b[0] + 18, b[1] + 18, 56, iconOf(it), 1);
                text(c, plainOf(it.label), b[0] + 18, b[1] + b[3] - 50, 30, black, ink, 1, Paint.Align.LEFT, b[2] - 36);
                if (!subOf(it).isEmpty()) text(c, subOf(it), b[0] + 18, b[1] + b[3] - 18, 22, medium, soft, 1, Paint.Align.LEFT, b[2] - 36);
            }
        }
        c.restoreToCount(sv);
        sv = c.save();
        c.clipRect(Math.max(0, sx), 0, W, H);
        Paint bl = new Paint(Paint.ANTI_ALIAS_FLAG);
        bl.setStyle(Paint.Style.STROKE);
        bl.setStrokeWidth(1.5f);
        bl.setColor(0xBF7AA2FF);
        for (int i = 0; i < boxes.size(); i++) {
            float[] b = boxes.get(i);
            float k = clamp(draw * (boxes.size() + 1) - i);
            if (k <= 0) continue;
            Path o = new Path();
            o.addRoundRect(new RectF(b[0], b[1], b[0] + b[2], b[1] + b[3]), 20, 20, Path.Direction.CW);
            android.graphics.PathMeasure pm = new android.graphics.PathMeasure(o, false);
            Path seg = new Path();
            pm.getSegment(0, pm.getLength() * k, seg, true);
            c.drawPath(seg, bl);
            if (k > 0.6f && i > 0 && i < boxes.size() - 1) {
                c.drawRect(b[0] + 18, b[1] + 18, b[0] + 74, b[1] + 74, bl);
                c.drawLine(b[0] + 18, b[1] + b[3] - 60, b[0] + b[2] * 0.7f, b[1] + b[3] - 60, bl);
            }
        }
        c.restoreToCount(sv);
        if (sweep > 0 && sweep < 1) {
            p.setShader(new LinearGradient(sx - 120, 0, sx, 0, withAlpha(accent, 0), withAlpha(accent, 0.18f), Shader.TileMode.CLAMP));
            c.drawRect(sx - 120, 0, sx, H, p);
            p.setShader(null);
            Paint ln = new Paint(Paint.ANTI_ALIAS_FLAG);
            ln.setColor(0xFFFFFFFF);
            ln.setShadowLayer(24, 0, 0, accent);
            c.drawRect(sx - 1.5f, 0, sx + 1.5f, H, ln);
        }
    }

    /** graze-face-tour: the camera skims low across the page; words float above it and settle onto it as it passes */
    private void grazeTour(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 4);
        float pan = ease(clamp((s - 0.2f) / (1.8f * sTempo)));
        int sv = c.save();
        c.translate(W / 2f, H * 0.55f);
        android.graphics.Matrix mx = new android.graphics.Matrix();
        mx.setValues(new float[]{1, -0.55f, 0, 0, 0.55f, 0, 0, 0, 1});
        c.concat(mx);
        c.translate(-W / 2f - pan * 200, -H * 0.55f + 200 - pan * 600);
        roundFill(c, 20, 60, W + 300, H + 600, 26, panelFill());
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float y = 200 + i * 260, land = ease(clamp((s - 0.4f - i * 0.35f * sTempo) / 0.5f)), lift = (1 - land) * 80;
            Paint sh = new Paint(Paint.ANTI_ALIAS_FLAG);
            sh.setColor(withAlpha(0xFF000000, 0.25f * (1 - land) + 0.05f));
            sh.setMaskFilter(new android.graphics.BlurMaskFilter(2 + 10 * (1 - land), android.graphics.BlurMaskFilter.Blur.NORMAL));
            c.drawRect(70, y - 30, 490, y + 30, sh);
            icon(c, iconOf(it), 70, y - 36 - lift, 56, accent);
            text(c, plainOf(it.label), 150, y + 12 - lift, 52, black, ink, 0.4f + 0.6f * land, Paint.Align.LEFT, 600);
            p.setColor(withAlpha(ink, 0.08f));
            c.drawRect(70, y + 70, 670, y + 72, p);
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        p.setColor(withAlpha(bg, 0.85f));
        c.drawRect(0, 70, W, 160 + rowsOf(ws) * ts * 1.05f, p);
        drawWords(c, ws, M, 100, ts, ink, rise(s, 0), -1);
    }

    /** steep-tilt-glide: a page held at a steep angle slides sideways through 3D while the camera stays put */
    private void steepGlide(Canvas c, Line l, float s) {
        float slide = s * 90 - 120;
        int sv = c.save();
        c.translate(W / 2f, H * 0.55f);
        android.graphics.Matrix mx = new android.graphics.Matrix();
        mx.setValues(new float[]{0.62f, 0, 0, -0.32f, 1, 0, 0, 0, 1});
        c.concat(mx);
        c.translate(-W / 2f - slide, -H * 0.55f);
        mockPage(c, -200, 220, W + 500, H - 380, l, 1, -1);
        c.restoreToCount(sv);
        p.setShader(new LinearGradient(0, 0, W, 0, new int[]{withAlpha(bg, 0.9f), withAlpha(bg, 0), withAlpha(bg, 0), withAlpha(bg, 0.9f)}, new float[]{0, 0.25f, 0.8f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.92f, 36, medium, soft, rise(s, 0.3f), Paint.Align.CENTER, W - 2 * M);
    }

    /** sakuga-timing-shift: on an animator's sheet, the motion steps on threes, then snaps to smooth ones */
    private void sakugaCut(Canvas c, Line l, float s) {
        c.drawColor(dark ? 0xFFF2EEE4 : 0xFFFBF8F0);
        int pen = 0xFF1C1A17;
        p.setColor(0x261C1A17);
        for (float x : new float[]{W * 0.3f, W / 2f, W * 0.7f}) c.drawCircle(x, 60, 14, p);
        stroke.setColor(0x405A8CDC);
        stroke.setStrokeWidth(1);
        for (float y = 120; y < H; y += 40) c.drawLine(40, y, W - 40, y, stroke);
        float smoothAt = 1.3f * sTempo, step = s < smoothAt ? (float) Math.floor(s * 8) / 8 : s, ang = step * 2.4f;
        float cx = W / 2f, cy = H * 0.5f;
        int ghosts = s < smoothAt ? 3 : 1;
        for (int g = ghosts - 1; g >= 0; g--) {
            float ga = ang - g * 0.3f, a = g == 0 ? 1 : 0.18f, bx = cx + (float) Math.cos(ga) * 160, by = cy + (float) Math.sin(ga) * 220;
            if (g == 0) {
                p.setColor(accent2);
                c.drawCircle(bx, by, 60, p);
            }
            stroke.setColor(withAlpha(pen, a));
            stroke.setStrokeWidth(5);
            c.drawCircle(bx, by, 60, stroke);
        }
        text(c, s < smoothAt ? "ON 3s" : "ON 1s", W - 60, 140, 28, mono, accent2, 1, Paint.Align.RIGHT, 200);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 72, 3, W - 2 * M, ws);
        drawWords(c, ws, M, H * 0.76f, ts, pen, rise(s, 0), -1);
    }

    /** contact-shadow-lift: cards lying flat lift off the table one at a time as their name is called */
    private void shadowLift(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 3);
        int n = items.size();
        if (n == 0) return;
        float per = 0.6f * sTempo, cw = (W - 2 * M - (n - 1) * 20) / n, ch = 360, y = H * 0.48f;
        int sv = c.save();
        c.scale(1, 0.82f, W / 2f, y + ch / 2);
        for (int i = 0; i < n; i++) {
            Item it = items.get(i);
            float x = M + i * (cw + 20), t = s - 0.3f - i * per;
            float up = t > 0 ? ease(clamp(t / 0.3f)) * (1 - ease(clamp((t - per + 0.1f) / 0.3f))) : 0, lift = up * 46;
            Paint sh = new Paint(Paint.ANTI_ALIAS_FLAG);
            sh.setColor(withAlpha(0xFF000000, 0.35f - 0.15f * up));
            sh.setMaskFilter(new android.graphics.BlurMaskFilter(4 + up * 18, android.graphics.BlurMaskFilter.Blur.NORMAL));
            r.set(x + 6 + up * 10, y + 10 + up * 20, x + cw - 6 + up * 10, y + 10 + up * 20 + ch);
            c.drawRoundRect(r, 22, 22, sh);
            int s2 = c.save();
            float sc = 1 + 0.04f * up;
            c.scale(sc, sc, x + cw / 2, y + ch / 2 - lift);
            c.translate(0, -lift);
            roundFill(c, x, y, cw, ch, 22, up > 0.3f ? mix(panelFill(), accent, 0.12f) : panelFill());
            if (up > 0.3f) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(3);
                c.drawRoundRect(r, 22, 22, stroke);
            }
            icon(c, iconOf(it), x + cw / 2 - 40, y + 60, 80, up > 0.3f ? accent : soft);
            text(c, plainOf(it.label), x + cw / 2, y + ch - 50, 28, black, ink, 1, Paint.Align.CENTER, cw - 20);
            c.restoreToCount(s2);
        }
        c.restoreToCount(sv);
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 70, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 150, ts, ink, rise(s, 0), -1);
        int cur = Math.min(n - 1, Math.max(0, (int) Math.floor((s - 0.3f) / per)));
        Item ci = items.get(cur);
        if (ci.sub != null && !ci.sub.isEmpty() && s > 0.3f) text(c, plainOf(ci.sub), W / 2f, H * 0.88f, 34, medium, soft, 1, Paint.Align.CENTER, W - 2 * M);
    }

    /** glass-pill-dictation: a frosted pill settles, warm light waits inside, then the sentence types and the light fades */
    private void dictationPill(Canvas c, Line l, float s) {
        float inK = ease(clamp(s / 0.5f)), sc = 1.25f - 0.25f * inK;
        String msg = plainOf(l.say != null && l.say.length() > 3 ? l.say : mainOrSay(l));
        float per = Math.min(0.06f, 1.6f / Math.max(1, msg.length())) * sTempo;
        int typed = Math.max(0, Math.min(msg.length(), (int) Math.floor((s - 0.7f) / per)));
        float done = typed / (float) Math.max(1, msg.length()), pw = W - 2 * M + 20, cx = W / 2f, cy = H * 0.5f;
        tp.setTypeface(medium);
        tp.setTextSize(34);
        tp.setLetterSpacing(-0.02f);
        List<String> lines = new ArrayList<>();
        String cur = "";
        for (String w : msg.substring(0, typed).split(" ")) {
            String t = cur.isEmpty() ? w : cur + " " + w;
            if (tp.measureText(t) > pw - 80 && !cur.isEmpty()) {
                lines.add(cur);
                cur = w;
            } else cur = t;
        }
        lines.add(cur);
        float ph = Math.max(110, 60 + lines.size() * 46);
        int sv = c.save();
        c.scale(sc, sc, cx, cy);
        roundFill(c, cx - pw / 2, cy - ph / 2, pw, ph, Math.min(40, ph / 2), withAlpha(dark ? 0x17FFFFFF : 0xB3FFFFFF, inK));
        Paint warm = new Paint(Paint.ANTI_ALIAS_FLAG);
        warm.setShader(new LinearGradient(cx - pw / 2, 0, cx + pw / 2, 0, withAlpha(accent, 0), withAlpha(accent, 0.35f * (1 - done) * inK), Shader.TileMode.CLAMP));
        c.drawRoundRect(r, Math.min(40, ph / 2), Math.min(40, ph / 2), warm);
        stroke.setColor(withAlpha(0x40FFFFFF, inK));
        stroke.setStrokeWidth(1.5f);
        c.drawRoundRect(r, Math.min(40, ph / 2), Math.min(40, ph / 2), stroke);
        c.restoreToCount(sv);
        for (int i = 0; i < lines.size(); i++) text(c, lines.get(i), cx - pw / 2 + 40, cy - ph / 2 + 70 + i * 46, 34, medium, ink, inK, Paint.Align.LEFT, pw - 80);
        if (typed < msg.length() || ((int) Math.floor(s * 2.5f)) % 2 == 0) {
            tp.setTypeface(medium);
            tp.setTextSize(34);
            tp.setLetterSpacing(-0.02f);
            float lw = tp.measureText(lines.get(lines.size() - 1)), yy = cy - ph / 2 + 40 + (lines.size() - 1) * 46;
            p.setColor(accent);
            c.drawRect(cx - pw / 2 + 44 + lw, yy, cx - pw / 2 + 47 + lw, yy + 38, p);
        }
        if (!l.kicker.isEmpty()) text(c, plainOf(l.kicker), cx, cy - ph / 2 - 40, 26, mono, soft, inK, Paint.Align.CENTER, W);
    }

    /** chip-slot-handled: "Your [chip] handled": the chip rolls through words and the sentence makes room */
    private void chipHandled(Canvas c, Line l, float s) {
        List<Item> its = itemsOf(l, 5);
        int n = its.size();
        if (n == 0) return;
        Matcher m = Pattern.compile("^(.*?)\\*[^*]+\\*(.*)$").matcher(mainOrSay(l));
        boolean has = m.find();
        String lead = plainOf(has && !m.group(1).trim().isEmpty() ? m.group(1) : !l.kicker.isEmpty() ? l.kicker : "Your").trim();
        String tail = plainOf(has ? m.group(2) : "handled").replaceFirst("^[\\s,.:;-]+", "").trim();
        float per = 0.55f * sTempo, st = Math.max(0, Math.min(n - 1, (s - 0.3f) / per));
        int si = (int) st;
        float fr = st - si, mv = fr < 0.6f ? 0 : ease((fr - 0.6f) / 0.4f), size = 64;
        tp.setTypeface(black);
        tp.setTextSize(size);
        tp.setLetterSpacing(-0.045f);
        float[] ws = new float[n];
        for (int i = 0; i < n; i++) ws[i] = tp.measureText(plainOf(its.get(i).label)) + 60;
        float chipW = ws[si] + (ws[Math.min(n - 1, si + 1)] - ws[si]) * mv, lw = tp.measureText(lead), tw = tp.measureText(tail), gap = 20, cy = H * 0.46f;
        boolean multi = lw + chipW + tw + gap * 2 > W - 2 * M;
        if (!multi) {
            float x0 = (W - (lw + chipW + tw + gap * 2)) / 2;
            text(c, lead, x0, cy + size * 0.36f, size, black, ink, rise(s, 0), Paint.Align.LEFT, W);
            drawChip(c, x0 + lw + gap, cy, chipW, size, its, si, mv, true);
            text(c, tail, x0 + lw + gap + chipW + gap, cy + size * 0.36f, size, black, ink, rise(s, 0), Paint.Align.LEFT, W);
        } else {
            text(c, lead, W / 2f, cy - size * 1.2f, size, black, ink, rise(s, 0), Paint.Align.CENTER, W);
            drawChip(c, W / 2f - chipW / 2, cy, chipW, size, its, si, mv, false);
            text(c, tail, W / 2f, cy + size * 1.6f, size, black, ink, rise(s, 0), Paint.Align.CENTER, W);
        }
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, H * 0.72f, 36, medium, soft, rise(s, 0.3f), Paint.Align.CENTER, W - 2 * M);
    }

    private void drawChip(Canvas c, float x, float cy, float w, float size, List<Item> opts, int si, float mv, boolean ghosts) {
        float h = size * 1.4f;
        roundFill(c, x, cy - h / 2, w, h, h / 2, DARK_INK);
        int sv = c.save();
        if (ghosts) c.clipRect(x, cy - h * 1.3f, x + w, cy + h * 1.3f);
        else {
            Path clip = new Path();
            clip.addRoundRect(new RectF(x, cy - h / 2, x + w, cy + h / 2), h / 2, h / 2, Path.Direction.CW);
            c.clipPath(clip);
        }
        for (int d = -1; d <= 2; d++) {
            int i = si + d;
            if (i < 0 || i >= opts.size()) continue;
            float y = cy + (d - mv) * h * 0.9f;
            boolean on = Math.abs(d - mv) < 0.5f;
            text(c, plainOf(opts.get(i).label), x + w / 2, y + size * 0.36f, size, black, on ? 0xFFFFFFFF : 0x738C8C96, 1, Paint.Align.CENTER, w + 200);
        }
        c.restoreToCount(sv);
    }

    /** crash-impact: a hard push-in that stops dead on the key item with a short, heavy shake */
    private void crashStop(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 6);
        if (items.isEmpty()) return;
        int target = Math.min(items.size() - 1, 2);
        float hit = 0.85f * sTempo, k = clamp((s - 0.35f) / (hit - 0.35f)), e = k * k * k, after = s - hit;
        float shake = after > 0 && after < 0.2f ? 12 * (float) Math.exp(-after / 0.05f) * (float) Math.sin(after * 140) : 0;
        float cw = (W - 2 * M - 20) / 2, ch = 200, top = 330;
        float tx = M + (target % 2) * (cw + 20) + cw / 2, ty = top + (target / 2) * (ch + 20) + ch / 2, z = 1 + 1.6f * e;
        int sv = c.save();
        c.translate(W / 2f + shake, H / 2f + shake * 0.5f);
        c.scale(z, z);
        c.translate(-(W / 2f + (tx - W / 2f) * e), -(H / 2f + (ty - H / 2f) * e));
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 60, 2, W - 2 * M, ws);
        drawWords(c, ws, M, 140, ts, ink, 1, -1);
        for (int i = 0; i < items.size(); i++) {
            Item it = items.get(i);
            float x = M + (i % 2) * (cw + 20), y = top + (i / 2) * (ch + 20);
            cardBox(c, x, y, cw, ch, 20, i == target || after < 0 ? 1 : 0.5f);
            if (i == target && after > 0) {
                stroke.setColor(accent);
                stroke.setStrokeWidth(2);
                r.set(x, y, x + cw, y + ch);
                c.drawRoundRect(r, 20, 20, stroke);
            }
            tile(c, x + 18, y + 18, 52, iconOf(it), 1);
            text(c, plainOf(it.label), x + 18, y + ch - 50, 28, black, ink, 1, Paint.Align.LEFT, cw - 36);
            if (!subOf(it).isEmpty()) text(c, subOf(it), x + 18, y + ch - 18, 20, medium, soft, 1, Paint.Align.LEFT, cw - 36);
        }
        c.restoreToCount(sv);
    }

    /** vertical-ticker: columns of words roll past on a leaning drum, the centre row lit */
    private void wordTicker(Canvas c, Line l, float s) {
        List<Item> items = itemsOf(l, 8);
        int n = items.size();
        if (n == 0) return;
        float rowH = 110, cy = H * 0.55f;
        List<KWord> ws = new ArrayList<>();
        float ts = layWords(mainOrSay(l), 64, 2, W - 2 * M, ws);
        centreRows(ws, W - 2 * M);
        drawWords(c, ws, M, 110, ts, ink, rise(s, 0), -1);
        for (int col = 0; col < 2; col++) {
            float dir = col == 1 ? -1 : 1, off = (s * 70 * dir) % (n * rowH), cx = col == 1 ? W * 0.7f : W * 0.3f;
            for (int rr = -n; rr < n * 2; rr++) {
                float y = cy + rr * rowH - off, d = (y - cy) / (H * 0.42f);
                if (Math.abs(d) > 1) continue;
                Item it = items.get(Math.floorMod(rr + col * 3, n));
                float sc = (float) Math.cos(d * 1.2f), yy = cy + (float) Math.sin(d * 1.2f) * H * 0.36f;
                boolean on = Math.abs(y - cy) < rowH / 2;
                int sv = c.save();
                c.translate(cx, yy);
                c.scale(1, Math.max(0.1f, sc));
                text(c, plainOf(it.label), 0, 14, 44, black, on ? accentInk() : withAlpha(ink, 0.25f + 0.5f * sc), 1, Paint.Align.CENTER, W / 2f - 20);
                c.restoreToCount(sv);
            }
        }
        stroke.setColor(withAlpha(accent, 0.5f));
        stroke.setStrokeWidth(2);
        c.drawRect(M - 10, cy - rowH / 2, W - M + 10, cy + rowH / 2, stroke);
    }

    /* ---------- background ---------- */

    private void drawBackground(Canvas c, float t, int li) {
        c.drawColor(bg);
        if (dark) {
            // Two slow aurora glows that drift and swap sides between scenes
            float side = li % 2 == 0 ? 1 : -1;
            glow(c, W * (0.5f + 0.28f * side) + 60 * (float) Math.sin(t * 0.35), H * 0.3f + 50 * (float) Math.cos(t * 0.3), 560, glowA);
            glow(c, W * (0.5f - 0.3f * side) + 50 * (float) Math.cos(t * 0.28), H * 0.74f + 40 * (float) Math.sin(t * 0.4), 520, glowB);
            ornament(c, t);
            // Vignette
            p.setShader(new RadialGradient(W / 2f, H * 0.48f, H * 0.75f, 0x00000000, 0xCC000000, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, W, H, p);
            p.setShader(null);
        } else {
            glow(c, W * 0.8f + 40 * (float) Math.sin(t * 0.3), H * 0.2f, 520, glowA);
            glow(c, W * 0.15f, H * 0.82f + 40 * (float) Math.cos(t * 0.3), 480, glowB);
            ornament(c, t);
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
            StaticLayout lay = layout(rich(s, fitted), fitted, tf, W - 2 * M, align, maxLines, tf == black ? headSpacing : -0.015f, color);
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
                    if (highlightBox) {
                        sb.setSpan(new android.text.style.BackgroundColorSpan(GREEN), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                        sb.setSpan(new AccentSpan(serif, tileIcon, 1.0f), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    } else
                    sb.setSpan(new AccentSpan(serif, n % 2 == 0 ? accent : accent2, accentScale), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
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
        glow(c, cx, cy, 260, glowA);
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
            p.setColor(withAlpha(surface, k));
            c.drawCircle(x, y, 38, p);
            p.clearShadowLayer();
            icon(c, sats[i], x - 20, y - 20, 40, withAlpha(i == 1 ? accent2 : accent, k));
        }
        // Sparks drifting up
        p.setColor(withAlpha(LIME, 0.6f * a));
        for (int i = 0; i < 8; i++) {
            float ph = (t * 0.25f + i * 0.13f) % 1f;
            c.drawCircle(cx - 200 + i * 57, cy + 150 - ph * 300, 3 * (1 - ph) + 1, p);
        }
        // Centre tile pops in
        float k = easeBack(clamp((s - 0.05f) / 0.4f));
        float size = Math.min(150, inner * 1.05f) * k;
        if (size > 1) {
            float bob = 6 * (float) Math.sin(t * 2);
            tileColored(c, cx - size / 2, cy - size / 2 + bob, size, l.icon.isEmpty() ? "sparkle" : l.icon, clamp(k), tileTop, tileBottom);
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
            glow(cc, M + 220, y + size * 0.45f, 300, glowA);
            // The number in a soft vertical gradient
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(-0.05f);
            tp.setShader(new LinearGradient(0, y, 0, y + size, ink, mix(ink, LIME, 0.55f), Shader.TileMode.CLAMP));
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
            p.setShader(new LinearGradient(0, base - bh, 0, base, withAlpha(i == n - 1 ? LIME : mid, a), withAlpha(GREEN_DEEP, a * 0.6f), Shader.TileMode.CLAMP));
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
            glow(c, px, py, 40 * pulse, withAlpha(LIME, 0.55f));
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
        p.setShader(new LinearGradient(x, y, x, y + h, withAlpha(tileBottom, a), withAlpha(0xFF0A0D0C, a), Shader.TileMode.CLAMP));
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
        if (!num.isEmpty()) st.add(size * 0.9f, 20, (cc, y) -> text(cc, countUp(num, ease(clamp(s / 1.0f))), M, y + size * 0.76f, size, black, ink, rise(s, 0), Paint.Align.LEFT, W));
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
                stroke.setColor(withAlpha(dark ? LIME : GREEN, 0.67f));
                cc.drawPath(seg, stroke);
                int active = Math.min(n - 1, (int) (prog * (n - 1) + 0.001f));
                for (int i = 0; i < n && i < l.items.size(); i++) {
                    float k = clamp(prog * (n - 1) - i + 1);
                    boolean on = i == active;
                    float x = pts[i][0], y = pts[i][1];
                    if (on) glow(cc, x + 46, y + 46, 130, withAlpha(LIME, 0.35f));
                    tileColored(cc, x, y, 92, l.items.get(i).icon, 0.3f + 0.7f * k, on ? LIME : tileBottom, on ? mix(LIME, 0xFF000000, 0.25f) : mix(tileBottom, 0xFF000000, 0.4f));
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
                        p.setShadowLayer(14, 0, 6, withAlpha(GREEN, 0.4f * k));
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
                p.setShader(new LinearGradient(0, top, 0, top + bh, withAlpha(GREEN, 0.75f), withAlpha(GREEN_DEEP, 0.55f), Shader.TileMode.CLAMP));
                cc.drawRect(bx - bw, top + bh * (1 - level) + 5 * (float) Math.sin(t * 3), bx + bw, top + bh, p);
                p.setShader(null);
                cc.restore();
                stroke.setStrokeWidth(5);
                stroke.setColor(dark ? 0xFFC3CCC8 : 0xFF4D5652);
                cc.drawPath(path, stroke);
                p.setColor(LIME);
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
            .add(size * 0.9f, 20, (cc, y) -> text(cc, countUp(num, ease(clamp(s / 1.0f))), M, y + size * 0.76f, size, black, ink, rise(s, 0.05f), Paint.Align.LEFT, W))
            .text(l.label.isEmpty() ? "" : "*" + l.label.replace("*", "") + "*", 50, medium, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.25f), 6)
            .add(rowsN * gap, 50, (cc, top) -> {
                float prog = clamp((s - 0.25f) / 1.3f);
                glow(cc, W / 2f, top + rowsN * gap / 2f, 360, glowA);
                for (int yy = 0; yy < rowsN; yy++)
                    for (int xx = 0; xx < cols; xx++) {
                        int idx = yy * cols + xx;
                        boolean on = (idx * 7919 % (rowsN * cols)) / (float) (rowsN * cols) < prog;
                        p.setColor(on ? (dark ? LIME : GREEN_DEEP) : faint);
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
                    p.setShadowLayer(20, 0, 10, glowA);
                    p.setShader(new LinearGradient(0, base - h, 0, base, i == n - 1 ? LIME : mid, GREEN_DEEP, Shader.TileMode.CLAMP));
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
                p.setShadowLayer(40, 0, 16, withAlpha(GREEN, 0.45f * a));
                p.setShader(new LinearGradient(M, y, W - M, y + h, withAlpha(tileTop, a), withAlpha(GREEN_DEEP, a), Shader.TileMode.CLAMP));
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


    /* ---------- scenes from the reference set ---------- */

    private int tone(int i) {
        int[] tones = {GREEN, LIME, CORAL, mix(GREEN, surface, 0.55f), surface};
        return tones[i % tones.length];
    }

    private int on(int bgc) {
        return luminance(bgc) > 0.6f ? 0xFF111111 : 0xFFFFFFFF;
    }

    /** Bento grid of coloured tiles, each with a label and a big number (percentages, shares) */
    private void bento(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        float gap = 16, colW = (W - 2 * M - gap) / 2f;
        float[] hs = {420, 300, 360, 420, 240};
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 64, black, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.05f), 20)
            .add(760, 36, (cc, top) -> {
                float[] colY = {top, top + 90};
                for (int i = 0; i < n && i < l.items.size(); i++) {
                    int col = colY[0] <= colY[1] ? 0 : 1;
                    float h = hs[i % hs.length];
                    if (colY[col] + h > top + 760) h = top + 760 - colY[col];
                    if (h < 160) continue;
                    float x = M + col * (colW + gap), y = colY[col];
                    colY[col] += h + gap;
                    float k = easeBack(clamp((s - 0.15f - i * 0.12f) / 0.4f));
                    if (k <= 0) continue;
                    int bgc = tone(i);
                    int fg = on(bgc);
                    cc.save();
                    cc.scale(0.9f + 0.1f * k, 0.9f + 0.1f * k, x + colW / 2, y + h / 2);
                    p.setColor(withAlpha(bgc, clamp(k)));
                    r.set(x, y, x + colW, y + h);
                    cc.drawRoundRect(r, 34, 34, p);
                    Item it = l.items.get(i);
                    StaticLayout lab = layout(it.label.replace("*", ""), 26, bold, colW - 48, Layout.Alignment.ALIGN_NORMAL, 2, -0.01f, fg);
                    draw(cc, lab, x + 24, y + 24, clamp(k));
                    if (!it.sub.isEmpty()) draw(cc, layout(it.sub, 21, medium, colW - 48, Layout.Alignment.ALIGN_NORMAL, 2, 0, withAlpha(fg, 0.75f)), x + 24, y + 28 + lab.getHeight(), clamp(k));
                    String num = it.number.isEmpty() ? "" : countUp(it.number, ease(clamp((s - 0.3f - i * 0.12f) / 1.0f)));
                    float ns = Math.min(108, fit(it.number, medium, 108, colW - 40));
                    text(cc, num, x + 22, y + h - 28, ns, "poster".equals(typeStyle) ? black : medium, fg, clamp(k), Paint.Align.LEFT, colW);
                    cc.restore();
                }
            })
            .draw(c);
    }

    /** 01-04 step cards in a 2x2 grid with number badges and icons */
    private void numbered(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(4, l.items.size()));
        float gap = 18, cw = (W - 2 * M - gap) / 2f, ch = 300;
        int rows = (n + 1) / 2;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .text(l.main, 68, black, ink, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.05f), 20)
            .add(rows * ch + (rows - 1) * gap, 40, (cc, top) -> {
                for (int i = 0; i < n && i < l.items.size(); i++) {
                    float x = M + (i % 2) * (cw + gap), y = top + (i / 2) * (ch + gap);
                    float k = rise(s, 0.2f + i * 0.18f);
                    p.setShadowLayer(24, 0, 12, withAlpha(0x33000000, k));
                    p.setColor(withAlpha(surface, k));
                    r.set(x, y + (1 - k) * 30, x + cw, y + ch + (1 - k) * 30);
                    cc.drawRoundRect(r, 30, 30, p);
                    p.clearShadowLayer();
                    // Number badge
                    p.setColor(withAlpha(GREEN, k));
                    r.set(x + 20, y + 20, x + 128, y + 116);
                    cc.drawRoundRect(r, 22, 22, p);
                    text(cc, String.format(Locale.US, "%02d", i + 1), x + 74, y + 88, 52, "poster".equals(typeStyle) ? black : bold, on(GREEN), k, Paint.Align.CENTER, 110);
                    icon(cc, l.items.get(i).icon, x + cw - 82, y + 38, 56, withAlpha(GREEN, k));
                    StaticLayout lab = layout(rich(l.items.get(i).label, 34), 34, bold, cw - 44, Layout.Alignment.ALIGN_NORMAL, 2, -0.02f, dark && luminance(surface) < 0.5f ? ink : 0xFF15161A);
                    draw(cc, lab, x + 22, y + 140, k);
                    if (!l.items.get(i).sub.isEmpty())
                        draw(cc, layout(l.items.get(i).sub, 22, medium, cw - 44, Layout.Alignment.ALIGN_NORMAL, 3, 0, withAlpha(luminance(surface) < 0.5f ? ink : 0xFF15161A, 0.65f)), x + 22, y + 150 + lab.getHeight(), k);
                }
            })
            .draw(c);
    }

    /** Fan of segments around a centre circle holding the title */
    private void radial(Canvas c, Line l, float s) {
        int n = Math.max(3, Math.min(6, l.items.size()));
        float cx = W / 2f, cy = H * 0.5f, inner = 150, outer = 330;
        float k0 = rise(s, 0);
        // Segments
        float sweep = 300f / n;
        for (int i = 0; i < n && i < l.items.size(); i++) {
            float k = easeBack(clamp((s - 0.2f - i * 0.12f) / 0.4f));
            if (k <= 0) continue;
            float start = -240 + i * sweep + 3;
            r.set(cx - outer * k, cy - outer * k, cx + outer * k, cy + outer * k);
            p.setShadowLayer(20, 0, 10, withAlpha(0x33000000, clamp(k)));
            p.setColor(withAlpha(i % 2 == 0 ? surface : mix(surface, GREEN, 0.12f), clamp(k)));
            cc_arcSeg(c, cx, cy, inner + 18, outer * k, start, sweep - 6);
            p.clearShadowLayer();
            double mida = Math.toRadians(start + (sweep - 6) / 2);
            float lx = cx + (float) Math.cos(mida) * (inner + outer) / 2 * k, ly = cy + (float) Math.sin(mida) * (inner + outer) / 2 * k;
            icon(c, l.items.get(i).icon, lx - 18, ly - 46, 36, withAlpha(GREEN, clamp(k)));
            StaticLayout lab = layout(rich(l.items.get(i).label, 22), 22, bold, 140, Layout.Alignment.ALIGN_CENTER, 3, 0, luminance(surface) < 0.5f ? ink : 0xFF15161A);
            draw(c, lab, lx - 70, ly - 2, clamp(k));
        }
        // Progress arc with nodes
        float prog = clamp((s - 0.3f) / 1.2f);
        stroke.setStrokeWidth(8);
        stroke.setColor(GREEN);
        r.set(cx - inner, cy - inner, cx + inner, cy + inner);
        c.drawArc(r, -240, 300 * prog, false, stroke);
        // Centre
        p.setShadowLayer(30, 0, 12, withAlpha(0x44000000, k0));
        p.setColor(withAlpha(surface, k0));
        c.drawCircle(cx, cy, (inner - 16) * k0, p);
        p.clearShadowLayer();
        StaticLayout title = layout(rich(l.main.isEmpty() ? l.kicker : l.main, 40), fitBlock(l.main, black, 40, 3), black, 220, Layout.Alignment.ALIGN_CENTER, 3, headSpacing, luminance(surface) < 0.5f ? ink : 0xFF15161A);
        draw(c, title, cx - 110, cy - title.getHeight() / 2f, rise(s, 0.15f));
        if (!l.kicker.isEmpty() && !l.main.isEmpty()) text(c, l.kicker, W / 2f, 220, 40, medium, ink, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    private void cc_arcSeg(Canvas c, float cx, float cy, float rIn, float rOut, float start, float sweep) {
        Path seg = new Path();
        RectF o = new RectF(cx - rOut, cy - rOut, cx + rOut, cy + rOut);
        RectF in = new RectF(cx - rIn, cy - rIn, cx + rIn, cy + rIn);
        seg.arcTo(o, start, sweep, true);
        seg.arcTo(in, start + sweep, -sweep, false);
        seg.close();
        c.drawPath(seg, p);
    }

    /** A big circle with numbered nodes; items listed with icon bubbles and connector lines */
    private void hub(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(4, l.items.size()));
        new Stack().add(330, 0, (cc, top) -> {
                float cx = W / 2f + 40, cy = top + 165, rad = 150;
                float k = easeBack(clamp(s / 0.45f));
                p.setColor(withAlpha(GREEN, clamp(k)));
                r.set(cx - rad - 26, cy - rad - 26, cx + rad + 26, cy + rad + 26);
                cc.drawArc(r, 90, 180, true, p);
                p.setShadowLayer(26, 0, 10, withAlpha(0x33000000, clamp(k)));
                p.setColor(withAlpha(surface, clamp(k)));
                cc.drawCircle(cx, cy, rad * k, p);
                p.clearShadowLayer();
                StaticLayout t = layout(rich(l.main, 40), fitBlock(l.main, black, 40, 3), black, 240, Layout.Alignment.ALIGN_CENTER, 3, headSpacing, luminance(surface) < 0.5f ? ink : 0xFF15161A);
                draw(cc, t, cx - 120, cy - t.getHeight() / 2f, rise(s, 0.15f));
            })
            .add(n * 128, 50, (cc, top) -> {
                for (int i = 0; i < n && i < l.items.size(); i++) {
                    float y = top + i * 128;
                    float k = rise(s, 0.35f + i * 0.2f);
                    p.setColor(withAlpha(GREEN, k));
                    c.drawCircle(M + 44, y + 44, 44, p);
                    icon(cc, l.items.get(i).icon, M + 22, y + 22, 44, withAlpha(on(GREEN), k));
                    StaticLayout lab = layout(rich(l.items.get(i).label, 34), 34, bold, W - 2 * M - 230, Layout.Alignment.ALIGN_NORMAL, 2, -0.02f, ink);
                    draw(cc, lab, M + 112, y + 10, k);
                    if (!l.items.get(i).sub.isEmpty()) draw(cc, layout(l.items.get(i).sub, 22, medium, W - 2 * M - 230, Layout.Alignment.ALIGN_NORMAL, 2, 0, soft), M + 112, y + 16 + lab.getHeight(), k);
                    stroke.setStrokeWidth(2);
                    stroke.setColor(withAlpha(soft, k));
                    cc.drawLine(W - M - 120, y + 44, W - M - 120 + 50 * k, y + 44, stroke);
                    p.setColor(withAlpha(surface, k));
                    cc.drawCircle(W - M - 40, y + 44, 40, p);
                    stroke.setColor(withAlpha(cardEdge, k));
                    cc.drawCircle(W - M - 40, y + 44, 40, stroke);
                    text(cc, String.format(Locale.US, "%02d", i + 1), W - M - 40, y + 56, 30, bold, luminance(surface) < 0.5f ? ink : 0xFF15161A, k, Paint.Align.CENTER, 80);
                }
            })
            .draw(c);
    }

    /** Curved dotted timeline on the left with numbered stops and title pills */
    private void timeline(Canvas c, Line l, float s) {
        int n = Math.max(3, Math.min(5, l.items.size()));
        float gap = 150;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 66, black, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.05f), 20)
            .add(gap * n, 40, (cc, top) -> {
                float prog = clamp((s - 0.25f) / Math.max(1f, n * 0.3f));
                stroke.setStrokeWidth(3);
                stroke.setColor(soft);
                stroke.setPathEffect(new android.graphics.DashPathEffect(new float[]{8, 10}, 0));
                Path arc = new Path();
                arc.moveTo(M + 70, top);
                arc.quadTo(M - 40, top + gap * n / 2f, M + 70, top + gap * n);
                PathMeasure pm = new PathMeasure(arc, false);
                Path seg = new Path();
                pm.getSegment(0, pm.getLength() * prog, seg, true);
                cc.drawPath(seg, stroke);
                stroke.setPathEffect(null);
                float[] pos = new float[2];
                for (int i = 0; i < n && i < l.items.size(); i++) {
                    float f = (i + 0.5f) / n;
                    pm.getPosTan(pm.getLength() * f, pos, null);
                    float k = rise(s, 0.3f + i * 0.22f);
                    float y = pos[1];
                    // Pill
                    float px = pos[0] + 60, pw = W - M - px;
                    p.setColor(withAlpha(i % 2 == 0 ? GREEN : mix(GREEN, bg, 0.35f), k));
                    r.set(px + (1 - k) * 60, y - 50, px + pw + (1 - k) * 60, y + 50);
                    cc.drawRoundRect(r, 50, 50, p);
                    int fg = on(i % 2 == 0 ? GREEN : mix(GREEN, bg, 0.35f));
                    draw(cc, layout(l.items.get(i).label.replace("*", ""), 30, bold, pw - 170, Layout.Alignment.ALIGN_NORMAL, 2, -0.01f, fg), px + 90 + (1 - k) * 60, y - 34, k);
                    icon(cc, l.items.get(i).icon, px + pw - 74 + (1 - k) * 60, y - 22, 44, withAlpha(fg, k));
                    // Number bubble
                    p.setColor(withAlpha(ink, k));
                    cc.drawCircle(px + 30, y, 40, p);
                    text(cc, String.format(Locale.US, "%02d", i + 1), px + 30, y + 13, 34, bold, bg, k, Paint.Align.CENTER, 80);
                    p.setColor(withAlpha(GREEN, k));
                    cc.drawCircle(pos[0], y, 9, p);
                }
            })
            .draw(c);
    }

    /** Smooth line or area chart drawing in, values from the items */
    private void lineChart(Canvas c, Line l, float s, boolean area) {
        int n = Math.max(3, Math.min(8, l.items.size()));
        double[] v = new double[n];
        double max = 0;
        for (int i = 0; i < n; i++) {
            Item it = i < l.items.size() ? l.items.get(i) : null;
            v[i] = it == null ? 0 : numberOf(it.number.isEmpty() ? it.label : it.number);
            if (v[i] == 0) v[i] = 20 + 60 * Math.abs(Math.sin(i * 1.7 + 0.5));
            max = Math.max(max, v[i]);
        }
        final double mx = max;
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 66, black, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.05f), 20)
            .add(560, 40, (cc, top) -> {
                float x0 = M, x1 = W - M, y0 = top, y1 = top + 470;
                p.setColor(withAlpha(surface, dark ? 0.08f : 0.9f));
                r.set(x0 - 10, y0 - 10, x1 + 10, y1 + 10);
                cc.drawRoundRect(r, 30, 30, p);
                stroke.setStrokeWidth(1.5f);
                stroke.setColor(faint);
                for (int i = 1; i <= 4; i++) cc.drawLine(x0 + 10, y0 + (y1 - y0) * i / 5f, x1 - 10, y0 + (y1 - y0) * i / 5f, stroke);
                float[] xs = new float[n], ys = new float[n];
                for (int i = 0; i < n; i++) {
                    xs[i] = x0 + 30 + (x1 - x0 - 60) * i / (n - 1f);
                    ys[i] = y1 - 30 - (float) (v[i] / mx) * (y1 - y0 - 90);
                }
                Path line = new Path();
                line.moveTo(xs[0], ys[0]);
                for (int i = 1; i < n; i++) {
                    float cxm = (xs[i - 1] + xs[i]) / 2;
                    line.cubicTo(cxm, ys[i - 1], cxm, ys[i], xs[i], ys[i]);
                }
                float prog = ease(clamp((s - 0.25f) / 1.1f));
                PathMeasure pm = new PathMeasure(line, false);
                Path seg = new Path();
                pm.getSegment(0, pm.getLength() * prog, seg, true);
                if (area) {
                    Path fill = new Path(seg);
                    float[] end = new float[2];
                    pm.getPosTan(pm.getLength() * prog, end, null);
                    fill.lineTo(end[0], y1 - 10);
                    fill.lineTo(xs[0], y1 - 10);
                    fill.close();
                    p.setShader(new LinearGradient(0, y0, 0, y1, withAlpha(GREEN, 0.75f), withAlpha(LIME, 0.15f), Shader.TileMode.CLAMP));
                    cc.drawPath(fill, p);
                    p.setShader(null);
                }
                stroke.setStrokeWidth(7);
                stroke.setColor(area ? mix(GREEN, 0xFF000000, 0.2f) : GREEN);
                cc.drawPath(seg, stroke);
                for (int i = 0; i < n; i++) {
                    if (i / (n - 1f) > prog + 0.01f) break;
                    p.setColor(bg);
                    cc.drawCircle(xs[i], ys[i], 11, p);
                    stroke.setStrokeWidth(5);
                    cc.drawCircle(xs[i], ys[i], 9, stroke);
                    Item it = i < l.items.size() ? l.items.get(i) : null;
                    if (it != null && !it.label.isEmpty() && n <= 6)
                        text(cc, it.label.replace("*", ""), xs[i], y1 + 50, 22, medium, soft, 1, Paint.Align.CENTER, (x1 - x0) / n + 10);
                }
            })
            .draw(c);
    }

    /** Concentric progress rings with a legend of percentages */
    private void donut(Canvas c, Line l, float s) {
        int n = Math.max(1, Math.min(3, l.items.size()));
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_NORMAL)
            .text(l.main, 64, black, ink, Layout.Alignment.ALIGN_NORMAL, 2, rise(s, 0.05f), 20)
            .add(430, 40, (cc, top) -> {
                float cx = W / 2f, cy = top + 215;
                for (int i = 0; i < n; i++) {
                    float rad = 200 - i * 52;
                    double val = numberOf(l.items.get(i).number);
                    float frac = (float) (val > 0 && val <= 100 ? val / 100 : 0.3 + 0.2 * i);
                    r.set(cx - rad, cy - rad, cx + rad, cy + rad);
                    stroke.setStrokeWidth(36);
                    stroke.setColor(faint);
                    cc.drawArc(r, 0, 360, false, stroke);
                    stroke.setColor(tone(i));
                    cc.drawArc(r, -90, 360 * frac * ease(clamp((s - 0.2f - i * 0.15f) / 0.8f)), false, stroke);
                }
                text(cc, l.items.isEmpty() ? "" : countUp(l.items.get(0).number, ease(clamp((s - 0.2f) / 1.0f))), cx, cy + 18, 54, black, ink, rise(s, 0.2f), Paint.Align.CENTER, 160);
            })
            .add(n * 76, 40, (cc, top) -> {
                for (int i = 0; i < n; i++) {
                    float k = rise(s, 0.5f + i * 0.15f), y = top + i * 76;
                    p.setColor(withAlpha(tone(i), k));
                    cc.drawCircle(M + 24, y + 26, 22, p);
                    text(cc, l.items.get(i).number, M + 66, y + 40, 40, black, ink, k, Paint.Align.LEFT, 160);
                    text(cc, l.items.get(i).label.replace("*", ""), M + 210, y + 38, 32, medium, soft, k, Paint.Align.LEFT, W - M - 230);
                }
            })
            .draw(c);
    }

    /** Small tree: one node on top, the rest below, joined by lines */
    private void org(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .text(l.main, 64, black, ink, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.05f), 20)
            .add(560, 50, (cc, top) -> {
                float rootX = W / 2f, rootY = top + 70;
                int kids = n - 1;
                float span = W - 2 * M - 100;
                for (int i = 0; i < kids; i++) {
                    float kx = kids == 1 ? rootX : M + 50 + span * i / (kids - 1f), ky = top + 380;
                    float k = rise(s, 0.4f + i * 0.15f);
                    stroke.setStrokeWidth(3);
                    stroke.setColor(withAlpha(soft, k));
                    Path e = new Path();
                    e.moveTo(rootX, rootY + 70);
                    e.lineTo(rootX, rootY + 160);
                    e.lineTo(kx, rootY + 160);
                    e.lineTo(kx, ky - 70);
                    cc.drawPath(e, stroke);
                    node(cc, kx, ky, l.items.get(i + 1), k, false);
                }
                node(cc, rootX, rootY, l.items.get(0), rise(s, 0.15f), true);
            })
            .draw(c);
    }

    private void node(Canvas c, float x, float y, Item it, float k, boolean root) {
        float rad = root ? 70 : 58;
        p.setShadowLayer(18, 0, 8, withAlpha(0x33000000, k));
        p.setColor(withAlpha(surface, k));
        c.drawCircle(x, y, rad, p);
        p.clearShadowLayer();
        stroke.setStrokeWidth(4);
        stroke.setColor(withAlpha(root ? GREEN : LIME, k));
        c.drawCircle(x, y, rad, stroke);
        icon(c, it.icon.isEmpty() ? "users" : it.icon, x - rad * 0.45f, y - rad * 0.45f, rad * 0.9f, withAlpha(GREEN, k));
        draw(c, layout(it.label.replace("*", ""), root ? 28 : 22, bold, 150, Layout.Alignment.ALIGN_CENTER, 2, 0, ink), x - 75, y + rad + 12, k);
    }

    /** Words pop in one by one; the last word's final letter repeats and grows ("SOOOO") */
    /**
     * Kinetic type: the words pop in one after another, the key word (the *accent*, or the last word)
     * turns the accent colour with a highlight sweeping under it, and an icon badge sits above.
     */
    private void kinetic(Canvas c, Line l, float s) {
        String raw = l.main.isEmpty() ? l.say : l.main;
        String[] words = raw.replace("*", "").trim().split("\\s+");
        int key = words.length - 1;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\*([^*]+)\\*").matcher(raw);
        if (m.find()) {
            String first = m.group(1).trim().split("\\s+")[0];
            for (int i = 0; i < words.length; i++) if (words[i].equals(first)) { key = i; break; }
        }
        float size = fitBlock(raw, black, 92, 3);
        tp.setTypeface(black);
        tp.setLetterSpacing(headSpacing);
        tp.setTextSize(size);
        float space = tp.measureText(" "), lineH = size * 1.12f, maxW = W - 2 * M;
        // Break into lines by hand so each word can animate on its own
        java.util.List<float[]> pos = new java.util.ArrayList<>(); // x, line
        float x = 0;
        int line = 0;
        for (String w : words) {
            float ww = tp.measureText(w);
            if (x > 0 && x + ww > maxW) { x = 0; line++; }
            pos.add(new float[]{x, line, ww});
            x += ww + space;
        }
        int lines = line + 1;
        float top = H * 0.5f - lines * lineH / 2f + size * 0.2f;

        // Icon badge and the small line above
        float kb = easeBack(clamp(s / 0.4f));
        if (kb > 0) {
            p.setColor(withAlpha(GREEN, clamp(kb)));
            c.drawCircle(M + 44, top - size - 70, 44 * kb, p);
            icon(c, l.icon.isEmpty() ? "sparkle" : l.icon, M + 20, top - size - 94, 48, withAlpha(on(GREEN), clamp(kb)));
        }
        if (!l.kicker.isEmpty()) text(c, l.kicker.replace("*", ""), M + 108, top - size - 56, 32, medium, soft, rise(s, 0.05f), Paint.Align.LEFT, W - 2 * M - 110);

        for (int i = 0; i < words.length; i++) {
            float k = easeBack(clamp((s - 0.12f - i * 0.11f * sTempo) / 0.28f));
            if (k <= 0) continue;
            float[] ps = pos.get(i);
            float wx = M + ps[0], wy = top + ps[1] * lineH;
            boolean isKey = i == key;
            if (isKey) {
                // Highlight sweeping under the key word
                float sweep = ease(clamp((s - 0.25f - i * 0.11f * sTempo) / 0.4f));
                p.setColor(withAlpha(LIME, dark ? 0.35f : 0.45f));
                c.drawRect(wx - 6, wy - size * 0.28f, wx - 6 + (ps[2] + 12) * sweep, wy + size * 0.08f, p);
            }
            int save = c.save();
            float sc = 0.6f + 0.4f * k;
            c.scale(sc, sc, wx + ps[2] / 2f, wy - size * 0.35f);
            tp.setTextSize(size);
            tp.setColor(withAlpha(isKey ? GREEN : ink, clamp(k)));
            c.drawText(words[i], wx, wy + (1 - clamp(k)) * 30, tp);
            c.restoreToCount(save);
        }
        if (!l.sub.isEmpty()) wrap(c, l.sub, M, top + (lines - 1) * lineH + 70, 36, medium, soft, rise(s, 0.5f + words.length * 0.08f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
    }

    /** Small line above, one big glowing word below, with a soft pulse */
    private void glowWord(Canvas c, Line l, float s, float t) {
        String small = l.kicker.isEmpty() ? l.sub : l.kicker;
        String word = (l.main.isEmpty() ? l.say : l.main).replace("*", "");
        float size = fitBlock(word, black, 150, 2);
        float k = rise(s, 0.1f);
        float pulse = 0.85f + 0.15f * (float) Math.sin(t * 3);
        glow(c, W / 2f, H * 0.48f, 360, withAlpha(GREEN, 0.28f * k * pulse));
        StaticLayout lay = layout(word, size, black, W - 2 * M, Layout.Alignment.ALIGN_CENTER, 2, headSpacing, GREEN);
        float y = H * 0.48f - lay.getHeight() / 2f + 20;
        // Glow: blurred copies under the sharp word
        Paint blur = new Paint(Paint.ANTI_ALIAS_FLAG);
        blur.setMaskFilter(new android.graphics.BlurMaskFilter(26 * pulse, android.graphics.BlurMaskFilter.Blur.NORMAL));
        int save = c.saveLayer(0, 0, W, H, blur);
        draw(c, lay, M, y, k);
        c.restoreToCount(save);
        draw(c, lay, M, y, k);
        if (!small.isEmpty()) text(c, small.replace("*", ""), W / 2f, y - 18, 56, bold, ink, rise(s, 0), Paint.Align.CENTER, W - 2 * M);
    }

    /** Title styles: bracket frame, label bar under the title, or a boxed first word */
    private void frameTitle(Canvas c, Line l, float s) {
        String main = (l.main.isEmpty() ? l.say : l.main).replace("*", "");
        int v = Math.abs(main.hashCode()) % 3;
        String sub = l.sub.isEmpty() ? l.kicker : l.sub;
        float size = fitBlock(main, black, 112, 2);
        StaticLayout lay = layout(main.toUpperCase(Locale.US), size, black, W - 2 * M - 60, Layout.Alignment.ALIGN_CENTER, 2, "poster".equals(typeStyle) ? 0.02f : -0.02f, ink);
        float y = H * 0.45f - lay.getHeight() / 2f, k = rise(s, 0.05f), kk = ease(clamp((s - 0.2f) / 0.5f));
        stroke.setStrokeWidth(6);
        stroke.setColor(GREEN);
        if (v == 0) {
            // Brackets drawing out from the corners
            float l0 = M + 6, r0 = W - M - 6, t0 = y - 40, b0 = y + lay.getHeight() + (sub.isEmpty() ? 40 : 110);
            float arm = 120 * kk;
            c.drawLine(l0, t0, l0 + arm, t0, stroke);
            c.drawLine(l0, t0, l0, t0 + arm, stroke);
            c.drawLine(r0, b0, r0 - arm, b0, stroke);
            c.drawLine(r0, b0, r0, b0 - arm, stroke);
            draw(c, lay, M + 30, y, k);
            if (!sub.isEmpty()) text(c, sub.replace("*", "").toUpperCase(Locale.US), W / 2f, y + lay.getHeight() + 60, 30, medium, soft, rise(s, 0.4f), Paint.Align.CENTER, W - 2 * M);
        } else if (v == 1) {
            draw(c, lay, M + 30, y, k);
            float by = y + lay.getHeight() + 6;
            p.setColor(GREEN);
            r.set(W / 2f - (W / 2f - M) * kk, by, W / 2f + (W / 2f - M) * kk, by + 52);
            c.drawRect(r, p);
            if (!sub.isEmpty() && kk > 0.6f) text(c, sub.replace("*", "").toUpperCase(Locale.US), W / 2f, by + 38, 28, bold, on(GREEN), clamp((kk - 0.6f) / 0.4f), Paint.Align.CENTER, W - 2 * M - 40);
        } else {
            String[] w = main.split("\\s+", 2);
            // A one- or two-letter first word ("A", "IT") reads better boxed with the word after it
            if (w.length > 1 && w[0].length() <= 2) {
                String[] rest = w[1].split("\\s+", 2);
                w = rest.length > 1 ? new String[]{w[0] + " " + rest[0], rest[1]} : new String[]{main};
            }
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing(0);
            float w1 = tp.measureText(w[0].toUpperCase(Locale.US));
            // The box takes at most about half the width, so the rest of the title has room
            float boxMax = (W - 2 * M) * (w.length > 1 ? 0.5f : 0.9f) - 40;
            if (w1 > boxMax) {
                size *= boxMax / w1;
                tp.setTextSize(size);
                w1 = tp.measureText(w[0].toUpperCase(Locale.US));
            }
            float bx = M, bw = w1 + 40;
            p.setColor(withAlpha(GREEN, k));
            r.set(bx, y - 10, bx + bw, y + size * 1.25f);
            c.drawRect(r, p);
            text(c, w[0].toUpperCase(Locale.US), bx + 20, y + size * 0.95f, size, black, on(GREEN), k, Paint.Align.LEFT, bw);
            if (w.length > 1) {
                text(c, w[1].toUpperCase(Locale.US), bx + bw + 24, y + size * 0.95f, fit(w[1].toUpperCase(Locale.US), black, size, W - M - bx - bw - 24), black, ink, rise(s, 0.2f), Paint.Align.LEFT, W);
                p.setColor(GREEN);
                r.set(bx + bw + 24, y + size * 1.2f, bx + bw + 24 + (W - M - bx - bw - 24) * kk, y + size * 1.2f + 12);
                c.drawRect(r, p);
            }
            if (!sub.isEmpty()) text(c, sub.replace("*", "").toUpperCase(Locale.US), bx, y + size * 1.25f + 56, 26, bold, soft, rise(s, 0.4f), Paint.Align.LEFT, W - 2 * M);
        }
    }

    /** Huge outlined word with small rotated side text and accent bars */
    /**
     * Poster: a framed composition. A short English word gets the big outlined treatment (capped so it
     * never fills the screen); anything else is set as a solid two-line title. A sun disc, a stripe band
     * and a thin frame fill the space; nothing is rotated or drawn over the letters.
     */
    private void poster(Canvas c, Line l, float s) {
        String main = (l.main.isEmpty() ? l.say : l.main).replace("*", "").trim();
        String[] words = main.split("\\s+");
        String first = words[0].toUpperCase(Locale.US);
        boolean outlined = words.length <= 4 && first.length() >= 2 && first.length() <= 8 && first.matches("[A-Z0-9&$%.,!?'\\-]+");
        String rest = outlined ? main.substring(Math.min(main.length(), words[0].length())).trim() : "";
        String sub = (l.sub.isEmpty() ? l.kicker : l.sub).replace("*", "");
        float k = rise(s, 0.05f), kk = ease(clamp((s - 0.15f) / 0.5f));

        // Frame and corner labels
        stroke.setStrokeWidth(2);
        stroke.setColor(withAlpha(soft, 0.55f * kk));
        float fl = M - 24, ft = H * 0.17f, fr = W - M + 24, fb = H * 0.83f;
        c.drawRect(fl, ft, fl + (fr - fl) * kk, fb, stroke);
        if (!l.kicker.isEmpty() && !l.kicker.equals(sub))
            text(c, l.kicker.replace("*", ""), M, ft + 52, 26, medium, soft, rise(s, 0.2f), Paint.Align.LEFT, W - 2 * M - 80);

        // Sun disc behind, upper right
        p.setColor(withAlpha(CORAL, 0.85f * k));
        float sunR = 150 * ease(clamp(s / 0.45f));
        c.drawCircle(W - M - 110, ft + 250, sunR, p);
        p.setColor(withAlpha(LIME, 0.9f * k));
        c.drawCircle(W - M - 110, ft + 250, sunR * 0.18f, p);

        // Stripe band under the sun
        p.setColor(withAlpha(ink, 0.18f * k));
        float bandY = ft + 430;
        int n = (int) (14 * kk);
        for (int i = 0; i < n; i++) c.drawRect(M + i * 34, bandY, M + i * 34 + 12, bandY + 70, p);

        float y = H * 0.62f;
        if (outlined) {
            float size = fit(first, asset0(), 200, W - 2 * M);
            tp.setTypeface(asset0());
            tp.setTextSize(size);
            tp.setLetterSpacing(0.02f);
            tp.setStyle(Paint.Style.STROKE);
            tp.setStrokeWidth(4);
            tp.setColor(withAlpha(ink, k));
            tp.setTextAlign(Paint.Align.LEFT);
            c.drawText(first, M, y, tp);
            tp.setStyle(Paint.Style.FILL);
            if (!rest.isEmpty()) wrap(c, rest, M, y + 30, 50, bold, LIME, rise(s, 0.3f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
            y += rest.isEmpty() ? 40 : 170;
        } else {
            float size = fitBlock(main, black, 92, 3);
            StaticLayout lay = layout(main, size, black, W - 2 * M, Layout.Alignment.ALIGN_NORMAL, 3, headSpacing, ink);
            float top = y - lay.getHeight() + 40;
            draw(c, lay, M, top, k);
            y = top + lay.getHeight() + 40;
        }
        // Accent rule and the supporting line
        p.setColor(CORAL);
        c.drawRect(M, y, M + 120 * kk, y + 6, p);
        if (!sub.isEmpty()) wrap(c, sub, M, y + 28, 32, medium, ink, rise(s, 0.45f), Layout.Alignment.ALIGN_NORMAL, W - 2 * M, 2);
    }

    private Typeface asset0() {
        return "poster".equals(typeStyle) ? black : bold;
    }

    /** Two to four heavy words stacked, each dropping in with a soft shadow */
    private void stackWords(Canvas c, Line l, float s) {
        String main = (l.main.isEmpty() ? l.say : l.main).replace("*", "").toUpperCase(Locale.US);
        String[] words = main.split("\\s+");
        int n = Math.min(4, words.length);
        float size = 170;
        for (int i = 0; i < n; i++) size = Math.min(size, fit(words[i], black, 190, W - 2 * M));
        float lineH = size * 0.92f, y0 = H * 0.47f - lineH * n / 2f + size * 0.8f;
        for (int i = 0; i < n; i++) {
            float k = easeBack(clamp((s - i * 0.14f) / 0.4f));
            if (k <= 0) continue;
            tp.setTypeface(black);
            tp.setTextSize(size);
            tp.setLetterSpacing("poster".equals(typeStyle) ? 0.01f : -0.04f);
            tp.setTextAlign(Paint.Align.CENTER);
            tp.setShadowLayer(26, 0, 22, withAlpha(0xAA000000, clamp(k)));
            tp.setColor(withAlpha(i == n - 1 ? GREEN : ink, clamp(k)));
            c.drawText(words[i], W / 2f, y0 + i * lineH - (1 - k) * 80, tp);
            tp.clearShadowLayer();
            tp.setTextAlign(Paint.Align.LEFT);
        }
        if (!l.kicker.isEmpty()) text(c, l.kicker.toUpperCase(Locale.US), W / 2f, y0 - size - 30, 26, bold, soft, rise(s, 0), Paint.Align.CENTER, W);
        if (!l.sub.isEmpty()) text(c, l.sub, W / 2f, y0 + (n - 1) * lineH + 90, 30, medium, soft, rise(s, 0.5f), Paint.Align.CENTER, W - 2 * M);
    }

    /** Editorial sentence: serif type with the key word in a highlight box, small outlined button */
    private void editorial(Canvas c, Line l, float s) {
        String main = l.main.isEmpty() ? l.say : l.main;
        Typeface serifHead = asset0Serif();
        float size = fitBlock(main, serifHead, 92, 4);
        SpannableStringBuilder sb = new SpannableStringBuilder();
        boolean on = false;
        int start = 0;
        for (int i = 0; i < main.length(); i++) {
            char ch = main.charAt(i);
            if (ch == '*') {
                if (on) {
                    float hk = ease(clamp((s - 0.4f) / 0.4f));
                    sb.setSpan(new android.text.style.BackgroundColorSpan(withAlpha(GREEN, hk)), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    sb.setSpan(new AccentSpan(serif, hk > 0.5f ? on(GREEN) : GREEN, 1.0f), start, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                } else start = sb.length();
                on = !on;
            } else sb.append(ch);
        }
        StaticLayout lay = layout(sb, size, serifHead, W - 2 * M, Layout.Alignment.ALIGN_CENTER, 5, -0.01f, ink);
        new Stack().text(l.kicker.isEmpty() ? "" : "@" + l.kicker.replace(" ", "").toLowerCase(Locale.US), 24, medium, soft, Layout.Alignment.ALIGN_CENTER, 1, rise(s, 0), 0)
            .add(lay.getHeight(), 30, (cc, y) -> draw(cc, lay, M, y + (1 - rise(s, 0.1f)) * 30, rise(s, 0.1f)))
            .add(70, 50, (cc, y) -> {
                if (l.sub.isEmpty()) return;
                float k = rise(s, 0.6f);
                tp.setTypeface(medium);
                tp.setTextSize(28);
                float w = tp.measureText(l.sub) + 60;
                stroke.setStrokeWidth(2);
                stroke.setColor(withAlpha(ink, k));
                r.set(W / 2f - w / 2, y, W / 2f + w / 2, y + 60);
                cc.drawRect(r, stroke);
                text(cc, l.sub.replace("*", ""), W / 2f, y + 40, 28, medium, ink, k, Paint.Align.CENTER, w);
            })
            .draw(c);
    }

    private Typeface asset0Serif() {
        return "editorial".equals(typeStyle) ? black : serif;
    }

    /** Film-and-HUD layer for the midnight look: grain, scan lines, corner readouts, a drifting curve */
    private void drawHud(Canvas c, float t, int li) {
        p.setColor(0x14FFFFFF);
        java.util.Random rnd = new java.util.Random((long) (t * 24));
        for (int i = 0; i < 260; i++) c.drawPoint(rnd.nextFloat() * W, rnd.nextFloat() * H, p);
        p.setColor(0x08FFFFFF);
        for (float y = 0; y < H; y += 6) c.drawRect(0, y, W, y + 1, p);
        // Only grain and faint scanlines: no readouts, ticks or curves crossing the content
    }

    /* ---------- variants: each video gets its own chart, diagram and motion styles ---------- */

    private double[] values(Line l, int n, boolean fillMissing) {
        double[] v = new double[n];
        for (int i = 0; i < n; i++) {
            Item it = i < l.items.size() ? l.items.get(i) : null;
            v[i] = it == null ? 0 : numberOf(it.number.isEmpty() ? it.label : it.number);
            if (v[i] == 0 && fillMissing) v[i] = 20 + 60 * Math.abs(Math.sin(i * 1.7 + 0.5));
        }
        return v;
    }

    private static double maxOf(double[] v) {
        double m = 0;
        for (double x : v) m = Math.max(m, x);
        return m;
    }

    private Stack heading(Line l, float s, Layout.Alignment align, float size) {
        return new Stack().tag(l.kicker, rise(s, 0), align).text(l.main, size, black, ink, align, 2, rise(s, 0.05f), 20);
    }

    private void barsVariant(Canvas c, Line l, float s) {
        switch (vBars) {
            case 1: barsHorizontal(c, l, s); break;
            case 2: lollipop(c, l, s); break;
            case 3: pictogram(c, l, s); break;
            case 4: blocks3d(c, l, s); break;
            default: bars(c, l, s);
        }
    }

    /** Horizontal bars: label above, value at the end */
    private void barsHorizontal(Canvas c, Line l, float s) {
        int n = Math.max(1, Math.min(5, l.items.size()));
        double[] v = values(l, n, false);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(n * 118, 40, (cc, top) -> {
                float full = W - 2 * M - 150;
                for (int i = 0; i < n; i++) {
                    float k = ease(clamp((s - 0.25f - i * 0.15f) / 0.6f));
                    float y = top + i * 118;
                    Item it = l.items.get(i);
                    text(cc, it.label.replace("*", ""), M, y + 30, 28, medium, soft, rise(s, 0.2f + i * 0.15f), Paint.Align.LEFT, W - 2 * M);
                    p.setColor(faint);
                    r.set(M, y + 46, M + full, y + 92);
                    cc.drawRoundRect(r, 23, 23, p);
                    float w = Math.max(46, (float) (v[i] / mx) * full * k);
                    p.setColor(i == 0 ? GREEN : mix(GREEN, bg, 0.25f + 0.12f * i));
                    r.set(M, y + 46, M + w, y + 92);
                    cc.drawRoundRect(r, 23, 23, p);
                    if (!it.number.isEmpty()) text(cc, countUp(it.number, k), M + w + 18, y + 84, 40, black, ink, k, Paint.Align.LEFT, 150);
                }
            }).draw(c);
    }

    /** Lollipops: thin stems with big round heads carrying the numbers */
    private void lollipop(Canvas c, Line l, float s) {
        int n = Math.max(1, Math.min(4, l.items.size()));
        double[] v = values(l, n, false);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(600, 40, (cc, top) -> {
                float base = top + 520, maxH = 400, slot = (W - 2 * M) / n;
                stroke.setStrokeWidth(3);
                stroke.setColor(soft);
                cc.drawLine(M, base, W - M, base, stroke);
                for (int i = 0; i < n; i++) {
                    float k = easeBack(clamp((s - 0.25f - i * 0.16f) / 0.55f));
                    float x = M + slot * (i + 0.5f);
                    float h = (float) Math.max(0.15, v[i] / mx) * maxH * clamp(k);
                    int col = tone(i);
                    stroke.setStrokeWidth(8);
                    stroke.setColor(col);
                    cc.drawLine(x, base, x, base - h, stroke);
                    float rad = Math.min(62, slot * 0.42f) * Math.max(0, k);
                    p.setShadowLayer(18, 0, 8, withAlpha(0x44000000, clamp(k)));
                    p.setColor(col);
                    cc.drawCircle(x, base - h, rad, p);
                    p.clearShadowLayer();
                    Item it = l.items.get(i);
                    if (!it.number.isEmpty()) text(cc, countUp(it.number, clamp(k)), x, base - h + 14, Math.min(36, rad * 0.6f), black, on(col), clamp(k), Paint.Align.CENTER, rad * 1.9f);
                    text(cc, it.label.replace("*", ""), x, base + 50, 26, medium, soft, clamp(k), Paint.Align.CENTER, slot - 8);
                }
            }).draw(c);
    }

    /** Columns of dots: each dot is a unit */
    private void pictogram(Canvas c, Line l, float s) {
        int n = Math.max(1, Math.min(4, l.items.size()));
        double[] v = values(l, n, false);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(600, 40, (cc, top) -> {
                float base = top + 520, slot = (W - 2 * M) / n;
                for (int i = 0; i < n; i++) {
                    int units = Math.max(1, (int) Math.round(v[i] / mx * 10));
                    float x = M + slot * (i + 0.5f);
                    int col = tone(i);
                    for (int u = 0; u < units; u++) {
                        float k = easeBack(clamp((s - 0.2f - i * 0.12f - u * 0.05f) / 0.3f));
                        if (k <= 0) continue;
                        p.setColor(withAlpha(col, clamp(k)));
                        cc.drawCircle(x, base - 20 - u * 40, 16 * k, p);
                    }
                    float k = rise(s, 0.4f + i * 0.15f);
                    Item it = l.items.get(i);
                    if (!it.number.isEmpty()) text(cc, it.number, x, base - 40 - units * 40 - 6, 40, black, ink, k, Paint.Align.CENTER, slot);
                    text(cc, it.label.replace("*", ""), x, base + 40, 26, medium, soft, k, Paint.Align.CENTER, slot - 8);
                }
            }).draw(c);
    }

    /** Isometric blocks with a lit top and shaded side */
    private void blocks3d(Canvas c, Line l, float s) {
        int n = Math.max(1, Math.min(4, l.items.size()));
        double[] v = values(l, n, false);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(600, 40, (cc, top) -> {
                float base = top + 540, maxH = 380, slot = (W - 2 * M - 40) / n, bw = slot * 0.62f;
                for (int i = 0; i < n; i++) {
                    float k = ease(clamp((s - 0.25f - i * 0.16f) / 0.6f));
                    float h = (float) Math.max(0.1, v[i] / mx) * maxH * k;
                    float x = M + slot * i + (slot - bw) / 2f, dx = bw * 0.38f, dy = bw * 0.26f;
                    int col = i == n - 1 ? GREEN : mid;
                    Path side = new Path();
                    side.moveTo(x + bw, base - h);
                    side.lineTo(x + bw + dx, base - h - dy);
                    side.lineTo(x + bw + dx, base - dy);
                    side.lineTo(x + bw, base);
                    side.close();
                    p.setColor(mix(col, 0xFF000000, 0.35f));
                    cc.drawPath(side, p);
                    p.setColor(col);
                    cc.drawRect(x, base - h, x + bw, base, p);
                    Path topFace = new Path();
                    topFace.moveTo(x, base - h);
                    topFace.lineTo(x + dx, base - h - dy);
                    topFace.lineTo(x + bw + dx, base - h - dy);
                    topFace.lineTo(x + bw, base - h);
                    topFace.close();
                    p.setColor(mix(col, 0xFFFFFFFF, 0.3f));
                    cc.drawPath(topFace, p);
                    Item it = l.items.get(i);
                    if (!it.number.isEmpty()) text(cc, countUp(it.number, k), x + bw / 2 + dx / 2, base - h - dy - 20, Math.min(46, bw * 0.4f), black, ink, k, Paint.Align.CENTER, slot + 20);
                    text(cc, it.label.replace("*", ""), x + bw / 2, base + 46, 26, medium, soft, k, Paint.Align.CENTER, slot);
                }
            }).draw(c);
    }

    private void lineVariant(Canvas c, Line l, float s, boolean area) {
        switch (vLine) {
            case 1: stepChart(c, l, s, area); break;
            case 2: sparkGlow(c, l, s); break;
            case 3: candles(c, l, s); break;
            default: lineChart(c, l, s, area);
        }
    }

    /** Stepped line with square markers */
    private void stepChart(Canvas c, Line l, float s, boolean area) {
        int n = Math.max(3, Math.min(7, l.items.size()));
        double[] v = values(l, n, true);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(560, 40, (cc, top) -> {
                float x0 = M + 10, x1 = W - M - 10, y0 = top + 20, y1 = top + 470;
                stroke.setStrokeWidth(2);
                stroke.setColor(faint);
                for (int i = 0; i <= 4; i++) cc.drawLine(x0, y0 + (y1 - y0) * i / 4f, x1, y0 + (y1 - y0) * i / 4f, stroke);
                float step = (x1 - x0) / n;
                Path pth = new Path();
                float prog = ease(clamp((s - 0.25f) / 1.0f));
                int shown = (int) Math.ceil(n * prog);
                for (int i = 0; i < shown; i++) {
                    float y = y1 - (float) (v[i] / mx) * (y1 - y0 - 30);
                    if (i == 0) pth.moveTo(x0, y);
                    else pth.lineTo(x0 + step * i, y);
                    pth.lineTo(x0 + step * (i + 1), y);
                }
                if (area && shown > 0) {
                    Path fill = new Path(pth);
                    fill.lineTo(x0 + step * shown, y1);
                    fill.lineTo(x0, y1);
                    fill.close();
                    p.setColor(withAlpha(GREEN, 0.25f));
                    cc.drawPath(fill, p);
                }
                stroke.setStrokeWidth(6);
                stroke.setColor(GREEN);
                cc.drawPath(pth, stroke);
                for (int i = 0; i < shown; i++) {
                    float y = y1 - (float) (v[i] / mx) * (y1 - y0 - 30), x = x0 + step * (i + 0.5f);
                    p.setColor(i == n - 1 ? CORAL : LIME);
                    cc.drawRect(x - 10, y - 10, x + 10, y + 10, p);
                    Item it = i < l.items.size() ? l.items.get(i) : null;
                    if (it != null && n <= 6) text(cc, it.label.replace("*", ""), x, y1 + 46, 22, medium, soft, 1, Paint.Align.CENTER, step + 6);
                }
            }).draw(c);
    }

    /** A glowing line with no frame and a callout on the last point */
    private void sparkGlow(Canvas c, Line l, float s) {
        int n = Math.max(3, Math.min(8, l.items.size()));
        double[] v = values(l, n, true);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(560, 40, (cc, top) -> {
                float x0 = M, x1 = W - M - 40, y0 = top + 120, y1 = top + 500;
                Path line = new Path();
                float[] xs = new float[n], ys = new float[n];
                for (int i = 0; i < n; i++) {
                    xs[i] = x0 + (x1 - x0) * i / (n - 1f);
                    ys[i] = y1 - (float) (v[i] / mx) * (y1 - y0);
                    if (i == 0) line.moveTo(xs[i], ys[i]);
                    else {
                        float cxm = (xs[i - 1] + xs[i]) / 2;
                        line.cubicTo(cxm, ys[i - 1], cxm, ys[i], xs[i], ys[i]);
                    }
                }
                float prog = ease(clamp((s - 0.2f) / 1.1f));
                PathMeasure pm = new PathMeasure(line, false);
                Path seg = new Path();
                pm.getSegment(0, pm.getLength() * prog, seg, true);
                Paint g = new Paint(stroke);
                g.setStrokeWidth(26);
                g.setColor(withAlpha(GREEN, 0.35f));
                g.setMaskFilter(new android.graphics.BlurMaskFilter(18, android.graphics.BlurMaskFilter.Blur.NORMAL));
                cc.drawPath(seg, g);
                stroke.setStrokeWidth(8);
                stroke.setColor(LIME);
                cc.drawPath(seg, stroke);
                float[] end = new float[2];
                pm.getPosTan(pm.getLength() * prog, end, null);
                float pulse = 1 + 0.25f * (float) Math.abs(Math.sin(s * 4));
                p.setColor(withAlpha(LIME, 0.3f));
                cc.drawCircle(end[0], end[1], 26 * pulse, p);
                p.setColor(LIME);
                cc.drawCircle(end[0], end[1], 12, p);
                Item last = l.items.isEmpty() ? null : l.items.get(Math.min(l.items.size(), n) - 1);
                String val = last == null ? "" : (last.number.isEmpty() ? last.label : last.number);
                if (prog > 0.95f && !val.isEmpty()) {
                    float k = rise(s, 1.2f);
                    tp.setTypeface(black);
                    tp.setTextSize(40);
                    float w = Math.min(W - 2 * M, tp.measureText(val) + 50);
                    float bx = Math.max(M, Math.min(W - M - w, end[0] - w / 2)), by = end[1] - 110;
                    p.setColor(withAlpha(surface, k));
                    r.set(bx, by, bx + w, by + 70);
                    cc.drawRoundRect(r, 20, 20, p);
                    text(cc, val, bx + w / 2, by + 50, 40, black, luminance(surface) < 0.5f ? ink : 0xFF15161A, k, Paint.Align.CENTER, w - 20);
                }
            }).draw(c);
    }

    /** Candlesticks: each value as a rise or fall from the one before */
    private void candles(Canvas c, Line l, float s) {
        int n = Math.max(3, Math.min(7, l.items.size()));
        double[] v = values(l, n, true);
        double mx = Math.max(1e-9, maxOf(v));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 66)
            .add(560, 40, (cc, top) -> {
                float x0 = M, x1 = W - M, y0 = top + 30, y1 = top + 470, slot = (x1 - x0) / n;
                p.setColor(withAlpha(surface, dark ? 0.08f : 0.9f));
                r.set(x0 - 10, y0 - 20, x1 + 10, y1 + 20);
                cc.drawRoundRect(r, 28, 28, p);
                for (int i = 0; i < n; i++) {
                    float k = easeBack(clamp((s - 0.25f - i * 0.12f) / 0.4f));
                    if (k <= 0) continue;
                    double prev = i == 0 ? v[0] * 0.8 : v[i - 1];
                    float yA = y1 - (float) (prev / mx) * (y1 - y0 - 40), yB = y1 - (float) (v[i] / mx) * (y1 - y0 - 40);
                    boolean up = v[i] >= prev;
                    int col = up ? GREEN : CORAL;
                    float x = x0 + slot * (i + 0.5f), mid0 = (yA + yB) / 2, half = Math.max(8, Math.abs(yA - yB) / 2) * clamp(k);
                    stroke.setStrokeWidth(3);
                    stroke.setColor(col);
                    cc.drawLine(x, Math.min(yA, yB) - 26 * clamp(k), x, Math.max(yA, yB) + 26 * clamp(k), stroke);
                    p.setColor(col);
                    r.set(x - slot * 0.28f, mid0 - half, x + slot * 0.28f, mid0 + half);
                    cc.drawRoundRect(r, 6, 6, p);
                    Item it = i < l.items.size() ? l.items.get(i) : null;
                    if (it != null && n <= 6) text(cc, it.label.replace("*", ""), x, y1 + 56, 22, medium, soft, clamp(k), Paint.Align.CENTER, slot + 4);
                }
            }).draw(c);
    }

    private void donutVariant(Canvas c, Line l, float s) {
        if (vDonut == 0) {
            donut(c, l, s);
            return;
        }
        int n = Math.max(1, Math.min(4, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 64)
            .add(vDonut == 3 ? 520 : 440, 40, (cc, top) -> {
                if (vDonut == 1) pie(cc, l, s, n, top);
                else if (vDonut == 2) semi(cc, l, s, n, top);
                else waffle(cc, l, s, top);
            })
            .add(n * 76, 30, (cc, top) -> {
                for (int i = 0; i < n; i++) {
                    float k = rise(s, 0.5f + i * 0.15f), y = top + i * 76;
                    p.setColor(withAlpha(tone(i), k));
                    r.set(M, y + 6, M + 44, y + 50);
                    cc.drawRoundRect(r, vDonut == 3 ? 6 : 22, vDonut == 3 ? 6 : 22, p);
                    text(cc, l.items.get(i).number, M + 66, y + 42, 40, black, ink, k, Paint.Align.LEFT, 170);
                    text(cc, l.items.get(i).label.replace("*", ""), M + 230, y + 40, 30, medium, soft, k, Paint.Align.LEFT, W - M - 250);
                }
            }).draw(c);
    }

    private float[] shares(Line l, int n) {
        double[] v = values(l, n, false);
        double sum = 0;
        for (double x : v) sum += x;
        float[] f = new float[n];
        boolean pct = sum > 0 && sum <= 100.5;
        for (int i = 0; i < n; i++) f[i] = (float) (sum <= 0 ? 1.0 / n : pct ? v[i] / 100 : v[i] / sum);
        return f;
    }

    /** Pie with slices pulled apart */
    private void pie(Canvas cc, Line l, float s, int n, float top) {
        float[] f = shares(l, n);
        float cx = W / 2f, cy = top + 220, rad = 190, start = -90;
        float prog = ease(clamp((s - 0.2f) / 0.9f));
        for (int i = 0; i < n; i++) {
            float sweep = 360 * f[i] * prog;
            double mid0 = Math.toRadians(start + sweep / 2);
            float off = 16 * prog;
            float ox = (float) Math.cos(mid0) * off, oy = (float) Math.sin(mid0) * off;
            r.set(cx - rad + ox, cy - rad + oy, cx + rad + ox, cy + rad + oy);
            p.setShadowLayer(16, 0, 8, withAlpha(0x44000000, prog));
            p.setColor(tone(i));
            cc.drawArc(r, start, sweep, true, p);
            p.clearShadowLayer();
            start += 360 * f[i] * prog;
        }
        if (!l.items.isEmpty() && f.length > 0) {
            float filled = 0;
            for (float x : f) filled += x;
            if (filled < 0.999f) {
                stroke.setStrokeWidth(3);
                stroke.setColor(faint);
                r.set(cx - rad, cy - rad, cx + rad, cy + rad);
                cc.drawArc(r, start, 360 * (1 - filled) * prog, true, stroke);
            }
        }
    }

    /** Half ring split into segments, headline number in the middle */
    private void semi(Canvas cc, Line l, float s, int n, float top) {
        float[] f = shares(l, n);
        float cx = W / 2f, cy = top + 330, rad = 250;
        r.set(cx - rad, cy - rad, cx + rad, cy + rad);
        stroke.setStrokeCap(Paint.Cap.BUTT);
        stroke.setStrokeWidth(70);
        stroke.setColor(faint);
        cc.drawArc(r, 180, 180, false, stroke);
        float start = 180, prog = ease(clamp((s - 0.2f) / 1.0f));
        for (int i = 0; i < n; i++) {
            float sweep = 180 * f[i] * prog;
            stroke.setColor(tone(i));
            cc.drawArc(r, start + 1.5f, Math.max(0, sweep - 3), false, stroke);
            start += 180 * f[i] * prog;
        }
        stroke.setStrokeCap(Paint.Cap.ROUND);
        if (!l.items.isEmpty()) text(cc, countUp(l.items.get(0).number, prog), cx, cy - 20, 84, black, ink, rise(s, 0.2f), Paint.Align.CENTER, rad * 1.5f);
    }

    /** 10 x 10 squares filling up to the first value */
    private void waffle(Canvas cc, Line l, float s, float top) {
        int n = Math.max(1, Math.min(4, l.items.size()));
        float[] f = shares(l, n);
        int[] owner = new int[100];
        int at = 0;
        for (int i = 0; i < n; i++) {
            int cells = Math.round(f[i] * 100);
            for (int j = 0; j < cells && at < 100; j++) owner[at++] = i + 1;
        }
        float size = Math.min(44, (W - 2 * M) / 10f - 6), gap = 6, gridW = 10 * size + 9 * gap, x0 = (W - gridW) / 2f;
        for (int idx = 0; idx < 100; idx++) {
            int row = 9 - idx / 10, col = idx % 10;
            float k = easeBack(clamp((s - 0.2f - idx * 0.012f) / 0.25f));
            float x = x0 + col * (size + gap), y = top + 20 + row * (size + gap);
            float sz = size * Math.max(0, k);
            p.setColor(owner[idx] == 0 ? faint : tone(owner[idx] - 1));
            r.set(x + (size - sz) / 2, y + (size - sz) / 2, x + (size + sz) / 2, y + (size + sz) / 2);
            cc.drawRoundRect(r, 8, 8, p);
        }
    }

    private void orgVariant(Canvas c, Line l, float s) {
        switch (vOrg) {
            case 1: orgTree(c, l, s); break;
            case 2: pyramid(c, l, s); break;
            case 3: orgRadial(c, l, s); break;
            default: org(c, l, s);
        }
    }

    /** File-tree style: root on top, branches down a spine to cards */
    private void orgTree(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 64)
            .add(120 + (n - 1) * 124, 40, (cc, top) -> {
                float k0 = rise(s, 0.1f);
                p.setColor(withAlpha(GREEN, k0));
                r.set(M, top, W - M, top + 96);
                cc.drawRoundRect(r, 48, 48, p);
                icon(cc, l.items.get(0).icon.isEmpty() ? "users" : l.items.get(0).icon, M + 26, top + 24, 48, withAlpha(on(GREEN), k0));
                text(cc, l.items.get(0).label.replace("*", ""), M + 94, top + 62, 36, bold, on(GREEN), k0, Paint.Align.LEFT, W - 2 * M - 120);
                float spineX = M + 50;
                float prog = clamp((s - 0.3f) / 0.9f);
                stroke.setStrokeWidth(4);
                stroke.setColor(soft);
                float endY = top + 96 + (n - 1) * 124 * prog - 60;
                if (endY > top + 96) cc.drawLine(spineX, top + 96, spineX, endY, stroke);
                for (int i = 1; i < n; i++) {
                    float k = rise(s, 0.35f + i * 0.18f);
                    float y = top + 96 + 30 + (i - 1) * 124;
                    stroke.setColor(withAlpha(soft, k));
                    cc.drawLine(spineX, y + 40, spineX + 50 * k, y + 40, stroke);
                    p.setColor(withAlpha(card, k));
                    r.set(spineX + 60, y, W - M, y + 84);
                    cc.drawRoundRect(r, 22, 22, p);
                    stroke.setStrokeWidth(2);
                    stroke.setColor(withAlpha(cardEdge, k));
                    cc.drawRoundRect(r, 22, 22, stroke);
                    stroke.setStrokeWidth(4);
                    Item it = l.items.get(i);
                    icon(cc, it.icon.isEmpty() ? "user" : it.icon, spineX + 82, y + 20, 44, withAlpha(GREEN, k));
                    text(cc, it.label.replace("*", ""), spineX + 146, y + 54, 30, bold, ink, k, Paint.Align.LEFT, W - M - spineX - 170);
                }
            }).draw(c);
    }

    /** Pyramid of bands: the first item at the top */
    private void pyramid(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_CENTER, 64)
            .add(560, 40, (cc, top) -> {
                float apexX = W / 2f, h = 540, bandH = h / n, halfBase = (W - 2 * M) / 2f;
                for (int i = 0; i < n; i++) {
                    float k = ease(clamp((s - 0.2f - i * 0.15f) / 0.45f));
                    if (k <= 0) continue;
                    float yt = top + bandH * i + 6, yb = top + bandH * (i + 1) - 6;
                    float wt = halfBase * (yt - top) / h, wb = halfBase * (yb - top) / h;
                    Path band = new Path();
                    float sx = (1 - k) * 80;
                    band.moveTo(apexX - wt + sx, yt);
                    band.lineTo(apexX + wt + sx, yt);
                    band.lineTo(apexX + wb + sx, yb);
                    band.lineTo(apexX - wb + sx, yb);
                    band.close();
                    int col = mix(GREEN, i % 2 == 0 ? LIME : bg, 0.15f * i);
                    p.setColor(withAlpha(col, k));
                    cc.drawPath(band, p);
                    float textW = Math.max(120, (wt + wb) - 30);
                    float size = i == 0 ? 22 : 28;
                    draw(cc, layout(l.items.get(i).label.replace("*", ""), size, bold, textW, Layout.Alignment.ALIGN_CENTER, 2, 0, on(col)), apexX - textW / 2 + sx, (yt + yb) / 2 - size * 0.7f, k);
                }
            }).draw(c);
    }

    /** The first item in the middle, the rest around it */
    private void orgRadial(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(7, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_CENTER, 64)
            .add(620, 30, (cc, top) -> {
                float cx = W / 2f, cy = top + 300, rad = 230;
                int kids = n - 1;
                for (int i = 0; i < kids; i++) {
                    double a = Math.toRadians(-90 + 360.0 * i / kids);
                    float k = rise(s, 0.35f + i * 0.12f);
                    float kx = cx + (float) Math.cos(a) * rad * k, ky = cy + (float) Math.sin(a) * rad * k;
                    stroke.setStrokeWidth(3);
                    stroke.setColor(withAlpha(soft, k));
                    stroke.setPathEffect(new android.graphics.DashPathEffect(new float[]{10, 10}, s * 30));
                    cc.drawLine(cx, cy, kx, ky, stroke);
                    stroke.setPathEffect(null);
                    node(cc, kx, ky - 20, l.items.get(i + 1), k, false);
                }
                node(cc, cx, cy - 20, l.items.get(0), rise(s, 0.1f), true);
            }).draw(c);
    }

    private void timelineVariant(Canvas c, Line l, float s) {
        switch (vTimeline) {
            case 1: spine(c, l, s); break;
            case 2: staircase(c, l, s); break;
            case 3: road(c, l, s); break;
            default: timeline(c, l, s);
        }
    }

    /** Centre spine, cards alternating left and right */
    private void spine(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        float gap = 140;
        heading(l, s, Layout.Alignment.ALIGN_CENTER, 62)
            .add(gap * n, 40, (cc, top) -> {
                float cx = W / 2f;
                float prog = clamp((s - 0.2f) / (0.3f * n));
                stroke.setStrokeWidth(4);
                stroke.setColor(soft);
                cc.drawLine(cx, top, cx, top + gap * n * prog, stroke);
                for (int i = 0; i < n; i++) {
                    float k = rise(s, 0.3f + i * 0.22f), y = top + gap * i + 20;
                    boolean left = i % 2 == 0;
                    float cw = cx - M - 40, x = left ? M : cx + 40;
                    float slide = (1 - k) * (left ? -60 : 60);
                    p.setColor(withAlpha(i % 2 == 0 ? GREEN : card, k));
                    r.set(x + slide, y, x + cw + slide, y + 104);
                    cc.drawRoundRect(r, 24, 24, p);
                    int fg = i % 2 == 0 ? on(GREEN) : ink;
                    draw(cc, layout(l.items.get(i).label.replace("*", ""), 26, bold, cw - 30, Layout.Alignment.ALIGN_NORMAL, 3, 0, fg), x + 16 + slide, y + 16, k);
                    p.setColor(withAlpha(bg, k));
                    cc.drawCircle(cx, y + 52, 18, p);
                    stroke.setColor(withAlpha(GREEN, k));
                    cc.drawCircle(cx, y + 52, 16, stroke);
                    p.setColor(withAlpha(CORAL, k));
                    cc.drawCircle(cx, y + 52, 7, p);
                }
            }).draw(c);
    }

    /** Steps climbing up to the right */
    private void staircase(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 62)
            .add(600, 40, (cc, top) -> {
                float base = top + 580, stepW = (W - 2 * M) / n, stepH = 480f / n;
                for (int i = 0; i < n; i++) {
                    float k = easeBack(clamp((s - 0.2f - i * 0.18f) / 0.4f));
                    if (k <= 0) continue;
                    float x = M + stepW * i, h = stepH * (i + 1) * clamp(k);
                    int col = mix(GREEN, LIME, i / (float) Math.max(1, n - 1));
                    p.setColor(col);
                    r.set(x + 4, base - h, x + stepW - 4, base);
                    cc.drawRoundRect(r, 14, 14, p);
                    text(cc, String.format(Locale.US, "%02d", i + 1), x + stepW / 2, base - h + 56, 40, black, on(col), clamp(k), Paint.Align.CENTER, stepW);
                    StaticLayout lab = layout(l.items.get(i).label.replace("*", ""), 22, bold, stepW - 8, Layout.Alignment.ALIGN_CENTER, 3, 0, ink);
                    draw(cc, lab, x + 4, base - h - lab.getHeight() - 12, clamp(k));
                }
            }).draw(c);
    }

    /** A winding road with milestone flags */
    private void road(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(5, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_NORMAL, 62)
            .add(640, 30, (cc, top) -> {
                Path roadPath = new Path();
                float y0 = top + 20, y1 = top + 620;
                roadPath.moveTo(W - M - 40, y1);
                roadPath.cubicTo(M - 60, y1 - 120, W + 40, y0 + 330, W / 2f, y0 + 260);
                roadPath.cubicTo(M - 40, y0 + 200, M + 120, y0, W - M - 60, y0);
                PathMeasure pm = new PathMeasure(roadPath, false);
                float prog = ease(clamp((s - 0.15f) / 1.0f));
                Path seg = new Path();
                pm.getSegment(0, pm.getLength() * prog, seg, true);
                stroke.setStrokeWidth(46);
                stroke.setColor(mix(bg, ink, dark ? 0.16f : 0.12f));
                cc.drawPath(seg, stroke);
                stroke.setStrokeWidth(4);
                stroke.setColor(withAlpha(ink, 0.6f));
                stroke.setPathEffect(new android.graphics.DashPathEffect(new float[]{18, 16}, 0));
                cc.drawPath(seg, stroke);
                stroke.setPathEffect(null);
                float[] pos = new float[2];
                for (int i = 0; i < n; i++) {
                    float f = (i + 0.6f) / (n + 0.2f);
                    if (f > prog) break;
                    pm.getPosTan(pm.getLength() * f, pos, null);
                    float k = easeBack(clamp((prog - f) / 0.15f));
                    stroke.setStrokeWidth(4);
                    stroke.setColor(ink);
                    cc.drawLine(pos[0], pos[1], pos[0], pos[1] - 70 * k, stroke);
                    Path flag = new Path();
                    flag.moveTo(pos[0], pos[1] - 70 * k);
                    flag.lineTo(pos[0] + 44 * k, pos[1] - 56 * k);
                    flag.lineTo(pos[0], pos[1] - 42 * k);
                    flag.close();
                    p.setColor(tone(i));
                    cc.drawPath(flag, p);
                    boolean right = pos[0] < W / 2f;
                    float lw = 230;
                    float lx = right ? pos[0] + 54 : pos[0] - 54 - lw;
                    lx = Math.max(16, Math.min(W - 16 - lw, lx));
                    draw(cc, layout(l.items.get(i).label.replace("*", ""), 24, bold, lw, right ? Layout.Alignment.ALIGN_NORMAL : Layout.Alignment.ALIGN_OPPOSITE, 3, 0, ink), lx, pos[1] - 70, clamp(k));
                }
            }).draw(c);
    }

    private void hubVariant(Canvas c, Line l, float s, float t) {
        switch (vHub) {
            case 1: orbitHub(c, l, s, t); break;
            case 2: venn(c, l, s); break;
            default: hub(c, l, s);
        }
    }

    /** Items circling a centre on a tilted orbit */
    private void orbitHub(Canvas c, Line l, float s, float t) {
        int n = Math.max(2, Math.min(6, l.items.size()));
        new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER)
            .add(720, 20, (cc, top) -> {
                float cx = W / 2f, cy = top + 360, rx = 270, ry = 300;
                float k0 = easeBack(clamp(s / 0.45f));
                stroke.setStrokeWidth(2);
                stroke.setColor(faint);
                r.set(cx - rx, cy - ry, cx + rx, cy + ry);
                cc.drawOval(r, stroke);
                p.setShadowLayer(30, 0, 12, withAlpha(0x44000000, clamp(k0)));
                p.setColor(withAlpha(GREEN, clamp(k0)));
                cc.drawCircle(cx, cy, 150 * Math.max(0, k0), p);
                p.clearShadowLayer();
                StaticLayout title = layout(rich(l.main, 36), fitBlock(l.main, black, 38, 4), black, 240, Layout.Alignment.ALIGN_CENTER, 4, headSpacing, on(GREEN));
                draw(cc, title, cx - 120, cy - title.getHeight() / 2f, rise(s, 0.2f));
                float spin = t * 0.12f;
                for (int i = 0; i < n; i++) {
                    float k = easeBack(clamp((s - 0.3f - i * 0.12f) / 0.4f));
                    if (k <= 0) continue;
                    double a = Math.toRadians(-90 + 360.0 * i / n) + spin;
                    float x = cx + (float) Math.cos(a) * rx, y = cy + (float) Math.sin(a) * ry;
                    p.setColor(surface);
                    p.setShadowLayer(16, 0, 6, 0x33000000);
                    cc.drawCircle(x, y, 54 * clamp(k), p);
                    p.clearShadowLayer();
                    icon(cc, l.items.get(i).icon.isEmpty() ? "sparkle" : l.items.get(i).icon, x - 24, y - 24, 48, withAlpha(GREEN, clamp(k)));
                    draw(cc, layout(l.items.get(i).label.replace("*", ""), 22, bold, 170, Layout.Alignment.ALIGN_CENTER, 2, 0, ink), x - 85, y + 60, clamp(k));
                }
            }).draw(c);
    }

    /** Two or three overlapping circles */
    private void venn(Canvas c, Line l, float s) {
        int n = Math.max(2, Math.min(3, l.items.size()));
        heading(l, s, Layout.Alignment.ALIGN_CENTER, 62)
            .add(560, 30, (cc, top) -> {
                float cx = W / 2f, cy = top + 280, rad = 175, d = n == 2 ? 110 : 120;
                for (int i = 0; i < n; i++) {
                    float k = easeBack(clamp((s - 0.2f - i * 0.18f) / 0.45f));
                    if (k <= 0) continue;
                    double a = n == 2 ? Math.toRadians(i == 0 ? 180 : 0) : Math.toRadians(-90 + 120 * i);
                    float x = cx + (float) Math.cos(a) * d, y = cy + (float) Math.sin(a) * d;
                    p.setColor(withAlpha(tone(i), 0.55f));
                    cc.drawCircle(x, y, rad * k, p);
                    float lx = cx + (float) Math.cos(a) * d * 1.75f, ly = cy + (float) Math.sin(a) * d * 1.75f;
                    draw(cc, layout(l.items.get(i).label.replace("*", ""), 26, bold, 190, Layout.Alignment.ALIGN_CENTER, 3, 0, ink), lx - 95, ly - 26, clamp(k));
                }
                String mid0 = l.sub.isEmpty() ? "" : l.sub.replace("*", "");
                if (!mid0.isEmpty()) {
                    float k = rise(s, 0.8f);
                    p.setColor(withAlpha(surface, k));
                    cc.drawCircle(cx, cy, 62 * k, p);
                    draw(cc, layout(mid0, 20, bold, 110, Layout.Alignment.ALIGN_CENTER, 3, 0, luminance(surface) < 0.5f ? ink : 0xFF15161A), cx - 55, cy - 24, k);
                }
            }).draw(c);
    }


    /** Opens the circle the presenter shows through, with a ring and a soft halo */
    private void presenterWindow(Canvas c, float t) {
        float cx = W / 2f, cy = H * PRESENTER_CY;
        float k = easeBack(clamp(t / 0.6f));
        float rad = PRESENTER_R * Math.max(0, k);
        p.setColor(withAlpha(GREEN, 0.18f));
        c.drawCircle(cx, cy, rad + 22 + 4 * (float) Math.sin(t * 2), p);
        c.drawCircle(cx, cy, rad, clear);
        stroke.setStrokeWidth(6);
        stroke.setColor(GREEN);
        c.drawCircle(cx, cy, rad + 3, stroke);
    }

    /* ---------- topic illustrations (drawn by AI in the video's colours) ---------- */

    private final Paint imgPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

    private void picture(Canvas c, Bitmap b, RectF dst, float zoom, float a) {
        imgPaint.setAlpha((int) (255 * clamp(a)));
        float sw = b.getWidth() / zoom, sh = b.getHeight() / zoom;
        android.graphics.Rect src = new android.graphics.Rect((int) ((b.getWidth() - sw) / 2), (int) ((b.getHeight() - sh) / 2), (int) ((b.getWidth() + sw) / 2), (int) ((b.getHeight() + sh) / 2));
        c.drawBitmap(b, src, dst, imgPaint);
    }

    /** A line with its own illustration: card, circle, full-bleed or tilted print, chosen per video */
    private void illustration(Canvas c, Line l, float s, float t) {
        Bitmap b = l.image;
        if (b == null) {
            statement(c, l, s);
            return;
        }
        float zoom = 1f + 0.08f * clamp(s / 4f);
        Stack st = new Stack().tag(l.kicker, rise(s, 0), Layout.Alignment.ALIGN_CENTER);
        switch (vIllus) {
            case 1: { // circle with a turning dashed ring, gently bobbing
                st.add(600, 10, (cc, top) -> {
                    float k = easeBack(clamp(s / 0.5f));
                    float cx = W / 2f, cy = top + 300 + 8 * (float) Math.sin(t * 1.6), rad = 260 * Math.max(0, k);
                    stroke.setStrokeWidth(4);
                    stroke.setColor(GREEN);
                    stroke.setPathEffect(new android.graphics.DashPathEffect(new float[]{24, 18}, t * 40));
                    cc.drawCircle(cx, cy, rad + 22, stroke);
                    stroke.setPathEffect(null);
                    int save = cc.save();
                    Path clip = new Path();
                    clip.addCircle(cx, cy, Math.max(1, rad), Path.Direction.CW);
                    cc.clipPath(clip);
                    r.set(cx - 270, cy - 270, cx + 270, cy + 270);
                    picture(cc, b, r, zoom, clamp(k));
                    cc.restoreToCount(save);
                });
                break;
            }
            case 2: { // full width, fading into the background at the bottom
                st.add(W - 40, 0, (cc, top) -> {
                    float k = ease(clamp(s / 0.6f));
                    r.set(20, top, W - 20, top + W - 40);
                    int save = cc.save();
                    cc.clipRect(20, top, W - 20, top + (W - 40) * k);
                    picture(cc, b, r, zoom, 1);
                    cc.restoreToCount(save);
                    p.setShader(new LinearGradient(0, top + (W - 40) * 0.6f, 0, top + W - 40, bg & 0x00FFFFFF, bg, Shader.TileMode.CLAMP));
                    cc.drawRect(0, top + (W - 40) * 0.6f, W, top + W - 38, p);
                    p.setShader(null);
                });
                break;
            }
            case 3: { // a tilted print dropping in
                st.add(640, 10, (cc, top) -> {
                    float k = easeBack(clamp(s / 0.55f));
                    if (k <= 0) return;
                    float cx = W / 2f, cy = top + 300 - (1 - clamp(k)) * 200;
                    int save = cc.save();
                    cc.rotate(-3, cx, cy);
                    p.setShadowLayer(30, 0, 16, 0x55000000);
                    p.setColor(surface);
                    r.set(cx - 270, cy - 270, cx + 270, cy + 330);
                    cc.drawRoundRect(r, 14, 14, p);
                    p.clearShadowLayer();
                    r.set(cx - 248, cy - 248, cx + 248, cy + 248);
                    picture(cc, b, r, zoom, clamp(k));
                    cc.restoreToCount(save);
                });
                break;
            }
            default: { // rounded card revealed top to bottom, slow push-in
                st.add(580, 10, (cc, top) -> {
                    float k = ease(clamp(s / 0.55f));
                    float x0 = (W - 560) / 2f;
                    r.set(x0, top, x0 + 560, top + 560);
                    p.setShadowLayer(34, 0, 18, withAlpha(0x55000000, k));
                    p.setColor(withAlpha(surface, k));
                    cc.drawRoundRect(r, 40, 40, p);
                    p.clearShadowLayer();
                    int save = cc.save();
                    Path clip = new Path();
                    RectF reveal = new RectF(x0, top, x0 + 560, top + 560 * k);
                    clip.addRoundRect(reveal, 40, 40, Path.Direction.CW);
                    cc.clipPath(clip);
                    r.set(x0, top, x0 + 560, top + 560);
                    picture(cc, b, r, zoom, 1);
                    cc.restoreToCount(save);
                });
            }
        }
        st.text(l.main.isEmpty() ? l.say : l.main, 64, black, ink, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.25f), 36)
            .text(l.sub, 34, medium, soft, Layout.Alignment.ALIGN_CENTER, 2, rise(s, 0.4f), 14)
            .draw(c);
    }

    /* ---------- background ornaments, one per video ---------- */

    private void ornament(Canvas c, float t) {
        int col = dark ? 0x14FFFFFF : withAlpha(GREEN, 0.10f);
        switch (vOrnament) {
            case 1: { // slow concentric rings off the corner
                stroke.setStrokeWidth(2);
                stroke.setColor(col);
                for (int i = 1; i <= 7; i++) {
                    float rr = 120 * i + 20 * (float) Math.sin(t * 0.4 + i);
                    c.drawCircle(W * 1.05f, H * 0.12f, rr, stroke);
                }
                break;
            }
            case 2: { // diagonal hatching drifting
                stroke.setStrokeWidth(2);
                stroke.setColor(col);
                float off = (t * 12) % 48;
                for (float x = -H; x < W + H; x += 48) c.drawLine(x + off, 0, x + off + H * 0.6f, H, stroke);
                break;
            }
            case 3: { // graph paper
                stroke.setStrokeWidth(1);
                stroke.setColor(col);
                for (float x = 0; x <= W; x += 40) c.drawLine(x, 0, x, H, stroke);
                for (float y = 0; y <= H; y += 40) c.drawLine(0, y, W, y, stroke);
                break;
            }
            case 4: { // floating bokeh
                java.util.Random rnd = new java.util.Random(7);
                for (int i = 0; i < 16; i++) {
                    float x = rnd.nextFloat() * W, sp = 10 + rnd.nextFloat() * 20, rr = 12 + rnd.nextFloat() * 46;
                    float y = (rnd.nextFloat() * H - t * sp) % H;
                    if (y < 0) y += H;
                    p.setColor(withAlpha(i % 3 == 0 ? LIME : GREEN, dark ? 0.10f : 0.08f));
                    c.drawCircle(x, y, rr, p);
                }
                break;
            }
            case 5: { // one big outline shape turning slowly
                c.save();
                c.rotate(t * 4, W * 0.75f, H * 0.3f);
                stroke.setStrokeWidth(3);
                stroke.setColor(col);
                r.set(W * 0.75f - 260, H * 0.3f - 260, W * 0.75f + 260, H * 0.3f + 260);
                c.drawRoundRect(r, 90, 90, stroke);
                c.restore();
                break;
            }
            default: // fine dot grid
                p.setColor(dark ? 0x0FFFFFFF : withAlpha(GREEN, 0.10f));
                for (float y = 24; y < H; y += 32) for (float x = 24; x < W; x += 32) c.drawCircle(x, y, 1.3f, p);
        }
    }

    /* ---------- drawing helpers ---------- */

    private void tile(Canvas c, float x, float y, float size, String icon, float a) {
        tileColored(c, x, y, size, icon, a, tileTop, tileBottom);
    }

    private void tileColored(Canvas c, float x, float y, float size, String icon, float a, int top, int bottom) {
        if (a <= 0) return;
        p.setShadowLayer(18, 0, 10, withAlpha(0x66000000, a));
        p.setShader(new LinearGradient(x, y, x + size * 0.4f, y + size, withAlpha(top, a), withAlpha(bottom, a), Shader.TileMode.CLAMP));
        r.set(x, y, x + size, y + size);
        c.drawRoundRect(r, size * 0.26f, size * 0.26f, p);
        p.setShader(null);
        p.clearShadowLayer();
        icon(c, icon, x + size * 0.25f, y + size * 0.25f, size * 0.5f, withAlpha(tileIcon, a));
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
        int save = a < 1 ? c.save() : -1;
        if (a < 1) enter(c, x, y, a);
        c.drawText(shown, x, y + (1 - a) * 24, tp);
        if (save >= 0) c.restoreToCount(save);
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

    /**
     * Text that always fits its box: if the words would be cut off ("Softwa...") or a word would break
     * across lines, the size steps down until everything fits (down to about half, then it ellipsizes).
     */
    private StaticLayout layout(CharSequence s, float size, Typeface tf, float w, Layout.Alignment align, int maxLines, float spacing, int color) {
        int width = (int) Math.max(10, w);
        float min = Math.max(14, size * 0.5f);
        String plain = s.toString();
        String[] words = plain.trim().split("\\s+");
        for (float sz = size; ; sz = Math.max(min, sz * 0.9f)) {
            TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            t.setTypeface(tf);
            t.setTextSize(sz);
            t.setLetterSpacing(spacing);
            t.setColor(color);
            if (s instanceof android.text.Spanned && sz != size) {
                // Accent spans keep their own sizes relative to the text, so scale those too
                android.text.SpannableString sp = new android.text.SpannableString(s);
                for (android.text.style.AbsoluteSizeSpan a : sp.getSpans(0, sp.length(), android.text.style.AbsoluteSizeSpan.class)) {
                    int st = sp.getSpanStart(a), en = sp.getSpanEnd(a), fl = sp.getSpanFlags(a);
                    sp.removeSpan(a);
                    sp.setSpan(new android.text.style.AbsoluteSizeSpan((int) (a.getSize() * sz / size)), st, en, fl);
                }
                s = sp;
                size = sz;
            }
            StaticLayout l = StaticLayout.Builder.obtain(s, 0, s.length(), t, width)
                .setAlignment(align).setLineSpacing(0, 0.98f).setMaxLines(maxLines).setEllipsize(TextUtils.TruncateAt.END).build();
            boolean cut = l.getLineCount() > 0 && l.getEllipsisCount(l.getLineCount() - 1) > 0;
            boolean broken = false;
            for (String word : words) if (t.measureText(word) > width) { broken = true; break; }
            if ((!cut && !broken) || sz <= min) return l;
        }
    }

    private void draw(Canvas c, StaticLayout l, float x, float y, float a) {
        if (a <= 0) return;
        int save = a < 1 ? c.saveLayerAlpha(0, 0, W, H, (int) (255 * a)) : c.save();
        if (a < 1) enter(c, x + l.getWidth() / 2f, y + l.getHeight() / 2f, a);
        c.translate(x, y);
        l.draw(c);
        c.restoreToCount(save);
    }

    /** How text arrives in this video: rise (default), slide from the left or right, or pop */
    private void enter(Canvas c, float cx, float cy, float a) {
        switch (vEntry) {
            case 1: c.translate(-(1 - a) * 70, 0); break;
            case 2: c.translate((1 - a) * 70, 0); break;
            case 3: {
                float sc = 0.82f + 0.18f * a;
                c.scale(sc, sc, cx, cy);
                break;
            }
            default:
        }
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
        if (cutIns) for (int i = 0; i < lines.size(); i++) if (tUs >= lines.get(i).startUs && tUs < lines.get(i).endUs) return i;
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
        return ease(clamp((s - delay * 0.7f * sTempo) / (0.3f * sTempo)));
    }

    private static float clamp(float v) {
        return Math.max(0f, Math.min(1f, v));
    }

    private static float ease(float x) {
        switch (sEase) {
            case 1: return 1 - (float) Math.pow(1 - x, 5); // snappy
            case 2: return x >= 1 ? 1 : 1 - (float) Math.pow(2, -10 * x); // expo
            default: return 1 - (1 - x) * (1 - x) * (1 - x);
        }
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
