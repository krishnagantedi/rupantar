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

    // Shared by the whole app process: when Android closes and reopens Rupantar's screen (after switching apps),
    // a new copy of this plugin starts while the video already being made keeps going in the background
    private static Transformer transformer;
    private final Handler handler = new Handler(Looper.getMainLooper());

    /** Opens the phone's file picker for the original video and keeps permission to read it later. */
    /**
     * Uploads a finished video file to a signed storage link, straight from the phone. (The page can't read the file
     * itself: it's served from the website, and the phone's file server is another origin.)
     */
    @PluginMethod
    public void uploadFile(PluginCall call) {
        String path = call.getString("path");
        String url = call.getString("url");
        String type = call.getString("contentType", "video/mp4");
        if (path == null || url == null) {
            call.reject("Missing file or link.");
            return;
        }
        new Thread(() -> {
            java.net.HttpURLConnection c = null;
            try {
                File f = new File(path.startsWith("file://") ? Uri.parse(path).getPath() : path);
                if (!f.exists()) throw new IllegalStateException("The video file isn't on this phone any more.");
                c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                c.setRequestMethod("PUT");
                c.setDoOutput(true);
                c.setConnectTimeout(30_000);
                c.setReadTimeout(120_000);
                c.setRequestProperty("Content-Type", type);
                c.setFixedLengthStreamingMode(f.length());
                try (InputStream in = new FileInputStream(f); OutputStream out = c.getOutputStream()) {
                    byte[] buf = new byte[256 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                int code = c.getResponseCode();
                if (code < 200 || code >= 300) throw new IllegalStateException("Upload failed (" + code + ")");
                JSObject r = new JSObject();
                r.put("size", f.length());
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Upload failed" : e.getMessage());
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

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
        String uriString = call.getString("uri");
        Long startMs = number(call, "startMs");
        Long endMs = number(call, "endMs");
        if (uriString == null || startMs == null || endMs == null || endMs <= startMs) {
            call.reject("Missing video or times.");
            return;
        }
        Args args = new Args(call.getData());
        VideoWorkService.start(getContext());
        Job job = newJob("clip", call);
        call.resolve(job.toJs());
        enqueue(job, () -> {
            Uri uri = Uri.parse(uriString);
            job.stage = "framing";
            // AI framing runs off the main thread; the encoder then runs on the main thread
            boolean smart = "smart".equals(args.getString("framing", "fit"));
            new Thread(() -> {
                float aspect = SmartFrame.aspect(getContext(), uri);
                List<SmartFrame.Shot> shots;
                if (smart) {
                    shots = SmartFrame.analyse(getContext(), uri, startMs, endMs, aspect, pct -> {
                        job.percent = pct;
                        publishJobs(false);
                    });
                } else {
                    // Full frame: nothing is ever cut (a portrait video simply fills the screen)
                    shots = new ArrayList<>();
                    shots.add(new SmartFrame.Shot(aspect > 0.7f, 0.5f, startMs, endMs));
                }
                handler.post(() -> {
                    job.stage = "rendering";
                    job.percent = 0;
                    makeOnMain(job, args, uri, startMs, endMs, aspect, shots);
                });
            }).start();
        });
    }

    /**
     * A clip made with a formula: the creator's chosen set of edits in one go.
     * uri, startMs, endMs, title (the hook), captions [{text, startMs, endMs}] from the clip start,
     * speech (the words said, for dubbing), baseUrl, projectId, shortIndex, and steps:
     * framing, trimPauses, punchIn, captions, captionStyle, hook, progressBar, evenVolume,
     * pictures, dub, dubLanguage, dubVoice.
     */
    @PluginMethod
    public void makeFormula(PluginCall call) {
        String uriString = call.getString("uri");
        Long startArg = number(call, "startMs");
        Long endArg = number(call, "endMs");
        JSObject steps = call.getObject("steps");
        if (uriString == null || startArg == null || endArg == null || endArg <= startArg || steps == null) {
            call.reject("Missing video, times or formula.");
            return;
        }
        final long startMs = startArg, endMs = endArg;
        final String base = call.getString("baseUrl", ""), projectId = call.getString("projectId", "");
        final int shortIndex = call.getInt("shortIndex", 0);
        final String title = call.getString("title", "");
        final String speech = call.getString("speech", "");
        final JSArray capsIn = call.getArray("captions", new JSArray());
        final JSObject captionLook = call.getObject("captionLook");
        final JSArray phrasesIn = call.getArray("phrases", new JSArray());
        // Captions the creator edited in the caption editor: used exactly as given
        final JSObject captionDoc = call.getObject("captionDoc");
        // Scene builder: graphics and badges planned (and maybe reviewed) in the app; planned here when not given
        final JSObject scenePlanIn = call.getObject("scenePlan");
        VideoWorkService.start(getContext());
        Job job = newJob("clip", call);
        job.stage = "preparing";
        job.percent = 2;
        publishJobs(true);
        call.resolve(job.toJs());

        new Thread(() -> {
            File voice = null;
            try {
                Uri uri = Uri.parse(uriString);
                long stamp = System.currentTimeMillis();
                File dir = new File(getContext().getCacheDir(), "clips");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                String api = base + "/api/projects/" + projectId;
                List<String> notes = new ArrayList<>();

                // 1. Dub: the words translated and spoken, with captions timed to the new voice
                List<FormulaOverlays.Cap> dubCaps = null;
                long voiceMs = 0;
                if (steps.optBoolean("dub")) {
                    JSONObject q = new JSONObject();
                    q.put("index", shortIndex);
                    q.put("language", steps.optString("dubLanguage", "hi"));
                    q.put("voice", steps.optString("dubVoice", "xfemale"));
                    q.put("text", speech);
                    JSONObject r = new JSONObject(new String(post(api + "/dub/", q.toString(), 200_000), java.nio.charset.StandardCharsets.UTF_8));
                    if (!r.has("audio")) throw new IllegalStateException(r.optString("error", "The dub didn't work. Try again."));
                    voice = new File(dir, "dub-" + stamp + ".wav");
                    try (OutputStream os = new FileOutputStream(voice)) {
                        os.write(Base64.decode(r.optString("audio"), Base64.DEFAULT));
                    }
                    voiceMs = durationOf(voice);
                    if (voiceMs <= 0) voiceMs = r.optLong("durationMs", 0);
                    if (voiceMs <= 0) throw new IllegalStateException("The dubbed voice couldn't be read.");
                    dubCaps = new ArrayList<>();
                    org.json.JSONArray dl = r.optJSONArray("lines");
                    if (dl != null && dl.length() > 0) {
                        // Word by word, timed to the new voice itself
                        List<String> texts = new ArrayList<>();
                        List<long[]> spans = new ArrayList<>();
                        for (int i = 0; i < dl.length(); i++) {
                            JSONObject l = dl.getJSONObject(i);
                            texts.add(l.optString("text"));
                            spans.add(new long[]{l.optLong("startMs"), l.optLong("endMs")});
                        }
                        AudioScan.Envelope venv = AudioScan.envelope(getContext(), Uri.fromFile(voice), 0, voiceMs, null);
                        for (WordTimer.Chunk ch : WordTimer.chunks(WordTimer.align(texts, spans, venv))) dubCaps.add(capOf(ch, x -> x));
                    } else {
                        org.json.JSONArray dc = r.optJSONArray("captions");
                        for (int i = 0; dc != null && i < dc.length(); i++) {
                            JSONObject c = dc.getJSONObject(i);
                            dubCaps.add(new FormulaOverlays.Cap(c.optString("text"), c.optLong("startMs") * 1000, c.optLong("endMs") * 1000));
                        }
                    }
                }
                job.percent = 15;
                handler.post(() -> publishJobs(false));

                // 2. AI pictures at the moments they explain best (the clip is still made if they fail)
                List<long[]> picAt = new ArrayList<>(); // [captionStartMs from clip start]
                List<Bitmap[]> picFrames = new ArrayList<>();
                if (steps.optBoolean("pictures") && capsIn.length() >= 3) {
                    try {
                        org.json.JSONArray texts = new org.json.JSONArray();
                        for (int i = 0; i < capsIn.length(); i++) texts.put(capsIn.getJSONObject(i).optString("text"));
                        JSONObject q = new JSONObject();
                        q.put("index", shortIndex);
                        q.put("captions", texts);
                        JSONObject r = new JSONObject(new String(post(api + "/broll/", q.toString(), 90_000), java.nio.charset.StandardCharsets.UTF_8));
                        org.json.JSONArray pics = r.optJSONArray("pictures");
                        for (int i = 0; pics != null && i < pics.length(); i++) {
                            JSONObject pic = pics.getJSONObject(i);
                            int at = pic.optInt("at", -1);
                            if (at < 0 || at >= capsIn.length()) continue;
                            byte[] bytes = Base64.decode(pic.optString("image"), Base64.DEFAULT);
                            Bitmap img = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                            if (img == null) continue;
                            picFrames.add(FormulaOverlays.Picture.frames(img));
                            img.recycle();
                            picAt.add(new long[]{capsIn.getJSONObject(at).optLong("startMs")});
                        }
                    } catch (Exception e) {
                        String m = e.getMessage();
                        notes.add(m != null && m.length() < 160 ? m : "Made without AI pictures this time.");
                    }
                }
                // 2b. Scene builder: motion graphics that cut in on the words they show, and badges over the face
                JSONObject scenePlan = null;
                if (voice == null && scenePlanIn != null) scenePlan = new JSONObject(scenePlanIn.toString());
                else if (voice == null && steps.optBoolean("scenes") && phrasesIn.length() >= 2) {
                    try {
                        JSONObject q = new JSONObject();
                        q.put("index", shortIndex);
                        q.put("phrases", new org.json.JSONArray(phrasesIn.toString()));
                        q.put("clipMs", endMs - startMs);
                        scenePlan = new JSONObject(new String(post(api + "/scenes/", q.toString(), 85_000), java.nio.charset.StandardCharsets.UTF_8));
                    } catch (Exception e) {
                        notes.add("Made without scene graphics this time.");
                    }
                }
                if (scenePlan != null && !scenePlan.optString("planId", "").isEmpty()) job.videoId = scenePlan.optString("planId");
                // Logos for named brands: official files in the site's /brands folder (a plain icon when there isn't one)
                java.util.Map<String, Bitmap> logos = new java.util.HashMap<>();
                org.json.JSONArray badgesIn = scenePlan == null ? null : scenePlan.optJSONArray("badges");
                List<String> brands = new ArrayList<>();
                for (int i = 0; badgesIn != null && i < badgesIn.length(); i++) brands.add(badgesIn.getJSONObject(i).optString("brand", ""));
                // and the logos in composed graphics
                org.json.JSONArray personAll = scenePlan == null ? null : scenePlan.optJSONArray("person");
                for (int i = 0; personAll != null && i < personAll.length(); i++) {
                    JSONObject comp = personAll.getJSONObject(i).optJSONObject("comp");
                    org.json.JSONArray els = comp == null ? null : comp.optJSONArray("elements");
                    for (int j = 0; els != null && j < els.length(); j++) if ("logo".equals(els.getJSONObject(j).optString("type"))) brands.add(els.getJSONObject(j).optString("brand", ""));
                }
                for (String brand : brands) {
                    if (brand.isEmpty() || logos.containsKey(brand)) continue;
                    Bitmap logo = null;
                    try {
                        byte[] img = get(base + "/brands/" + brand + ".png", 15_000);
                        logo = android.graphics.BitmapFactory.decodeByteArray(img, 0, img.length);
                    } catch (Exception ignored) { }
                    logos.put(brand, logo);
                }
                job.percent = 30;
                handler.post(() -> publishJobs(false));

                // 3. Framing and the sound: which parts to keep, and how much to lift the volume
                long s0 = startMs, e0 = endMs;
                if (voice != null) {
                    long srcMs = durationOf(uri);
                    e0 = srcMs > 0 ? Math.min(srcMs, s0 + voiceMs) : s0 + voiceMs;
                }
                final long from = s0, to = e0;
                job.stage = "framing";
                handler.post(() -> publishJobs(false));
                float aspect = SmartFrame.aspect(getContext(), uri);
                String framing = steps.optString("framing", "smart");
                boolean styled = steps.optBoolean("captions", true) && "styled".equals(steps.optString("captionStyle"));
                // Where the face is over time: to follow it ("Track face"), and to keep styled captions off it
                boolean needTrack = "track".equals(framing) || (styled && "smart".equals(steps.optString("captionPlace", "smart")) && !"fit".equals(framing));
                SmartFrame.FaceTrack track = null;
                List<SmartFrame.Shot> shots;
                if ("smart".equals(framing)) {
                    shots = SmartFrame.analyse(getContext(), uri, from, to, aspect, pct -> {
                        if (job.cancelled) throw new java.util.concurrent.CancellationException();
                        job.percent = 30 + pct * (needTrack ? 20 : 40) / 100;
                        publishJobs(false);
                    });
                } else {
                    shots = new ArrayList<>();
                    // Track face always crops to vertical; whole frame keeps everything
                    shots.add(new SmartFrame.Shot(!"track".equals(framing) && aspect > 0.7f, 0.5f, from, to));
                }
                if (needTrack) {
                    final int pFrom = "smart".equals(framing) ? 50 : 30, pSpan = "smart".equals(framing) ? 20 : 40;
                    track = SmartFrame.track(getContext(), uri, from, to, aspect, pct -> {
                        if (job.cancelled) throw new java.util.concurrent.CancellationException();
                        job.percent = pFrom + pct * pSpan / 100;
                        publishJobs(false);
                    });
                }
                // Cancelled while looking at the video: stop here and free the memory
                if (job.cancelled) {
                    if (voice != null) //noinspection ResultOfMethodCallIgnored
                        voice.delete();
                    return;
                }
                boolean trim = voice == null && steps.optBoolean("trimPauses");
                boolean even = voice == null && steps.optBoolean("evenVolume");
                // One listen to the sound serves pause cutting, volume and word timing
                boolean timeWords = voice == null && steps.optBoolean("captions", true) && phrasesIn.length() > 0;
                AudioScan.Envelope env = trim || even || timeWords ? AudioScan.envelope(getContext(), uri, from, to, null) : null;
                AudioScan.Result scan = AudioScan.scan(env, from, to, trim, even);
                if ((trim || even) && !scan.hadAudio) notes.add("This video has no sound track, so pauses and volume were left as they are.");

                // The brief's "later take wins": earlier takes of a repeated line are cut too
                final List<long[]> kept = minus(scan.keep, steps.optJSONArray("dropRanges"));

                // 4. Pieces: each framing shot, minus the cut pauses and earlier takes, in order
                List<long[]> pieces = new ArrayList<>(); // {srcStart, srcEnd, shotIndex}
                for (int si = 0; si < shots.size(); si++) {
                    SmartFrame.Shot sh = shots.get(si);
                    for (long[] k : kept) {
                        long a = Math.max(sh.startMs, k[0]), b = Math.min(sh.endMs, k[1]);
                        if (b - a >= 120) pieces.add(new long[]{a, b, si});
                    }
                }
                pieces.sort((x, y) -> Long.compare(x[0], y[0]));
                if (pieces.isEmpty()) pieces.add(new long[]{from, to, 0});
                long totalMs = 0;
                for (long[] pc : pieces) totalMs += pc[1] - pc[0];

                // Source time (from the clip start) to time in the finished clip
                final List<long[]> keep = kept;
                java.util.function.LongUnaryOperator out = rel -> {
                    long abs = from + rel, acc = 0;
                    for (long[] k : keep) {
                        if (abs <= k[0]) break;
                        acc += Math.min(abs, k[1]) - k[0];
                    }
                    return acc;
                };
                // Captions already burned into the video: skip ours, or put them at the top, as the formula says
                boolean wantCaps = steps.optBoolean("captions", true) || captionDoc != null, capsTop = false;
                boolean wantTop = "top".equals(steps.optString("ifCaptioned", "skip"));
                // Edited captions are always kept; with "Put mine at the top" they still move above the video's own
                if (wantCaps && (captionDoc == null || wantTop)) {
                    float existing = SmartFrame.burnedCaptions(getContext(), uri, from, to);
                    if (existing >= 0) {
                        if (wantTop && existing > 0.42f) {
                            capsTop = true;
                            steps.put("ownCaptionsY", existing);
                            notes.add("This video already has captions at the bottom, so Rupantar's sit near the top.");
                        } else if (captionDoc == null) {
                            wantCaps = false;
                            notes.add("This video already has captions, so Rupantar didn't add a second set. You can change this in the formula's Captions step.");
                        }
                    }
                }
                List<FormulaOverlays.Cap> caps = new ArrayList<>();
                if (wantCaps) {
                    if (captionDoc != null) {
                        org.json.JSONArray dc = captionDoc.optJSONArray("caps");
                        for (int i = 0; dc != null && i < dc.length(); i++) {
                            JSONObject c = dc.getJSONObject(i);
                            if (c.optBoolean("hidden")) continue;
                            FormulaOverlays.Cap cap = docCap(c, rel -> out.applyAsLong(Math.max(0, rel)));
                            if (cap.endUs - cap.startUs >= 80_000) caps.add(cap);
                        }
                    } else if (dubCaps != null) caps = dubCaps;
                    else if (timeWords) {
                        // Words timed to the voice, grouped into short captions, moved onto the edited timeline
                        for (WordTimer.Chunk ch : timedChunks(uri, from, to, phrasesIn, env, base, projectId)) {
                            FormulaOverlays.Cap c = capOf(ch, abs -> out.applyAsLong(Math.max(0, abs - from)));
                            if (c.endUs - c.startUs >= 120_000) caps.add(c);
                        }
                    } else for (int i = 0; i < capsIn.length(); i++) {
                        JSONObject c = capsIn.getJSONObject(i);
                        long a = out.applyAsLong(c.optLong("startMs")), b = out.applyAsLong(c.optLong("endMs"));
                        if (b - a >= 120) caps.add(new FormulaOverlays.Cap(c.optString("text"), a * 1000, b * 1000));
                    }
                }
                List<Long> picUs = new ArrayList<>();
                for (long[] pa : picAt) picUs.add(voice != null ? pa[0] * 1000 : out.applyAsLong(pa[0]) * 1000);
                final List<FormulaOverlays.Cap> finalCaps = caps;
                final long totalUs = (voice != null ? Math.max(voiceMs, totalMs) : totalMs) * 1000;
                final File voiceFile = voice;
                final float gain = scan.gain;
                final boolean captionsTop = capsTop;
                final SmartFrame.FaceTrack faceTrack = track;
                // Scene graphics and badges, moved onto the edited timeline
                org.json.JSONArray sceneLines = null;
                JSONObject sceneStyle = null;
                List<FormulaOverlays.BadgeSpec> badges = new ArrayList<>();
                if (scenePlan != null) {
                    org.json.JSONArray ls = scenePlan.optJSONArray("lines");
                    if (ls != null && ls.length() > 0) {
                        sceneLines = new org.json.JSONArray();
                        for (int i = 0; i < ls.length(); i++) {
                            JSONObject l = new JSONObject(ls.getJSONObject(i).toString());
                            long a = out.applyAsLong(Math.max(0, l.optLong("startMs"))), b = out.applyAsLong(Math.max(0, l.optLong("endMs")));
                            if (b - a < 600) continue;
                            l.put("startMs", a);
                            l.put("endMs", b);
                            sceneLines.put(l);
                        }
                        if (sceneLines.length() == 0) sceneLines = null;
                        sceneStyle = scenePlan.optJSONObject("style");
                    }
                    for (int i = 0; badgesIn != null && i < badgesIn.length(); i++) {
                        JSONObject bd = badgesIn.getJSONObject(i);
                        long a = out.applyAsLong(Math.max(0, bd.optLong("startMs"))), b = out.applyAsLong(Math.max(0, bd.optLong("endMs")));
                        if (b - a < 400) continue;
                        badges.add(new FormulaOverlays.BadgeSpec(a * 1000, b * 1000, logos.get(bd.optString("brand", "")), bd.optString("icon", ""), bd.optString("label", "")));
                    }
                }
                // On-person graphics: around the face, mapped onto the edited timeline
                org.json.JSONArray personIn = scenePlan == null ? null : scenePlan.optJSONArray("person"), personOut = null;
                if (personIn != null && personIn.length() > 0) {
                    personOut = new org.json.JSONArray();
                    for (int i = 0; i < personIn.length(); i++) {
                        JSONObject m = new JSONObject(personIn.getJSONObject(i).toString());
                        long a = out.applyAsLong(Math.max(0, m.optLong("startMs"))), b = out.applyAsLong(Math.max(0, m.optLong("endMs")));
                        if (b - a < 500) continue;
                        m.put("startMs", a);
                        m.put("endMs", b);
                        personOut.put(m);
                    }
                    if (sceneStyle == null) sceneStyle = scenePlan.optJSONObject("style");
                }
                final org.json.JSONArray cutLines = sceneLines, personMoments = personOut;
                final java.util.Map<String, Bitmap> brandLogos = logos;
                final JSONObject cutStyle = sceneStyle;
                job.note = notes.isEmpty() ? null : String.join(" ", notes);
                handler.post(() -> {
                    job.stage = "queued";
                    job.percent = 0;
                    publishJobs(true);
                    enqueue(job, () -> {
                        job.stage = "rendering";
                        formulaOnMain(job, uri, steps, title, aspect, shots, pieces, finalCaps, picUs, picFrames, totalUs, gain, voiceFile, faceTrack, captionLook, captionsTop, captionDoc, cutLines, cutStyle, badges, personMoments, brandLogos);
                    });
                });
                voice = null; // handed to the render, which cleans it up
            } catch (Exception e) {
                if (voice != null) //noinspection ResultOfMethodCallIgnored
                    voice.delete();
                String m = e.getMessage();
                handler.post(() -> job.fail(m == null || m.isEmpty() ? "The clip couldn't be made. Try again." : m));
            }
        }).start();
    }

    /**
     * Words timed to the voice and grouped into captions, absolute in the source (ms).
     * Each phrase is timed whole, against its full sound, even where it runs past the clip;
     * squeezing a 25-second phrase into a 15-second clip would race the captions ahead.
     */
    /**
     * When each word is said, from ElevenLabs Scribe through Rupantar's server: the phone cuts the audio
     * (no re-encoding) and sends it. Null when it isn't set up, the audio is too big, or anything fails,
     * so the captions fall back to timing on the phone.
     */
    private ScribeTimer.Result scribe(Uri uri, long a, long b, long clipFrom, long clipTo, String base, String projectId) {
        if (base == null || base.isEmpty() || projectId == null || projectId.isEmpty()) return null;
        try {
            ScribeTimer.Audio audio = ScribeTimer.cut(getContext(), uri, a, b, getContext().getCacheDir());
            // Too big with the whole phrases around it: just the clip
            if (audio == null) audio = ScribeTimer.cut(getContext(), uri, Math.max(0, clipFrom - 1500), clipTo + 1500, getContext().getCacheDir());
            if (audio == null) return null;
            try {
                byte[] out = post(base + "/api/projects/" + projectId + "/words", audio.bytes, "audio/mp4", 60_000);
                return ScribeTimer.parse(new JSONObject(new String(out, java.nio.charset.StandardCharsets.UTF_8)), audio.startMs);
            } finally {
                audio.bytes = null;
            }
        } catch (Exception e) {
            android.util.Log.w("Rupantar", "Scribe timing skipped: " + e.getMessage());
            return null;
        }
    }

    private List<WordTimer.Chunk> timedChunks(Uri uri, long from, long to, JSArray phrasesIn, AudioScan.Envelope env) throws org.json.JSONException {
        return timedChunks(uri, from, to, phrasesIn, env, null, null);
    }

    private List<WordTimer.Chunk> timedChunks(Uri uri, long from, long to, JSArray phrasesIn, AudioScan.Envelope env, String base, String projectId) throws org.json.JSONException {
        List<String> texts = new ArrayList<>();
        List<long[]> spans = new ArrayList<>();
        long wideFrom = from, wideTo = to;
        for (int i = 0; i < phrasesIn.length(); i++) {
            JSONObject ph = phrasesIn.getJSONObject(i);
            long a = from + ph.optLong("startMs"), b = from + ph.optLong("endMs");
            if (b - a < 150) continue;
            texts.add(ph.optString("text"));
            spans.add(new long[]{a, b});
            wideFrom = Math.min(wideFrom, a);
            wideTo = Math.max(wideTo, b);
        }
        long srcMs = durationOf(uri);
        if (srcMs > 0) wideTo = Math.min(wideTo, srcMs);
        wideFrom = Math.max(0, wideFrom);
        ScribeTimer.Result heard = scribe(uri, wideFrom, wideTo, from, to, base, projectId);
        if (heard != null && !heard.words.isEmpty()) {
            List<WordTimer.Word> timed = new ArrayList<>();
            for (WordTimer.Word w : heard.textOk || texts.isEmpty() ? heard.words : ScribeTimer.onto(texts, spans, heard.words)) {
                if (w.startMs < from - 50 || w.startMs > to - 150) continue;
                w.endMs = Math.min(w.endMs, to);
                timed.add(w);
            }
            if (!timed.isEmpty()) return WordTimer.chunks(timed);
        }
        AudioScan.Envelope wide = wideFrom == from && wideTo == to && env != null ? env : AudioScan.envelope(getContext(), uri, wideFrom, wideTo, null);
        List<WordTimer.Word> timed = new ArrayList<>();
        for (WordTimer.Word w : WordTimer.align(texts, spans, wide)) {
            // Only words said inside the clip
            if (w.startMs < from - 50 || w.startMs > to - 150) continue;
            w.endMs = Math.min(w.endMs, to);
            timed.add(w);
        }
        return WordTimer.chunks(timed);
    }

    /**
     * Captions for the caption editor: timed to the voice, not rendered.
     * uri, startMs, endMs, phrases. Returns caps [{text, startMs, endMs, words, wordMs}] from the clip start,
     * and existing (where captions already in the video sit, 0..1 down the frame, or -1).
     */
    @PluginMethod
    public void prepareCaptions(PluginCall call) {
        String uriString = call.getString("uri");
        Long startArg = number(call, "startMs");
        Long endArg = number(call, "endMs");
        if (uriString == null || startArg == null || endArg == null || endArg <= startArg) {
            call.reject("Missing video or times.");
            return;
        }
        final long from = startArg, to = endArg;
        final JSArray phrasesIn = call.getArray("phrases", new JSArray());
        final String base = call.getString("baseUrl", ""), projectId = call.getString("projectId", "");
        new Thread(() -> {
            try {
                Uri uri = Uri.parse(uriString);
                JSArray caps = new JSArray();
                for (WordTimer.Chunk ch : timedChunks(uri, from, to, phrasesIn, null, base, projectId)) {
                    JSObject c = new JSObject();
                    c.put("text", ch.text());
                    c.put("startMs", Math.max(0, ch.startMs - from));
                    c.put("endMs", Math.min(to, ch.endMs) - from);
                    JSArray words = new JSArray(), at = new JSArray();
                    for (WordTimer.Word w : ch.words) {
                        words.put(w.text);
                        at.put(Math.max(0, w.startMs - from));
                    }
                    c.put("words", words);
                    c.put("wordMs", at);
                    c.put("sentence", ch.sentence);
                    caps.put(c);
                }
                JSObject ret = new JSObject();
                ret.put("caps", caps);
                ret.put("existing", SmartFrame.burnedCaptions(getContext(), uri, from, to));
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "The captions couldn't be timed." : e.getMessage());
            }
        }).start();
    }

    /** One caption from the editor, with its own place, font, colours, key word, size and entrance */
    private static FormulaOverlays.Cap docCap(JSONObject c, java.util.function.LongUnaryOperator map) {
        org.json.JSONArray words = c.optJSONArray("words");
        org.json.JSONArray at = c.optJSONArray("wordMs");
        FormulaOverlays.Cap cap = new FormulaOverlays.Cap(c.optString("text"), map.applyAsLong(c.optLong("startMs")) * 1000, map.applyAsLong(c.optLong("endMs")) * 1000);
        if (words != null && words.length() > 0) {
            cap.words = new String[words.length()];
            cap.wordUs = new long[words.length()];
            for (int i = 0; i < words.length(); i++) {
                cap.words[i] = words.optString(i);
                cap.wordUs[i] = map.applyAsLong(at != null && i < at.length() ? at.optLong(i) : c.optLong("startMs")) * 1000;
            }
        }
        cap.sentence = c.optBoolean("sentence");
        JSONObject pos = c.optJSONObject("pos");
        if (pos != null) {
            cap.px = (float) pos.optDouble("x", 0.5);
            cap.py = (float) pos.optDouble("y", 0.72);
            String al = pos.optString("align", "center");
            cap.align = "left".equals(al) ? -1 : "right".equals(al) ? 1 : 0;
        }
        cap.type = c.optString("font", "").isEmpty() ? null : c.optString("font");
        cap.palette = c.optString("palette", "").isEmpty() ? null : c.optString("palette");
        cap.key = c.has("key") ? c.optInt("key", -2) : -2;
        cap.scale = (float) Math.max(0.5, Math.min(1.8, c.optDouble("size", 1)));
        cap.motion = c.optString("motion", "").isEmpty() ? null : c.optString("motion");
        return cap;
    }

    /** A caption from timed words, with each word's moment moved by the given time map (ms to ms) */
    private static FormulaOverlays.Cap capOf(WordTimer.Chunk ch, java.util.function.LongUnaryOperator map) {
        FormulaOverlays.Cap c = new FormulaOverlays.Cap(ch.text(), map.applyAsLong(ch.startMs) * 1000, map.applyAsLong(ch.endMs) * 1000);
        c.words = new String[ch.words.size()];
        c.wordUs = new long[ch.words.size()];
        for (int i = 0; i < ch.words.size(); i++) {
            c.words[i] = ch.words.get(i).text;
            c.wordUs[i] = map.applyAsLong(ch.words.get(i).startMs) * 1000;
        }
        c.sentence = ch.sentence;
        return c;
    }

    private void formulaOnMain(Job job, Uri uri, JSObject steps, String title, float aspect, List<SmartFrame.Shot> shots, List<long[]> pieces,
                               List<FormulaOverlays.Cap> caps, List<Long> picUs, List<Bitmap[]> picFrames, long totalUs, float gain, File voice,
                               SmartFrame.FaceTrack track, JSObject captionLook, boolean captionsTop, JSObject captionDoc,
                               org.json.JSONArray cutLines, JSONObject cutStyle, List<FormulaOverlays.BadgeSpec> badges, org.json.JSONArray personMoments, java.util.Map<String, Bitmap> brandLogos) {
        try {
            // Graphics around the speaker: one drawer, in the video style's accent colour
            PersonGraphics person = null;
            if (personMoments != null && personMoments.length() > 0) {
                int accent = 0xFFFF4D4D, accent2 = 0xFFFFD23F;
                try {
                    JSONObject pal = cutStyle == null ? null : cutStyle.optJSONObject("palette");
                    if (pal != null) {
                        accent = Color.parseColor(pal.optString("a1", "#FF4D4D"));
                        accent2 = Color.parseColor(pal.optString("a2", "#FFD23F"));
                    }
                } catch (Exception ignored) { }
                person = new PersonGraphics(getContext().getAssets(), personMoments, accent, accent2, brandLogos);
            }
            // One renderer draws every cut-in graphic; each piece looks through it at its own times
            KeynoteRenderer cutIns = null;
            if (cutLines != null && cutLines.length() > 0) {
                try {
                    cutIns = new KeynoteRenderer(getContext().getAssets(), KeynoteRenderer.parse(cutLines), totalUs, cutStyle).cutIns();
                } catch (Exception e) {
                    cutIns = null;
                }
            }
            File out = new File(videosDir(), "rupantar-" + System.currentTimeMillis() + ".mp4");
            android.content.res.AssetManager assets = getContext().getAssets();
            float window = Math.min(1f, (9f / 16f) / aspect);
            float videoBand = Math.min(1f, (1080f / aspect) / 1920f);
            boolean hook = steps.optBoolean("hook", true), punch = steps.optBoolean("punchIn"), bar = steps.optBoolean("progressBar");
            String style = steps.optString("captionStyle", "pop");
            boolean tracking = track != null && "track".equals(steps.optString("framing"));
            List<long[]> picWindows = new ArrayList<>();
            for (long at : picUs) picWindows.add(new long[]{at, at + FormulaOverlays.Picture.SHOW_US});
            // Captions keep to the lower third while graphics are around the speaker
            if (person != null) picWindows.addAll(person.windows());
            StyledCaptions.Look styledLook = ("styled".equals(style) || captionDoc != null) && !caps.isEmpty()
                ? new StyledCaptions.Look(assets, captionLook, caps, steps.optBoolean("captionAnimate", true), "smart".equals(steps.optString("captionPlace", "smart")), picWindows, captionsTop, captionDoc)
                : null;
            if (styledLook != null && steps.has("ownCaptionsY")) styledLook.ownCaptionsY = (float) steps.optDouble("ownCaptionsY", 0.85);

            ImmutableList.Builder<EditedMediaItem> items = ImmutableList.builder();
            long offUs = 0;
            int cut = 0;
            for (long[] pc : pieces) {
                SmartFrame.Shot shot = shots.get((int) pc[2]);
                long lenUs = (pc[1] - pc[0]) * 1000;
                MediaItem part = new MediaItem.Builder()
                    .setUri(uri)
                    .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setStartPositionMs(pc[0]).setEndPositionMs(pc[1]).build())
                    .build();
                ImmutableList.Builder<androidx.media3.common.Effect> fx = ImmutableList.builder();
                ImmutableList.Builder<TextureOverlay> overlays = ImmutableList.builder();
                if (shot.fit) {
                    fx.add(Presentation.createForWidthAndHeight(1080, 1920, Presentation.LAYOUT_SCALE_TO_FIT));
                    overlays.add(new FitFrame(assets, hook ? title : "", videoBand));
                } else {
                    float tx = (0.5f - shot.centerX) * 2f;
                    final float limit = Math.max(0f, 1f - window);
                    final float shift = Math.max(-limit, Math.min(limit, tx));
                    if (tracking) {
                        // The window glides with the face, moment by moment
                        final long pieceSrc = pc[0];
                        fx.add(new androidx.media3.effect.MatrixTransformation() {
                            long base = -1;

                            @Override
                            public android.graphics.Matrix getMatrix(long presentationTimeUs) {
                                if (base < 0) base = presentationTimeUs;
                                float cam = track.camAt(pieceSrc + (presentationTimeUs - base) / 1000);
                                float sh = Math.max(-limit, Math.min(limit, (0.5f - cam) * 2f));
                                android.graphics.Matrix m = new android.graphics.Matrix();
                                m.postTranslate(sh, 0);
                                return m;
                            }
                        });
                    } else if (Math.abs(shift) > 0.001f) {
                        fx.add((androidx.media3.effect.MatrixTransformation) t -> {
                            android.graphics.Matrix m = new android.graphics.Matrix();
                            m.postTranslate(shift, 0);
                            return m;
                        });
                    }
                    fx.add(Presentation.createForWidthAndHeight(1080, 1920, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP));
                    // Punch-in: every other piece slightly closer, so each cut reads as a deliberate edit
                    if (punch && cut % 2 == 1) {
                        fx.add((androidx.media3.effect.MatrixTransformation) t -> {
                            android.graphics.Matrix m = new android.graphics.Matrix();
                            m.postScale(1.12f, 1.12f);
                            return m;
                        });
                    }
                    if (hook && offUs < 3_000_000 && !title.isEmpty()) overlays.add(new FormulaOverlays.Hook(assets, title, offUs, 3_000_000));
                }
                // Scene graphics cover the frame while their words are said; badges sit above the head
                if (cutIns != null) overlays.add(new FormulaOverlays.CutIns(cutIns, offUs));
                for (FormulaOverlays.BadgeSpec bd : badges) if (bd.fromUs < offUs + lenUs && bd.toUs > offUs) overlays.add(new FormulaOverlays.Badge(assets, bd, offUs));
                // Where the face is in the finished frame, for captions and the graphics around it
                final long pieceSrc = pc[0], pieceOff = offUs;
                final float shotCentre = shot.centerX;
                StyledCaptions.FaceAt faceAt = track == null || shot.fit ? null : clipUs -> {
                    long src = pieceSrc + (clipUs - pieceOff) / 1000;
                    float[] f = track.faceAt(src);
                    float cam = tracking ? track.camAt(src) : Math.max(window / 2, Math.min(1 - window / 2, shotCentre));
                    float x = window >= 0.99f ? f[0] : 0.5f + (f[0] - cam) / window;
                    return new float[]{x, f[1], f[2]};
                };
                if (person != null) overlays.add(new PersonGraphics.Overlay(person, faceAt, offUs));
                if (styledLook != null) {
                    // Styled captions: placed around the face (where it is in the finished frame)
                    float vh = 1920f * videoBand, top = (1920f - vh) / 2f;
                    float band = shot.fit && videoBand < 0.85f ? top + vh + (1920f - top - vh) / 2f : 0;
                    overlays.add(new StyledCaptions.Overlay(styledLook, faceAt, band, offUs));
                } else if (!caps.isEmpty()) {
                    overlays.add(new FormulaOverlays.Captions(assets, caps, style, offUs, captionsTop ? 0.42f : shot.fit ? -Math.min(0.8f, videoBand + 0.22f) : -0.55f));
                }
                for (int i = 0; i < picUs.size(); i++) {
                    long at = picUs.get(i);
                    if (at < offUs + lenUs && at + FormulaOverlays.Picture.SHOW_US > offUs) overlays.add(new FormulaOverlays.Picture(picFrames.get(i), at, offUs));
                }
                if (bar) overlays.add(new FormulaOverlays.Progress(offUs, totalUs));
                fx.add(new OverlayEffect(overlays.build()));

                ImmutableList<androidx.media3.common.audio.AudioProcessor> audio = ImmutableList.of();
                if (voice == null && gain > 1.05f) {
                    androidx.media3.common.audio.ChannelMixingAudioProcessor lift = new androidx.media3.common.audio.ChannelMixingAudioProcessor();
                    lift.putChannelMixingMatrix(androidx.media3.common.audio.ChannelMixingMatrix.create(1, 1).scaleBy(gain));
                    lift.putChannelMixingMatrix(androidx.media3.common.audio.ChannelMixingMatrix.create(2, 2).scaleBy(gain));
                    audio = ImmutableList.of(lift);
                }
                EditedMediaItem.Builder item = new EditedMediaItem.Builder(part).setEffects(new Effects(audio, fx.build()));
                if (voice != null) item.setRemoveAudio(true);
                items.add(item.build());
                offUs += lenUs;
                cut++;
            }
            ImmutableList.Builder<EditedMediaItemSequence> seqs = ImmutableList.builder();
            seqs.add(new EditedMediaItemSequence(items.build()));
            if (voice != null) seqs.add(new EditedMediaItemSequence(ImmutableList.of(new EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(voice))).build())));
            Composition composition = new Composition.Builder(seqs.build()).build();

            final File voiceFile = voice;
            transformer = new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition c, ExportResult r) {
                        finish();
                        if (voiceFile != null) //noinspection ResultOfMethodCallIgnored
                            voiceFile.delete();
                        JSObject ret = new JSObject();
                        ret.put("path", out.getAbsolutePath());
                        ret.put("durationMs", r.durationMs);
                        ret.put("savedToGallery", saveToGallery(out, title.isEmpty() ? "Rupantar clip" : title));
                        ret.put("cuts", pieces.size() - 1);
                        job.done(ret);
                    }

                    @Override
                    public void onError(Composition c, ExportResult r, ExportException e) {
                        finish();
                        if (voiceFile != null) //noinspection ResultOfMethodCallIgnored
                            voiceFile.delete();
                        job.fail("The clip couldn't be made: " + e.getMessage());
                    }
                })
                .build();
            transformer.start(composition, out.getAbsolutePath());
            reportProgress();
        } catch (Throwable e) {
            finish();
            if (voice != null) //noinspection ResultOfMethodCallIgnored
                voice.delete();
            job.fail("The clip couldn't be made: " + e.getMessage());
        }
    }

    private void makeOnMain(Job job, Args call, Uri uri, long startMs, long endMs, float aspect, List<SmartFrame.Shot> shots) {
        try {
            File dir = new File(getContext().getCacheDir(), "clips");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File out = new File(videosDir(), "rupantar-" + System.currentTimeMillis() + ".mp4");
            List<Caption> captions = timed(call.getArray("captions"));
            String title = call.getString("title", "");
            // Share of the source width a 9:16 crop shows
            float window = Math.min(1f, (9f / 16f) / aspect);
            float videoBand = Math.min(1f, (1080f / aspect) / 1920f); // height share of the frame in FIT

            ImmutableList.Builder<EditedMediaItem> items = ImmutableList.builder();
            for (SmartFrame.Shot shot : shots) {
                MediaItem part = new MediaItem.Builder()
                    .setUri(uri)
                    .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder()
                        .setStartPositionMs(shot.startMs)
                        .setEndPositionMs(shot.endMs)
                        .build())
                    .build();
                // Captions inside this shot, timed from its start
                List<Caption> own = new ArrayList<>();
                long offUs = (shot.startMs - startMs) * 1000, lenUs = (shot.endMs - shot.startMs) * 1000;
                for (Caption c : captions) {
                    long s = c.startUs - offUs, e = c.endUs - offUs;
                    if (e > 0 && s < lenUs) own.add(new Caption(c.text, Math.max(0, s) / 1000, Math.min(lenUs, e) / 1000));
                }
                ImmutableList.Builder<androidx.media3.common.Effect> fx = ImmutableList.builder();
                ImmutableList.Builder<TextureOverlay> overlays = ImmutableList.builder();
                if (shot.fit) {
                    // Whole frame, full width, with the hook above and captions below
                    fx.add(Presentation.createForWidthAndHeight(1080, 1920, Presentation.LAYOUT_SCALE_TO_FIT));
                    overlays.add(new FitFrame(getContext().getAssets(), title, videoBand));
                    if (!own.isEmpty()) overlays.add(new CaptionOverlay(own, -Math.min(0.8f, videoBand + 0.22f)));
                } else {
                    // Slide the picture so the chosen centre sits in the middle, then crop to 9:16
                    float tx = (0.5f - shot.centerX) * 2f;
                    float limit = Math.max(0f, 1f - window);
                    final float shift = Math.max(-limit, Math.min(limit, tx));
                    if (Math.abs(shift) > 0.001f) {
                        fx.add((androidx.media3.effect.MatrixTransformation) t -> {
                            android.graphics.Matrix m = new android.graphics.Matrix();
                            m.postTranslate(shift, 0);
                            return m;
                        });
                    }
                    fx.add(Presentation.createForWidthAndHeight(1080, 1920, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP));
                    if (!own.isEmpty()) overlays.add(new CaptionOverlay(own, -0.55f));
                }
                fx.add(new OverlayEffect(overlays.build()));
                items.add(new EditedMediaItem.Builder(part).setEffects(new Effects(ImmutableList.of(), fx.build())).build());
            }
            Composition composition = new Composition.Builder(ImmutableList.of(new EditedMediaItemSequence(items.build()))).build();

            transformer = new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition c, ExportResult r) {
                        finish();
                        JSObject ret = new JSObject();
                        ret.put("path", out.getAbsolutePath());
                        ret.put("durationMs", r.durationMs);
                        ret.put("savedToGallery", saveToGallery(out, title.isEmpty() ? "Rupantar clip" : title));
                        int fits = 0;
                        for (SmartFrame.Shot s : shots) if (s.fit) fits++;
                        ret.put("shots", shots.size());
                        ret.put("fullFrameShots", fits);
                        job.done(ret);
                    }

                    @Override
                    public void onError(Composition c, ExportResult r, ExportException e) {
                        finish();
                        job.fail("The clip couldn't be made: " + e.getMessage());
                    }
                })
                .build();
            transformer.start(composition, out.getAbsolutePath());
            reportProgress();
        } catch (Throwable e) {
            finish();
            job.fail("The clip couldn't be made: " + e.getMessage());
        }
    }

    /** Top and bottom bands around a full-width wide video: dark glow background and the hook as a headline */
    private static final class FitFrame extends androidx.media3.effect.BitmapOverlay {
        private final Bitmap frame;

        FitFrame(android.content.res.AssetManager assets, String title, float videoBand) {
            int w = 1080, h = 1920;
            frame = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            android.graphics.Canvas c = new android.graphics.Canvas(frame);
            float vh = h * videoBand, top = (h - vh) / 2f;
            android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            p.setColor(0xFF050807);
            c.drawRect(0, 0, w, top, p);
            c.drawRect(0, top + vh, w, h, p);
            p.setShader(new android.graphics.RadialGradient(w * 0.75f, top * 0.5f, 700, 0x5518A06E, 0x0018A06E, android.graphics.Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, top, p);
            p.setShader(new android.graphics.RadialGradient(w * 0.2f, top + vh + (h - top - vh) * 0.6f, 650, 0x402E8FA6, 0x002E8FA6, android.graphics.Shader.TileMode.CLAMP));
            c.drawRect(0, top + vh, w, h, p);
            p.setShader(null);
            if (title != null && !title.isEmpty()) {
                android.text.TextPaint tp = new android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG);
                tp.setColor(Color.WHITE);
                tp.setTextSize(78);
                tp.setLetterSpacing(-0.02f);
                // Bold Inter Tight for Latin; the system font covers Indian scripts
                try {
                    tp.setTypeface(Build.VERSION.SDK_INT >= 26
                        ? new android.graphics.Typeface.Builder(assets, "fonts/InterTight.ttf").setFontVariationSettings("'wght' 800").build()
                        : android.graphics.Typeface.DEFAULT_BOLD);
                } catch (Exception e) {
                    tp.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
                }
                android.text.StaticLayout l = android.text.StaticLayout.Builder.obtain(title, 0, title.length(), tp, w - 140)
                    .setAlignment(android.text.Layout.Alignment.ALIGN_CENTER)
                    .setLineSpacing(0, 1.05f)
                    .setMaxLines(4)
                    .setEllipsize(android.text.TextUtils.TruncateAt.END)
                    .build();
                float y = Math.max(60, (top - l.getHeight()) / 2f + 20);
                c.save();
                c.translate(70, y);
                l.draw(c);
                c.restore();
                p.setColor(0xFF2BB673);
                c.drawRoundRect(new android.graphics.RectF(w / 2f - 60, y + l.getHeight() + 34, w / 2f + 60, y + l.getHeight() + 44), 5, 5, p);
            }
        }

        @Override
        public Bitmap getBitmap(long presentationTimeUs) {
            return frame;
        }
    }

    /**
     * AI video, made only from the script: the AI voice, a scene per sentence (soft colour
     * backgrounds with a slow zoom, the hook as a title) and big word-by-word captions.
     * Needs no video file.
     */
    /**
     * The whole AI video on the phone's side, so it keeps going with the screen off:
     * asks Rupantar's server for the voice and scenes, draws the illustrations, then renders.
     * baseUrl, projectId, body (the voice request), title, projectTitle, shortIndex.
     */
    @PluginMethod
    public void makeAiFromServer(PluginCall call) {
        String base = call.getString("baseUrl");
        String projectId = call.getString("projectId");
        JSObject body = call.getObject("body");
        // An edited plan saved on the server: made again from it, with the same voice and pictures
        String replay = call.getString("replay");
        if (base == null || projectId == null || (body == null && replay == null)) {
            call.reject("Missing project.");
            return;
        }
        VideoWorkService.start(getContext());
        Job job = newJob("ai", call);
        job.stage = "preparing";
        job.percent = 3;
        publishJobs(true);
        call.resolve(job.toJs());

        new Thread(() -> {
            try {
                String api = base + "/api/projects/" + projectId;
                JSONObject r = new JSONObject(new String(replay != null
                    ? get(base + "/api/render/?key=" + java.net.URLEncoder.encode(replay, "UTF-8"), 120_000)
                    : post(api + "/voice/", body.toString(), 250_000), java.nio.charset.StandardCharsets.UTF_8));
                if (r.optBoolean("needsVoice")) throw new IllegalStateException("Record your voice once in Profile, My voice, then make it again.");
                if (r.has("error") && !r.has("audio")) throw new IllegalStateException(r.optString("error"));
                if (!r.has("audio")) throw new IllegalStateException("The AI voice didn't work. Try again.");
                job.note = r.optString("voiceNote", null);
                if (job.note != null && job.note.isEmpty()) job.note = null;
                job.videoId = r.optString("videoId", null);
                job.percent = 45;
                handler.post(() -> publishJobs(false));

                if ("explainer".equals(r.optString("mode"))) {
                    List<ExplainerRenderer.Scene> drawn = explainerScenes(api, r, job);
                    r.remove("scenes");
                    JSObject a = new JSObject(r.toString());
                    a.put("audioBase64", r.optString("audio"));
                    a.remove("audio");
                    a.put("title", job.title);
                    Args args = new Args(a);
                    args.scenes = drawn;
                    handler.post(() -> {
                        job.stage = "queued";
                        job.percent = 0;
                        publishJobs(true);
                        enqueue(job, () -> {
                            job.stage = "rendering";
                            makeAiOnMain(job, args, null);
                        });
                    });
                    return;
                }

                // Topic illustrations, four at a time; a scene keeps its normal layout if its picture fails
                org.json.JSONArray lines = r.optJSONArray("lines");
                org.json.JSONArray ill = r.optJSONArray("illustrations");
                if (lines != null && ill != null && ill.length() > 0) {
                    JSONObject style = r.optJSONObject("style");
                    String palette = style != null && style.optJSONObject("palette") != null ? style.optJSONObject("palette").optString("name") : null;
                    int illusStyle = style != null && style.optJSONObject("variants") != null ? style.optJSONObject("variants").optInt("illusStyle", 0) : 0;
                    String topic = r.optString("topic", "");
                    java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(4);
                    final int total = ill.length();
                    final java.util.concurrent.atomic.AtomicInteger finished = new java.util.concurrent.atomic.AtomicInteger();
                    for (int i = 0; i < total; i++) {
                        JSONObject it = ill.optJSONObject(i);
                        if (it == null) continue;
                        JSONObject line = lines.optJSONObject(it.optInt("index", -1));
                        JSONObject scene = line == null ? null : line.optJSONObject("scene");
                        if (scene == null) continue;
                        pool.submit(() -> {
                            try {
                                JSONObject q = new JSONObject();
                                q.put("visual", it.optString("visual"));
                                q.put("topic", topic);
                                if (palette != null) q.put("palette", palette);
                                q.put("style", illusStyle);
                                q.put("video", r.optString("videoId"));
                                byte[] img = post(api + "/illustration/", q.toString(), 70_000);
                                synchronized (scene) { scene.put("image", Base64.encodeToString(img, Base64.NO_WRAP)); }
                            } catch (Exception e) {
                                String alt = scene.optString("alt", "");
                                try { synchronized (scene) { scene.put("template", alt.isEmpty() ? "statement" : alt); } } catch (Exception ignored) { }
                            }
                            job.percent = 45 + Math.round(50f * finished.incrementAndGet() / total);
                            handler.post(() -> publishJobs(false));
                        });
                    }
                    pool.shutdown();
                    pool.awaitTermination(180, java.util.concurrent.TimeUnit.SECONDS);
                }

                // HyperFrames (all lines, or its share when both engines take turns): the server designs the scenes
                String engine = r.optString("engine", "rupantar");
                // A Studio Short has its own scenes, timed to its voice: it is made with them or not at all
                final boolean studio = r.optJSONObject("studio") != null;
                String html = null;
                long[][] ranges = null;
                if (("hyperframes".equals(engine) || "both".equals(engine)) && lines != null && r.optString("videoId", "").length() > 0) {
                    job.note = studio ? "Getting your scenes…" : "Designing the HyperFrames scenes…";
                    handler.post(() -> publishJobs(false));
                    try {
                        // An edited video is designed from its edited plan
                        JSONObject q = new JSONObject().put("videoId", replay != null ? replay : r.optString("videoId"));
                        // Storage was down when the plan was made, so it isn't kept: send it along (without the voice)
                        if (replay == null && r.has("kept") && !r.optBoolean("kept")) {
                            JSONObject plan = new JSONObject(r.toString());
                            plan.remove("audio");
                            q.put("plan", plan);
                        }
                        html = new String(post(base + "/api/hyperframes/compose/", q.toString(), 280_000), java.nio.charset.StandardCharsets.UTF_8);
                        if (!html.contains("__timelines")) throw new IllegalStateException(html.length() > 200 ? html.substring(0, 200) : html);
                        if ("both".equals(engine)) ranges = hfRanges(lines, r.optJSONArray("hfLines"), r.optLong("durationMs"));
                        job.note = null;
                        // Sounds on what moves in the scenes are mixed into the kept voice track as the scenes are designed
                        try {
                            String key = replay != null ? replay : r.optString("videoId");
                            JSONObject kept = new JSONObject(new String(get(base + "/api/render/?key=" + java.net.URLEncoder.encode(key, "UTF-8"), 120_000), java.nio.charset.StandardCharsets.UTF_8));
                            if (kept.optInt("motionSound", 0) > 0 && kept.has("audio")) r.put("audio", kept.optString("audio"));
                        } catch (Exception e) {
                            android.util.Log.w("Rupantar", "motion sound not fetched: " + e.getMessage());
                        }
                    } catch (Exception e) {
                        if (studio) {
                            android.util.Log.w("Rupantar", "studio page failed: " + e.getMessage());
                            throw new IllegalStateException("Your scenes couldn't be loaded. Check your internet connection, then tap Try again.");
                        }
                        // The video is still made, with Rupantar's scenes
                        html = null;
                        job.note = "HyperFrames couldn't design the scenes, so Rupantar's scenes were used.";
                        android.util.Log.w("Rupantar", "hyperframes compose failed: " + e.getMessage());
                    }
                }

                JSObject a = new JSObject(r.toString());
                a.put("audioBase64", r.optString("audio"));
                a.remove("audio");
                a.put("title", job.title);
                Args args = new Args(a);
                final String composition = html;
                final long[][] hf = ranges;
                final long ms = r.optLong("durationMs");
                final boolean approve = composition != null && r.optBoolean("approve");
                Runnable startRender = () -> {
                    job.stage = "queued";
                    job.percent = 0;
                    publishJobs(true);
                    enqueue(job, () -> {
                        job.stage = "rendering";
                        if (composition == null || ms <= 0) {
                            makeAiOnMain(job, args, null);
                            return;
                        }
                        String keep = job.note;
                        job.note = studio ? "Filming your scenes. Keep Rupantar open." : "Drawing the HyperFrames scenes. Keep Rupantar open.";
                        publishJobs(false);
                        File frames = new File(getContext().getCacheDir(), "hf-" + System.currentTimeMillis());
                        premium = new PremiumRenderer(live != null && live.getActivity() != null ? live.getActivity() : getActivity());
                        premium.render(base, composition, ms, frames, hf, (i, total) -> {
                            int p = Math.round(70f * i / total);
                            if (p != job.percent) { job.percent = p; publishJobs(false); }
                        }, (count, error) -> {
                            premium = null;
                            if (error != null) {
                                deleteDir(frames);
                                if ("Cancelled".equals(error)) { job.fail(error); return; }
                                // What went wrong goes to the server
                                final String why = error;
                                new Thread(() -> {
                                    try {
                                        post(base + "/api/crash/", new JSONObject().put("report", (studio ? "STUDIO " : "HYPERFRAMES ") + r.optString("videoId") + ": " + why).put("build", "hf").toString(), 20_000);
                                    } catch (Exception ignored) { }
                                }).start();
                                if (studio) { job.fail("Your scenes couldn't be filmed. " + why); return; }
                                // Rupantar's scenes instead, so the video still gets made
                                job.note = "HyperFrames couldn't draw the scenes, so Rupantar's scenes were used.";
                                makeAiOnMain(job, args, null);
                                return;
                            }
                            job.note = keep;
                            args.frames = frames;
                            args.frameCount = count;
                            args.hfRanges = hf;
                            makeAiOnMain(job, args, null);
                        });
                    });
                };
                if (approve) {
                    // The brief's process: the plan and 3 style frames are checked in the app before anything is drawn
                    handler.post(() -> {
                        if (job.cancelled) return;
                        job.stage = "approve";
                        job.percent = 0;
                        job.note = "Check the plan and 3 style frames, then draw the full video.";
                        awaiting.put(job.id, startRender);
                        publishJobs(true);
                    });
                } else handler.post(startRender);
            } catch (Exception e) {
                String m = e.getMessage();
                handler.post(() -> job.fail(m == null || m.isEmpty() ? "The AI video couldn't be made. Try again." : m));
            }
        }).start();
    }

    /**
     * Premium version of an AI video: the server designs every line as a HyperFrames scene, the phone plays the
     * composition frame by frame (PremiumRenderer), and the frames are encoded with the same voice.
     */
    @PluginMethod
    public void makePremium(PluginCall call) {
        String base = call.getString("baseUrl");
        String videoId = call.getString("videoId");
        if (base == null || videoId == null) {
            call.reject("Missing video.");
            return;
        }
        VideoWorkService.start(getContext());
        Job job = newJob("ai", call);
        job.title = call.getString("title", "Video") + " (premium)";
        job.stage = "preparing";
        job.percent = 3;
        publishJobs(true);
        call.resolve(job.toJs());

        new Thread(() -> {
            try {
                JSONObject q = new JSONObject().put("videoId", videoId);
                String html = new String(post(base + "/api/hyperframes/compose/", q.toString(), 280_000), java.nio.charset.StandardCharsets.UTF_8);
                job.percent = 30;
                handler.post(() -> publishJobs(false));
                JSONObject r = new JSONObject(new String(get(base + "/api/render/?key=" + java.net.URLEncoder.encode(videoId, "UTF-8"), 120_000), java.nio.charset.StandardCharsets.UTF_8));
                if (!r.has("audio")) throw new IllegalStateException("This video's voice isn't kept any more. Make it again from its Short.");
                job.videoId = videoId;
                JSObject a = new JSObject();
                a.put("audioBase64", r.optString("audio"));
                a.put("format", r.optString("format", "wav"));
                a.put("durationMs", r.optLong("durationMs"));
                a.put("hook", r.optString("hook", job.title));
                a.put("title", job.title);
                Args args = new Args(a);
                long ms = r.optLong("durationMs");
                if (ms <= 0) throw new IllegalStateException("The video's length is missing. Make it again from its Short.");
                handler.post(() -> {
                    job.stage = "queued";
                    job.percent = 0;
                    publishJobs(true);
                    enqueue(job, () -> {
                        job.stage = "rendering";
                        job.note = "Drawing the scenes. Keep Rupantar open.";
                        File frames = new File(getContext().getCacheDir(), "premium-" + System.currentTimeMillis());
                        premium = new PremiumRenderer(live != null && live.getActivity() != null ? live.getActivity() : getActivity());
                        premium.render(base, html, ms, frames, null, (i, total) -> {
                            int p = Math.round(70f * i / total);
                            if (p != job.percent) { job.percent = p; publishJobs(false); }
                        }, (count, error) -> {
                            premium = null;
                            if (error != null) {
                                deleteDir(frames);
                                job.fail(error);
                                return;
                            }
                            job.note = null;
                            args.frames = frames;
                            args.frameCount = count;
                            makeAiOnMain(job, args, null);
                        });
                    });
                });
            } catch (Exception e) {
                String m = e.getMessage();
                handler.post(() -> job.fail(m == null || m.isEmpty() ? "The premium video couldn't be made. Try again." : m));
            }
        }).start();
    }

    /** Films a page once and keeps the picture in the gallery (Pictures/Rupantar): a Studio Short's cover */
    @PluginMethod
    public void savePicture(PluginCall call) {
        String base = call.getString("baseUrl"), html = call.getString("html");
        if (base == null || html == null) { call.reject("Nothing to save."); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("Saving covers needs Android 10 or newer."); return; }
        String name = call.getString("name", "cover").replaceAll("[^A-Za-z0-9-]", "") + "-" + System.currentTimeMillis() / 1000;
        File dir = new File(getContext().getCacheDir(), "cover-" + System.currentTimeMillis());
        // Two frames: the page's first, and one more once everything on it has settled
        new PremiumRenderer(live != null && live.getActivity() != null ? live.getActivity() : getActivity()).render(base, html, 33, dir, null, (i, total) -> { }, (count, error) -> new Thread(() -> {
            String wrong = error;
            if (wrong == null) {
                try {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Images.Media.DISPLAY_NAME, name + ".jpg");
                    v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                    v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Rupantar");
                    Uri item = getContext().getContentResolver().insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), v);
                    if (item == null) throw new IllegalStateException("no gallery entry");
                    try (InputStream in = new FileInputStream(PremiumRenderer.Frames.file(dir, count - 1)); OutputStream os = getContext().getContentResolver().openOutputStream(item)) {
                        byte[] buf = new byte[1 << 16];
                        int n;
                        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                    }
                } catch (Exception e) {
                    android.util.Log.w("Rupantar", "cover not saved: " + e);
                    wrong = "The cover couldn't be saved. Try again.";
                }
            }
            deleteDir(dir);
            final String w = wrong;
            handler.post(() -> { if (w == null) call.resolve(); else call.reject(w); });
        }).start());
    }

    /** The times HyperFrames draws: each of its lines from its start to the next line's start */
    private static long[][] hfRanges(org.json.JSONArray lines, org.json.JSONArray which, long totalMs) {
        if (which == null) return null;
        java.util.List<long[]> out = new java.util.ArrayList<>();
        for (int k = 0; k < which.length(); k++) {
            int i = which.optInt(k, -1);
            JSONObject l = lines.optJSONObject(i);
            if (l == null) continue;
            long start = i == 0 ? 0 : l.optLong("startMs");
            JSONObject next = lines.optJSONObject(i + 1);
            long end = next != null ? next.optLong("startMs") : totalMs;
            if (end > start) out.add(new long[] { start, end });
        }
        return out.toArray(new long[0][]);
    }

    /** The kept ranges with the given ranges (absolute source ms, [[a, b], ...]) taken out */
    private static List<long[]> minus(List<long[]> keep, org.json.JSONArray drop) {
        if (drop == null || drop.length() == 0) return keep;
        List<long[]> out = new ArrayList<>(keep);
        for (int d = 0; d < drop.length(); d++) {
            org.json.JSONArray r = drop.optJSONArray(d);
            if (r == null || r.length() < 2) continue;
            long a = r.optLong(0), b = r.optLong(1);
            if (b <= a) continue;
            List<long[]> next = new ArrayList<>();
            for (long[] k : out) {
                if (b <= k[0] || a >= k[1]) { next.add(k); continue; }
                if (a > k[0]) next.add(new long[]{k[0], a});
                if (b < k[1]) next.add(new long[]{b, k[1]});
            }
            out = next;
        }
        // Never everything: a clip that would be empty keeps what it had
        return out.isEmpty() ? keep : out;
    }

    private static void deleteDir(File dir) {
        if (dir == null) return;
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) //noinspection ResultOfMethodCallIgnored
            f.delete();
        //noinspection ResultOfMethodCallIgnored
        dir.delete();
    }

    /**
     * The explainer's pictures: the first one alone, then the rest four at a time with the first as a style
     * reference so they share one look. A picture that fails leaves a soft glow; its shots still run.
     */
    private List<ExplainerRenderer.Scene> explainerScenes(String api, JSONObject r, Job job) throws Exception {
        org.json.JSONArray list = r.optJSONArray("scenes");
        int n = list == null ? 0 : list.length();
        ExplainerRenderer.Scene[] out = new ExplainerRenderer.Scene[n];
        String mood = r.optJSONObject("mood") != null ? r.optJSONObject("mood").optString("name") : "";
        final String[] ref = {null};
        java.util.concurrent.atomic.AtomicInteger finished = new java.util.concurrent.atomic.AtomicInteger();
        java.util.function.IntConsumer one = (i) -> {
            JSONObject sc = list.optJSONObject(i);
            try {
                JSONObject q = new JSONObject();
                q.put("visual", sc == null ? "" : sc.optString("visual"));
                q.put("labels", sc == null ? new org.json.JSONArray() : sc.optJSONArray("labels"));
                q.put("world", r.optString("world"));
                q.put("topic", r.optString("topic"));
                q.put("mood", mood);
                q.put("video", r.optString("videoId"));
                if (ref[0] != null) q.put("ref", new JSONObject().put("data", ref[0]).put("mime", "image/jpeg"));
                JSONObject res = new JSONObject(new String(post(api + "/scene/", q.toString(), 100_000), java.nio.charset.StandardCharsets.UTF_8));
                out[i] = ExplainerRenderer.scene(res);
                if (i == 0 && out[0].image != null) {
                    // A smaller copy of the first picture travels with the others as their reference
                    java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
                    Bitmap small = Bitmap.createScaledBitmap(out[0].image, out[0].image.getWidth() / 2, out[0].image.getHeight() / 2, true);
                    small.compress(Bitmap.CompressFormat.JPEG, 82, b);
                    small.recycle();
                    ref[0] = Base64.encodeToString(b.toByteArray(), Base64.NO_WRAP);
                }
            } catch (Exception e) {
                android.util.Log.w("Rupantar", "scene " + i + " failed: " + e.getMessage());
                out[i] = new ExplainerRenderer.Scene();
            }
            job.percent = Math.min(95, 45 + Math.round(50f * finished.incrementAndGet() / Math.max(1, n)));
            handler.post(() -> publishJobs(false));
        };
        if (n > 0) one.accept(0);
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        for (int i = 1; i < n; i++) {
            final int k = i;
            pool.submit(() -> one.accept(k));
        }
        pool.shutdown();
        pool.awaitTermination(240, java.util.concurrent.TimeUnit.SECONDS);
        // The image service is sometimes busy: one more try for each picture that failed, one at a time
        for (int i = 0; i < n; i++) {
            if (out[i] != null && out[i].image != null) continue;
            one.accept(i);
        }
        // Still missing: borrow the nearest picture (its camera moves differently, so the shot still changes)
        for (int i = 0; i < n; i++) {
            if (out[i] != null && out[i].image != null) continue;
            for (int d = 1; d < n; d++) {
                ExplainerRenderer.Scene near = i - d >= 0 && out[i - d] != null && out[i - d].image != null ? out[i - d] : i + d < n && out[i + d] != null && out[i + d].image != null ? out[i + d] : null;
                if (near == null) continue;
                ExplainerRenderer.Scene copy = new ExplainerRenderer.Scene();
                copy.image = near.image;
                copy.sx = near.sx; copy.sy = near.sy; copy.sw = near.sw; copy.sh = near.sh;
                out[i] = copy;
                break;
            }
        }
        List<ExplainerRenderer.Scene> scenes = new ArrayList<>();
        for (ExplainerRenderer.Scene sc : out) scenes.add(sc == null ? new ExplainerRenderer.Scene() : sc);
        int drawn = 0;
        for (ExplainerRenderer.Scene sc : scenes) if (sc.image != null) drawn++;
        if (n > 0 && drawn == 0) throw new IllegalStateException("Google's picture service is busy right now. Try again in a few minutes.");
        return scenes;
    }

    /** GET a file from Rupantar's server (a brand logo); throws when it isn't there */
    private byte[] get(String url, int timeoutMs) throws Exception {
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
        try {
            c.setConnectTimeout(15_000);
            c.setReadTimeout(timeoutMs);
            String cookie = android.webkit.CookieManager.getInstance().getCookie(url);
            if (cookie != null) c.setRequestProperty("Cookie", cookie);
            if (c.getResponseCode() != 200) throw new IllegalStateException("not found");
            return readBody(c.getInputStream());
        } finally {
            c.disconnect();
        }
    }

    /** POST JSON to Rupantar's server as the signed-in creator (the app's own cookies) */
    private byte[] post(String url, String json, int timeoutMs) throws Exception {
        return post(url, json.getBytes(java.nio.charset.StandardCharsets.UTF_8), "application/json", timeoutMs);
    }

    private byte[] post(String url, byte[] payload, String contentType, int timeoutMs) throws Exception {
        android.webkit.CookieManager cm = android.webkit.CookieManager.getInstance();
        Exception last = null;
        for (int attempt = 1; attempt <= 2; attempt++) {
            java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
            try {
                c.setRequestMethod("POST");
                c.setConnectTimeout(20_000);
                c.setReadTimeout(timeoutMs);
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", contentType);
                String cookie = cm.getCookie(url);
                if (cookie != null) c.setRequestProperty("Cookie", cookie);
                try (OutputStream os = c.getOutputStream()) {
                    os.write(payload);
                }
                int code = c.getResponseCode();
                // A refreshed sign-in comes back as new cookies: keep them for the app
                for (java.util.Map.Entry<String, java.util.List<String>> h : c.getHeaderFields().entrySet()) {
                    if (h.getKey() != null && h.getKey().equalsIgnoreCase("Set-Cookie")) for (String v : h.getValue()) cm.setCookie(url, v);
                }
                cm.flush();
                InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
                byte[] out = readBody(in);
                if (code == 401) throw new IllegalStateException("You're signed out. Open Rupantar, sign in, and make it again.");
                if (code >= 400) {
                    String msg = null;
                    try { msg = new JSONObject(new String(out, java.nio.charset.StandardCharsets.UTF_8)).optString("error", null); } catch (Exception ignored) { }
                    throw new IllegalStateException(msg != null && !msg.isEmpty() ? msg : "The server couldn't make this (" + code + "). Try again.");
                }
                return out;
            } catch (java.net.SocketTimeoutException e) {
                // Not retried: the server may still be working on it, and a second request would cost twice
                throw new IllegalStateException("That took too long. Try again.");
            } catch (java.net.UnknownHostException | java.net.ConnectException e) {
                // Nothing reached the server, so trying again is safe
                last = new IllegalStateException("No internet connection. Try again when you're online.");
            } finally {
                c.disconnect();
            }
            Thread.sleep(2000);
        }
        throw last;
    }

    private static byte[] readBody(InputStream in) throws java.io.IOException {
        if (in == null) return new byte[0];
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[64 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toByteArray();
    }

    @PluginMethod
    public void makeAi(PluginCall call) {
        if (call.getString("audioBase64") == null || call.getArray("lines") == null) {
            call.reject("Missing voice or script.");
            return;
        }
        Args args = new Args(call.getData());
        VideoWorkService.start(getContext());
        Job job = newJob("ai", call);
        call.resolve(job.toJs());
        String presenterUrl = call.getString("presenterUrl");
        enqueue(job, () -> {
            job.stage = "rendering";
            if (presenterUrl == null || presenterUrl.isEmpty()) {
                makeAiOnMain(job, args, null);
                return;
            }
            // Download the presenter video off the main thread, then render
            new Thread(() -> {
                File f = new File(new File(getContext().getCacheDir(), "clips"), "presenter-" + System.currentTimeMillis() + ".mp4");
                try {
                    //noinspection ResultOfMethodCallIgnored
                    f.getParentFile().mkdirs();
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(presenterUrl).openConnection();
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(60000);
                    try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(f)) {
                        byte[] buf = new byte[128 * 1024];
                        int n;
                        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                    } finally {
                        c.disconnect();
                    }
                } catch (Exception e) {
                    //noinspection ResultOfMethodCallIgnored
                    f.delete();
                }
                final File got = f.exists() && f.length() > 0 ? f : null;
                handler.post(() -> makeAiOnMain(job, args, got));
            }).start();
        });
    }

    private void makeAiOnMain(Job job, Args call, File presenter) {
        String audioBase64 = call.getString("audioBase64");
        String hook = call.getString("hook", "Rupantar");
        String format = call.getString("format", "mp3");
        JSArray linesJs = call.getArray("lines");
        final boolean explainer = call.scenes != null;
        final boolean premiumFrames = call.frames != null;
        if (audioBase64 == null || (!explainer && !premiumFrames && (linesJs == null || linesJs.length() == 0))) {
            job.fail("Missing voice or script.");
            return;
        }
        File voice = null;
        File blank = null;
        try {
            File dir = new File(getContext().getCacheDir(), "clips");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            long stamp = System.currentTimeMillis();
            File out = new File(videosDir(), "rupantar-ai-" + stamp + ".mp4");
            voice = new File(dir, "voice-" + stamp + ("wav".equals(format) ? ".wav" : ".mp3"));
            try (OutputStream os = new FileOutputStream(voice)) {
                os.write(Base64.decode(audioBase64, Base64.DEFAULT));
            }
            long voiceMs = durationOf(voice);
            Long given = number(call, "durationMs");
            if (voiceMs <= 0 && given != null) voiceMs = given;
            if (voiceMs <= 0) throw new IllegalStateException("The AI voice couldn't be read.");

            List<KeynoteRenderer.Line> lines = explainer || premiumFrames ? new ArrayList<>() : KeynoteRenderer.parse(new org.json.JSONArray(linesJs.toString()));
            JSONObject style = explainer ? new JSONObject().put("palette", new JSONObject().put("bg", call.d.optJSONObject("mood") == null ? "#0F1114" : call.d.optJSONObject("mood").optString("bg", "#0F1114"))) : call.d.optJSONObject("style");
            boolean dark = style == null || style.optJSONObject("palette") == null || style.optJSONObject("palette").optBoolean("dark", true);
            int baseColor = 0xFF040605;
            try {
                if (style != null && style.optJSONObject("palette") != null) baseColor = Color.parseColor(style.optJSONObject("palette").optString("bg", "#040605"));
            } catch (Exception ignored) { }

            // A plain picture as the base track; every frame is drawn on top
            blank = new File(dir, "base-" + stamp + ".png");
            android.graphics.Bitmap base = android.graphics.Bitmap.createBitmap(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, android.graphics.Bitmap.Config.ARGB_8888);
            base.eraseColor(baseColor);
            try (OutputStream os = new FileOutputStream(blank)) {
                base.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, os);
            }
            base.recycle();

            EditedMediaItem picture;
            if (presenter != null) {
                // The presenter's video is the base: scaled so their head and shoulders sit in the circle
                // the renderer leaves open at the bottom (see KeynoteRenderer presenter mode)
                final float sc = KeynoteRenderer.PRESENTER_SCALE;
                final float tx = 0f, ty = KeynoteRenderer.PRESENTER_NDC_Y - sc * KeynoteRenderer.PRESENTER_FACE_NDC_Y;
                picture = new EditedMediaItem.Builder(
                    new MediaItem.Builder().setUri(Uri.fromFile(presenter))
                        .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setEndPositionMs(voiceMs).build())
                        .build())
                    .setRemoveAudio(true)
                    .setFrameRate(60)
                    .setEffects(new Effects(ImmutableList.of(), ImmutableList.of(
                        Presentation.createForWidthAndHeight(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
                        (androidx.media3.effect.MatrixTransformation) t -> {
                            android.graphics.Matrix m = new android.graphics.Matrix();
                            m.postScale(sc, sc);
                            m.postTranslate(tx, ty);
                            return m;
                        },
                        new OverlayEffect(ImmutableList.of(new KeynoteRenderer(getContext().getAssets(), lines, voiceMs * 1000, style)))
                    )))
                    .build();
            } else {
                TextureOverlay drawer = premiumFrames
                    ? new PremiumRenderer.Frames(call.frames, call.frameCount, call.hfRanges)
                    : explainer
                    ? new ExplainerRenderer(getContext().getAssets(), call.scenes, ExplainerRenderer.shots(call.d.optJSONArray("shots")), ExplainerRenderer.groups(call.d.optJSONArray("captions")), call.d.optJSONObject("mood"), call.getString("language", "en"))
                    : new KeynoteRenderer(getContext().getAssets(), lines, voiceMs * 1000, style);
                picture = new EditedMediaItem.Builder(
                    new MediaItem.Builder().setUri(Uri.fromFile(blank)).setImageDurationMs(voiceMs).build())
                    .setFrameRate(60)
                    .setEffects(new Effects(ImmutableList.of(), ImmutableList.of(
                        Presentation.createForWidthAndHeight(KeynoteRenderer.OUT_W, KeynoteRenderer.OUT_H, Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP),
                        // Both engines: Rupantar's scenes underneath, HyperFrames' frames on top during its lines
                        new OverlayEffect(premiumFrames && call.hfRanges != null
                            ? ImmutableList.of(new KeynoteRenderer(getContext().getAssets(), lines, voiceMs * 1000, style), drawer)
                            : ImmutableList.of(drawer))
                    )))
                    .build();
            }
            EditedMediaItem audioItem = new EditedMediaItem.Builder(MediaItem.fromUri(Uri.fromFile(voice))).build();
            Composition composition = new Composition.Builder(ImmutableList.of(
                new EditedMediaItemSequence(ImmutableList.of(picture)),
                new EditedMediaItemSequence(ImmutableList.of(audioItem))
            )).build();

            final File voiceFile = voice, baseFile = blank, presenterFile = presenter;
            transformer = new Transformer.Builder(getContext())
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition c, ExportResult r) {
                        finish();
                        delete(voiceFile, baseFile, presenterFile);
                        deleteDir(call.frames);
                        JSObject ret = new JSObject();
                        ret.put("path", out.getAbsolutePath());
                        ret.put("durationMs", r.durationMs);
                        ret.put("savedToGallery", saveToGallery(out, hook));
                        job.done(ret);
                    }

                    @Override
                    public void onError(Composition c, ExportResult r, ExportException e) {
                        finish();
                        delete(voiceFile, baseFile, presenterFile);
                        deleteDir(call.frames);
                        job.fail("The AI video couldn't be made: " + e.getMessage());
                    }
                })
                .build();
            transformer.start(composition, out.getAbsolutePath());
            reportProgress();
        } catch (Throwable e) {
            finish();
            delete(voice, blank);
            job.fail("The AI video couldn't be made: " + e.getMessage());
        }
    }

    private static void delete(File... files) {
        for (File f : files) if (f != null) //noinspection ResultOfMethodCallIgnored
            f.delete();
    }

    private static Long number(Args a, String key) {
        Object v = a.d.opt(key);
        return v instanceof Number ? ((Number) v).longValue() : null;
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
            if (current != null) current.fail("Cancelled");
            call.resolve();
        });
    }

    /* ---------- the Videos list: a queue of clips and AI videos, kept on the phone ---------- */

    /** Plugin arguments kept after the call has been answered */
    static final class Args {
        final JSObject d;
        List<ExplainerRenderer.Scene> scenes; // explainer pictures, decoded once
        File frames; // HyperFrames: the composition's frames, drawn on the phone
        int frameCount;
        long[][] hfRanges; // when HyperFrames shares the video with Rupantar's scenes: the times it draws (ms)
        Args(JSObject d) { this.d = d; }
        String getString(String k) { return d.has(k) && !d.isNull(k) ? d.optString(k) : null; }
        String getString(String k, String def) { String v = getString(k); return v == null ? def : v; }
        JSArray getArray(String k) {
            try {
                org.json.JSONArray a = d.optJSONArray(k);
                return a == null ? null : new JSArray(a.toString());
            } catch (Exception e) {
                return null;
            }
        }
    }

    final class Job {
        String id, kind, title, projectId, projectTitle, stage = "queued", path, thumb, error, note;
        // The server's id for an AI video's plan, so it can be changed by typing and made again
        String videoId;
        // Posting to YouTube: "" | uploading | posted | failed
        String ytState = "", ytId, ytError, ytPublishAt;
        int ytPercent;
        int shortIndex, percent;
        long createdAt, durationMs;
        boolean savedToGallery;
        // Cancelled by the user: it has left the list, and any work still finishing is thrown away
        volatile boolean cancelled;

        void done(JSObject r) {
            if (cancelled) {
                String p = r.optString("path", null);
                if (p != null) //noinspection ResultOfMethodCallIgnored
                    new File(p).delete();
                return;
            }
            stage = "ready";
            percent = 100;
            path = r.optString("path");
            durationMs = r.optLong("durationMs");
            savedToGallery = r.optBoolean("savedToGallery");
            thumb = thumbnail(path);
            VideoWorkService.finished(appContext(), title, true, null);
            end();
        }

        void fail(String message) {
            if (cancelled) return;
            stage = "failed";
            error = message;
            VideoWorkService.finished(appContext(), title, false, message);
            end();
        }

        private void end() {
            if (current == this) {
                current = null;
                busy = false;
            }
            publishJobs(true);
            pump();
        }

        JSObject toJs() {
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("kind", kind);
            o.put("title", title);
            o.put("projectId", projectId);
            o.put("projectTitle", projectTitle);
            o.put("shortIndex", shortIndex);
            o.put("stage", stage);
            o.put("percent", percent);
            o.put("path", path);
            o.put("thumb", thumb);
            o.put("error", error);
            o.put("note", note);
            o.put("videoId", videoId);
            o.put("createdAt", createdAt);
            o.put("durationMs", durationMs);
            o.put("savedToGallery", savedToGallery);
            o.put("ytState", ytState);
            o.put("ytPercent", ytPercent);
            o.put("ytId", ytId);
            o.put("ytError", ytError);
            o.put("ytPublishAt", ytPublishAt);
            return o;
        }
    }

    private static final List<Job> jobs = new ArrayList<>();
    // AI videos waiting for the creator's OK on their style frames: the drawing that starts on approval
    private static final java.util.Map<String, Runnable> awaiting = new java.util.HashMap<>();
    private static final java.util.ArrayDeque<Runnable> queue = new java.util.ArrayDeque<>();
    private static Job current;
    private static boolean busy;
    private static long lastPublish;
    // The copy of this plugin attached to the screen now; progress from work started by an older copy goes to it
    private static volatile ClipsPlugin live;
    private static boolean restored;

    @Override
    public void load() {
        live = this;
        boolean first;
        synchronized (jobs) {
            first = !restored;
            restored = true;
        }
        // Only when the app process itself was started fresh: then nothing from before is still running
        if (first) loadJobs();
        else publishJobs(false);
    }

    private Job newJob(String kind, PluginCall call) {
        Job j = new Job();
        j.id = java.util.UUID.randomUUID().toString();
        j.kind = kind;
        j.title = call.getString("title", call.getString("hook", "Video"));
        j.projectId = call.getString("projectId", "");
        j.projectTitle = call.getString("projectTitle", "");
        Long idx = number(call, "shortIndex");
        j.shortIndex = idx == null ? 0 : idx.intValue();
        j.createdAt = System.currentTimeMillis();
        synchronized (jobs) {
            jobs.add(0, j);
            while (jobs.size() > 60) {
                Job old = jobs.remove(jobs.size() - 1);
                if (old.path != null) //noinspection ResultOfMethodCallIgnored
                    new File(old.path).delete();
            }
        }
        publishJobs(true);
        return j;
    }

    private void enqueue(Job job, Runnable work) {
        handler.post(() -> {
            queue.add(() -> {
                if (job.cancelled) {
                    busy = false;
                    pump();
                    return;
                }
                current = job;
                try {
                    work.run();
                } catch (Throwable e) {
                    job.fail("Couldn't start: " + e.getMessage());
                }
            });
            pump();
        });
    }

    private void pump() {
        handler.post(() -> {
            if (busy || queue.isEmpty()) return;
            busy = true;
            queue.poll().run();
        });
    }

    private File videosDir() {
        File d = new File(getContext().getFilesDir(), "videos");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    private String thumbnail(String path) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(path);
            Bitmap b = r.getFrameAtTime(1_200_000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            if (b == null) return null;
            Bitmap small = Bitmap.createScaledBitmap(b, 180, Math.round(180f * b.getHeight() / b.getWidth()), true);
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            small.compress(Bitmap.CompressFormat.JPEG, 72, bos);
            return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
        }
    }

    /** Sends the list to the page (progress at most 4 times a second) and saves it */
    private void publishJobs(boolean save) {
        keepAlive();
        long now = System.currentTimeMillis();
        if (!save && now - lastPublish < 250) return;
        lastPublish = now;
        JSObject o = new JSObject();
        o.put("jobs", jobsJs());
        ClipsPlugin to = live != null ? live : this;
        to.notifyListeners("jobs", o);
        if (save) saveJobs();
    }

    private static final java.util.Map<String, String> STAGE_TEXT = new java.util.HashMap<>();
    static {
        STAGE_TEXT.put("preparing", "Writing scenes and recording the voice");
        STAGE_TEXT.put("queued", "Waiting its turn");
        STAGE_TEXT.put("framing", "Finding the best framing");
        STAGE_TEXT.put("rendering", "Rendering");
    }

    /** Keeps the background service and its notification in step with the queue */
    private void keepAlive() {
        Job active = null;
        int count = 0;
        synchronized (jobs) {
            for (Job j : jobs) {
                if (!"ready".equals(j.stage) && !"failed".equals(j.stage)) {
                    count++;
                    if (active == null || "rendering".equals(j.stage) || "framing".equals(j.stage)) active = j;
                }
            }
        }
        if (active == null) {
            VideoWorkService.stop(appContext());
            return;
        }
        String text = STAGE_TEXT.getOrDefault(active.stage, "Working");
        if (!"queued".equals(active.stage)) text += "… " + active.percent + "%";
        if (count > 1) text += " · " + (count - 1) + " more waiting";
        VideoWorkService.progress(appContext(), active.title, text, active.percent);
    }

    /** Lasts as long as the app, unlike the screen, which Android can close while a video is being made */
    private android.content.Context appContext() {
        return getContext().getApplicationContext();
    }

    private JSArray jobsJs() {
        JSArray a = new JSArray();
        synchronized (jobs) {
            for (Job j : jobs) a.put(j.toJs());
        }
        return a;
    }

    private void saveJobs() {
        try (OutputStream os = new FileOutputStream(new File(appContext().getFilesDir(), "jobs.json"))) {
            os.write(jobsJs().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        } catch (Exception ignored) { }
    }

    private void loadJobs() {
        File f = new File(getContext().getFilesDir(), "jobs.json");
        if (!f.exists()) return;
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[(int) f.length()];
            int n = in.read(b);
            org.json.JSONArray a = new org.json.JSONArray(new String(b, 0, Math.max(0, n), java.nio.charset.StandardCharsets.UTF_8));
            synchronized (jobs) {
                for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.getJSONObject(i);
                    Job j = new Job();
                    j.id = o.optString("id");
                    j.kind = o.optString("kind");
                    j.title = o.optString("title");
                    j.projectId = o.optString("projectId");
                    j.projectTitle = o.optString("projectTitle");
                    j.shortIndex = o.optInt("shortIndex");
                    j.stage = o.optString("stage");
                    j.percent = o.optInt("percent");
                    j.path = o.optString("path", null);
                    j.thumb = o.optString("thumb", null);
                    j.error = o.optString("error", null);
                    j.note = o.optString("note", null);
                    j.videoId = o.optString("videoId", null);
                    j.createdAt = o.optLong("createdAt");
                    j.durationMs = o.optLong("durationMs");
                    j.savedToGallery = o.optBoolean("savedToGallery");
                    j.ytState = o.optString("ytState", "");
                    j.ytId = o.optString("ytId", null);
                    j.ytError = o.optString("ytError", null);
                    j.ytPublishAt = o.optString("ytPublishAt", null);
                    if ("uploading".equals(j.ytState)) {
                        j.ytState = "failed";
                        j.ytError = "Stopped when the app closed. Try again.";
                    }
                    // Work that was running when the app closed didn't finish
                    if (!"ready".equals(j.stage) && !"failed".equals(j.stage)) {
                        j.stage = "failed";
                        j.error = "Stopped when the app closed. Make it again.";
                    }
                    if ("ready".equals(j.stage) && (j.path == null || !new File(j.path).exists())) continue;
                    jobs.add(j);
                }
            }
        } catch (Exception ignored) { }
    }

    /** The creator OK'd the style frames: the full video is drawn */
    @PluginMethod
    public void approveJob(PluginCall call) {
        String id = call.getString("id");
        handler.post(() -> {
            Runnable go = awaiting.remove(id);
            Job target = null;
            synchronized (jobs) { for (Job j : jobs) if (j.id.equals(id)) { target = j; break; } }
            if (go == null || target == null || target.cancelled) {
                call.reject("This video isn't waiting any more. Make it again.");
                return;
            }
            target.note = null;
            go.run();
            call.resolve();
        });
    }

    @PluginMethod
    public void listJobs(PluginCall call) {
        JSObject o = new JSObject();
        o.put("jobs", jobsJs());
        call.resolve(o);
    }

    /** Stops a video being made (or waiting its turn) and takes it off the list */
    @PluginMethod
    public void cancelJob(PluginCall call) {
        String id = call.getString("id");
        handler.post(() -> {
            Job target = null;
            synchronized (jobs) {
                for (Job j : jobs) if (j.id.equals(id)) { target = j; break; }
                if (target != null) jobs.remove(target);
            }
            if (target != null) {
                target.cancelled = true;
                awaiting.remove(target.id);
                if (target == current) {
                    if (transformer != null) transformer.cancel();
                    if (premium != null) premium.stop();
                    finish();
                    current = null;
                    busy = false;
                    pump();
                }
            }
            publishJobs(true);
            call.resolve();
        });
    }

    @PluginMethod
    public void deleteJob(PluginCall call) {
        String id = call.getString("id");
        synchronized (jobs) {
            for (int i = 0; i < jobs.size(); i++) {
                Job j = jobs.get(i);
                if (!j.id.equals(id)) continue;
                if (j == current) {
                    call.reject("This one is being made right now.");
                    return;
                }
                if (j.path != null) //noinspection ResultOfMethodCallIgnored
                    new File(j.path).delete();
                jobs.remove(i);
                break;
            }
        }
        publishJobs(true);
        call.resolve();
    }


    /**
     * Posts a finished video to the user's YouTube channel (resumable upload straight from the phone).
     * The server gives a short-lived access token; progress shows on the video's card.
     */
    @PluginMethod
    public void postYouTube(PluginCall call) {
        String id = call.getString("id");
        String token = call.getString("accessToken");
        Job found = null;
        synchronized (jobs) {
            for (Job j : jobs) if (j.id.equals(id)) found = j;
        }
        if (found == null || found.path == null || !new File(found.path).exists()) {
            call.reject("The video file is gone. Make it again.");
            return;
        }
        if (token == null || token.isEmpty()) {
            call.reject("Connect YouTube first.");
            return;
        }
        if ("uploading".equals(found.ytState)) {
            call.reject("It's already being posted.");
            return;
        }
        final Job job = found;
        job.ytState = "uploading";
        job.ytPercent = 0;
        job.ytError = null;
        publishJobs(true);
        call.resolve();

        final String title = call.getString("title", job.title);
        final String description = call.getString("description", "");
        // Scheduled: YouTube keeps it private and makes it public by itself at this time (ISO 8601, UTC)
        final String publishAt = call.getString("publishAt", null);
        final String privacy = publishAt != null ? "private" : call.getString("privacy", "public");
        job.ytPublishAt = publishAt;
        final boolean synthetic = Boolean.TRUE.equals(call.getBoolean("synthetic", "ai".equals(job.kind)));
        JSArray tagsJs = call.getArray("tags");
        // One upload at a time, so a batch of scheduled posts goes up in order
        YT_UPLOADS.execute(() -> {
            java.net.HttpURLConnection start = null, put = null;
            try {
                File file = new File(job.path);
                JSONObject meta = new JSONObject();
                JSONObject snippet = new JSONObject();
                snippet.put("title", title.length() > 100 ? title.substring(0, 100) : title);
                snippet.put("description", description.length() > 4900 ? description.substring(0, 4900) : description);
                snippet.put("categoryId", "22");
                if (tagsJs != null) snippet.put("tags", new org.json.JSONArray(tagsJs.toString()));
                JSONObject status = new JSONObject();
                status.put("privacyStatus", privacy);
                if (publishAt != null) status.put("publishAt", publishAt);
                status.put("selfDeclaredMadeForKids", false);
                status.put("containsSyntheticMedia", synthetic);
                meta.put("snippet", snippet);
                meta.put("status", status);
                byte[] metaBytes = meta.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);

                // 1. Start a resumable session
                start = (java.net.HttpURLConnection) new java.net.URL("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status").openConnection();
                start.setRequestMethod("POST");
                start.setDoOutput(true);
                start.setConnectTimeout(20000);
                start.setReadTimeout(30000);
                start.setRequestProperty("Authorization", "Bearer " + token);
                start.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                start.setRequestProperty("X-Upload-Content-Type", "video/mp4");
                start.setRequestProperty("X-Upload-Content-Length", String.valueOf(file.length()));
                try (OutputStream os = start.getOutputStream()) {
                    os.write(metaBytes);
                }
                int code = start.getResponseCode();
                String session = start.getHeaderField("Location");
                if (code != 200 || session == null) throw new IllegalStateException(youtubeError(start, code));

                // 2. Send the file
                put = (java.net.HttpURLConnection) new java.net.URL(session).openConnection();
                put.setRequestMethod("PUT");
                put.setDoOutput(true);
                put.setConnectTimeout(20000);
                put.setReadTimeout(120000);
                put.setFixedLengthStreamingMode(file.length());
                put.setRequestProperty("Content-Type", "video/mp4");
                long total = file.length(), sent = 0;
                try (InputStream in = new FileInputStream(file); OutputStream os = put.getOutputStream()) {
                    byte[] buf = new byte[256 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        os.write(buf, 0, n);
                        sent += n;
                        job.ytPercent = (int) (sent * 99 / Math.max(1, total));
                        publishJobs(false);
                    }
                }
                code = put.getResponseCode();
                if (code != 200 && code != 201) throw new IllegalStateException(youtubeError(put, code));
                String body;
                try (InputStream in = put.getInputStream()) {
                    body = new String(readAll(in), java.nio.charset.StandardCharsets.UTF_8);
                }
                job.ytId = new JSONObject(body).optString("id", null);
                job.ytState = "posted";
                job.ytPercent = 100;
            } catch (Exception e) {
                job.ytState = "failed";
                job.ytError = e.getMessage() == null ? "Couldn't post it. Try again." : e.getMessage();
            } finally {
                if (start != null) start.disconnect();
                if (put != null) put.disconnect();
                publishJobs(true);
            }
        });
    }

    private static final java.util.concurrent.ExecutorService YT_UPLOADS = java.util.concurrent.Executors.newSingleThreadExecutor();

    private static byte[] readAll(InputStream in) throws java.io.IOException {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    /** A plain-language reason from YouTube's error reply */
    private static String youtubeError(java.net.HttpURLConnection c, int code) {
        String reason = "";
        try (InputStream in = c.getErrorStream()) {
            if (in != null) {
                JSONObject err = new JSONObject(new String(readAll(in), java.nio.charset.StandardCharsets.UTF_8)).optJSONObject("error");
                if (err != null) {
                    org.json.JSONArray errs = err.optJSONArray("errors");
                    reason = errs != null && errs.length() > 0 ? errs.getJSONObject(0).optString("reason", "") : err.optString("status", "");
                }
            }
        } catch (Exception ignored) { }
        if ("quotaExceeded".equals(reason) || "uploadLimitExceeded".equals(reason)) return "YouTube's daily upload limit is reached. Try again tomorrow.";
        if (code == 401) return "YouTube sign-in expired. Try again.";
        if ("youtubeSignupRequired".equals(reason)) return "This Google account has no YouTube channel yet.";
        return "YouTube didn't accept it (" + code + (reason.isEmpty() ? "" : ", " + reason) + ").";
    }

    /** Opens the video's playback screen */
    @PluginMethod
    public void play(PluginCall call) {
        String path = call.getString("path");
        if (path == null || !new File(path).exists()) {
            call.reject("The video file is gone. Make it again.");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", new File(path));
        Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "video/mp4")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(view);
            call.resolve();
        } catch (Exception e) {
            call.reject("No video player found on this phone.");
        }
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
        String subject = call.getString("subject");
        if (subject != null) send.putExtra(Intent.EXTRA_SUBJECT, subject);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        // Straight into one app (the YouTube app, to post or schedule there); the share sheet if it isn't installed
        String app = call.getString("app");
        if (app != null) {
            Intent direct = new Intent(send).setPackage(app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(direct);
                JSObject r = new JSObject();
                r.put("opened", app);
                call.resolve(r);
                return;
            } catch (android.content.ActivityNotFoundException ignored) {
                // falls through to the share sheet
            }
        }
        Intent chooser = Intent.createChooser(send, "Share clip");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(chooser);
        call.resolve();
    }

    private static PremiumRenderer premium;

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
                if (t.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE && current != null) {
                    current.percent = holder.progress;
                    publishJobs(false);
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
        private final OverlaySettings settings;
        private final Bitmap empty = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
        private final java.util.Map<Integer, Bitmap> cache = new java.util.HashMap<>();
        private long baseUs = -1;

        CaptionOverlay(List<Caption> captions, float anchorY) {
            this.captions = captions;
            this.settings = new StaticOverlaySettings.Builder().setBackgroundFrameAnchor(0f, anchorY).build();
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
