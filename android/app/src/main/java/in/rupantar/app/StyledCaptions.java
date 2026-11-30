package in.rupantar.app;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.TextPaint;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Captions in the creator's font pairing, timed word by word:
 * - one to three big words at a time, outlined so they read over any picture
 * - the word being said lights up in the accent colour (or on an accent box, for highlight pairings)
 * - the word that carries the meaning is set in the accent font, larger, in the accent colour
 * - each sentence comes in its own way (pop, rise or stamp) and may move to a new spot
 *   (lower third, lower middle, left, right, top, middle), never over the face.
 */
final class StyledCaptions {
    static final int W = 1080, H = 1920;
    private static final String[] MOTIONS = {"pop", "rise", "stamp"};

    /** The face at a moment of the finished clip: {x, y, height} as shares of the frame, or null */
    interface FaceAt {
        float[] at(long clipUs);
    }

    /** One font pairing: main and accent fonts, with how they're set */
    static final class Faces {
        final Typeface display, accent;
        final float spacing, accentScale;
        final boolean boxActive;
        /** Neat, light captions: no outline, smaller, the key word framed by a thin accent box */
        final boolean minimal;

        Faces(AssetManager assets, JSONObject fonts) {
            JSONObject indic = fonts == null ? null : fonts.optJSONObject("indic");
            Typeface fallback = FormulaOverlays.inter(assets, 850);
            display = fonts == null ? fallback : KeynoteRenderer.build(assets, fonts.optJSONObject("display"), indic == null ? null : indic.optJSONObject("display"), fallback);
            Typeface acc = fonts == null ? null : KeynoteRenderer.build(assets, fonts.optJSONObject("accent"), indic == null ? null : (indic.optJSONObject("accent") != null ? indic.optJSONObject("accent") : indic.optJSONObject("display")), null);
            accent = acc != null ? acc : display;
            spacing = fonts == null ? -0.02f : (float) Math.max(-0.05, Math.min(0.06, fonts.optDouble("spacing", -0.02)));
            accentScale = fonts != null && fonts.optBoolean("minimal", false) ? 1f : fonts == null ? 1.22f : (float) Math.max(1.1, Math.min(1.4, fonts.optDouble("accentScale", 1.12) + 0.12));
            boxActive = fonts != null && fonts.optBoolean("highlight", false);
            minimal = fonts != null && fonts.optBoolean("minimal", false);
        }
    }

    /** Fonts, colours and caption plans, shared by every piece of the clip */
    static final class Look {
        /** One pairing, or a few that take turns by sentence */
        final Faces[] faces;
        final int accentColor, boxText;
        final List<FormulaOverlays.Cap> caps;
        final boolean animate, smartPlace, top;
        // Where the video's own captions sit (share of the frame height), so ours stay above them; 0.85 if unknown
        float ownCaptionsY = 0.85f;
        final List<long[]> pictureWindows;
        final Map<Integer, Plan> plans = new HashMap<>();
        final Map<Integer, Integer> sentenceSpot = new HashMap<>();
        final int[] sentenceOf;

        /** From the caption editor: pairings and colour sets by name, for captions that set their own */
        final Map<String, Faces> facesByType = new HashMap<>();
        final Map<String, Integer> accentByPalette = new HashMap<>();

