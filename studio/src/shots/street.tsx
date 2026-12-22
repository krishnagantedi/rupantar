// Rebuild of 7.mp4 (street-pop). Local frames are at 30 fps; the reference is 29.97, so they match.
// media.footage = the clip. media.cutout (optional) = the same clip with a transparent background,
// full frame: it is drawn over the text so words pass behind the speaker.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Icon } from "../stylepacks/parts";
import { At, blob, Cut, Draw, Footage, go, In, io, kf, many, Media, rnd, say, T, useF, type ShotData, type ShotDef, type ShotProps } from "./kit";

const RED = "#EE0A05";
const CYAN = "linear-gradient(180deg, #19D8FF 15%, #0A86FF 90%)";
const ORANGE = "linear-gradient(180deg, #FF9D0A 10%, #FF4A00 95%)";
const SH = "0 6px 20px rgba(0,0,0,0.4)";

type Fx = { frames: number; zoom: [number, number]; origin?: string; enter?: "whip" | "defocus" | "zoom"; exit?: "whip" | "defocus" | "zoom"; data: ShotData; children: React.ReactNode };

const Street: React.FC<Fx> = ({ frames, zoom, origin, enter, exit, data, children }) => {
  const f = useF();
  const z = kf(f, [0, frames], zoom, (x) => x);
  return (
    <Cut frames={frames} enter={enter} exit={exit} len={6}>
      <Footage data={data} zoom={z} origin={origin} />
      {children}
      {data.media?.cutout ? (
        <AbsoluteFill>
          <Media src={data.media.cutout} empty="transparent" style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(z), transformOrigin: origin ?? "50% 35%" }} />
        </AbsoluteFill>
      ) : null}
    </Cut>
  );
};

/** A word that flies in with a short colour trail. */
const Fly: React.FC<{ at: number; text: string; size: number; weight?: number; fill?: string; color?: string; from?: "right" | "left" | "down" | "up"; out?: number; fit?: number }> = ({ at, text, size, weight = 800, fill, color = "#fff", from = "right", out, fit = 920 }) => {
  const f = useF();
  const p = go(f, at, 8);
  const dx = from === "right" ? 420 : from === "left" ? -420 : 0;
  const dy = from === "down" ? 330 : from === "up" ? -330 : 0;
  const q = out === undefined ? 0 : go(f, out, 6, io);
  if (f < at) return null;
  const word = (k: number, opacity: number) => (
    <div style={{ position: k ? "absolute" : "relative", left: 0, top: 0, translate: `${dx * (1 - p) * (1 + k * 0.5) - q * 900}px ${dy * (1 - p) * (1 + k * 0.5)}px`, opacity, filter: p < 1 || q > 0 ? `blur(${(1 - p) * 14 + q * 22 + k * 5}px)` : undefined }}>
      <T font="Outfit" size={size} weight={weight} track={-0.055} fill={fill} color={color} fit={fit} shadow={SH}>{text}</T>
    </div>
  );
  return (
    <div style={{ position: "relative", opacity: 1 - q }}>
      {p < 1 ? [3, 2, 1].map((k) => <React.Fragment key={k}>{word(k, 0.22)}</React.Fragment>) : null}
      {word(0, Math.min(1, p * 1.6))}
    </div>
  );
};

/** One white word at a time, spread over the shot. */
const Singles: React.FC<{ words: string[]; frames: number; y?: number; from?: number; size?: number }> = ({ words, frames, y = 1090, from = 0, size = 128 }) => {
  const f = useF();
  if (f < from) return null;
  const each = (frames - from) / words.length;
  const i = Math.min(words.length - 1, Math.floor((f - from) / each));
  return (
    <At y={y}>
      <In key={i} at={Math.round(from + i * each)} len={4} mode="grow">
        <T font="Outfit" size={size} weight={700} track={-0.035} fit={900} shadow={SH}>{words[i]}</T>
      </In>
    </At>
  );
};

