package in.rupantar.app;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Listens to a stretch of a video's sound, 20 ms at a time, to find:
 * - the pauses worth cutting (silence longer than half a second), and
 * - how loud the speech is, so quiet clips can be lifted to a steady level without clipping.
 * Works on the phone; nothing is uploaded.
 */
final class AudioScan {
    static final int WINDOW_MS = 20;
    static final long MIN_PAUSE_MS = 500;
    static final long PAD_MS = 120;
    static final long MIN_KEEP_MS = 250;

    /** Parts of [startMs, endMs] to keep, absolute in the source; and the volume lift for speech */
    static final class Result {
        final List<long[]> keep;
        final float gain;
        final boolean hadAudio;

        Result(List<long[]> keep, float gain, boolean hadAudio) {
            this.keep = keep;
            this.gain = gain;
            this.hadAudio = hadAudio;
        }
    }

    interface Progress {
        void on(int percent);
    }

    /** The loudness of the sound, 20 ms at a time, from startMs; and where silence ends */
    static final class Envelope {
        final long startMs;
        final float[] rms;
        final float peak, threshold;

        Envelope(long startMs, float[] rms, float peak) {
            this.startMs = startMs;
            this.rms = rms;
            this.peak = peak;
            if (rms.length < 10) {
                threshold = 0.004f;
                return;
            }
            float[] sorted = rms.clone();
            Arrays.sort(sorted);
            float floor = sorted[(int) (sorted.length * 0.10f)];
            float speech = sorted[(int) (sorted.length * 0.80f)];
            // Silence: well under the speaking level, and above the room's own noise
            threshold = Math.max(Math.max(floor * 2.5f, speech * 0.12f), 0.004f);
        }

        /** Loudness at a time (ms from startMs) */
        float at(long ms) {
            int i = (int) ((ms - startMs) / WINDOW_MS);
            return i < 0 || i >= rms.length ? 0 : rms[i];
        }
    }

    /** Listens to a stretch of a file's sound; null if there's no sound track */
    private static final double HP_RC = 1.0 / (2 * Math.PI * 250), LP_RC = 1.0 / (2 * Math.PI * 3400);

    static Envelope envelope(Context ctx, Uri uri, long startMs, long endMs, Progress progress) {
        try {
            float[][] out = levels(ctx, uri, startMs, endMs, progress);
            return out == null ? null : new Envelope(startMs, out[0], out[1][0]);
        } catch (Exception e) {
            return null;
        }
    }

    static Result scan(Context ctx, Uri uri, long startMs, long endMs, boolean wantCuts, boolean wantGain, Progress progress) {
        return scan(envelope(ctx, uri, startMs, endMs, progress), startMs, endMs, wantCuts, wantGain);
    }

    static Result scan(Envelope env, long startMs, long endMs, boolean wantCuts, boolean wantGain) {
        List<long[]> whole = new ArrayList<>();
        whole.add(new long[]{startMs, endMs});
        if (env == null) return new Result(whole, 1f, false);
        float[] rms = env.rms;
        float peak = env.peak;
        if (rms.length < 10) return new Result(whole, 1f, true);
        float threshold = env.threshold;

        // Volume: lift the average speaking level toward about -18 dBFS, never past the peak
        float gain = 1f;
        if (wantGain) {
            double sum = 0;
            int n = 0;
            for (float v : rms) if (v > threshold) { sum += v; n++; }
            float speechRms = n > 0 ? (float) (sum / n) : 0;
            if (speechRms > 0.0005f) {
                gain = 0.12f / speechRms;
                if (peak > 0) gain = Math.min(gain, 0.97f / peak);
                gain = Math.max(1f, Math.min(3.5f, gain));
            }
        }
        if (!wantCuts) return new Result(whole, gain, true);

        // Cut the middle of every long silence, leaving a little air on each side
        List<long[]> keep = new ArrayList<>();
        long cursor = startMs;
        int i = 0;
        while (i < rms.length) {
            if (rms[i] >= threshold) { i++; continue; }
            int j = i;
            while (j < rms.length && rms[j] < threshold) j++;
            long silentFrom = startMs + (long) i * WINDOW_MS, silentTo = startMs + (long) j * WINDOW_MS;
            boolean atStart = i == 0, atEnd = j >= rms.length;
            if (silentTo - silentFrom >= MIN_PAUSE_MS) {
                long cutFrom = atStart ? silentFrom : silentFrom + PAD_MS;
                long cutTo = atEnd ? Math.min(endMs, silentTo) : silentTo - PAD_MS;
                if (cutTo - cutFrom >= 200) {
                    if (cutFrom > cursor) keep.add(new long[]{cursor, cutFrom});
                    cursor = cutTo;
                }
            }
            i = j;
        }
        if (cursor < endMs) keep.add(new long[]{cursor, endMs});
        // Drop slivers too short to be words
        List<long[]> clean = new ArrayList<>();
        for (long[] k : keep) if (k[1] - k[0] >= MIN_KEEP_MS) clean.add(k);
        if (clean.isEmpty()) return new Result(whole, gain, true);
        return new Result(clean, gain, true);
    }