        Look(AssetManager assets, JSONObject look, List<FormulaOverlays.Cap> caps, boolean animate, boolean smartPlace, List<long[]> pictureWindows, boolean top, JSONObject doc) {
            List<Faces> fs = new ArrayList<>();
            fs.add(new Faces(assets, look == null ? null : look.optJSONObject("fonts")));
            org.json.JSONArray mix = look == null ? null : look.optJSONArray("mix");
            for (int i = 0; mix != null && i < mix.length() && fs.size() < 3; i++) {
                JSONObject m = mix.optJSONObject(i);
                if (m != null && m.optJSONObject("fonts") != null) fs.add(new Faces(assets, m.optJSONObject("fonts")));
            }
            faces = fs.toArray(new Faces[0]);

            accentColor = accentOf(look == null ? null : look.optJSONObject("palette"));
            JSONObject docFaces = doc == null ? null : doc.optJSONObject("faces");
            if (docFaces != null) {
                for (java.util.Iterator<String> it = docFaces.keys(); it.hasNext(); ) {
                    String k = it.next();
                    facesByType.put(k, new Faces(assets, docFaces.optJSONObject(k)));
                }
            }
            JSONObject docPals = doc == null ? null : doc.optJSONObject("palettes");
            if (docPals != null) {
                for (java.util.Iterator<String> it = docPals.keys(); it.hasNext(); ) {
                    String k = it.next();
                    accentByPalette.put(k, accentOf(docPals.optJSONObject(k)));
                }
            }
            boxText = luminance(accentColor) > 0.55f ? 0xFF0D0D11 : Color.WHITE;

            this.caps = caps;
            this.animate = animate;
            this.smartPlace = smartPlace;
            this.top = top;
            this.pictureWindows = pictureWindows;
            sentenceOf = new int[caps.size()];
            int sn = -1;
            for (int i = 0; i < caps.size(); i++) {
                if (i == 0 || caps.get(i).sentence) sn++;
                sentenceOf[i] = Math.max(0, sn);
            }
        }

        /** The most colourful of a palette's accents that's bright enough to read on video; else warm yellow */
        static int accentOf(JSONObject pal) {
            int pick = 0xFFFFD84D;
            float best = 0.35f;
            for (String k : new String[]{"a1", "a2", "a3"}) {
                int col = parse(pal, k, 0);
                if (col == 0 || luminance(col) < 0.22f) continue;
                float[] hsv = new float[3];
                Color.colorToHSV(col, hsv);
                float score = hsv[1] * (0.6f + 0.4f * hsv[2]);
                if (score > best) {
                    best = score;
                    pick = col;
                }
            }
            return pick;
        }

        private static int parse(JSONObject pal, String key, int fallback) {
            try {
                return pal == null ? fallback : Color.parseColor(pal.optString(key, ""));
            } catch (Exception e) {
                return fallback;
            }
        }

        static float luminance(int c) {
            return (0.2126f * Color.red(c) + 0.7152f * Color.green(c) + 0.0722f * Color.blue(c)) / 255f;
        }
    }

    static final class Token {
        final String text;
        final Typeface face;
        final float size;
        final boolean key;
        float x, baseline, width;
        int line;
        long startUs, endUs, appearUs;

        Token(String text, Typeface face, float size, boolean key) {
            this.text = text;
            this.face = face;
            this.size = size;
            this.key = key;
        }
    }

    static final class Plan {
        final List<Token> tokens = new ArrayList<>();
        String motion = "pop";
        Faces face;
        int accent, boxText;
    }

    /* Spots: centre Y (share of height), left edge, width, alignment (-1 left, 0 centre, 1 right).
       Every spot ends by x=970, clear of the like / comment / share buttons down the right edge of
       YouTube Shorts, Reels and TikTok (the platform safe area, as in Ghost Editor's caption placer). */
    private static final float[][] SPOTS = {
        {0.72f, 110, 860, 0},  // 0 lower third
        {0.62f, 110, 860, 0},  // 1 lower middle
        {0.22f, 110, 860, 0},  // 2 top
        {0.66f, 64, 700, -1},  // 3 left
        {0.66f, 250, 700, 1},  // 4 right
        {0.50f, 110, 860, 0},  // 5 middle
        {0.31f, 110, 860, 0},  // 6 upper, under the hook card: when the video has its own captions below
        {0.13f, 110, 860, 0},  // 7 very top: above the face when the video has its own captions below
    };
    // With the video's own captions at the bottom, ours stay in the top half, clear of the face
    // Very top first: in a talking-head Short that is above the face. In a close-up the face fills the top,
    // so then just under the chin, still above the video's own captions
    private static final int[] TOP_ORDER = {7, 6, 1, 0, 5};
    // By sentence: mostly the lower third, moving now and then
    private static final int[] ORDER = {0, 0, 3, 1, 0, 4, 2, 0, 5, 1};