const Hook: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1, 1.14]} exit="zoom">
    <At x={430} y={700}><Fly at={4} text={say(data, "a", "We")} size={150} weight={500} /></At>
    <At x={555} y={850}><Fly at={0} text={say(data, "b", "don't")} size={330} color={RED} fit={800} /></At>
    <At x={760} y={965}><Fly at={7} text={say(data, "c", "just")} size={175} /></At>
    <At x={520} y={1135}><Fly at={17} text={say(data, "d", "list")} size={350} fill={CYAN} from="left" fit={700} /></At>
    <At x={540} y={1290}><Fly at={22} text={say(data, "e", "your home")} size={112} weight={300} from="down" /></At>
  </Street>
);

const Launch: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.16, 1.28]} exit="whip">
    <AbsoluteFill style={{ rotate: "-5deg" }}>
      <At x={400} y={760}><Fly at={2} text={say(data, "a", "We")} size={155} from="down" /></At>
      <At y={880}><Fly at={0} text={say(data, "b", "launch")} size={330} fill={ORANGE} from="down" fit={940} /></At>
      <At x={730} y={1050}><Fly at={6} text={say(data, "c", "it!")} size={170} /></At>
    </AbsoluteFill>
  </Street>
);

const Top: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const words = many(data, "words", ["starts", "long", "listing", "goes", "It", "starts"]);
  const leave = 78;
  return (
    <Street data={data} frames={frames} zoom={[1.02, 1.12]} enter="whip">
      {f < leave + 6 ? (
        <>
          <svg width={1080} height={1920} style={{ position: "absolute", filter: "blur(16px)", opacity: go(f, 8, 8) * (1 - go(f, leave, 6)) }}>
            {Array.from({ length: 9 }, (_, i) => <path key={i} d={blob(220 + rnd(`px${i}`) * 650, 790 + rnd(`py${i}`) * 320, 90 + rnd(`pr${i}`) * 90, 0.8, `paint${i}`, f / 3)} fill={i % 3 ? "#FF7A00" : "#FF4D00"} opacity={0.92} />)}
          </svg>
          <At y={880}><Fly at={0} text={say(data, "big", "top")} size={450} from="left" out={leave} fit={800} /></At>
        </>
      ) : null}
      <Singles words={words} frames={frames} y={1160} from={10} size={120} />
    </Street>
  );
};

const Tier: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.08, 1.12]} exit="whip">
    <At x={480} y={760}><Fly at={0} text={say(data, "a", "top")} size={220} from="up" /></At>
    <At x={560} y={900}><Fly at={4} text={say(data, "b", "tier")} size={270} fill={ORANGE} /></At>
    <At y={1070}><Fly at={12} text={say(data, "c", "marketing")} size={200} fill={CYAN} from="left" fit={920} /></At>
    <At x={620} y={1170}><Fly at={18} text={say(data, "d", "campaign")} size={140} weight={300} from="down" /></At>
  </Street>
);

const Invest: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Street data={data} frames={frames} zoom={f < 40 ? [1.06, 1.12] : [1, 1.04]} enter="whip">
      <Singles words={many(data, "words", ["invest", "home", "up", "front"])} frames={frames} from={6} />
    </Street>
  );
};

