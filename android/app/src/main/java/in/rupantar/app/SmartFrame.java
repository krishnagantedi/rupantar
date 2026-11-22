package in.rupantar.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.face.Face;
import com.google.mlkit.vision.face.FaceDetection;
import com.google.mlkit.vision.face.FaceDetector;
import com.google.mlkit.vision.face.FaceDetectorOptions;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * AI framing for vertical clips from a wide video. Looks at a frame every second (on the phone,
 * with ML Kit) and splits the clip into shots:
 *  - CROP: a 9:16 window centred on the speaker (faces, no text outside the window)
 *  - FIT:  the whole frame kept (wide text or graphics, several people far apart)
 */
final class SmartFrame {

    static final class Shot {
        final boolean fit;
        final float centerX; // 0..1 across the source width, for CROP
        long startMs, endMs;
        Shot(boolean fit, float centerX, long startMs, long endMs) {
            this.fit = fit;
            this.centerX = centerX;
            this.startMs = startMs;
            this.endMs = endMs;
        }
    }

    interface Progress {
        void at(int percent);
    }

    /** Width / height of the picture as shown (rotation applied) */
    static float aspect(Context ctx, Uri uri) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, uri);
            float w = Float.parseFloat(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            float h = Float.parseFloat(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            String rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if ("90".equals(rot) || "270".equals(rot)) return h / w;
            return w / h;
        } catch (Exception e) {
            return 16f / 9f;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
        }
    }

    /** Runs on a background thread. Returns the shots covering startMs..endMs. */
    static List<Shot> analyse(Context ctx, Uri uri, long startMs, long endMs, float aspect, Progress progress) {
        List<Shot> out = new ArrayList<>();
        // Share of the source width a 9:16 crop shows
        float window = Math.min(1f, (9f / 16f) / aspect);
        if (window >= 0.95f) {
            out.add(new Shot(false, 0.5f, startMs, endMs));
            return out;
        }
        FaceDetector faces = FaceDetection.getClient(new FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
            .setMinFaceSize(0.08f)
            .build());
        TextRecognizer texts = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        List<boolean[]> fitAt = new ArrayList<>();
        List<Float> centreAt = new ArrayList<>();
        long step = 500;
        try {
            r.setDataSource(ctx, uri);
            int n = (int) Math.max(1, (endMs - startMs) / step);
            for (int i = 0; i < n; i++) {
                long t = startMs + i * step + step / 2;
                Bitmap frame = Build.VERSION.SDK_INT >= 27
                    ? r.getScaledFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST, 1280, 1280)
                    : r.getFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST);
                boolean fit = false;
                float centre = 0.5f;
                if (frame != null) {
                    if (frame.getWidth() > 1280) frame = Bitmap.createScaledBitmap(frame, 1280, Math.round(1280f * frame.getHeight() / frame.getWidth()), true);
                    float fw = frame.getWidth();
                    InputImage img = InputImage.fromBitmap(frame, 0);
                    List<Face> fs = Collections.emptyList();
                    Text tx = null;
                    try { fs = Tasks.await(faces.process(img)); } catch (Exception ignored) { }
                    try { tx = Tasks.await(texts.process(img)); } catch (Exception ignored) { }

                    // No person on screen: slides or graphics, so keep the whole frame
                    if (fs.isEmpty()) fit = true;
                    // Where the speaker is: the biggest face
                    Face main = null;
                    for (Face f : fs) if (main == null || area(f.getBoundingBox()) > area(main.getBoundingBox())) main = f;
                    if (main != null) centre = main.getBoundingBox().exactCenterX() / fw;

                    // Faces too far apart to share one crop
                    if (fs.size() >= 2) {
                        float minX = 1, maxX = 0;
                        for (Face f : fs) {
                            minX = Math.min(minX, f.getBoundingBox().left / fw);
                            maxX = Math.max(maxX, f.getBoundingBox().right / fw);
                        }
                        if (maxX - minX > window * 0.9f) fit = true;
                        else centre = (minX + maxX) / 2;
                    }

                    // Readable text that would be cut by the crop
                    if (tx != null) {
                        float minX = 1, maxX = 0;
                        int big = 0;
                        for (Text.TextBlock b : tx.getTextBlocks()) {
                            Rect bb = b.getBoundingBox();
                            if (bb == null || bb.height() < frame.getHeight() * 0.025f) continue; // ignore tiny print
                            big++;
                            minX = Math.min(minX, bb.left / fw);
                            maxX = Math.max(maxX, bb.right / fw);
                        }
                        if (big > 0) {
                            // Overlays on talking shots are usually the point: keep them
                            if (main != null) fit = true;
                            if (main == null) centre = (minX + maxX) / 2;
                            float lo = clampCentre(centre, window) - window / 2, hi = lo + window;
                            if (minX < lo - 0.01f || maxX > hi + 0.01f) fit = true;
                        }
                    }
                    frame.recycle();
                }
                fitAt.add(new boolean[]{fit});
                centreAt.add(clampCentre(centre, window));
                if (progress != null) progress.at((int) (100f * (i + 1) / n));
            }
        } catch (Exception e) {
            // If analysis fails, keep the whole frame: nothing gets cut
            out.clear();
            out.add(new Shot(true, 0.5f, startMs, endMs));
            return out;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
            faces.close();
            texts.close();
        }

        // Content first: a moment is cropped only if it and the half second around it are clean speaker shots
        int n = fitAt.size();
        boolean[] fit = new boolean[n];
        for (int i = 0; i < n; i++)
            fit[i] = fitAt.get(i)[0] || (i > 0 && fitAt.get(i - 1)[0]) || (i + 1 < n && fitAt.get(i + 1)[0]);
        // Speaker moments shorter than 2.5 s between full-frame moments stay full frame (no jumping)
        int i = 0;
        while (i < n) {
            if (fit[i]) { i++; continue; }
            int j = i;
            while (j < n && !fit[j]) j++;
            boolean between = i > 0 || j < n;
            if (between && (j - i) * step < 2500) for (int k = i; k < j; k++) fit[k] = true;
            i = j;
        }
        for (int k = 0; k < n; k++) {
            long s = startMs + k * step, e = k == n - 1 ? endMs : s + step;
            Shot last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && last.fit == fit[k] && (fit[k] || Math.abs(last.centerX - centreAt.get(k)) < window * 0.25f)) {
                last.endMs = e;
            } else {
                out.add(new Shot(fit[k], centreAt.get(k), s, e));
            }
        }
        // Very short crop changes (speaker moved a little) join their neighbour
        for (int k = 1; k < out.size(); k++) {
            Shot a = out.get(k - 1), b = out.get(k);
            if (!a.fit && !b.fit && b.endMs - b.startMs < 1500) {
                a.endMs = b.endMs;
                out.remove(k);
                k--;
            }
        }
        return out;
    }

    /**
     * Where the main face is through a clip, every half second, for "Track face" framing and for
     * placing captions so they never cover it. Positions are shares of the source picture (0..1).
     */
    static final class FaceTrack {
        final long startMs, step;
        final float window;
        final float[] cx, cy, fh, cam;
        final boolean any;

        FaceTrack(long startMs, long step, float window, float[] cx, float[] cy, float[] fh, float[] cam, boolean any) {
            this.startMs = startMs;
            this.step = step;
            this.window = window;
            this.cx = cx;
            this.cy = cy;
            this.fh = fh;
            this.cam = cam;
            this.any = any;
        }

        private float lerp(float[] a, long srcMs) {
            if (a.length == 0) return 0.5f;
            float pos = (srcMs - startMs - step / 2f) / step;
            if (pos <= 0) return a[0];
            if (pos >= a.length - 1) return a[a.length - 1];
            int i = (int) pos;
            float f = pos - i;
            return a[i] + (a[i + 1] - a[i]) * f;
        }

        /** Centre of the 9:16 window at a moment, smoothed so the camera glides */
        float camAt(long srcMs) {
            return lerp(cam, srcMs);
        }

        /** {x, y, height} of the face at a moment, as shares of the source; height 0 if no face was seen */
        float[] faceAt(long srcMs) {
            return new float[]{lerp(cx, srcMs), lerp(cy, srcMs), any ? lerp(fh, srcMs) : 0};
        }
    }

    /** Runs on a background thread */
    static FaceTrack track(Context ctx, Uri uri, long startMs, long endMs, float aspect, Progress progress) {
        float window = Math.min(1f, (9f / 16f) / aspect);
        long step = 500;
        int n = (int) Math.max(1, (endMs - startMs) / step);
        float[] cx = new float[n], cy = new float[n], fh = new float[n];
        boolean[] seen = new boolean[n];
        FaceDetector faces = FaceDetection.getClient(new FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
            .setMinFaceSize(0.06f)
            .build());
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, uri);
            for (int i = 0; i < n; i++) {
                long t = startMs + i * step + step / 2;
                Bitmap frame = Build.VERSION.SDK_INT >= 27
                    ? r.getScaledFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST, 960, 960)
                    : r.getFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST);
                if (frame != null) {
                    List<Face> fs = Collections.emptyList();
                    try { fs = Tasks.await(faces.process(InputImage.fromBitmap(frame, 0))); } catch (Exception ignored) { }
                    Face main = null;
                    for (Face f : fs) if (main == null || area(f.getBoundingBox()) > area(main.getBoundingBox())) main = f;
                    if (main != null) {
                        Rect b = main.getBoundingBox();
                        cx[i] = b.exactCenterX() / frame.getWidth();
                        cy[i] = b.exactCenterY() / frame.getHeight();
                        fh[i] = b.height() / (float) frame.getHeight();
                        seen[i] = true;
                    }
                    frame.recycle();
                }
                if (progress != null) progress.at((int) (100f * (i + 1) / n));
            }
        } catch (Exception ignored) {
            // No track: the window stays centred
        } finally {
            try { r.release(); } catch (Exception ignored) { }
            faces.close();
        }

        // Fill moments without a face from the nearest moment with one
        boolean any = false;
        for (boolean b : seen) any |= b;
        int last = -1;
        for (int i = 0; i < n; i++) {
            if (seen[i]) {
                if (last < 0) for (int k = 0; k < i; k++) { cx[k] = cx[i]; cy[k] = cy[i]; fh[k] = fh[i]; }
                last = i;
            } else if (last >= 0) {
                cx[i] = cx[last];
                cy[i] = cy[last];
                fh[i] = fh[last];
            } else {
                cx[i] = 0.5f;
                cy[i] = 0.35f;
            }
        }

        // The camera: ignores small moves, eases toward big ones, smoothed both ways so it never lags behind
        float[] fwd = new float[n], back = new float[n], cam = new float[n];
        for (int i = 0; i < n; i++) {
            float target = clampCentre(cx[i], window);
            float prev = i == 0 ? target : fwd[i - 1];
            fwd[i] = Math.abs(target - prev) < window * 0.08f ? prev : prev + (target - prev) * 0.5f;
        }
        for (int i = n - 1; i >= 0; i--) {
            float target = clampCentre(cx[i], window);
            float prev = i == n - 1 ? target : back[i + 1];
            back[i] = Math.abs(target - prev) < window * 0.08f ? prev : prev + (target - prev) * 0.5f;
        }
        for (int i = 0; i < n; i++) cam[i] = clampCentre((fwd[i] + back[i]) / 2f, window);
        return new FaceTrack(startMs, step, window, cx, cy, fh, cam, any);
    }

    /**
     * Whether the video already has captions burned in: changing lines of text, at caption size,
     * in at least half of eight frames across the clip. Logos and fixed titles don't change, so they don't count.
     * Returns the average height of the text as a share of the frame (0..1), or -1 if none.
     */
    static float burnedCaptions(Context ctx, Uri uri, long startMs, long endMs) {
        TextRecognizer texts = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        int withText = 0, samples = 8;
        float ySum = 0;
        java.util.Set<String> seen = new java.util.HashSet<>();
        try {
            r.setDataSource(ctx, uri);
            for (int i = 0; i < samples; i++) {
                long t = startMs + (endMs - startMs) * (2L * i + 1) / (2L * samples);
                Bitmap frame = Build.VERSION.SDK_INT >= 27
                    ? r.getScaledFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 960, 960)
                    : r.getFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                if (frame == null) continue;
                Text tx = null;
                try { tx = Tasks.await(texts.process(InputImage.fromBitmap(frame, 0))); } catch (Exception ignored) { }
                if (tx != null) {
                    float minSide = Math.min(frame.getWidth(), frame.getHeight());
                    for (Text.TextBlock b : tx.getTextBlocks()) {
                        Rect bb = b.getBoundingBox();
                        if (bb == null) continue;
                        String words = b.getText().replaceAll("\\s+", " ").trim();
                        // Caption-like: a few words, readable size, not a tiny label
                        if (words.split(" ").length >= 2 && bb.height() >= minSide * 0.03f && words.length() <= 80) {
                            withText++;
                            ySum += bb.exactCenterY() / frame.getHeight();
                            seen.add(words.toLowerCase(java.util.Locale.ROOT));
                            break;
                        }
                    }
                }
                frame.recycle();
            }
        } catch (Exception ignored) {
            return -1;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
            texts.close();
        }
        return withText >= samples / 2 && seen.size() >= 3 ? ySum / withText : -1;
    }

    private static float clampCentre(float c, float window) {
        return Math.max(window / 2, Math.min(1 - window / 2, c));
    }

    private static float area(Rect r) {
        return (float) r.width() * r.height();
    }
}