    static final class Overlay extends FormulaOverlays.Timed {
        private final Look look;
        private final FaceAt face;
        private final float bandCentreY;
        private final Bitmap[] frames = new Bitmap[2];
        private int flip;
        private final TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final Paint box = new Paint(Paint.ANTI_ALIAS_FLAG);
        private static final Bitmap EMPTY = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);

        Overlay(Look look, FaceAt face, float bandCentreY, long offsetUs) {
            super(offsetUs, 0f, 0f);
            this.look = look;
            this.face = face;
            this.bandCentreY = bandCentreY;
        }

        @Override
        Bitmap at(long t) {
            int ci = -1;
            for (int i = 0; i < look.caps.size(); i++) {
                FormulaOverlays.Cap c = look.caps.get(i);
                if (t >= c.startUs - 40_000 && t < c.endUs) { ci = i; break; }
            }
            if (ci < 0) return EMPTY;
            Plan plan = plan(ci, t);
            if (frames[0] == null) {
                frames[0] = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
                frames[1] = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
            }
            flip ^= 1;
            Bitmap b = frames[flip];
            b.eraseColor(Color.TRANSPARENT);
            Canvas c = new Canvas(b);
            FormulaOverlays.Cap cap = look.caps.get(ci);
            // A quick fade only when silence follows; back-to-back captions simply swap
            boolean nextFollows = ci + 1 < look.caps.size() && look.caps.get(ci + 1).startUs - cap.endUs < 100_000;
            float out = nextFollows ? 1 : Math.max(0, Math.min(1, (cap.endUs - t) / 120_000f));
            for (Token tk : plan.tokens) draw(c, tk, t, plan.motion, plan.face, plan.accent, plan.boxText, out);
            return b;
        }

        private Plan plan(int ci, long t) {
            int key = ci * 2 + (bandCentreY > 0 ? 1 : 0);
            Plan p = look.plans.get(key);
            if (p == null) {
                p = layout(ci, spotFor(ci, t));
                look.plans.put(key, p);
            }
            return p;
        }

