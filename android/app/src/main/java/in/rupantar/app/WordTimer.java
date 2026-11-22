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

    /** Phrases with their times (same clock as env) to timed words */
    static List<Word> align(List<String> texts, List<long[]> spans, AudioScan.Envelope env) {
        List<Word> out = new ArrayList<>();
        int step = AudioScan.WINDOW_MS;
        for (int p = 0; p < texts.size(); p++) {
            String[] parts = texts.get(p).trim().split("\\s+");
            long s = spans.get(p)[0], e = spans.get(p)[1];
            if (parts.length == 0 || parts[0].isEmpty() || e - s < 100) continue;
            int frames = (int) Math.max(1, (e - s) / step);
            float thr = env == null ? 0 : env.threshold * 0.8f;
            boolean[] voiced = new boolean[frames];
            int count = 0;
            for (int f = 0; f < frames; f++) {
                voiced[f] = env == null || env.at(s + (long) f * step) > thr;
                if (voiced[f]) count++;
            }
            // Too little detected speech to trust: spread over the whole phrase
            if (count < frames * 0.3f) {
                for (int f = 0; f < frames; f++) voiced[f] = true;
                count = frames;
            }
            float[] weight = new float[parts.length];
            float total = 0;
            for (int i = 0; i < parts.length; i++) {
                weight[i] = syllables(parts[i]) + 0.6f;
                total += weight[i];
            }
            // Walk the speaking moments; each word starts when its share of the speaking time begins
            List<Word> words = new ArrayList<>();
            float before = 0;
            int f = 0, seen = 0;
            long lastVoiced = s;
            for (int i = 0; i < parts.length; i++) {
                float target = before / total * count;
                while (f < frames && (seen < target || !voiced[f])) {
                    if (voiced[f]) seen++;
                    f++;
                }
                Word w = new Word(parts[i]);
                w.startMs = s + (long) Math.min(frames - 1, f) * step;
                words.add(w);
                before += weight[i];
            }
            for (int g = frames - 1; g >= 0; g--) if (voiced[g]) { lastVoiced = s + (long) (g + 1) * step; break; }
            // Snap each start onto the rise in loudness where the word begins
            if (env != null) {
                for (Word w : words) {
                    long best = w.startMs;
                    float rise = 0;
                    for (long t = w.startMs - 120; t <= w.startMs + 60; t += step) {
                        float d = env.at(t) - env.at(t - 2L * step);
                        if (d > rise && env.at(t) > env.threshold) {
                            rise = d;
                            best = t;
                        }
                    }
                    w.startMs = best;
                }
            }
            // In order, never closer than 70 ms; each word lasts until the next begins
            for (int i = 0; i < words.size(); i++) {
                Word w = words.get(i);
                if (i > 0) w.startMs = Math.max(w.startMs, words.get(i - 1).startMs + 70);
                w.startMs = Math.max(s, Math.min(e - 60, w.startMs));
            }
            for (int i = 0; i < words.size(); i++) {
                Word w = words.get(i);
                w.endMs = i + 1 < words.size() ? words.get(i + 1).startMs : Math.max(w.startMs + 200, Math.min(e, lastVoiced + 80));
            }
            out.addAll(words);
        }
        return out;
    }

    /** Groups timed words into captions of one to three words, breaking at punctuation and pauses */
    static List<Chunk> chunks(List<Word> words) {
        List<Chunk> out = new ArrayList<>();
        Chunk cur = null;
        boolean sentenceNext = true;
        for (int i = 0; i < words.size(); i++) {
            Word w = words.get(i);
            Word prev = i > 0 ? words.get(i - 1) : null;
            long gap = prev == null ? 0 : w.startMs - prev.endMs;
            int chars = cur == null ? 0 : cur.text().length();
            boolean full = cur == null || cur.words.size() >= 3 || chars + 1 + w.text.length() > 18 || gap > 350
                || (prev != null && endsClause(prev.text)) || (cur.words.size() >= 1 && w.text.length() >= 11);
            if (full) {
                cur = new Chunk();
                cur.sentence = sentenceNext || gap > 600;
                sentenceNext = false;
                out.add(cur);
            }
            cur.words.add(w);
            if (endsSentence(w.text)) sentenceNext = true;
        }
        for (int i = 0; i < out.size(); i++) {
            Chunk c = out.get(i);
            c.startMs = c.words.get(0).startMs;
            long lastEnd = c.words.get(c.words.size() - 1).endMs;
            // Stays up a moment after the last word, but never over the next caption
            c.endMs = i + 1 < out.size() ? Math.min(out.get(i + 1).startMs, lastEnd + 300) : lastEnd + 400;
            if (c.endMs - c.startMs < 250) c.endMs = c.startMs + 250;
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
