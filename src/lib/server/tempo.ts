// Speeds speech up without raising its pitch (WSOLA: overlapping slices of the voice are laid down closer
// together, each nudged to where it lines up best with the last, so there are no clicks or chipmunk voice).

const WIN = 960; // 40 ms at 24 kHz
const HOP_OUT = WIN / 2;
const SEEK = 240; // ±10 ms search for the best join

/** 16-bit mono PCM in, faster 16-bit mono PCM out (factor 1.15 = 15% quicker) */
export function speedUp(pcm: Buffer, factor: number): Buffer {
  if (!(factor > 1.01)) return pcm;
  const n = Math.floor(pcm.length / 2);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = pcm.readInt16LE(i * 2);
  const outLen = Math.floor(n / factor) + WIN;
  const y = new Float32Array(outLen);
  const w = new Float32Array(WIN);
  for (let i = 0; i < WIN; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN); // Hann: halves sum to 1
  const hopIn = HOP_OUT * factor;
  let prevEnd = 0; // where the last slice would naturally continue in the input
  for (let k = 0, outPos = 0; outPos + WIN < outLen; k++, outPos += HOP_OUT) {
    const target = Math.round(k * hopIn);
    if (target + WIN + SEEK >= n) break;
    // Pick the slice start near the target that best continues what's already been laid down
    let best = target, bestScore = -Infinity;
    if (k > 0) {
      for (let d = -SEEK; d <= SEEK; d += 4) {
        const s = target + d;
        if (s < 0) continue;
        let score = 0;
        for (let i = 0; i < HOP_OUT; i += 2) score += x[s + i] * x[prevEnd + i];
        if (score > bestScore) { bestScore = score; best = s; }
      }
    }
    for (let i = 0; i < WIN; i++) y[outPos + i] += x[best + i] * w[i];
    prevEnd = best + HOP_OUT;
  }
  const len = Math.floor(n / factor);
  const out = Buffer.alloc(len * 2);
  for (let i = 0; i < len; i++) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(y[i]))), i * 2);
  return out;
}