        /** One spot per sentence, chosen when the sentence starts, so captions don't jump word to word */
        private int spotFor(int ci, long t) {
            if (bandCentreY > 0 && !look.top) return -1;
            int sn = look.sentenceOf[ci];
            Integer known = look.sentenceSpot.get(sn);
            if (known != null) return known;
            // Where the face is over the next couple of seconds, not just this instant
            RectF faceBox = null;
            for (long dt = 0; face != null && dt <= 1_600_000; dt += 400_000) {
                float[] f = face.at(t + dt);
                if (f == null || f[2] <= 0.02f) continue;
                float fhPx = f[2] * H, fwPx = fhPx * 0.85f;
                RectF r = new RectF(f[0] * W - fwPx * 0.8f, f[1] * H - fhPx * 0.75f, f[0] * W + fwPx * 0.8f, f[1] * H + fhPx * 1.05f);
                if (faceBox == null) faceBox = r; else faceBox.union(r);
            }
            if (look.top) {
                int spot = 7;
                float limit = look.ownCaptionsY * H - 60; // our captions end above the video's own
                boolean found = false;
                for (int s : TOP_ORDER) {
                    float[] sp = SPOTS[s];
                    RectF r = new RectF(sp[1], sp[0] * H - 130, sp[1] + sp[2], sp[0] * H + 130);
                    if (r.bottom > limit) continue;
                    if (faceBox == null || !RectF.intersects(r, faceBox)) {
                        spot = s;
                        found = true;
                        break;
                    }
                }
                // Nothing fully clear: the spot that covers the least of the face
                if (!found && faceBox != null) {
                    float least = Float.MAX_VALUE;
                    for (int s : TOP_ORDER) {
                        float[] sp = SPOTS[s];
                        RectF r = new RectF(sp[1], sp[0] * H - 130, sp[1] + sp[2], sp[0] * H + 130);
                        if (r.bottom > limit) continue;
                        RectF o = new RectF();
                        float cover = o.setIntersect(r, faceBox) ? o.width() * o.height() : 0;
                        if (cover < least) { least = cover; spot = s; }
                    }
                }
                look.sentenceSpot.put(sn, spot);
                return spot;
            }
            // A picture coming up: stay low while it's on screen
            for (long[] w : look.pictureWindows) if (t >= w[0] - 300_000 && t <= w[1]) return 0;
            int spot = 0;
            boolean found = false;
            if (look.smartPlace) {
                for (int k = 0; k < ORDER.length; k++) {
                    int s = ORDER[(sn + k) % ORDER.length];
                    if (s == 2 && t < 3_200_000) continue; // the hook card is up top at the start
                    float[] sp = SPOTS[s];
                    RectF r = new RectF(sp[1], sp[0] * H - 130, sp[1] + sp[2], sp[0] * H + 130);
                    if (faceBox == null || !RectF.intersects(r, faceBox)) {
                        spot = s;
                        found = true;
                        break;
                    }
                }
                // A close-up fills every spot: go to whichever edge is farther from the face
                if (!found && faceBox != null) spot = faceBox.centerY() > H * 0.5f ? 7 : 0;
            }
            look.sentenceSpot.put(sn, spot);
            return spot;
        }

