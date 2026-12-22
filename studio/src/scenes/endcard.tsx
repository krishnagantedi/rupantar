// The two-second close of every Short: like, subscribe, share, in the look's own colours. No logo (Shorts rule).
import React from "react";
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../fonts";

type D = { bg?: string; ink?: string; accent?: string; onAccent?: string; line?: string };
const PATHS: Record<string, string> = {
  LIKE: "M7 22V11l5-9c1.5 0 2.5 1 2.5 2.5V9H20a2 2 0 0 1 2 2.3l-1.4 8.5A2.6 2.6 0 0 1 18 22H7ZM2 11h3v11H2z",
  SUBSCRIBE: "M12 2a6 6 0 0 0-6 6v4.5L4 16v1h16v-1l-2-3.5V8a6 6 0 0 0-6-6Zm-2.5 17a2.5 2.5 0 0 0 5 0h-5Z",
  SHARE: "M13 5.5V2l9 8.5-9 8.5v-3.7C7 15.3 4 17 2 21c.4-7 4-13.5 11-15.5Z",
};

const End: React.FC<{ data?: D }> = ({ data = {} }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { bg = "#151515", ink = "#F1EFEA", accent = "#E5341D", onAccent = "#FFFFFF", line = "" } = data;
  return (
    <AbsoluteFill style={{ background: bg, alignItems: "center", justifyContent: "center", paddingBottom: 220, gap: 34 }}>
      {Object.keys(PATHS).map((label, i) => {
        const k = spring({ frame: f - 2 - i * 4, fps, config: { damping: 15, stiffness: 190, mass: 0.7 } });
        const hot = label === "SHARE";
        return (
          <div key={label} style={{ width: 700, height: 168, borderRadius: 40, display: "flex", alignItems: "center", gap: 40, paddingLeft: 60, boxSizing: "border-box", background: hot ? accent : "transparent", border: `5px solid ${hot ? accent : ink}`, color: hot ? onAccent : ink, opacity: Math.min(1, k * 2), translate: `0px ${(1 - k) * 90}px`, fontFamily: fontFamily("InterTight"), fontWeight: 900, fontSize: 82, letterSpacing: "-0.03em" }}>
            <svg width={78} height={78} viewBox="0 0 24 24" fill="currentColor"><path d={PATHS[label]} /></svg>
            {label}
          </div>
        );
      })}
      {line ? <div style={{ marginTop: 20, fontFamily: fontFamily("InterTight"), fontWeight: 600, fontSize: 46, color: ink, opacity: Math.min(1, Math.max(0, (f - 14) / 6)) }}>{line}</div> : null}
    </AbsoluteFill>
  );
};

export const endScenes: Record<string, React.FC<{ data?: D }>> = { end: End };
