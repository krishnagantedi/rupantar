package in.rupantar.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;

import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Draws a whole motion-graphics frame for each moment of an AI video (720x1280):
 * drifting colour background, scene animations (title, number counter, keyword pills, CTA)
 * and karaoke captions that wrap inside the frame.
 */
@UnstableApi
final class MotionOverlay extends BitmapOverlay {
    static final int W = 720, H = 1280;

    private static final int INK = 0xFF16302B, TEAL = 0xFF2A9D80, TEAL_DEEP = 0xFF1F7A63, CORAL = 0xFFE9785A, FAINT = 0x5916302B;
    private static final int[][] PALETTES = {
        {0xFFE3F4EC, 0xFFFBE6D6, 0x552A9D80, 0x55F28C6B},
        {0xFFF1E7F6, 0xFFFDEADB, 0x558E6BBF, 0x55F28C6B},
        {0xFFDDF1EA, 0xFFEFF7F2, 0x552A9D80, 0x558E6BBF},
        {0xFFFDEDDC, 0xFFF6DED5, 0x55F28C6B, 0x55E6B450},
        {0xFFE5F0F6, 0xFFE6F5EC, 0x554A90B8, 0x552A9D80},
    };

    static final class Scene {
        final String type, text, number;
        final List<String> words;
        long startUs, endUs;
        StaticLayout bodyLayout;
        Scene(String type, String text, String number, List<String> words) {
            this.type = type;
            this.text = text;
            this.number = number;
            this.words = words;
        }
    }

    static final class Chunk {
        final String text;
        final long startUs, endUs;
        final String[] words;
        Chunk(String text, long startUs, long endUs) {
            this.text = text;
            this.startUs = startUs;
            this.endUs = endUs;
            this.words = text.split("\\s+");
        }
    }

    private final List<Scene> scenes;
    private final List<Chunk> chunks;
    private final long totalUs;
    private final Bitmap[] frames = new Bitmap[2];
    private int flip = 0;
    private long baseUs = -1;

    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final TextPaint text = new TextPaint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect = new RectF();
    private final Path path = new Path();

    MotionOverlay(List<Scene> scenes, List<Chunk> chunks, long totalUs) {
        this.scenes = scenes;
        this.chunks = chunks;
        this.totalUs = totalUs;
        frames[0] = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        frames[1] = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        text.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
    }

    @Override
    public Bitmap getBitmap(long presentationTimeUs) {
        if (baseUs < 0) baseUs = presentationTimeUs;
        long tUs = presentationTimeUs - baseUs;
        flip ^= 1; // a different bitmap each frame so every frame is uploaded
        Bitmap bmp = frames[flip];
        Canvas c = new Canvas(bmp);
        float t = tUs / 1_000_000f;

        int si = sceneAt(tUs);
        Scene scene = scenes.get(si);
        float local = (tUs - scene.startUs) / 1_000_000f;

        drawBackground(c, t, si, local);
        drawProgress(c, tUs);
        float enter = easeOutBack(clamp(local / 0.5f));
        float alpha = clamp(local / 0.25f);
        c.save();
        c.translate(0, (1 - enter) * 90);
        switch (scene.type) {
            case "number": drawNumber(c, scene, local, alpha); break;
            case "keywords": drawKeywords(c, scene, local, alpha); break;
            case "cta": drawCta(c, scene, t, alpha); break;
            default: drawTitle(c, scene, tUs, alpha, si == 0);
        }
        c.restore();
        drawCaption(c, tUs, scene.type);
        return bmp;
    }

    /* ---------- background ---------- */

