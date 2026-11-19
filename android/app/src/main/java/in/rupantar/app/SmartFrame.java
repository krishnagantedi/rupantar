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
        long step = 1000;
        try {
            r.setDataSource(ctx, uri);
            int n = (int) Math.max(1, (endMs - startMs) / step);
            for (int i = 0; i < n; i++) {
                long t = startMs + i * step + step / 2;
                Bitmap frame = Build.VERSION.SDK_INT >= 27
                    ? r.getScaledFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 640, 640)
                    : r.getFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                boolean fit = false;
                float centre = 0.5f;
                if (frame != null) {
                    if (frame.getWidth() > 960) frame = Bitmap.createScaledBitmap(frame, 640, Math.round(640f * frame.getHeight() / frame.getWidth()), true);
                    float fw = frame.getWidth();
                    InputImage img = InputImage.fromBitmap(frame, 0);
                    List<Face> fs = Collections.emptyList();
                    Text tx = null;
                    try { fs = Tasks.await(faces.process(img)); } catch (Exception ignored) { }
                    try { tx = Tasks.await(texts.process(img)); } catch (Exception ignored) { }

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
                            if (bb == null || bb.height() < frame.getHeight() * 0.035f) continue; // ignore tiny print
                            big++;
                            minX = Math.min(minX, bb.left / fw);
                            maxX = Math.max(maxX, bb.right / fw);
                        }
                        if (big > 0) {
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

        // Join seconds into shots; very short shots merge into their neighbours so the picture doesn't jump
        for (int i = 0; i < fitAt.size(); i++) {
            boolean fit = fitAt.get(i)[0];
            long s = startMs + i * step, e = i == fitAt.size() - 1 ? endMs : s + step;
            Shot last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && last.fit == fit && (fit || Math.abs(last.centerX - centreAt.get(i)) < window * 0.25f)) {
                last.endMs = e;
            } else {
                out.add(new Shot(fit, centreAt.get(i), s, e));
            }
        }
        for (int pass = 0; pass < 3; pass++)
            for (int i = 0; i < out.size(); i++) {
                Shot sh = out.get(i);
                if (sh.endMs - sh.startMs >= 2000 || out.size() == 1) continue;
                Shot into = i > 0 ? out.get(i - 1) : out.get(i + 1);
                if (i > 0) into.endMs = sh.endMs; else into.startMs = sh.startMs;
                out.remove(i);
                i--;
            }
        // Merge neighbours that ended up the same
        for (int i = 1; i < out.size(); i++) {
            Shot a = out.get(i - 1), b = out.get(i);
            if (a.fit && b.fit) {
                a.endMs = b.endMs;
                out.remove(i);
                i--;
            }
        }
        return out;
    }

    private static float clampCentre(float c, float window) {
        return Math.max(window / 2, Math.min(1 - window / 2, c));
    }

    private static float area(Rect r) {
        return (float) r.width() * r.height();
    }
}
