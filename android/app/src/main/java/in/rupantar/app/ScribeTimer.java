package in.rupantar.app;

import android.content.Context;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

/**
 * Word timing from ElevenLabs Scribe: cuts the audio to send (copied, not re-encoded),
 * reads the timed words back, and lays the transcript's own words onto them when the
 * creator writes differently from how Scribe spells (Roman or mixed script).
 */
final class ScribeTimer {
    static final int MAX_BYTES = 4_100_000;

    static final class Audio {
        byte[] bytes;
        final long startMs;

        Audio(byte[] bytes, long startMs) {
            this.bytes = bytes;
            this.startMs = startMs;
        }
    }

    static final class Result {
        final List<WordTimer.Word> words;
        final boolean textOk;

        Result(List<WordTimer.Word> words, boolean textOk) {
            this.words = words;
            this.textOk = textOk;
        }
    }

    private ScribeTimer() { }

    /** The audio from a to b ms as an m4a; null when the track can't be copied or is too big to send */
    static Audio cut(Context ctx, Uri uri, long a, long b, File dir) throws Exception {
        MediaExtractor ex = new MediaExtractor();
        File out = File.createTempFile("scribe", ".m4a", dir);
        MediaMuxer mux = null;
        boolean started = false;
        try {
            ex.setDataSource(ctx, uri, null);
            int track = -1;
            MediaFormat fmt = null;
            for (int i = 0; i < ex.getTrackCount(); i++) {
                MediaFormat f = ex.getTrackFormat(i);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    track = i;
                    fmt = f;
                    break;
                }
            }
            if (track < 0 || !MediaFormat.MIMETYPE_AUDIO_AAC.equals(fmt.getString(MediaFormat.KEY_MIME))) return null;
            ex.selectTrack(track);
            ex.seekTo(a * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            mux = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int t = mux.addTrack(fmt);
            mux.start();
            started = true;
            int cap = fmt.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE) ? Math.max(64 * 1024, fmt.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)) : 256 * 1024;
            ByteBuffer buf = ByteBuffer.allocate(cap);
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            long first = -1, total = 0, endUs = b * 1000;
            while (true) {
                int size = ex.readSampleData(buf, 0);
                long at = ex.getSampleTime();
                if (size < 0 || at > endUs) break;
                if (first < 0) first = at;
                total += size;
                if (total > MAX_BYTES) return null;
                info.set(0, size, at - first, (ex.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0 ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
                mux.writeSampleData(t, buf, info);
                ex.advance();
            }
            if (first < 0) return null;
            mux.stop();
            started = false;
            mux.release();
            mux = null;
            return new Audio(read(out), first / 1000);
        } finally {
            if (mux != null) {
                try { if (started) mux.stop(); } catch (Exception ignored) { }
                try { mux.release(); } catch (Exception ignored) { }
            }
            ex.release();
            //noinspection ResultOfMethodCallIgnored
            out.delete();
        }
    }

    private static byte[] read(File f) throws java.io.IOException {
        byte[] b = new byte[(int) f.length()];
        try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
            int off = 0, n;
            while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
        }
        return b;
    }

    /** The server's answer, with times moved from the start of the audio sent to the video's own clock */
    static Result parse(JSONObject o, long offsetMs) {
        JSONArray arr = o.optJSONArray("words");
        List<WordTimer.Word> words = new ArrayList<>();
        for (int i = 0; arr != null && i < arr.length(); i++) {
            JSONObject w = arr.optJSONObject(i);
            if (w == null) continue;
            String text = w.optString("text").trim();
            if (text.isEmpty()) continue;
            WordTimer.Word word = new WordTimer.Word(text);
            word.startMs = offsetMs + w.optLong("startMs");
            word.endMs = Math.max(word.startMs + 60, offsetMs + w.optLong("endMs"));
            words.add(word);
        }
        return new Result(words, o.optBoolean("textOk"));
    }

    /**
     * The transcript's words (as the creator writes them), timed by the words Scribe heard.
     * Each heard word goes to the phrase it falls in; inside a phrase, equal word counts map one to one,
     * otherwise the words are spread over the moments of actual speech by length.
     */
    static List<WordTimer.Word> onto(List<String> texts, List<long[]> spans, List<WordTimer.Word> heard) {
        int n = texts.size();
        List<List<WordTimer.Word>> byPhrase = new ArrayList<>();
        for (int i = 0; i < n; i++) byPhrase.add(new ArrayList<>());
        for (WordTimer.Word h : heard) {
            long mid = (h.startMs + h.endMs) / 2;
            int best = -1;
            long bestGap = Long.MAX_VALUE;
            for (int i = 0; i < n; i++) {
                long[] s = spans.get(i);
                long gap = mid < s[0] ? s[0] - mid : mid > s[1] ? mid - s[1] : 0;
                if (gap < bestGap) {
                    bestGap = gap;
                    best = i;
                }
            }
            if (best >= 0 && bestGap < 3000) byPhrase.get(best).add(h);
        }

        List<WordTimer.Word> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            String[] parts = texts.get(i).trim().split("\\s+");
            if (parts.length == 0 || parts[0].isEmpty()) continue;
            List<WordTimer.Word> said = byPhrase.get(i);
            List<WordTimer.Word> words = new ArrayList<>();
            for (String p : parts) words.add(new WordTimer.Word(p));
            if (said.isEmpty()) {
                // Nothing heard here: spread over the phrase's own time
                long s = spans.get(i)[0], e = spans.get(i)[1];
                spread(words, new long[][]{{s, e}});
            } else if (said.size() == words.size()) {
                for (int k = 0; k < words.size(); k++) {
                    words.get(k).startMs = said.get(k).startMs;
                    words.get(k).endMs = said.get(k).endMs;
                }
            } else {
                long[][] speech = new long[said.size()][];
                for (int k = 0; k < said.size(); k++) speech[k] = new long[]{said.get(k).startMs, said.get(k).endMs};
                spread(words, speech);
            }
            out.addAll(words);
        }
        // Always forward in time
        long last = Long.MIN_VALUE;
        for (WordTimer.Word w : out) {
            if (w.startMs < last + 60) w.startMs = last + 60;
            if (w.endMs < w.startMs + 60) w.endMs = w.startMs + 60;
            last = w.startMs;
        }
        return out;
    }

    /** Lays words over stretches of speech in proportion to their length, skipping the gaps between */
    private static void spread(List<WordTimer.Word> words, long[][] speech) {
        float[] weight = new float[words.size()];
        float total = 0;
        for (int k = 0; k < words.size(); k++) {
            weight[k] = Math.max(1f, WordTimer.syllables(words.get(k).text));
            total += weight[k];
        }
        long talk = 0;
        for (long[] s : speech) talk += Math.max(1, s[1] - s[0]);
        float before = 0;
        for (int k = 0; k < words.size(); k++) {
            WordTimer.Word w = words.get(k);
            w.startMs = at(speech, (long) (talk * (before / total)));
            before += weight[k];
            w.endMs = at(speech, (long) (talk * (before / total)));
        }
    }

    /** The clock time a given amount of speaking time into the stretches */
    private static long at(long[][] speech, long into) {
        for (long[] s : speech) {
            long d = Math.max(1, s[1] - s[0]);
            if (into <= d) return s[0] + into;
            into -= d;
        }
        return speech[speech.length - 1][1];
    }
}
