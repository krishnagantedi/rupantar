package in.rupantar.app;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;

import androidx.media3.common.OverlaySettings;
import androidx.media3.effect.BitmapOverlay;
import androidx.media3.effect.StaticOverlaySettings;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * What a formula draws over a clip. Each piece of the edited clip gets its own overlays,
 * told where that piece starts in the finished clip, so timing stays right across cuts.
 */
final class FormulaOverlays {
    static final int W = 1080, H = 1920;
    private static final Bitmap EMPTY = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);

    /** A caption shown from startUs to endUs in the finished clip */
    static final class Cap {
        final String text;
        long startUs, endUs;

        /** Each word and when it's said (finished-clip time), when known; and whether a new sentence starts here */
        String[] words;
        long[] wordUs;
        boolean sentence;
        /* Set in the caption editor: place (shares of the frame), alignment, font pairing, colours,
           key word (-2 automatic, -1 none), size and entrance */
        float px = -1, py = -1;
        int align;
        String type, palette, motion;
        int key = -2;
        float scale = 1;

        Cap(String text, long startUs, long endUs) {
            this.text = text;
            this.startUs = startUs;
            this.endUs = endUs;
        }
    }

    static Typeface inter(AssetManager assets, int weight) {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                return new Typeface.Builder(assets, "fonts/InterTight.ttf").setFontVariationSettings("'wght' " + weight).build();
            }
        } catch (Exception ignored) { }
        return Typeface.create(Typeface.DEFAULT, weight >= 600 ? Typeface.BOLD : Typeface.NORMAL);
    }

    /** Base: knows the time in the finished clip for each frame of its piece */
    abstract static class Timed extends BitmapOverlay {
        private final long offsetUs;
        private long baseUs = -1;
        private final OverlaySettings settings;

        Timed(long offsetUs, float anchorX, float anchorY) {
            this.offsetUs = offsetUs;
            this.settings = new StaticOverlaySettings.Builder().setBackgroundFrameAnchor(anchorX, anchorY).build();
        }

        @Override
        public final Bitmap getBitmap(long presentationTimeUs) {
            if (baseUs < 0) baseUs = presentationTimeUs;
            Bitmap b = at(offsetUs + presentationTimeUs - baseUs);
            return b == null ? EMPTY : b;
        }

        abstract Bitmap at(long clipUs);

        @Override
        public OverlaySettings getOverlaySettings(long presentationTimeUs) {
            return settings;
        }
    }

    /* ---------- captions, in four styles ---------- */

    static final class Captions extends Timed {
        private final List<Cap> caps;
        private final String style;
        private final AssetManager assets;
        private final Map<Integer, Bitmap> cache = new HashMap<>();

        Captions(AssetManager assets, List<Cap> caps, String style, long offsetUs, float anchorY) {
            super(offsetUs, 0f, anchorY);
            this.caps = caps;
            this.style = style;
            this.assets = assets;
        }

        @Override
        Bitmap at(long t) {
            for (int i = 0; i < caps.size(); i++) {
                Cap c = caps.get(i);
                if (t >= c.startUs && t < c.endUs) {
                    Bitmap b = cache.get(i);
                    if (b == null) {
                        b = render(c.text);
                        cache.put(i, b);
                    }
                    return b;
                }
            }
            return null;
        }

        private Bitmap render(String s) {
            switch (style) {
                case "pop": return pop(s);
                case "clean": return clean(s);
                case "marker": return marker(s);
                default: return box(s);
            }
        }

        private StaticLayout layout(CharSequence s, TextPaint p, int width) {
            return StaticLayout.Builder.obtain(s, 0, s.length(), p, width)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setLineSpacing(0, 1.02f)
                .setMaxLines(2)
                .setEllipsize(TextUtils.TruncateAt.END)
                .build();
        }

        /** Big words with a thick outline; the most important word in yellow */
        private Bitmap pop(String s) {
            int maxW = 940;
            TextPaint fill = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            fill.setTypeface(inter(assets, 900));
            fill.setTextSize(80);
            fill.setLetterSpacing(-0.01f);
            fill.setColor(Color.WHITE);
            SpannableString spanned = new SpannableString(s);
            int[] key = keyWord(s);
            if (key != null) spanned.setSpan(new ForegroundColorSpan(0xFFFFD84D), key[0], key[1], Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            TextPaint stroke = new TextPaint(fill);
            stroke.setStyle(Paint.Style.STROKE);
            stroke.setStrokeWidth(14);
            stroke.setStrokeJoin(Paint.Join.ROUND);
            stroke.setColor(0xFF0B0B0B);
            StaticLayout fl = layout(spanned, fill, maxW), sl = layout(s, stroke, maxW);
            Bitmap b = Bitmap.createBitmap(maxW + 40, fl.getHeight() + 40, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            c.translate(20, 20);
            sl.draw(c);
            fl.draw(c);
            return b;
        }

        /** White words on a dark rounded box */
        private Bitmap box(String s) {
            TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(inter(assets, 700));
            p.setTextSize(62);
            p.setColor(Color.WHITE);
            int maxW = 900;
            StaticLayout l = layout(s, p, maxW);
            float lineW = 0;
            for (int i = 0; i < l.getLineCount(); i++) lineW = Math.max(lineW, l.getLineWidth(i));
            int w = maxW + 60, h = l.getHeight() + 44;
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            Paint box = new Paint(Paint.ANTI_ALIAS_FLAG);
            box.setColor(0xC2000000);
            float left = (w - lineW) / 2f - 26;
            c.drawRoundRect(new RectF(Math.max(0, left), 0, Math.min(w, w - left), h), 26, 26, box);
            c.translate(30, 22);
            l.draw(c);
            return b;
        }

        /** Smaller white words with a soft shadow: stays out of the way */
        private Bitmap clean(String s) {
            TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(inter(assets, 600));
            p.setTextSize(54);
            p.setColor(Color.WHITE);
            p.setShadowLayer(12, 0, 3, 0xB0000000);
            int maxW = 900;
            StaticLayout l = layout(s, p, maxW);
            Bitmap b = Bitmap.createBitmap(maxW + 40, l.getHeight() + 40, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            c.translate(20, 20);
            l.draw(c);
            return b;
        }

        /** Dark words on a lime highlighter stroke, line by line */
        private Bitmap marker(String s) {
            TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(inter(assets, 800));
            p.setTextSize(64);
            p.setColor(0xFF0D0D11);
            int maxW = 900;
            StaticLayout l = layout(s, p, maxW);
            int w = maxW + 60, h = l.getHeight() + 30;
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            Paint hi = new Paint(Paint.ANTI_ALIAS_FLAG);
            hi.setColor(0xFFC8F560);
            c.translate(30, 15);
            for (int i = 0; i < l.getLineCount(); i++) {
                float lw = l.getLineWidth(i), x0 = (maxW - lw) / 2f;
                c.drawRoundRect(new RectF(x0 - 16, l.getLineTop(i) - 4, x0 + lw + 16, l.getLineBottom(i) + 4), 12, 12, hi);
            }
            l.draw(c);
            return b;
        }

        /** The longest word of four or more letters: usually the one that carries the meaning */
        private static int[] keyWord(String s) {
            int[] best = null;
            int bestLen = 3, i = 0;
            while (i < s.length()) {
                while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++;
                int j = i;
                while (j < s.length() && !Character.isWhitespace(s.charAt(j))) j++;
                int letters = 0;
                for (int k = i; k < j; k++) if (Character.isLetterOrDigit(s.charAt(k))) letters++;
                if (letters > bestLen) {
                    bestLen = letters;
                    best = new int[]{i, j};
                }
                i = j;
            }
            return best;
        }
    }

    /* ---------- the hook, on screen for the first 3 seconds ---------- */

    static final class Hook extends Timed {
        private final Bitmap card;
        private final long untilUs;

        Hook(AssetManager assets, String hook, long offsetUs, long untilUs) {
            super(offsetUs, 0f, 0.62f);
            this.untilUs = untilUs;
            TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(inter(assets, 800));
            p.setTextSize(58);
            p.setLetterSpacing(-0.015f);
            p.setColor(0xFF0D0D11);
            int maxW = 860;
            StaticLayout l = StaticLayout.Builder.obtain(hook, 0, hook.length(), p, maxW)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setMaxLines(3)
                .setEllipsize(TextUtils.TruncateAt.END)
                .build();
            float lineW = 0;
            for (int i = 0; i < l.getLineCount(); i++) lineW = Math.max(lineW, l.getLineWidth(i));
            int w = (int) lineW + 80, h = l.getHeight() + 56;
            card = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(card);
            Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
            bg.setColor(Color.WHITE);
            bg.setShadowLayer(18, 0, 6, 0x66000000);
            c.drawRoundRect(new RectF(6, 6, w - 6, h - 6), 28, 28, bg);
            c.translate((w - maxW) / 2f, 28);
            l.draw(c);
        }

        @Override
        Bitmap at(long t) {
            return t < untilUs ? card : null;
        }
    }

    /* ---------- a thin bar along the top that fills as the clip plays ---------- */

    static final class Progress extends Timed {
        private final long totalUs;
        private final Bitmap[] steps = new Bitmap[101];

        Progress(long offsetUs, long totalUs) {
            super(offsetUs, 0f, 1f - 7f / H * 2f);
            this.totalUs = Math.max(1, totalUs);
        }

        @Override
        Bitmap at(long t) {
            int pct = (int) Math.max(0, Math.min(100, t * 100 / totalUs));
            Bitmap b = steps[pct];
            if (b == null) {
                b = Bitmap.createBitmap(W, 14, Bitmap.Config.ARGB_8888);
                Canvas c = new Canvas(b);
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                p.setColor(0x33FFFFFF);
                c.drawRect(0, 0, W, 14, p);
                p.setColor(0xFFC8F560);
                c.drawRect(0, 0, W * pct / 100f, 14, p);
                steps[pct] = b;
            }
            return b;
        }
    }

    /* ---------- an AI picture that pops in as a card, then away ---------- */

    static final class Picture extends Timed {
        static final long SHOW_US = 2_600_000;
        private final long fromUs;
        private final Bitmap[] frames;

        Picture(Bitmap[] frames, long fromUs, long offsetUs) {
            super(offsetUs, 0f, 0.18f);
            this.fromUs = fromUs;
            this.frames = frames;
        }

        /** A rounded card with a white border and shadow, at a few sizes for the pop. Built once per picture. */
        static Bitmap[] frames(Bitmap image) {
            int cw = 860;
            int ch = Math.round(cw * (image.getHeight() / (float) Math.max(1, image.getWidth())));
            ch = Math.max(500, Math.min(1000, ch));
            Bitmap card = Bitmap.createBitmap(cw + 40, ch + 40, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(card);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            p.setColor(Color.WHITE);
            p.setShadowLayer(24, 0, 10, 0x80000000);
            c.drawRoundRect(new RectF(14, 10, cw + 26, ch + 22), 40, 40, p);
            p.clearShadowLayer();
            c.save();
            android.graphics.Path clip = new android.graphics.Path();
            RectF inner = new RectF(26, 22, cw + 14, ch + 10);
            clip.addRoundRect(inner, 30, 30, android.graphics.Path.Direction.CW);
            c.clipPath(clip);
            // Fill the card, cropping the picture's edges if needed
            float sc = Math.max(inner.width() / image.getWidth(), inner.height() / image.getHeight());
            float dw = image.getWidth() * sc, dh = image.getHeight() * sc;
            c.drawBitmap(image, null, new RectF(inner.centerX() - dw / 2, inner.centerY() - dh / 2, inner.centerX() + dw / 2, inner.centerY() + dh / 2), p);
            c.restore();
            float[] scales = {0.55f, 0.75f, 0.92f, 1.04f, 1.0f, 0.8f, 0.5f};
            Bitmap[] out = new Bitmap[scales.length];
            for (int i = 0; i < scales.length; i++) {
                out[i] = Bitmap.createScaledBitmap(card, Math.max(2, Math.round(card.getWidth() * scales[i])), Math.max(2, Math.round(card.getHeight() * scales[i])), true);
            }
            card.recycle();
            return out;
        }

        @Override
        Bitmap at(long t) {
            long d = t - fromUs;
            if (d < 0 || d > SHOW_US) return null;
            if (d < 70_000) return frames[0];
            if (d < 140_000) return frames[1];
            if (d < 210_000) return frames[2];
            if (d < 300_000) return frames[3];
            if (d < SHOW_US - 180_000) return frames[4];
            if (d < SHOW_US - 90_000) return frames[5];
            return frames[6];
        }
    }

    /* ---------- the scene builder: full-screen motion graphics that cut in while the words are said ---------- */

    /** One piece's window onto the clip's cut-in graphics (one renderer shared by every piece) */
    static final class CutIns extends Timed {
        private final KeynoteRenderer renderer;

        CutIns(KeynoteRenderer renderer, long offsetUs) {
            super(offsetUs, 0f, 0f);
            this.renderer = renderer;
        }

        @Override
        Bitmap at(long clipUs) {
            return renderer.frameAt(clipUs);
        }
    }

    /** When and what a badge shows (finished-clip time); each piece of the clip draws it from its own overlay */
    static final class BadgeSpec {
        final long fromUs, toUs;
        final Bitmap logo;
        final String icon, label;

        BadgeSpec(long fromUs, long toUs, Bitmap logo, String icon, String label) {
            this.fromUs = fromUs;
            this.toUs = toUs;
            this.logo = logo;
            this.icon = icon;
            this.label = label;
        }
    }

    /** A small logo or icon that pops in above the speaker's head when they name it, with its name under it */
    static final class Badge extends Timed {
        static final int BW = 420, BH = 330;
        private final long fromUs, toUs;
        private final Bitmap logo;
        private final String icon, label;
        private final Bitmap frame = Bitmap.createBitmap(BW, BH, Bitmap.Config.ARGB_8888);
        private final Canvas c = new Canvas(frame);
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final TextPaint tp = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final Icons icons = new Icons();
        private final Paint clear = new Paint();

        Badge(AssetManager assets, BadgeSpec b, long offsetUs) {
            super(offsetUs, 0f, 0.6f);
            this.fromUs = b.fromUs;
            this.toUs = b.toUs;
            this.logo = b.logo;
            this.icon = b.icon == null || b.icon.isEmpty() ? "sparkle" : b.icon;
            this.label = b.label == null ? "" : b.label;
            tp.setTypeface(inter(assets, 700));
            tp.setTextSize(44);
            tp.setColor(Color.WHITE);
            tp.setTextAlign(Paint.Align.CENTER);
            tp.setShadowLayer(14, 0, 3, 0x99000000);
            clear.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR));
        }

        @Override
        Bitmap at(long t) {
            if (t < fromUs || t >= toUs) return null;
            float s = (t - fromUs) / 1e6f, left = (toUs - t) / 1e6f;
            // Springs in, settles, then shrinks away
            float in = s < 0.32f ? spring(s / 0.32f) : 1f, out = left < 0.2f ? Math.max(0, left / 0.2f) : 1f;
            float k = in * out;
            c.drawPaint(clear);
            if (k <= 0.01f) return frame;
            c.save();
            c.scale(k, k, BW / 2f, 120);
            int alpha = (int) (255 * Math.min(1, out * 1.2f));
            float size = 170, x = (BW - size) / 2f, y = 120 - size / 2f;
            if (logo != null) {
                p.setAlpha(alpha);
                float r = Math.min(size / logo.getWidth(), size / logo.getHeight());
                float w = logo.getWidth() * r, h = logo.getHeight() * r;
                c.drawBitmap(logo, null, new RectF((BW - w) / 2f, 120 - h / 2f, (BW + w) / 2f, 120 + h / 2f), p);
            } else {
                // A glassy tile with the icon
                p.setColor(Color.argb((int) (alpha * 0.9f), 255, 255, 255));
                p.setShadowLayer(22, 0, 8, 0x66000000);
                c.drawRoundRect(new RectF(x, y, x + size, y + size), 44, 44, p);
                p.clearShadowLayer();
                icons.draw(c, icon, x + 35, y + 35, size - 70, Color.argb(alpha, 13, 13, 17));
            }
            if (!label.isEmpty()) {
                tp.setAlpha(alpha);
                c.drawText(label, BW / 2f, 120 + size / 2f + 64, tp);
            }
            c.restore();
            return frame;
        }

        private static float spring(float x) {
            x = Math.max(0, Math.min(1, x));
            return (float) (1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2));
        }
    }
}
