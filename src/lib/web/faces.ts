"use client";

/*
  Where the speaker's face is, through a stretch of the video, found in the browser with MediaPipe's
  face detector. Used to keep the 9:16 window on the face (Track face, Follow speaker) and to keep
  captions off it. Positions are shares of the source frame.
*/

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

export type Face = { x: number; y: number; h: number } | null;
export type FaceTrack = { at: (srcMs: number) => Face; any: boolean };

type Detector = { detect: (img: OffscreenCanvas | HTMLCanvasElement) => { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number }; categories?: { score: number }[] }[] }; close: () => void };
let detector: Promise<Detector> | null = null;

async function getDetector(): Promise<Detector> {
  if (!detector) {
    detector = (async () => {
      const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM);
      return (await FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: "IMAGE", minDetectionConfidence: 0.5 })) as unknown as Detector;
    })();
    detector.catch(() => (detector = null));
  }
  return detector;
}

const NONE: FaceTrack = { at: () => null, any: false };

/** Samples the face every quarter second from fromMs to toMs (source time); smooths it so the camera glides */
export async function faceTrack(file: File, fromMs: number, toMs: number, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<FaceTrack> {
  let det: Detector;
  try {
    det = await getDetector();
  } catch {
    return NONE; // no face detection in this browser: the window stays centred
  }
  const { Input, BlobSource, ALL_FORMATS, VideoSampleSink } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return NONE;
  const sink = new VideoSampleSink(track);
  const step = 250;
  const times: number[] = [];
  for (let t = fromMs; t <= toMs; t += step) times.push(t / 1000);
  const canvas = new OffscreenCanvas(320, 180);
  const ctx = canvas.getContext("2d")!;
  const raw: Face[] = [];
  let i = 0;
  for await (const sample of sink.samplesAtTimestamps(times)) {
    if (signal?.aborted) {
      sample?.close();
      throw new DOMException("Stopped", "AbortError");
    }
    let face: Face = null;
    if (sample) {
      const vw = sample.displayWidth, vh = sample.displayHeight;
      canvas.width = 320;
      canvas.height = Math.max(1, Math.round((320 * vh) / vw));
      sample.draw(ctx, 0, 0, canvas.width, canvas.height);
      sample.close();
      const res = det.detect(canvas);
      // The biggest face is the speaker
      const best = res.detections
        .map((d) => d.boundingBox)
        .filter((b): b is NonNullable<typeof b> => !!b)
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (best) face = { x: (best.originX + best.width / 2) / canvas.width, y: (best.originY + best.height / 2) / canvas.height, h: best.height / canvas.height };
    }
    raw.push(face);
    onProgress?.(++i / times.length);
  }
  if (!raw.some(Boolean)) return NONE;
  // Fill short gaps, then smooth
  const filled = raw.map((f, k) => {
    if (f) return f;
    for (let d = 1; d <= 4; d++) {
      const near = raw[k - d] ?? raw[k + d];
      if (near) return near;
    }
    return null;
  });
  const smooth = filled.map((f, k) => {
    if (!f) return null;
    const win = filled.slice(Math.max(0, k - 3), k + 4).filter((x): x is NonNullable<Face> => !!x);
    const avg = (key: "x" | "y" | "h") => win.reduce((s, x) => s + x[key], 0) / win.length;
    return { x: avg("x"), y: avg("y"), h: avg("h") };
  });
  return {
    any: true,
    at(srcMs) {
      const pos = (srcMs - fromMs) / step;
      const a = Math.max(0, Math.min(smooth.length - 1, Math.floor(pos)));
      const b = Math.min(smooth.length - 1, a + 1);
      const fa = smooth[a], fb = smooth[b];
      if (!fa || !fb) return fa ?? fb ?? null;
      const k = Math.max(0, Math.min(1, pos - a));
      return { x: fa.x + (fb.x - fa.x) * k, y: fa.y + (fb.y - fa.y) * k, h: fa.h + (fb.h - fa.h) * k };
    },
  };
}
