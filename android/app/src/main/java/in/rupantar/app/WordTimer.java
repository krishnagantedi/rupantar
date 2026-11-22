package in.rupantar.app;

import java.util.ArrayList;
import java.util.List;

/**
 * Times each word to the voice. The transcript only says when each phrase starts and ends,
 * so the words are laid over the moments someone is actually speaking (silences skipped),
 * weighted by how long each word takes to say, then each start is nudged onto the burst of
 * sound where the word begins. Then the words are grouped into short captions.
 */
final class WordTimer {
    static final class Word {
        final String text;
        long startMs, endMs;

        Word(String text) {
            this.text = text;
        }
    }

    /** A caption: one to three words that appear together */
    static final class Chunk {
        final List<Word> words = new ArrayList<>();
        long startMs, endMs;
        boolean sentence; // first caption of a new sentence

        String text() {
            StringBuilder b = new StringBuilder();
            for (Word w : words) b.append(b.length() > 0 ? " " : "").append(w.text);
            return b.toString();
        }
    }

    /**
     * Phrases with their times (same clock as env) to timed words.
     * The transcript's phrases are long (20 seconds or more), so within each one the speaker's pauses
     * are found in the sound and matched to the breaks in the text (full stops, commas, then any word
     * boundary at a long pause). Words are only estimated between two anchors a second or two apart.
     */
    static List<Word> align(List<String> texts, List<long[]> spans, AudioScan.Envelope env) {
        List<Word> out = new ArrayList<>();
        for (int p = 0; p < texts.size(); p++) {
            String[] parts = texts.get(p).trim().split("\\s+");
            long s = spans.get(p)[0], e = spans.get(p)[1];
            if (parts.length == 0 || parts[0].isEmpty() || e - s < 100) continue;
            out.addAll(alignPhrase(parts, s, e, env));
        }
        return out;
    }