        private Plan layout(int ci, int spot) {
            FormulaOverlays.Cap cap = look.caps.get(ci);
            String[] words = cap.words != null ? cap.words : cap.text.trim().split("\\s+");
            int key = keyWord(words);
            Plan plan = new Plan();
            // Mixed pairings change at each new sentence; a caption set in the editor keeps its own
            Faces fc = cap.type != null && look.facesByType.containsKey(cap.type) ? look.facesByType.get(cap.type) : look.faces[look.sentenceOf[ci] % look.faces.length];
            plan.motion = cap.motion != null ? cap.motion : fc.minimal ? "rise" : MOTIONS[look.sentenceOf[ci] % MOTIONS.length];
            plan.face = fc;
            plan.accent = cap.palette != null && look.accentByPalette.containsKey(cap.palette) ? look.accentByPalette.get(cap.palette) : look.accentColor;
            plan.boxText = Look.luminance(plan.accent) > 0.55f ? 0xFF0D0D11 : Color.WHITE;
            if (cap.key != -2) key = cap.key < words.length ? cap.key : -1;

            float x0, width, align, centreY;
            if (cap.px >= 0) {
                // Placed by hand: the point is the block's centre, left edge or right edge
                align = cap.align;
                width = 880;
                float ax = cap.px * W;
                x0 = align < 0 ? ax : align > 0 ? ax - width : ax - width / 2;
                x0 = Math.max(30, Math.min(W - 30 - width, x0));
                centreY = cap.py * H;
            } else if (spot < 0) {
                x0 = 80;
                width = 920;
                align = 0;
                centreY = bandCentreY;
            } else {
                float[] sp = SPOTS[spot];
                centreY = sp[0] * H;
                x0 = sp[1];
                width = sp[2];
                align = sp[3];
            }

            // Big words: as large as fits, on one line where possible, two at most
            float base = (fc.minimal ? 80 : 104) * cap.scale;
            for (int attempt = 0; attempt < 8; attempt++) {
                plan.tokens.clear();
                int line = 0;
                float lineW = 0;
                for (int i = 0; i < words.length; i++) {
                    boolean k = i == key;
                    Typeface f = k ? fc.accent : fc.display;
                    float size = k ? base * fc.accentScale : base;
                    Token tk = new Token(words[i], f, size, k);
                    paint.setTypeface(f);
                    paint.setTextSize(size);
                    paint.setLetterSpacing(k ? 0 : fc.spacing);
                    tk.width = paint.measureText(tk.text) + (fc.boxActive || (fc.minimal && k) ? size * 0.3f : 0);
                    if (lineW > 0 && lineW + gap(base) + tk.width > width) {
                        line++;
                        lineW = 0;
                    }
                    tk.line = line;
                    lineW += (lineW > 0 ? gap(base) : 0) + tk.width;
                    plan.tokens.add(tk);
                }
                boolean tooWide = false;
                for (Token tk : plan.tokens) tooWide |= tk.width > width;
                if (line <= 1 && !tooWide) break;
                base *= 0.88f;
            }

            int lines = plan.tokens.isEmpty() ? 0 : plan.tokens.get(plan.tokens.size() - 1).line + 1;
            float[] heights = new float[lines];
            float total = 0;
            for (Token tk : plan.tokens) heights[tk.line] = Math.max(heights[tk.line], tk.size * 1.04f);
            for (float h : heights) total += h;
            float y = Math.max(60, Math.min(H - 80 - total, centreY - total / 2));
            for (int l = 0; l < lines; l++) {
                float rowW = 0;
                int n = 0;
                for (Token tk : plan.tokens) if (tk.line == l) { rowW += tk.width; n++; }
                rowW += gap(base) * Math.max(0, n - 1);
                float x = align < 0 ? x0 : align > 0 ? x0 + width - rowW : x0 + (width - rowW) / 2;
                float baseline = y + heights[l] * 0.80f;
                for (Token tk : plan.tokens) {
                    if (tk.line != l) continue;
                    tk.x = x;
                    tk.baseline = baseline;
                    x += tk.width + gap(base);
                }
                y += heights[l];
            }
            // Word timing: from the voice when known, else spread evenly
            for (int i = 0; i < plan.tokens.size(); i++) {
                Token tk = plan.tokens.get(i);
                tk.startUs = cap.wordUs != null && i < cap.wordUs.length
                    ? cap.wordUs[i]
                    : cap.startUs + (cap.endUs - cap.startUs) * i / Math.max(1, plan.tokens.size());
            }
            for (int i = 0; i < plan.tokens.size(); i++) {
                Token tk = plan.tokens.get(i);
                tk.endUs = i + 1 < plan.tokens.size() ? plan.tokens.get(i + 1).startUs : cap.endUs;
                // The whole caption comes in together (a quick ripple across the words), so it can be read at once
                tk.appearUs = cap.startUs + i * 30_000L;
            }
            return plan;
        }

        private float gap(float base) {
            return base * 0.24f;
        }