    private void drawBackground(Canvas c, float t, int si, float local) {
        int[] now = PALETTES[si % PALETTES.length];
        int[] before = PALETTES[Math.max(0, si - 1) % PALETTES.length];
        float mix = si == 0 ? 1f : clamp(local / 0.5f);
        int top = blend(before[0], now[0], mix), bottom = blend(before[1], now[1], mix);
        fill.setShader(new LinearGradient(0, 0, W * 0.3f, H, top, bottom, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, fill);
        fill.setShader(null);

        // Two soft colour blobs drifting slowly
        blob(c, W * 0.8f + 70 * (float) Math.sin(t * 0.7), H * 0.25f + 50 * (float) Math.cos(t * 0.5), 300, blend(before[2], now[2], mix));
        blob(c, W * 0.15f + 60 * (float) Math.cos(t * 0.6), H * 0.78f + 60 * (float) Math.sin(t * 0.8), 280, blend(before[3], now[3], mix));

        // Faint dot grid drifting upward, for depth
        fill.setColor(0x1416302B);
        float off = (t * 14) % 64;
        for (float y = -64 + (64 - off); y < H; y += 64)
            for (float x = 32; x < W; x += 64) c.drawCircle(x, y, 2.2f, fill);
    }

    private void blob(Canvas c, float x, float y, float r, int color) {
        fill.setShader(new RadialGradient(x, y, r, color, color & 0x00FFFFFF, Shader.TileMode.CLAMP));
        c.drawCircle(x, y, r, fill);
        fill.setShader(null);
    }

    private void drawProgress(Canvas c, long tUs) {
        fill.setColor(0x2216302B);
        rect.set(48, 54, W - 48, 60);
        c.drawRoundRect(rect, 3, 3, fill);
        fill.setColor(TEAL);
        rect.set(48, 54, 48 + (W - 96) * clamp(tUs / (float) Math.max(1, totalUs)), 60);
        c.drawRoundRect(rect, 3, 3, fill);
    }

    /* ---------- scenes ---------- */

    /** Title: words appear one by one as they are spoken; the current word is teal */
    private void drawTitle(Canvas c, Scene s, long tUs, float alpha, boolean hook) {
        String[] words = s.text.split("\\s+");
        float p = clamp((tUs - s.startUs) / (float) Math.max(1, (s.endUs - s.startUs) * 0.85f));
        int shown = Math.max(1, (int) Math.ceil(p * words.length));
        SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int i = 0; i < words.length; i++) {
            int st = sb.length();
            sb.append(words[i]).append(i < words.length - 1 ? " " : "");
            int color = i < shown - 1 ? INK : i == shown - 1 ? TEAL : 0x2616302B;
            sb.setSpan(new ForegroundColorSpan(color), st, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        text.setTextSize(hook ? 60 : 50);
        text.setColor(INK);
        StaticLayout l = layout(sb, W - 120, Layout.Alignment.ALIGN_CENTER, 6);
        float y = (H - l.getHeight()) / 2f - 120;
        // Card behind the hook
        if (hook) {
            fill.setColor(withAlpha(0xEEFFFFFF, alpha));
            rect.set(40, y - 50, W - 40, y + l.getHeight() + 50);
            c.drawRoundRect(rect, 44, 44, fill);
        }
        drawLayout(c, l, 60, y, alpha);
    }

    /** A big number counting up, with the sentence underneath */
    private void drawNumber(Canvas c, Scene s, float local, float alpha) {
        float k = easeOut(clamp(local / 0.9f));
        String shown = countUp(s.number, k);
        text.setTextSize(fitSize(shown, 150, W - 100));
        text.setColor(withAlpha(CORAL, alpha));
        float w = text.measureText(shown);
        float y = H * 0.36f;
        // Underline swoosh
        fill.setColor(withAlpha(0x33E9785A, alpha));
        rect.set((W - w) / 2f - 10, y + 14, (W - w) / 2f - 10 + (w + 20) * k, y + 40);
        c.drawRoundRect(rect, 14, 14, fill);
        c.drawText(shown, (W - w) / 2f, y, text);
        drawBody(c, s, H * 0.36f + 90, alpha * clamp((local - 0.4f) / 0.4f));
    }

    /** Key English terms slide in as pills, one after another */
    private void drawKeywords(Canvas c, Scene s, float local, float alpha) {
        text.setTextSize(44);
        float y = H * 0.22f;
        for (int i = 0; i < s.words.size(); i++) {
            float k = easeOutBack(clamp((local - i * 0.22f) / 0.45f));
            if (k <= 0) continue;
            String w = s.words.get(i);
            float tw = Math.min(text.measureText(w), W - 160);
            float x = (W - tw) / 2f - 34 - (1 - k) * 260;
            rect.set(x, y, x + tw + 68, y + 92);
            fill.setColor(withAlpha(0xF2FFFFFF, clamp(k)));
            c.drawRoundRect(rect, 46, 46, fill);
            fill.setColor(withAlpha(i % 2 == 0 ? TEAL : CORAL, clamp(k)));
            c.drawCircle(rect.left + 30, rect.centerY(), 8, fill);
            text.setColor(withAlpha(TEAL_DEEP, clamp(k)));
            c.drawText(TextUtils.ellipsize(w, text, W - 160, TextUtils.TruncateAt.END).toString(), x + 50, y + 62, text);
            y += 116;
        }
        drawBody(c, s, y + 30, alpha * clamp((local - 0.5f) / 0.4f));
    }

    /** The closing line in a pulsing teal pill with a bouncing arrow */
    private void drawCta(Canvas c, Scene s, float t, float alpha) {
        text.setTextSize(44);
        text.setColor(Color.WHITE);
        StaticLayout l = layout(s.text, W - 200, Layout.Alignment.ALIGN_CENTER, 4);
        float pulse = 1f + 0.035f * (float) Math.sin(t * 6);
        float h = l.getHeight() + 80;
        float y = H * 0.38f - h / 2;
        c.save();
        c.scale(pulse, pulse, W / 2f, y + h / 2);
        fill.setColor(withAlpha(TEAL, alpha));
        rect.set(60, y, W - 60, y + h);
        c.drawRoundRect(rect, 56, 56, fill);
        drawLayout(c, l, 100, y + 40, alpha);
        c.restore();
        // Arrow
        float bounce = 14 * (float) Math.abs(Math.sin(t * 4));
        fill.setColor(withAlpha(TEAL_DEEP, alpha));
        fill.setStyle(Paint.Style.STROKE);
        fill.setStrokeWidth(10);
        fill.setStrokeCap(Paint.Cap.ROUND);
        path.reset();
        float ay = y + h + 60 + bounce;
        path.moveTo(W / 2f - 34, ay);
        path.lineTo(W / 2f, ay + 30);
        path.lineTo(W / 2f + 34, ay);
        c.drawPath(path, fill);
        fill.setStyle(Paint.Style.FILL);
    }

    private void drawBody(Canvas c, Scene s, float y, float alpha) {
        if (alpha <= 0) return;
        if (s.bodyLayout == null) {
            text.setTextSize(32);
            text.setColor(INK);
            s.bodyLayout = layout(s.text, W - 140, Layout.Alignment.ALIGN_CENTER, 4);
        }
        drawLayout(c, s.bodyLayout, 70, y, alpha * 0.8f);
    }

    /* ---------- captions ---------- */

    /** Words being spoken now, wrapped inside the frame; the current word in teal */
    private void drawCaption(Canvas c, long tUs, String sceneType) {
        Chunk ch = null;
        for (Chunk x : chunks) if (tUs >= x.startUs && tUs < x.endUs) { ch = x; break; }
        if (ch == null) return;
        float p = clamp((tUs - ch.startUs) / (float) Math.max(1, ch.endUs - ch.startUs));
        int current = Math.min(ch.words.length - 1, (int) (p * ch.words.length));
        SpannableStringBuilder sb = new SpannableStringBuilder();
        for (int i = 0; i < ch.words.length; i++) {
            int st = sb.length();
            sb.append(ch.words[i]).append(i < ch.words.length - 1 ? " " : "");
            if (i == current) sb.setSpan(new ForegroundColorSpan(TEAL), st, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        text.setTextSize(42);
        text.setColor(INK);
        StaticLayout l = layout(sb, W - 140, Layout.Alignment.ALIGN_CENTER, 2);
        float y = H - 250 - l.getHeight();
        fill.setColor(0xF2FFFFFF);
        rect.set(44, y - 26, W - 44, y + l.getHeight() + 26);
        c.drawRoundRect(rect, 32, 32, fill);
        drawLayout(c, l, 70, y, 1f);
    }

    /* ---------- helpers ---------- */

    private int sceneAt(long tUs) {
        for (int i = 0; i < scenes.size(); i++) if (tUs < scenes.get(i).endUs) return i;
        return scenes.size() - 1;
    }

    private StaticLayout layout(CharSequence s, int width, Layout.Alignment align, int maxLines) {
        return StaticLayout.Builder.obtain(s, 0, s.length(), new TextPaint(text), width)
            .setAlignment(align)
            .setLineSpacing(6, 1f)
            .setMaxLines(maxLines)
            .setEllipsize(TextUtils.TruncateAt.END)
            .build();
    }

    private void drawLayout(Canvas c, StaticLayout l, float x, float y, float alpha) {
        if (alpha <= 0) return;
        int save = alpha < 1 ? c.saveLayerAlpha(0, 0, W, H, (int) (alpha * 255)) : c.save();
        c.translate(x, y);
        l.draw(c);
        c.restoreToCount(save);
    }

    private float fitSize(String s, float size, float max) {
        text.setTextSize(size);
        float w = text.measureText(s);
        return w > max ? size * max / w : size;
    }

    private static final Pattern NUM = Pattern.compile("([^\\d]*)(\\d[\\d,]*(?:\\.\\d+)?)(.*)");

    /** Animates the digits of "$9,000" or "₹7.5 lakh" or "70%" from zero */
    static String countUp(String s, float k) {
        Matcher m = NUM.matcher(s);
        if (!m.matches()) return s;
        String digits = m.group(2);
        boolean commas = digits.contains(",");
        int decimals = digits.contains(".") ? digits.length() - digits.indexOf('.') - 1 : 0;
        double v;
        try {
            v = Double.parseDouble(digits.replace(",", ""));
        } catch (NumberFormatException e) {
            return s;
        }
        double now = v * k;
        String f = String.format(Locale.US, commas ? "%,." + decimals + "f" : "%." + decimals + "f", now);
        return m.group(1) + f + m.group(3);
    }

    private static float clamp(float v) {
        return Math.max(0f, Math.min(1f, v));
    }

    private static float easeOut(float x) {
        return 1 - (1 - x) * (1 - x) * (1 - x);
    }

    private static float easeOutBack(float x) {
        float c1 = 1.4f, c3 = c1 + 1;
        return x <= 0 ? 0 : x >= 1 ? 1 : 1 + c3 * (float) Math.pow(x - 1, 3) + c1 * (float) Math.pow(x - 1, 2);
    }

    private static int withAlpha(int color, float a) {
        int base = (color >>> 24) & 0xFF;
        return ((int) (base * clamp(a)) << 24) | (color & 0x00FFFFFF);
    }

    private static int blend(int a, int b, float f) {
        int ar = (a >> 16) & 0xFF, ag = (a >> 8) & 0xFF, ab = a & 0xFF, aa = (a >>> 24);
        int br = (b >> 16) & 0xFF, bg = (b >> 8) & 0xFF, bb = b & 0xFF, ba = (b >>> 24);
        return ((int) (aa + (ba - aa) * f) << 24) | ((int) (ar + (br - ar) * f) << 16) | ((int) (ag + (bg - ag) * f) << 8) | (int) (ab + (bb - ab) * f);
    }

    /** Builds scene and caption timings over the voice length, by how long each part takes to say */
    static long[] spans(List<String> parts, long totalUs) {
        long[] out = new long[parts.size() + 1];
        int total = 0;
        for (String p : parts) total += Math.max(1, p.length());
        long t = 0;
        for (int i = 0; i < parts.size(); i++) {
            out[i] = t;
            t += i == parts.size() - 1 ? totalUs - t : totalUs * Math.max(1, parts.get(i).length()) / total;
        }
        out[parts.size()] = totalUs;
        return out;
    }

    static List<String> texts(List<Scene> scenes) {
        List<String> out = new ArrayList<>();
        for (Scene s : scenes) out.add(s.text);
        return out;
    }
}