    private static List<Word> alignPhrase(String[] parts, long s, long e, AudioScan.Envelope env) {
        int step = AudioScan.WINDOW_MS;
        int frames = (int) Math.max(1, (e - s) / step);
        float thr = env == null ? 0 : env.threshold * 0.9f;
        boolean[] voiced = new boolean[frames];
        int count = 0;
        for (int f = 0; f < frames; f++) {
            voiced[f] = env == null || env.at(s + (long) f * step) > thr;
            if (voiced[f]) count++;
        }
        if (count < frames * 0.3f) {
            for (int f = 0; f < frames; f++) voiced[f] = true;
            count = frames;
        }
        int n = parts.length;
        float[] weight = new float[n];
        float total = 0;
        for (int i = 0; i < n; i++) {
            weight[i] = syllables(parts[i]) + 0.6f;
            total += weight[i];
        }

        // Pauses: quiet stretches of at least 140 ms between speech (start frame, end frame)
        List<int[]> pauses = new ArrayList<>();
        int firstVoiced = 0, lastVoiced = frames - 1;
        while (firstVoiced < frames - 1 && !voiced[firstVoiced]) firstVoiced++;
        while (lastVoiced > 0 && !voiced[lastVoiced]) lastVoiced--;
        for (int f = firstVoiced; f <= lastVoiced; ) {
            if (voiced[f]) { f++; continue; }
            int g = f;
            while (g <= lastVoiced && !voiced[g]) g++;
            if ((g - f) * step >= 140) pauses.add(new int[]{f, g});
            f = g;
        }

        // Speaking time before each frame, to turn "share of the words" into a time
        int[] spoken = new int[frames + 1];
        for (int f = 0; f < frames; f++) spoken[f + 1] = spoken[f] + (voiced[f] ? 1 : 0);

        // Where each word boundary would fall if speech were even (in speaking frames)
        float[] boundaryAt = new float[n]; // boundary after word i
        float acc = 0;
        for (int i = 0; i < n; i++) {
            acc += weight[i];
            boundaryAt[i] = acc / total * count;
        }

        // Match pauses to word boundaries, in order (dynamic programming):
        // close to where the words expect it, preferring punctuation and longer pauses
        int P = pauses.size();
        int[] anchorWordForPause = new int[P];
        java.util.Arrays.fill(anchorWordForPause, -1);
        if (P > 0 && n > 1) {
            float[][] best = new float[P + 1][n];
            int[][] choice = new int[P + 1][n];
            final float NONE = -1e9f;
            for (float[] row : best) java.util.Arrays.fill(row, NONE);
            // best[k][j]: best score using the first k pauses with the last anchor at boundary j-1 (j=0: none)
            best[0][0] = 0;
            for (int k = 0; k < P; k++) {
                int[] pz = pauses.get(k);
                float pauseSpoken = spoken[pz[0]];
                float lenMs = (pz[1] - pz[0]) * step;
                for (int j = 0; j < n; j++) {
                    if (best[k][j] == NONE) continue;
                    // Skip this pause (it's a breath, not a break)
                    if (best[k][j] > best[k + 1][j]) { best[k + 1][j] = best[k][j]; choice[k + 1][j] = -1 - j; }
                    // Or anchor it to a later boundary
                    for (int b = Math.max(0, j - 1 + 1); b < n - 1; b++) {
                        if (b + 1 <= j) continue;
                        float distSec = Math.abs(boundaryAt[b] - pauseSpoken) * step / 1000f;
                        if (distSec > 3.5f) continue;
                        String w = parts[b];
                        float punct = w.matches(".*[.!?\u0964\u0965]$") ? 2.2f : w.matches(".*[,;:]$") ? 1.4f : 0f;
                        float score = punct + Math.min(1.2f, lenMs / 400f) - distSec * 1.1f;
                        if (punct == 0 && lenMs < 300) score -= 0.8f; // only a long pause can stand in for punctuation
                        if (score <= 0) continue;
                        float total2 = best[k][j] + score;
                        if (total2 > best[k + 1][b + 1]) { best[k + 1][b + 1] = total2; choice[k + 1][b + 1] = j; }
                    }
                }
            }
            int j = 0;
            float top = NONE;
            for (int jj = 0; jj < n; jj++) if (best[P][jj] > top) { top = best[P][jj]; j = jj; }
            for (int k = P; k > 0; k--) {
                int c = choice[k][j];
                if (c < 0) { j = -1 - c; continue; }
                anchorWordForPause[k - 1] = j - 1; // pause k-1 follows word j-1
                j = c;
            }
        }

        // Anchors: (first word index of a stretch, its start frame) ... ending at the phrase's last speech
        List<int[]> anchors = new ArrayList<>();
        anchors.add(new int[]{0, firstVoiced});
        for (int k = 0; k < P; k++) if (anchorWordForPause[k] >= 0) anchors.add(new int[]{anchorWordForPause[k] + 1, pauses.get(k)[1], pauses.get(k)[0]});
        List<Word> words = new ArrayList<>();
        for (String t : parts) words.add(new Word(t));
        for (int a = 0; a < anchors.size(); a++) {
            int fromWord = anchors.get(a)[0], fromFrame = anchors.get(a)[1];
            int toWord = a + 1 < anchors.size() ? anchors.get(a + 1)[0] : n;
            int toFrame = a + 1 < anchors.size() ? anchors.get(a + 1)[2] : lastVoiced + 1;
            if (toWord <= fromWord) continue;
            // Spread this stretch's words over its speaking frames by length
            float w = 0;
            for (int i = fromWord; i < toWord; i++) w += weight[i];
            int frameCount = Math.max(1, spoken[Math.min(frames, toFrame)] - spoken[Math.min(frames, fromFrame)]);
            float before = 0;
            int f = fromFrame, seen = 0;
            for (int i = fromWord; i < toWord; i++) {
                float target = before / w * frameCount;
                while (f < toFrame && f < frames && (seen < target || !voiced[f])) {
                    if (voiced[f]) seen++;
                    f++;
                }
                words.get(i).startMs = s + (long) Math.min(frames - 1, f) * step;
                before += weight[i];
            }
            // The stretch's last word ends where the pause begins
            words.get(toWord - 1).endMs = s + (long) toFrame * step;
        }

        // Nudge starts onto the rise in sound, a little either way; keep order and a sensible length
        if (env != null) {
            for (Word w : words) {
                long best = w.startMs;
                float rise = 0;
                for (long t = w.startMs - 60; t <= w.startMs + 80; t += step) {
                    float d = env.at(t) - env.at(t - 2L * step);
                    if (d > rise && env.at(t) > env.threshold) {
                        rise = d;
                        best = t;
                    }
                }
                w.startMs = best;
            }
        }
        for (int i = 0; i < n; i++) {
            Word w = words.get(i);
            if (i > 0) w.startMs = Math.max(w.startMs, words.get(i - 1).startMs + 70);
            w.startMs = Math.max(s, Math.min(e - 60, w.startMs));
        }
        for (int i = 0; i < n; i++) {
            Word w = words.get(i);
            long next = i + 1 < n ? words.get(i + 1).startMs : e;
            if (w.endMs <= w.startMs || w.endMs > next) w.endMs = next;
            if (i == n - 1) w.endMs = Math.max(w.startMs + 200, Math.min(e, s + (long) (lastVoiced + 1) * step + 80));
        }
        return words;
    }

