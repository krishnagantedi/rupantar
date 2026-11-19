package in.rupantar.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.OverlaySettings;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.effect.StaticOverlaySettings;
import androidx.media3.effect.TextureOverlay;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.collect.ImmutableList;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Makes vertical Shorts on the phone from the creator's own video:
 * cuts a time range, crops to 9:16, burns in captions, and can replace the sound with an AI voice.
 */
@UnstableApi
@CapacitorPlugin(name = "Clips")
public class ClipsPlugin extends Plugin {

    private Transformer transformer;
    private final Handler handler = new Handler(Looper.getMainLooper());

    /** Opens the phone's file picker for the original video and keeps permission to read it later. */
    @PluginMethod
    public void pickVideo(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        if (Boolean.TRUE.equals(call.getBoolean("allowAudio", false))) {
            intent.setType("*/*");
            intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"video/*", "audio/*"});
        } else {
            intent.setType("video/*");
        }
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("cancelled", "CANCELLED");
            return;
        }
        Uri uri = result.getData().getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException ignored) {
            // Some providers don't offer lasting access; the clip still works this session
        }
        JSObject ret = describe(uri, Boolean.TRUE.equals(call.getBoolean("allowAudio", false)));
        if (ret == null) {
            call.reject("That file can't be read. Choose a video or audio file.");
            return;
        }
        call.resolve(ret);
    }

    /** Checks a saved video is still readable (it may have been deleted or moved). */
    @PluginMethod
    public void check(PluginCall call) {
        String uri = call.getString("uri");
        JSObject ret = uri == null ? null : describe(Uri.parse(uri), false);
        JSObject out = new JSObject();
        out.put("ok", ret != null);
        if (ret != null) out.put("durationMs", ret.optLong("durationMs"));
        call.resolve(out);
    }

    private JSObject describe(Uri uri, boolean allowAudio) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(getContext(), uri);
            String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            String hasVideo = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO);
            if (d == null || (!allowAudio && !"yes".equals(hasVideo))) return null;
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            ret.put("durationMs", Long.parseLong(d));
            ret.put("name", displayName(uri));
            ret.put("size", sizeOf(uri));
            ret.put("mimeType", getContext().getContentResolver().getType(uri));
            ret.put("hasVideo", "yes".equals(hasVideo));
            return ret;
        } catch (Exception e) {
            return null;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
        }
    }

    private long sizeOf(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
        } catch (Exception ignored) { }
        return -1;
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) { }
        return "video";
    }

    /**
     * Makes one Short.
     * uri, startMs, endMs: part of the original video.
     * captions: [{text, startMs, endMs}] timed from the clip start, or
     * chunks: [text] spread evenly (by length) over the AI voice.
     * audioBase64: optional AI voice (mp3); the video's own sound is removed and the clip runs as long as the voice.
     */
    @PluginMethod
    public void make(PluginCall call) {
        // Transformer must be created, polled and cancelled on one thread: the main thread
        handler.post(() -> makeOnMain(call));
    }

    private void makeOnMain(PluginCall call) {
        if (transformer != null) {
            call.reject("Another clip is still being made.");
            return;
        }
        String uriString = call.getString("uri");
        Long startMs = number(call, "startMs");
        Long endMs = number(call, "endMs");
        if (uriString == null || startMs == null || endMs == null || endMs <= startMs) {
            call.reject("Missing video or times.");
            return;
        }
        Uri uri = Uri.parse(uriString);
        String audioBase64 = call.getString("audioBase64");

        try {
            File dir = new File(getContext().getCacheDir(), "clips");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File out = new File(dir, "rupantar-" + System.currentTimeMillis() + ".mp4");

            List<Caption> captions = new ArrayList<>();
            File voice = null;
            long clipEnd = endMs;

            if (audioBase64 != null) {
                voice = new File(dir, "voice-" + System.currentTimeMillis() + ".mp3");
                try (OutputStream os = new FileOutputStream(voice)) {
                    os.write(Base64.decode(audioBase64, Base64.DEFAULT));
                }
                long voiceMs = durationOf(voice);
                if (voiceMs <= 0) throw new IllegalStateException("The AI voice couldn't be read.");
                long videoMs = durationOf(uri);
                // The picture runs as long as the voice; if the chosen part is too short, carry on into the video
                clipEnd = Math.min(startMs + voiceMs, videoMs > 0 ? videoMs : startMs + voiceMs);
                captions = spread(call.getArray("chunks"), clipEnd - startMs);
            } else {
                captions = timed(call.getArray("captions"));
            }

            MediaItem video = new MediaItem.Builder()
                .setUri(uri)
                .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder()
                    .setStartPositionMs(startMs)
                    .setEndPositionMs(clipEnd)
                    .build())
                .build();

            ImmutableList.Builder<TextureOverlay> overlays = ImmutableList.builder();
            if (!captions.isEmpty()) overlays.add(new CaptionOverlay(captions));
            Effects effects = new Effects(
                ImmutableList.of(),
                ImmutableList.of(
                    Presentation.createForWidthAndHeight(1080, 1920, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
                    new OverlayEffect(overlays.build())
                )
            );

            EditedMediaItem videoItem = new EditedMediaItem.Builder(video)
                .setRemoveAudio(voice != null)
                .setEffects(effects)
                .build();

            final File voiceFile = voice;
            transformer = new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition composition, ExportResult exportResult) {
                        finish();
                        if (voiceFile != null) //noinspection ResultOfMethodCallIgnored
                            voiceFile.delete();
                        JSObject ret = new JSObject();
                        ret.put("path", out.getAbsolutePath());
                        ret.put("durationMs", exportResult.durationMs);
                        ret.put("savedToGallery", saveToGallery(out, call.getString("title", "Rupantar clip")));
                        call.resolve(ret);
                    }

                    @Override
                    public void onError(Composition composition, ExportResult exportResult, ExportException e) {
                        finish();
                        if (voiceFile != null) //noinspection ResultOfMethodCallIgnored
                            voiceFile.delete();
                        call.reject("The clip couldn't be made: " + e.getMessage(), e);
                    }
                })
                .build();

            if (voice != null) {
                EditedMediaItem audioItem = new EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(voice))).build();
                Composition composition = new Composition.Builder(ImmutableList.of(
                    new EditedMediaItemSequence(ImmutableList.of(videoItem)),
                    new EditedMediaItemSequence(ImmutableList.of(audioItem))
                )).build();
                transformer.start(composition, out.getAbsolutePath());
            } else {
                transformer.start(videoItem, out.getAbsolutePath());
            }
            reportProgress();
        } catch (Throwable e) {
            finish();
            call.reject("The clip couldn't be made: " + e.getMessage());
        }
    }

    /**
     * AI video, made only from the script: the AI voice, a scene per sentence (soft colour
     * backgrounds with a slow zoom, the hook as a title) and big word-by-word captions.
     * Needs no video file.
     */
    @PluginMethod
    public void makeAi(PluginCall call) {
        handler.post(() -> makeAiOnMain(call));
    }

    private void makeAiOnMain(PluginCall call) {
        if (transformer != null) {
            call.reject("Another clip is still being made.");
            return;
        }
        String audioBase64 = call.getString("audioBase64");
        String hook = call.getString("hook", "Rupantar");
        JSArray scenesJs = call.getArray("scenes");
        if (audioBase64 == null || scenesJs == null || scenesJs.length() == 0) {
            call.reject("Missing voice or script.");
            return;
        }
        File voice = null;
        File blank = null;
        try {
            File dir = new File(getContext().getCacheDir(), "clips");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            long stamp = System.currentTimeMillis();
            File out = new File(dir, "rupantar-ai-" + stamp + ".mp4");
            voice = new File(dir, "voice-" + stamp + ".mp3");
            try (OutputStream os = new FileOutputStream(voice)) {
                os.write(Base64.decode(audioBase64, Base64.DEFAULT));
            }
            long voiceMs = durationOf(voice);
            if (voiceMs <= 0) throw new IllegalStateException("The AI voice couldn't be read.");
            long totalUs = voiceMs * 1000;

            // Scenes from the storyboard, timed by how long each takes to say
            List<MotionOverlay.Scene> scenes = new ArrayList<>();
            for (int i = 0; i < scenesJs.length(); i++) {
                JSONObject o = scenesJs.getJSONObject(i);
                List<String> words = new ArrayList<>();
                org.json.JSONArray w = o.optJSONArray("words");
                if (w != null) for (int j = 0; j < w.length(); j++) words.add(w.getString(j));
                scenes.add(new MotionOverlay.Scene(o.optString("type", "title"), o.optString("text", ""), o.optString("number", ""), words));
            }
            long[] at = MotionOverlay.spans(MotionOverlay.texts(scenes), totalUs);
            for (int i = 0; i < scenes.size(); i++) {
                scenes.get(i).startUs = at[i];
                scenes.get(i).endUs = at[i + 1];
            }
            List<String> chunkTexts = new ArrayList<>();
            JSArray chunksJs = call.getArray("chunks");
            if (chunksJs != null) for (int i = 0; i < chunksJs.length(); i++) chunkTexts.add(chunksJs.getString(i));
            long[] cat = MotionOverlay.spans(chunkTexts, totalUs);
            List<MotionOverlay.Chunk> chunks = new ArrayList<>();
            for (int i = 0; i < chunkTexts.size(); i++) chunks.add(new MotionOverlay.Chunk(chunkTexts.get(i), cat[i], cat[i + 1]));

            // A plain picture as the base track; every frame is drawn on top by MotionOverlay
            blank = new File(dir, "base-" + stamp + ".png");
            android.graphics.Bitmap base = android.graphics.Bitmap.createBitmap(MotionOverlay.W, MotionOverlay.H, android.graphics.Bitmap.Config.ARGB_8888);
            base.eraseColor(0xFFEAF5F0);
            try (OutputStream os = new FileOutputStream(blank)) {
                base.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, os);
            }
            base.recycle();

            EditedMediaItem picture = new EditedMediaItem.Builder(
                new MediaItem.Builder().setUri(Uri.fromFile(blank)).setImageDurationMs(voiceMs).build())
                .setFrameRate(30)
                .setEffects(new Effects(ImmutableList.of(), ImmutableList.of(
                    Presentation.createForWidthAndHeight(MotionOverlay.W, MotionOverlay.H, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
                    new OverlayEffect(ImmutableList.of(new MotionOverlay(scenes, chunks, totalUs)))
                )))
                .build();
            EditedMediaItem audioItem = new EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(voice))).build();
            Composition composition = new Composition.Builder(ImmutableList.of(
                new EditedMediaItemSequence(ImmutableList.of(picture)),
                new EditedMediaItemSequence(ImmutableList.of(audioItem))
            )).build();

            final File voiceFile = voice, baseFile = blank;
            transformer = new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition c, ExportResult r) {
                        finish();
                        delete(voiceFile, baseFile);
                        JSObject ret = new JSObject();
                        ret.put("path", out.getAbsolutePath());
                        ret.put("durationMs", r.durationMs);
                        ret.put("savedToGallery", saveToGallery(out, hook));
                        call.resolve(ret);
                    }

                    @Override
                    public void onError(Composition c, ExportResult r, ExportException e) {
                        finish();
                        delete(voiceFile, baseFile);
                        call.reject("The AI video couldn't be made: " + e.getMessage());
                    }
                })
                .build();
            transformer.start(composition, out.getAbsolutePath());
            reportProgress();
        } catch (Throwable e) {
            finish();
            delete(voice, blank);
            call.reject("The AI video couldn't be made: " + e.getMessage());
        }
    }

    private static void delete(File... files) {
        for (File f : files) if (f != null) //noinspection ResultOfMethodCallIgnored
            f.delete();
    }

    /** Reads a number from JS whether it arrives as an int, a long or a double (0 arrives as an int) */
    private static Long number(PluginCall call, String key) {
        Object v = call.getData().opt(key);
        return v instanceof Number ? ((Number) v).longValue() : null;
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        handler.post(() -> {
            if (transformer != null) transformer.cancel();
            finish();
            call.resolve();
        });
    }

    /** Returns (and clears) the last crash report, if the app crashed last time */
    @PluginMethod
    public void lastCrash(PluginCall call) {
        File f = new File(getContext().getFilesDir(), "last-crash.txt");
        JSObject ret = new JSObject();
        if (f.exists()) {
            try (InputStream in = new FileInputStream(f)) {
                byte[] b = new byte[(int) Math.min(f.length(), 20000)];
                int n = in.read(b);
                ret.put("report", new String(b, 0, Math.max(0, n)));
            } catch (Exception ignored) { }
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
        call.resolve(ret);
    }

    /** Opens the share sheet for a finished clip (YouTube, Instagram, WhatsApp…). */
    @PluginMethod
    public void share(PluginCall call) {
        String path = call.getString("path");
        if (path == null || !new File(path).exists()) {
            call.reject("The clip file is gone. Make it again.");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", new File(path));
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("video/mp4");
        send.putExtra(Intent.EXTRA_STREAM, uri);
        String text = call.getString("text");
        if (text != null) send.putExtra(Intent.EXTRA_TEXT, text);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, "Share clip");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(chooser);
        call.resolve();
    }

    private void finish() {
        transformer = null;
        handler.removeCallbacks(progressTick);
    }

    private final Runnable progressTick = new Runnable() {
        @Override
        public void run() {
            Transformer t = transformer;
            if (t == null) return;
            try {
                ProgressHolder holder = new ProgressHolder();
                if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) {
                    JSObject p = new JSObject();
                    p.put("percent", holder.progress);
                    notifyListeners("progress", p);
                }
            } catch (Throwable ignored) {
                // progress is only for display
            }
            handler.postDelayed(this, 500);
        }
    };

    private void reportProgress() {
        handler.removeCallbacks(progressTick);
        handler.postDelayed(progressTick, 500);
    }

    private long durationOf(Object source) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            if (source instanceof File) r.setDataSource(((File) source).getAbsolutePath());
            else r.setDataSource(getContext(), (Uri) source);
            String d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            return d == null ? 0 : Long.parseLong(d);
        } catch (Exception e) {
            return 0;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
        }
    }

    private boolean saveToGallery(File file, String title) {
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Video.Media.DISPLAY_NAME, file.getName());
            v.put(MediaStore.Video.Media.TITLE, title);
            v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
            Uri collection;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Rupantar");
                collection = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            } else {
                return false; // Older phones would need a storage permission; the clip can still be shared
            }
            Uri item = getContext().getContentResolver().insert(collection, v);
            if (item == null) return false;
            try (InputStream in = new FileInputStream(file); OutputStream os = getContext().getContentResolver().openOutputStream(item)) {
                if (os == null) return false;
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------- captions ---------- */

    private static final class Caption {
        final String text;
        final long startUs;
        final long endUs;
        Caption(String text, long startMs, long endMs) {
            this.text = text;
            this.startUs = startMs * 1000;
            this.endUs = endMs * 1000;
        }
    }

    private List<Caption> timed(JSArray arr) throws Exception {
        List<Caption> out = new ArrayList<>();
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i);
            out.add(new Caption(o.getString("text"), o.getLong("startMs"), o.getLong("endMs")));
        }
        return out;
    }

    /** Spreads caption chunks over a duration, longer chunks getting more time */
    private List<Caption> spread(JSArray arr, long totalMs) throws Exception {
        List<Caption> out = new ArrayList<>();
        if (arr == null || arr.length() == 0) return out;
        int total = 0;
        List<String> chunks = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            String s = arr.getString(i);
            chunks.add(s);
            total += Math.max(1, s.length());
        }
        long t = 0;
        for (String s : chunks) {
            long d = totalMs * Math.max(1, s.length()) / total;
            out.add(new Caption(s, t, t + d));
            t += d;
        }
        return out;
    }

    /** Draws the caption for the current moment near the bottom of the frame, wrapped to fit */
    private static final class CaptionOverlay extends androidx.media3.effect.BitmapOverlay {
        private final List<Caption> captions;
        private final OverlaySettings settings = new StaticOverlaySettings.Builder().setBackgroundFrameAnchor(0f, -0.55f).build();
        private final Bitmap empty = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
        private final java.util.Map<Integer, Bitmap> cache = new java.util.HashMap<>();
        private long baseUs = -1;

        CaptionOverlay(List<Caption> captions) {
            this.captions = captions;
        }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            if (baseUs < 0) baseUs = presentationTimeUs;
            long t = presentationTimeUs - baseUs;
            for (int i = 0; i < captions.size(); i++) {
                Caption c = captions.get(i);
                if (t >= c.startUs && t < c.endUs) {
                    Bitmap b = cache.get(i);
                    if (b == null) {
                        b = render(c.text);
                        cache.put(i, b);
                    }
                    return b;
                }
            }
            return empty;
        }

        private static Bitmap render(String s) {
            android.text.TextPaint p = new android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            p.setTextSize(64);
            p.setColor(Color.WHITE);
            p.setTypeface(android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD));
            int maxW = 900;
            android.text.StaticLayout l = android.text.StaticLayout.Builder.obtain(s, 0, s.length(), p, maxW)
                .setAlignment(android.text.Layout.Alignment.ALIGN_CENTER)
                .setMaxLines(3)
                .setEllipsize(android.text.TextUtils.TruncateAt.END)
                .build();
            int w = maxW + 60, h = l.getHeight() + 44;
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            android.graphics.Canvas c = new android.graphics.Canvas(b);
            android.graphics.Paint box = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            box.setColor(0xB3000000);
            float lineW = 0;
            for (int i = 0; i < l.getLineCount(); i++) lineW = Math.max(lineW, l.getLineWidth(i));
            float left = (w - lineW) / 2f - 24;
            c.drawRoundRect(new android.graphics.RectF(Math.max(0, left), 0, Math.min(w, w - left), h), 28, 28, box);
            c.translate(30, 22);
            l.draw(c);
            return b;
        }

        @Override
        public OverlaySettings getOverlaySettings(long presentationTimeUs) {
            return settings;
        }
    }
}
