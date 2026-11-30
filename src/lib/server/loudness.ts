// Loudness as YouTube and the streaming apps measure it (ITU-R BS.1770: K-weighting, 400 ms blocks, gating),
// and a gain to bring the finished audio to a target such as -14 LUFS without clipping.

function biquad(x: Float32Array, b: number[], a: number[]) {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
    y[i] = v;
  }
  return y;
}

/** The K-weighting filters for any sample rate (from their analogue prototypes) */
function kWeight(x: Float32Array, rate: number) {
  let K = Math.tan((Math.PI * 1681.974450955533) / rate);
  const Q1 = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q1 + K * K;
  const shelf = biquad(x, [(Vh + (Vb * K) / Q1 + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q1 + K * K) / a0], [1, (2 * (K * K - 1)) / a0, (1 - K / Q1 + K * K) / a0]);
  K = Math.tan((Math.PI * 38.13547087602444) / rate);
  const Q2 = 0.5003270373238773;
  a0 = 1 + K / Q2 + K * K;
  return biquad(shelf, [1, -2, 1], [1, (2 * (K * K - 1)) / a0, (1 - K / Q2 + K * K) / a0]);
}

/** Integrated loudness of mono samples in -1..1, in LUFS (-Infinity for silence) */
export function lufs(x: Float32Array, rate: number): number {
  const k = kWeight(x, rate);
  const block = Math.round(rate * 0.4), step = Math.round(rate * 0.1);
  const z: number[] = [];
  for (let s = 0; s + block <= k.length; s += step) {
    let sum = 0;
    for (let i = s; i < s + block; i++) sum += k[i] * k[i];
    z.push(sum / block);
  }
  const L = (m: number) => -0.691 + 10 * Math.log10(m);
  const abs = z.filter((m) => L(m) > -70);
  if (!abs.length) return -Infinity;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((m) => L(m) > rel);
  return L(gated.reduce((a, b) => a + b, 0) / gated.length);
}

/** A 16-bit mono WAV (base64) brought to the target loudness; peaks are rounded off below full scale */
export function normalizeWav(wavBase64: string, target: number): { wav: string; before: number } {
  const wav = Buffer.from(wavBase64, "base64");
  if (wav.readUInt16LE(22) !== 1 || wav.readUInt16LE(34) !== 16) return { wav: wavBase64, before: NaN };
  const rate = wav.readUInt32LE(24);
  const n = Math.floor((wav.length - 44) / 2);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = wav.readInt16LE(44 + i * 2) / 32768;
  const before = lufs(x, rate);
  if (!Number.isFinite(before)) return { wav: wavBase64, before };
  // At most +18 dB: a near-silent take isn't blown up into noise
  const g = Math.pow(10, Math.min(18, target - before) / 20);
  const out = Buffer.from(wav);
  for (let i = 0; i < n; i++) {
    let v = x[i] * g;
    const a = Math.abs(v);
    // Soft knee from -4 dBFS, rounding off below -1.5 dBFS so even the true peak stays under -1 dBTP
    if (a > 0.631) v = Math.sign(v) * (0.631 + 0.21 * Math.tanh((a - 0.631) / 0.21));
    out.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return { wav: out.toString("base64"), before };
}