    /**
     * Groups timed words into captions people can read: two to four words, breaking at punctuation
     * and real pauses, never a lone word unless it stands alone in speech. Each stays up until the
     * next appears (no blank gaps), and at least long enough to read.
     */
    static List<Chunk> chunks(List<Word> words) {
        List<Chunk> out = new ArrayList<>();
        Chunk cur = null;
        boolean sentenceNext = true;
        for (int i = 0; i < words.size(); i++) {
            Word w = words.get(i);
            Word prev = i > 0 ? words.get(i - 1) : null;
            long gap = prev == null ? 0 : w.startMs - prev.endMs;
            int chars = cur == null ? 0 : cur.text().length();
            int size = cur == null ? 0 : cur.words.size();
            boolean clauseEnded = prev != null && endsClause(prev.text);
            boolean full = cur == null
                || size >= 4
                || chars + 1 + w.text.length() > 22
                || gap > 450
                || (clauseEnded && size >= 2);
            if (full) {
                cur = new Chunk();
                cur.sentence = sentenceNext || gap > 700;
                sentenceNext = false;
                out.add(cur);
            }
            cur.words.add(w);
            if (endsSentence(w.text)) sentenceNext = true;
        }
        // A lone word joins the caption before it when that still fits
        for (int i = out.size() - 1; i > 0; i--) {
            Chunk c = out.get(i), p = out.get(i - 1);
            if (c.words.size() == 1 && p.words.size() < 4 && p.text().length() + 1 + c.text().length() <= 24 && !c.sentence) {
                p.words.addAll(c.words);
                out.remove(i);
            }
        }
        for (Chunk c : out) c.startMs = c.words.get(0).startMs;
        for (int i = 0; i < out.size(); i++) {
            Chunk c = out.get(i);
            long lastEnd = c.words.get(c.words.size() - 1).endMs;
            long next = i + 1 < out.size() ? out.get(i + 1).startMs : Long.MAX_VALUE;
            // Up until the next caption, unless there's a long silence; at least 0.7 s to read
            c.endMs = next - lastEnd < 700 ? next : lastEnd + 500;
            c.endMs = Math.max(c.endMs, Math.min(next, c.startMs + 700));
        }
        return out;
    }

    private static boolean endsClause(String w) {
        return w.matches(".*[,.!?;:।॥]$");
    }

    private static boolean endsSentence(String w) {
        return w.matches(".*[.!?।॥]$");
    }

    /** About how many beats a word takes to say, for Latin and Indian scripts alike */
    static float syllables(String w) {
        int latinGroups = 0, other = 0, digits = 0;
        boolean inVowel = false;
        for (char ch : w.toCharArray()) {
            if (Character.isDigit(ch)) {
                digits++;
                continue;
            }
            if (ch < 128 && Character.isLetter(ch)) {
                boolean v = "aeiouyAEIOUY".indexOf(ch) >= 0;
                if (v && !inVowel) latinGroups++;
                inVowel = v;
            } else if (Character.isLetter(ch)) {
                // Indian scripts: count base letters; vowel signs and viramas are marks, not letters
                other++;
            }
        }
        float n = Math.max(latinGroups, 0) + other / 2f + digits * 0.9f;
        return Math.max(1f, n);
    }
}
