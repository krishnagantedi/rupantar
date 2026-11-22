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
 * Captions in the creator's font pairing. Most words in the display font in white; the word that
 * carries the meaning in the accent font and colour, sometimes on a highlight. Words pop in as
 * they're said. Each caption picks its own spot (bottom, lower middle, top, left, right, middle)
 * where it doesn't cover the face, so the frame keeps changing without hiding the speaker.
 */
final class StyledCaptions {
    static final int W = 1080, H = 1920;

    /** The face at a moment of the finished clip: {x, y, height} as shares of the frame, or null */
    interface FaceAt {
        float[] at(long clipUs);
    }

    /** Fonts, colours and per-caption plans, shared by every piece of the clip */
    static final class Look {
        final Typeface display, accent;
        final float spacing, accentScale;
        final boolean highlightPairing;
        final int accentColor, highlightText;
        final List<FormulaOverlays.Cap> caps;
        final boolean animate, smartPlace;
        final List<long[]> pictureWindows;
        final Map<Integer, Plan> plans = new HashMap<>();

        Look(AssetManager assets, JSONObject look, List<FormulaOverlays.Cap> caps, boolean animate, boolean smartPlace, List<long[]> pictureWindows) {
            JSONObject fonts = look == null ? null : look.optJSONObject("fonts");
            JSONObject indic = fonts == null ? null : fonts.optJSONObject("indic");
            Typeface fallback = FormulaOverlays.inter(assets, 800);
            display = fonts == null ? fallback : KeynoteRenderer.build(assets, fonts.optJSONObject("display"), indic == null ? null : indic.optJSONObject("display"), fallback);
            Typeface acc = fonts == null ? null : KeynoteRenderer.build(assets, fonts.optJSONObject("accent"), indic == null ? null : (indic.optJSONObject("accent") != null ? indic.optJSONObject("accent") : indic.optJSONObject("display")), null);
            accent = acc != null ? acc : display;
            spacing = fonts == null ? -0.02f : (float) Math.max(-0.05, Math.min(0.08, fonts.optDouble("spacing", -0.02)));
            accentScale = fonts == null ? 1.1f : (float) Math.max(0.9, Math.min(1.3, fonts.optDouble("accentScale", 1.1)));
            highlightPairing = fonts != null && fonts.optBoolean("highlight", false);

            // The accent colour must read on a real video: take the palette's strongest colour that isn't too dark
            JSONObject pal = look == null ? null : look.optJSONObject("palette");
            int a1 = parse(pal, "a1", 0xFFFF6B5B), a2 = parse(pal, "a2", 0xFFFFC857);
            int pick = luminance(a1) > 0.16f ? a1 : (luminance(a2) > 0.16f ? a2 : 0xFFFF6B5B);
            accentColor = pick;
            highlightText = luminance(pick) > 0.55f ? 0xFF0D0D11 : Color.WHITE;

            this.caps = caps;
            this.animate = animate;
            this.smartPlace = smartPlace;
            this.pictureWindows = pictureWindows;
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

    /** One word, laid out */
    static final class Token {
        final String text;
        final Typeface face;
        final float size;
        final boolean key, highlight;
        float x, baseline, width;
        long startUs;

        Token(String text, Typeface face, float size, boolean key, boolean highlight) {
            this.text = text;
            this.face = face;
            this.size = size;
            this.key = key;
            this.highlight = highlight;
        }
    }

    /** One caption, laid out in its chosen spot */
    static final class Plan {
        final List<Token> tokens = new ArrayList<>();
    }

    /* Spots a caption can take: centre Y (share of height), left edge, width, alignment (-1 left, 0 centre, 1 right) */
    private static final float[][] SPOTS = {
        {0.76f, 80, 920, 0},   // 0 bottom
        {0.63f, 80, 920, 0},   // 1 lower middle
        {0.21f, 80, 920, 0},   // 2 top
        {0.57f, 64, 620, -1},  // 3 left
        {0.57f, 396, 620, 1},  // 4 right
        {0.48f, 80, 920, 0},   // 5 middle
    };
    // Mostly low in the frame, with a regular change of place
    private static final int[] ORDER = {0, 3, 1, 2, 0, 4, 5, 1};

    /** The overlay for one piece of the clip; offsetUs is where the piece starts in the finished clip */
    static final class Overlay extends FormulaOverlays.Timed {
        private final Look look;
        private final FaceAt face;
        private final float bandCentreY; // > 0 for whole-frame pieces: captions go in the band under the video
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
                if (t >= c.startUs && t < c.endUs) { ci = i; break; }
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
            for (Token tk : plan.tokens) draw(c, tk, t);
            return b;
        }

        /** Lays a caption out once, in the spot chosen when it first appears; shared across the clip's pieces */
        private Plan plan(int ci, long t) {
            int key = ci * 2 + (bandCentreY > 0 ? 1 : 0);
            Plan p = look.plans.get(key);
            if (p == null) {
                p = layout(ci, chooseSpot(ci, t));
                look.plans.put(key, p);
            }
            return p;
        }

        private int chooseSpot(int ci, long t) {
            if (bandCentreY > 0) return -1 - (ci % 3); // whole frame: the band, alternating centre / left / right
            if (!look.smartPlace) return 0;
            for (long[] w : look.pictureWindows) if (t >= w[0] - 300_000 && t <= w[1]) return 0; // a picture is up: stay low
            float[] f = face == null ? null : face.at(t);
            RectF faceBox = null;
            if (f != null && f[2] > 0.02f) {
                float fhPx = f[2] * H, fwPx = fhPx * 0.85f;
                // The face, plus room for the chin and a margin all round
                faceBox = new RectF(f[0] * W - fwPx * 0.8f, f[1] * H - fhPx * 0.75f, f[0] * W + fwPx * 0.8f, f[1] * H + fhPx * 1.05f);
            }
            for (int k = 0; k < ORDER.length; k++) {
                int s = ORDER[(ci + k) % ORDER.length];
                if (s == 2 && t < 3_200_000) continue; // the hook card sits up top at the start
                float[] sp = SPOTS[s];
                float est = 220;
                RectF r = new RectF(sp[1], sp[0] * H - est / 2, sp[1] + sp[2], sp[0] * H + est / 2);
                if (faceBox == null || !RectF.intersects(r, faceBox)) return s;
            }
            return 0;
        }

        private Plan layout(int ci, int spot) {
            FormulaOverlays.Cap cap = look.caps.get(ci);
            String[] words = cap.text.trim().split("\\s+");
            int key = keyWord(words);
            java.util.Random rnd = new java.util.Random(ci * 7919L + cap.text.hashCode());
            // Some captions put the key word on its own line, larger: the look of the font cards
            boolean stack = key == words.length - 1 && words.length >= 3 && rnd.nextFloat() < 0.4f;
            boolean highlight = key >= 0 && (look.highlightPairing ? rnd.nextFloat() < 0.6f : rnd.nextFloat() < 0.18f);

            float x0, width, align, centreY;
            if (spot < 0) {
                width = 900;
                x0 = 90;
                align = spot == -1 ? 0 : spot == -2 ? -1 : 1;
                centreY = bandCentreY;
            } else {
                float[] sp = SPOTS[spot];
                centreY = sp[0] * H;
                x0 = sp[1];
                width = sp[2];
                align = sp[3];
            }

            float base = 78;
            Plan plan = null;
            for (int attempt = 0; attempt < 5; attempt++) {
                plan = wrap(words, key, stack, highlight, base, width);
                if (lines(plan) <= 3) break;
                base *= 0.86f;
            }
            // Position: lines aligned in the spot, the block centred on the spot's height
            List<List<Token>> rows = rows(plan);
            float total = 0;
            float[] heights = new float[rows.size()];
            for (int i = 0; i < rows.size(); i++) {
                float m = 0;
                for (Token tk : rows.get(i)) m = Math.max(m, tk.size);
                heights[i] = m * 1.08f;
                total += heights[i];
            }
            float y = Math.max(90, Math.min(H - 110 - total, centreY - total / 2));
            for (int i = 0; i < rows.size(); i++) {
                List<Token> row = rows.get(i);
                float rowW = 0;
                for (Token tk : row) rowW += tk.width;
                rowW += gap(base) * (row.size() - 1);
                float x = align < 0 ? x0 : align > 0 ? x0 + width - rowW : x0 + (width - rowW) / 2;
                float baseline = y + heights[i] * 0.80f;
                for (Token tk : row) {
                    tk.x = x;
                    tk.baseline = baseline;
                    x += tk.width + gap(base);
                }
                y += heights[i];
            }
            // When each word appears: spread over the caption by length, as speech roughly is
            int chars = 0;
            for (String w : words) chars += w.length() + 1;
            long dur = Math.max(1, cap.endUs - cap.startUs), at = cap.startUs;
            for (int i = 0; i < plan.tokens.size(); i++) {
                Token tk = plan.tokens.get(i);
                tk.startUs = look.animate ? at : cap.startUs;
                at += dur * (tk.text.length() + 1) / Math.max(1, chars) * 85 / 100; // words land a touch early
            }
            return plan;
        }

        private float gap(float base) {
            return base * 0.26f;
        }

        private Plan wrap(String[] words, int key, boolean stack, boolean highlight, float base, float width) {
            Plan plan = new Plan();
            float lineW = 0;
            int line = 0;
            for (int i = 0; i < words.length; i++) {
                boolean isKey = i == key;
                Typeface f = isKey ? look.accent : look.display;
                float size = isKey ? base * look.accentScale * (stack ? 1.28f : 1f) : base;
                Token tk = new Token(words[i], f, size, isKey, isKey && highlight);
                paint.setTypeface(f);
                paint.setTextSize(size);
                paint.setLetterSpacing(isKey ? 0 : look.spacing);
                tk.width = Math.min(width, paint.measureText(tk.text) + (tk.highlight ? size * 0.36f : 0));
                boolean breakBefore = (stack && isKey && i > 0) || (lineW > 0 && lineW + gap(base) + tk.width > width);
                if (breakBefore) {
                    line++;
                    lineW = 0;
                }
                tk.baseline = line; // temporary: the line number
                lineW += (lineW > 0 ? gap(base) : 0) + tk.width;
                plan.tokens.add(tk);
            }
            return plan;
        }

        private static int lines(Plan p) {
            return p.tokens.isEmpty() ? 0 : (int) p.tokens.get(p.tokens.size() - 1).baseline + 1;
        }

        private static List<List<Token>> rows(Plan p) {
            List<List<Token>> out = new ArrayList<>();
            for (Token tk : p.tokens) {
                int l = (int) tk.baseline;
                while (out.size() <= l) out.add(new ArrayList<>());
                out.get(l).add(tk);
            }
            return out;
        }

        /** A word: outlined for legibility over any picture, popping in as it's said */
        private void draw(Canvas c, Token tk, long t) {
            float k = look.animate ? Math.max(0, Math.min(1, (t - tk.startUs) / 150_000f)) : Math.max(0, Math.min(1, (t - tk.startUs) / 90_000f + 0.4f));
            if (k <= 0) return;
            float scale = 0.72f + 0.28f * backOut(k);
            int alpha = Math.round(255 * Math.min(1, k * 1.6f));
            paint.setTypeface(tk.face);
            paint.setTextSize(tk.size);
            paint.setLetterSpacing(tk.key ? 0 : look.spacing);
            float cx = tk.x + tk.width / 2, cy = tk.baseline - tk.size * 0.35f;
            int save = c.save();
            c.scale(scale, scale, cx, cy);
            float tx = tk.x + (tk.highlight ? tk.size * 0.18f : 0);
            if (tk.highlight) {
                box.setColor(look.accentColor);
                box.setAlpha(alpha);
                c.drawRoundRect(new RectF(tk.x, tk.baseline - tk.size * 0.86f, tk.x + tk.width, tk.baseline + tk.size * 0.24f), tk.size * 0.18f, tk.size * 0.18f, box);
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(look.highlightText);
                paint.setAlpha(alpha);
                paint.clearShadowLayer();
                c.drawText(tk.text, tx, tk.baseline, paint);
            } else {
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeJoin(Paint.Join.ROUND);
                paint.setStrokeWidth(tk.size * 0.13f);
                paint.setColor(0xE60A0A0C);
                paint.setAlpha(Math.round(alpha * 0.9f));
                paint.clearShadowLayer();
                c.drawText(tk.text, tx, tk.baseline, paint);
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(tk.key ? look.accentColor : Color.WHITE);
                paint.setAlpha(alpha);
                paint.setShadowLayer(tk.size * 0.12f, 0, tk.size * 0.04f, 0x80000000);
                c.drawText(tk.text, tx, tk.baseline, paint);
            }
            c.restoreToCount(save);
        }

        private static float backOut(float x) {
            float c1 = 1.70158f, c3 = c1 + 1;
            return 1 + c3 * (float) Math.pow(x - 1, 3) + c1 * (float) Math.pow(x - 1, 2);
        }
    }

    /** The word that carries the meaning: the longest of four or more letters, else the last */
    static int keyWord(String[] words) {
        int best = -1, len = 3;
        for (int i = 0; i < words.length; i++) {
            int letters = 0;
            for (char ch : words[i].toCharArray()) if (Character.isLetterOrDigit(ch)) letters++;
            if (letters > len) {
                len = letters;
                best = i;
            }
        }
        return best >= 0 ? best : (words.length > 1 ? words.length - 1 : -1);
    }

}