        private void draw(Canvas c, Token tk, long t, String motion, Faces fc, int accent, int boxText, float out) {
            long since = t - (tk.appearUs - 40_000);
            if (since < 0) return;
            float k = "none".equals(motion) ? 1 : Math.min(1, since / 180_000f);
            // The word being said lights up, a touch early so the eye arrives with the voice
            boolean active = look.animate && t >= tk.startUs - 60_000 && t < tk.endUs - 30_000;
            float scale = 1, dy = 0;
            switch (motion) {
                case "rise":
                    dy = (1 - ease(k)) * 40;
                    break;
                case "stamp":
                    scale = 1.45f - 0.45f * ease(k);
                    break;
                default:
                    scale = 0.62f + 0.38f * backOut(k);
            }
            if (active && !fc.minimal) scale *= tk.key ? 1.08f : 1.05f;
            int alpha = Math.round(255 * Math.min(1, k * 1.8f) * out);
            if (alpha <= 0) return;

            paint.setTypeface(tk.face);
            paint.setTextSize(tk.size);
            paint.setLetterSpacing(tk.key ? 0 : fc.spacing);
            float pad = fc.boxActive || (fc.minimal && tk.key) ? tk.size * 0.15f : 0;
            float cx = tk.x + tk.width / 2, cy = tk.baseline - tk.size * 0.35f;
            int save = c.save();
            c.translate(0, dy);
            c.scale(scale, scale, cx, cy);
            boolean boxed = fc.boxActive && active;
            if (fc.minimal) {
                // Clean type on a soft shadow; words light up as they're said, the rest wait half-lit
                boolean said = !look.animate || t >= tk.startUs - 60_000;
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(Color.WHITE);
                paint.setAlpha(Math.round(alpha * (said ? 1f : 0.55f)));
                paint.setShadowLayer(tk.size * 0.22f, 0, tk.size * 0.04f, 0xAA000000);
                c.drawText(tk.text, tk.x + pad, tk.baseline, paint);
                if (tk.key) {
                    // A thin frame with two handles, like a selected word
                    float sw = Math.max(2.5f, tk.size * 0.035f);
                    RectF r = new RectF(tk.x, tk.baseline - tk.size * 0.86f, tk.x + tk.width, tk.baseline + tk.size * 0.24f);
                    box.setStyle(Paint.Style.STROKE);
                    box.setStrokeWidth(sw);
                    box.setColor(accent);
                    box.setAlpha(alpha);
                    c.drawRect(r, box);
                    box.setStyle(Paint.Style.FILL);
                    c.drawCircle(r.left, r.top, sw * 2.4f, box);
                    c.drawCircle(r.right, r.bottom, sw * 2.4f, box);
                }
                paint.clearShadowLayer();
            } else if (boxed) {
                box.setColor(accent);
                box.setAlpha(alpha);
                c.drawRoundRect(new RectF(tk.x, tk.baseline - tk.size * 0.84f, tk.x + tk.width, tk.baseline + tk.size * 0.22f), tk.size * 0.16f, tk.size * 0.16f, box);
                paint.setStyle(Paint.Style.FILL);
                paint.clearShadowLayer();
                paint.setColor(boxText);
                paint.setAlpha(alpha);
                c.drawText(tk.text, tk.x + pad, tk.baseline, paint);
            } else {
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeJoin(Paint.Join.ROUND);
                paint.setStrokeWidth(tk.size * 0.15f);
                paint.clearShadowLayer();
                paint.setColor(0xF0060608);
                paint.setAlpha(Math.round(alpha * 0.92f));
                c.drawText(tk.text, tk.x + pad, tk.baseline, paint);
                paint.setStyle(Paint.Style.FILL);
                // The word being said lights up; the key word always carries the accent
                paint.setColor(tk.key || (active && !fc.boxActive) ? accent : Color.WHITE);
                paint.setAlpha(alpha);
                paint.setShadowLayer(tk.size * 0.14f, 0, tk.size * 0.05f, 0x99000000);
                c.drawText(tk.text, tk.x + pad, tk.baseline, paint);
            }
            c.restoreToCount(save);
        }

        private static float ease(float x) {
            return 1 - (1 - x) * (1 - x) * (1 - x);
        }

        private static float backOut(float x) {
            float c1 = 1.70158f, c3 = c1 + 1;
            return 1 + c3 * (float) Math.pow(x - 1, 3) + c1 * (float) Math.pow(x - 1, 2);
        }
    }

    /** The word that carries the meaning: the longest of five or more letters; else the last of three */
    static int keyWord(String[] words) {
        int best = -1, len = 4;
        for (int i = 0; i < words.length; i++) {
            int letters = 0;
            for (char ch : words[i].toCharArray()) if (Character.isLetterOrDigit(ch)) letters++;
            if (letters > len) {
                len = letters;
                best = i;
            }
        }
        if (best < 0 && words.length >= 3) best = words.length - 1;
        return best;
    }
}