const Pictures: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const icon = go(f, 52, 9);
  const cam = go(f, 14, 9) * (1 - go(f, 48, 6));
  const gone = go(f, frames - 20, 8);
  return (
    <Street data={data} frames={frames} zoom={[1, 1.1]}>
      <At y={1010} style={{ opacity: cam, scale: String(0.7 + 0.3 * cam), filter: cam < 1 ? `blur(${(1 - cam) * 18}px)` : undefined }}>
        {/* Drawn camera, no brand. */}
        <div style={{ width: 620, height: 400, borderRadius: 54, background: "linear-gradient(160deg,#34363c,#0b0c0f)", boxShadow: "0 34px 60px rgba(0,0,0,0.45)", position: "relative" }}>
          <div style={{ position: "absolute", left: 220, top: -74, width: 190, height: 100, borderRadius: "30px 30px 0 0", background: "#1b1d21" }} />
          <div style={{ position: "absolute", left: 165, top: 55, width: 290, height: 290, borderRadius: 150, background: "radial-gradient(circle at 38% 32%, #6c8fd0, #14203a 40%, #050608 62%, #2a2c31 64%, #101114 100%)" }} />
          <div style={{ position: "absolute", right: 42, top: 38, width: 54, height: 54, borderRadius: 27, background: "#d9362b" }} />
        </div>
      </At>
      <At y={990} style={{ opacity: icon * (1 - gone), scale: String(0.6 + 0.4 * icon), rotate: `${Math.sin(f / 10) * 5}deg`, filter: icon < 1 ? `blur(${(1 - icon) * 18}px)` : undefined }}>
        <div style={{ width: 560, height: 560, borderRadius: 140, background: "linear-gradient(45deg, #FFB300 0%, #FF0D6B 40%, #C400C9 68%, #5B2BFF 100%)", boxShadow: "0 40px 70px rgba(60,0,80,0.4)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name="play" size={330} color="#fff" />
        </div>
      </At>
      <Singles words={many(data, "words", ["from", "professional", "photography", "listing", "reels", "media", "content", "stops", "scroll."])} frames={frames} y={1040} size={118} />
    </Street>
  );
};

const Dont: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.1, 1.22]} exit="whip">
    <At x={430} y={780}><Fly at={2} text={say(data, "a", "we")} size={150} from="down" /></At>
    <At x={500} y={900}><Fly at={0} text={say(data, "b", "don't")} size={330} color={RED} fit={830} /></At>
    <At x={640} y={1055}><Fly at={8} text={say(data, "c", "just list on")} size={135} /></At>
    <At y={1230}><Fly at={12} text={say(data, "d", "ONE SITE")} size={330} fill={CYAN} from="left" fit={880} /></At>
  </Street>
);

const Multiple: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const tails = many(data, "tails", ["times", "platforms"]);
  return (
    <Street data={data} frames={frames} zoom={[1, 1.08]} enter="whip">
      {f < 38 ? <Singles words={many(data, "words", ["Your", "home", "gets", "seen"])} frames={38} y={1080} /> : null}
      <At y={1060}><Fly at={38} text={say(data, "big", "multiple")} size={290} fill={CYAN} from="left" fit={940} /></At>
      <At y={1220}>{f >= 66 ? <Fly key="b" at={66} text={tails[1]} size={200} from="down" /> : <Fly key="a" at={46} text={tails[0]} size={200} from="down" />}</At>
    </Street>
  );
};

const Demand: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.08, 1.16]} exit="defocus">
    <At x={430} y={760}><Fly at={0} text={say(data, "a", "more")} size={140} from="down" /></At>
    <At y={865}><Fly at={4} text={say(data, "b", "exposure")} size={230} fill={CYAN} /></At>
    <At y={1005}><Fly at={22} text={say(data, "c", "means")} size={240} from="left" /></At>
    <At x={430} y={1105}><Fly at={30} text={say(data, "d", "more")} size={130} from="down" /></At>
    <At x={560} y={1215}><Fly at={34} text={say(data, "e", "demand")} size={235} fill={ORANGE} /></At>
  </Street>
);

const Behind: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1, 1.12]} enter="zoom">
    <Singles words={many(data, "words", ["behind", "the", "scenes,", "personally", "connecting"])} frames={frames} />
  </Street>
);

