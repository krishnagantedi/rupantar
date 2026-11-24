"use client";

import { useEffect, useRef, useState } from "react";
import type { Palette } from "@/lib/styles";

// A few seconds of a real AI video in the chosen look, drawn by the same renderer that makes the video,
// looping in the preview frame so people see the motion before they make one
const DEMO = [
  { say: "Nobody tells you this part", ms: 2600, scene: { template: "kinetic", main: "Nobody tells you this part", kicker: "Growing on YouTube" } },
  { say: "Three things that work", ms: 3000, scene: { template: "checklist", main: "Three things that work", items: [{ icon: "target", label: "Pick one small niche" }, { icon: "bolt", label: "Hook in two seconds" }, { icon: "calendar", label: "Post every day" }] } },
  { say: "Small niche, big reach", ms: 2600, scene: { template: "spotlight_reveal", main: "Small niche, big reach", kicker: "The secret" } },
  { say: "Follow for more", ms: 2400, scene: { template: "cta", main: "Follow for more", sub: "A new Short every day", icon: "heart" } },
];

export function LookMotion({ type, palette, className }: { type: string; palette: Palette; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let stop = false, raf = 0, visible = true;
    setReady(false);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const watch = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    watch.observe(canvas);
    (async () => {
      const [{ motionFonts, motionPainter }, { pickStyle }] = await Promise.all([import("@/lib/web/motionPaint"), import("@/lib/styles")]);
      const picked = pickStyle(palette.name, type, "en");
      // Steady motion for the preview: soft camera, the plainest scene change
      const style = { palette, fonts: picked.fonts, variants: { ...picked.variants, transition: 0, camera: 0 } };
      let t = 0;
      const lines = DEMO.map((d) => {
        const l = { say: d.say, startMs: t, endMs: t + d.ms - 250, scene: d.scene };
        t += d.ms;
        return l;
      });
      await motionFonts(style).catch(() => undefined);
      if (stop) return;
      const painter = motionPainter(lines, t, style, new Map());
      const ctx = canvas.getContext("2d") as unknown as OffscreenCanvasRenderingContext2D;
      const total = t / 1000;
      let last = 0;
      const begun = performance.now();
      const frame = (now: number) => {
        if (stop) return;
        raf = requestAnimationFrame(frame);
        if (!visible || now - last < 33) return; // about 30 frames a second, nothing while off screen
        last = now;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        painter.draw(ctx, still ? 1.4 : ((now - begun) / 1000) % total);
      };
      setReady(true);
      if (still) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        painter.draw(ctx, 1.4);
      } else raf = requestAnimationFrame(frame);
    })().catch(() => setReady(false));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
    };
  }, [type, palette]);

  return <canvas ref={ref} width={360} height={640} aria-hidden="true" className={`${className ?? ""} transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`} />;
}