    /** Loudness of each 20 ms window (0 to 1), and the loudest sample, for the given stretch */
    private static float[][] levels(Context ctx, Uri uri, long startMs, long endMs, Progress progress) throws Exception {
        MediaExtractor ex = new MediaExtractor();
        MediaCodec codec = null;
        try {
            ex.setDataSource(ctx, uri, null);
            int track = -1;
            MediaFormat fmt = null;
            for (int t = 0; t < ex.getTrackCount(); t++) {
                MediaFormat f = ex.getTrackFormat(t);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    track = t;
                    fmt = f;
                    break;
                }
            }
            if (track < 0) return null;
            ex.selectTrack(track);
            ex.seekTo(startMs * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));
            codec.configure(fmt, null, null, 0);
            codec.start();

            int rate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            int encoding = AudioFormat.ENCODING_PCM_16BIT;
            int perWindow = Math.max(1, rate * WINDOW_MS / 1000);
            int windows = (int) ((endMs - startMs) / WINDOW_MS);
            float[] rms = new float[Math.max(0, windows)];
            double acc = 0;
            double hp1 = 0, hx1 = 0, hp2 = 0, hx2 = 0, lp = 0;
            int accN = 0, w = 0;
            float peak = 0;
            long startUs = startMs * 1000, endUs = endMs * 1000;

            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inDone = false, outDone = false;
            int idle = 0;
            while (!outDone && w < windows && idle < 400) {
                if (!inDone) {
                    int in = codec.dequeueInputBuffer(10_000);
                    if (in >= 0) {
                        ByteBuffer buf = codec.getInputBuffer(in);
                        int size = buf == null ? -1 : ex.readSampleData(buf, 0);
                        if (size < 0 || ex.getSampleTime() > endUs) {
                            codec.queueInputBuffer(in, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inDone = true;
                        } else {
                            codec.queueInputBuffer(in, 0, size, ex.getSampleTime(), 0);
                            ex.advance();
                        }
                    }
                }
                int out = codec.dequeueOutputBuffer(info, 10_000);
                // A decoder that stops answering after the end shouldn't hang the clip
                idle = inDone && out < 0 ? idle + 1 : 0;
                if (out == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat of = codec.getOutputFormat();
                    channels = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    rate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    perWindow = Math.max(1, rate * WINDOW_MS / 1000);
                    if (of.containsKey(MediaFormat.KEY_PCM_ENCODING)) encoding = of.getInteger(MediaFormat.KEY_PCM_ENCODING);
                } else if (out >= 0) {
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outDone = true;
                    ByteBuffer buf = codec.getOutputBuffer(out);
                    if (buf != null && info.size > 0) {
                        buf.position(info.offset);
                        buf.limit(info.offset + info.size);
                        ByteBuffer b = buf.slice().order(ByteOrder.nativeOrder());
                        boolean isFloat = encoding == AudioFormat.ENCODING_PCM_FLOAT;
                        int bytes = isFloat ? 4 : 2;
                        int frames = info.size / (bytes * channels);
                        long frameUs = 1_000_000L / rate;
                        for (int f = 0; f < frames && w < windows; f++) {
                            long t = info.presentationTimeUs + f * frameUs;
                            float mono = 0;
                            for (int c = 0; c < channels; c++) {
                                int idx = (f * channels + c) * bytes;
                                mono += isFloat ? b.getFloat(idx) : b.getShort(idx) / 32768f;
                            }
                            mono /= channels;
                            // Voice band only (about 250 Hz to 3.4 kHz): beats and bass in background music
                            // otherwise fill the pauses between words and pull the captions out of time
                            double dt = 1.0 / rate;
                            double hpA = HP_RC / (HP_RC + dt), lpB = dt / (LP_RC + dt);
                            hp1 = hpA * (hp1 + mono - hx1);
                            hx1 = mono;
                            hp2 = hpA * (hp2 + hp1 - hx2);
                            hx2 = hp1;
                            lp += lpB * (hp2 - lp);
                            if (t < startUs) continue;
                            float a = Math.abs(mono);
                            if (a > peak) peak = a;
                            acc += lp * lp;
                            if (++accN >= perWindow) {
                                rms[w++] = (float) Math.sqrt(acc / accN);
                                acc = 0;
                                accN = 0;
                                if (progress != null && w % 50 == 0) progress.on(Math.round(100f * w / windows));
                            }
                        }
                    }
                    codec.releaseOutputBuffer(out, false);
                }
            }
            float[] done = w == rms.length ? rms : Arrays.copyOf(rms, w);
            return new float[][]{done, new float[]{peak}};
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (Exception ignored) { }
                codec.release();
            }
            ex.release();
        }
    }
}