/** Digits roll upwards and settle from left to right. */
const Roll: React.FC<{ value: string; at: number; len: number; size: number }> = ({ value, at, len, size }) => {
  const f = useF();
  const chars = [...value];
  return (
    <div style={{ display: "flex" }}>
      {chars.map((c, i) => {
        if (!/\d/.test(c)) return <T key={i} font="Outfit" size={size} weight={800} track={-0.04} fill={CYAN}>{c}</T>;
        const p = go(f, at + i * 2, len - 6);
        const spins = 2 + i;
        const pos = (spins * 10 + Number(c)) * p;
        const base = Math.floor(pos);
        const part = pos - base;
        return (
          <div key={i} style={{ height: size * 1.08, overflow: "hidden", position: "relative", filter: p < 0.9 ? `blur(${(1 - p) * 9}px)` : undefined }}>
            <div style={{ translate: `0px ${-part * size * 1.08}px`, display: "flex", flexDirection: "column" }}>
              {[base, base + 1].map((n) => <T key={n} font="Outfit" size={size} weight={800} track={-0.04} fill={CYAN} style={{ height: size * 1.08, paddingBottom: 0 }}>{String(n % 10)}</T>)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const Count: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1, 1.1]} exit="zoom">
    <At x={380} y={800}><Fly at={0} text={say(data, "over", "over")} size={150} weight={300} from="left" /></At>
    <At y={955}><In at={2}><Roll value={say(data, "count", "3,000")} at={2} len={30} size={300} /></In></At>
    <At x={750} y={1115}><Fly at={14} text={say(data, "unit", "buyers")} size={120} /></At>
    <Singles words={many(data, "words", ["in", "our", "database,"])} frames={frames} y={1255} from={26} size={120} />
  </Street>
);

const Know: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.08, 1.2]}>
    <Singles words={many(data, "words", ["your", "home", "because", "we", "know", "the", "market."])} frames={frames} />
  </Street>
);

const Signs: React.FC<ShotProps> = ({ data, frames }) => {
  const lines = many(data, "lines", ["old school", "magnets", "yard signs"]);
  return (
    <Street data={data} frames={frames} zoom={[1, 1.08]} enter="whip">
      {lines.slice(0, 3).map((l, i) => <At key={i} x={520 + i * 25} y={940 + i * 112}><Fly at={i * 7} text={l} size={165} from={i % 2 ? "right" : "left"} fit={860} /></At>)}
      <Draw d="M 90 950 L 990 1175" at={30} len={8} color={RED} width={34} />
    </Street>
  );
};

const Talk: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.04, 1.16]} enter="defocus">
    <Singles words={many(data, "words", ["If", "you're", "thinking", "about", "selling,", "let's", "talk", "about"])} frames={frames} />
  </Street>
);

const Launching: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1.16, 1.22]} exit="whip">
    <At x={430} y={720}><Fly at={14} text={say(data, "c", "really")} size={330} color={RED} from="up" fit={800} /></At>
    <At x={680} y={850}><Fly at={20} text={say(data, "d", "looks like")} size={120} /></At>
    <At y={1070}><Fly at={0} text={say(data, "a", "launching")} size={210} fill={CYAN} from="left" fit={920} /></At>
    <At x={450} y={1190}><Fly at={4} text={say(data, "b", "your home")} size={120} from="down" /></At>
  </Street>
);

const End: React.FC<ShotProps> = ({ data, frames }) => (
  <Street data={data} frames={frames} zoom={[1, 1.1]} enter="whip">
    <Singles words={many(data, "words", ["Send", "us", "a", "DM", "to", "get", "started."])} frames={frames} />
  </Street>
);

export const street: Record<string, ShotDef> = {
  "street/hook": { C: Hook, seconds: 54 / 30 },
  "street/launch": { C: Launch, seconds: 29 / 30 },
  "street/top": { C: Top, seconds: 103 / 30 },
  "street/tier": { C: Tier, seconds: 57 / 30 },
  "street/invest": { C: Invest, seconds: 67 / 30 },
  "street/pictures": { C: Pictures, seconds: 131 / 30 },
  "street/dont": { C: Dont, seconds: 54 / 30 },
  "street/multiple": { C: Multiple, seconds: 90 / 30 },
  "street/demand": { C: Demand, seconds: 70 / 30 },
  "street/behind": { C: Behind, seconds: 64 / 30 },
  "street/count": { C: Count, seconds: 72 / 30 },
  "street/know": { C: Know, seconds: 110 / 30 },
  "street/signs": { C: Signs, seconds: 56 / 30 },
  "street/talk": { C: Talk, seconds: 72 / 30 },
  "street/launching": { C: Launching, seconds: 43 / 30 },
  "street/end": { C: End, seconds: 55 / 30 },
};
