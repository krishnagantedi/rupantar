// Rebuild of 3.mp4 (spotlight-noir). Frame numbers follow the reference at 30 fps.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Icon } from "../stylepacks/parts";
import { At, blob, Cut, Draw, go, In, io, kf, Person, rnd, say, T, useF, type ShotDef, type ShotProps } from "./kit";

const LIME = "#E8FF3A";
const WHITE_FADE = "linear-gradient(100deg, #8d9089 0%, #ffffff 38%, #ffffff 100%)";
const BOX = { x: 540, top: 790, width: 900 };

const Stage: React.FC<{ spot?: number }> = ({ spot = 1 }) => (
  <AbsoluteFill style={{ background: "#050605" }}>
    <AbsoluteFill style={{ filter: "blur(40px)", opacity: spot }}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.42), rgba(255,255,255,0.05) 55%, transparent 80%)", clipPath: "polygon(45% 0, 55% 0, 88% 84%, 12% 84%)" }} />
    </AbsoluteFill>
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 46% 8.5% at 50% 85%, rgba(232,236,222,0.85), rgba(232,236,222,0.25) 55%, transparent 75%)", opacity: spot }} />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 26% 3% at 50% 86%, rgba(0,0,0,0.85), transparent 80%)" }} />
  </AbsoluteFill>
);

const Plus: React.FC<{ x: number; y: number; s: number; at: number; from: [number, number]; seed: string; out?: number }> = ({ x, y, s, at, from, seed, out }) => {
  const f = useF();
  const p = go(f, at, 14);
  const q = out === undefined ? 0 : go(f, out, 8);
  const drift = Math.sin(f / 13 + rnd(seed) * 6) * 14;
  return (
    <div style={{ position: "absolute", left: x + from[0] * (1 - p) - s / 2, top: y + from[1] * (1 - p) + drift - s / 2, width: s, height: s, rotate: `${rnd(seed + "r") * 40 + f * 1.1}deg`, opacity: p * (1 - q), filter: p < 1 ? `blur(${(1 - p) * 10}px)` : undefined }}>
      <div style={{ position: "absolute", left: "41%", top: 0, width: "18%", height: "100%", borderRadius: s, background: LIME }} />
      <div style={{ position: "absolute", top: "41%", left: 0, height: "18%", width: "100%", borderRadius: s, background: LIME }} />
    </div>
  );
};

const Glass: React.FC<{ x: number; y: number; w: number; h: number; r: number; opacity?: number }> = ({ x, y, w, h, r, opacity = 1 }) => (
  <div style={{ position: "absolute", left: x - w / 2, top: y, width: w, height: h, borderRadius: r, opacity, background: "linear-gradient(180deg, rgba(255,255,255,0.13), rgba(255,255,255,0.05))", boxShadow: "inset 0 0 40px rgba(255,255,255,0.09), 0 0 0 2px rgba(255,255,255,0.08)" }} />
);

const Price: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const w = kf(f, [0, 18], [850, 650]);
  const top = kf(f, [0, 18], [150, 215]);
  const squares = f >= 7 && f < 27;
  return (
    <Cut frames={frames}>
      <Stage />
      <Glass x={540} y={top} w={w} h={kf(f, [0, 18], [1190, 975])} r={92} opacity={go(f, 0, 6)} />
      <At y={top + 48}><div style={{ width: kf(f, [0, 10], [190, 140]), height: 34, borderRadius: 17, background: "#fff", boxShadow: "0 0 26px rgba(255,255,255,0.6)" }} /></At>
      <Person data={data} box={BOX} />
      <At y={443}><In at={9}><T font="InterTight" size={68} weight={400}>{say(data, "lead", "You're not")}</T></In></At>
      {squares ? (
        <At y={670} style={{ display: "flex", gap: 8 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} style={{ width: 72, height: 72, borderRadius: 14, background: LIME, opacity: f >= 7 + i * 3 ? 0.4 + 0.6 * go(f, 7 + i * 3, 8) : 0 }} />
          ))}
        </At>
      ) : null}
      <At y={540} style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <In at={25} mode="left"><T font="Italianno" size={132} weight={400} color={LIME} shadow="0 0 26px rgba(232,255,58,0.45)">{say(data, "script", "competing")}</T></In>
        <In at={29}><T font="InterTight" size={62} weight={400}>{say(data, "joiner", "on")}</T></In>
      </At>
      <At y={665}>
        <In at={30} mode="shrink" len={7}>
          <span style={{ display: "inline-flex", alignItems: "baseline" }}>
            <T font="InterTight" size={222} weight={700} track={-0.055} fill={WHITE_FADE} fit={640}>{say(data, "hero", "price")}</T>
            <T font="InterTight" size={222} weight={800} color={LIME}>.</T>
          </span>
        </In>
      </At>
      <Draw d="M 40 330 C 70 250, 200 330, 330 355" at={4} len={12} out={20} color="#fff" width={14} />
      <Draw d="M 830 345 C 880 338, 930 330, 985 335" at={0} len={8} out={12} color="#fff" width={16} />
      <Plus x={40} y={255} s={110} at={0} from={[-200, -60]} seed="a" />
      <Plus x={950} y={620} s={150} at={2} from={[260, 40]} seed="b" />
      <Plus x={225} y={455} s={64} at={8} from={[-120, 0]} seed="c" />
      <Plus x={185} y={930} s={44} at={12} from={[-90, 60]} seed="d" />
      <At x={kf(f, [36, 60, 90], [900, 880, 700])} y={kf(f, [36, 60, 90], [300, 270, 260])}>
        <In at={36} mode="pop"><div style={{ width: 0, height: 0, borderTop: "20px solid transparent", borderBottom: "20px solid transparent", borderRight: "44px solid #fff", rotate: "35deg" }} /></In>
      </At>
    </Cut>
  );
};

const Value: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const m = go(f, 0, 14, io);
  const mix = (a: number, b: number) => a + (b - a) * m;
  const ring = go(f, 3, 18);
  return (
    <Cut frames={frames}>
      <Stage />
      <Draw d={blob(540, 650, 90 + ring * 400, 0.16, "ring", f)} at={2} len={10} color={LIME} width={30 - ring * 18} opacity={1 - ring * 0.82} />
      {/* The glass sheet shrinks into the badge. */}
      <Glass x={540} y={mix(215, 160)} w={mix(650, 270)} h={mix(975, 270)} r={mix(92, 72)} />
      <At x={mix(540, 595)} y={mix(262, 345)}>
        <div style={{ width: mix(140, 76), height: mix(34, 76), borderRadius: 60, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {m > 0.7 ? <Icon name="check" size={50} color="#2b2d28" /> : null}
        </div>
      </At>
      <Person data={data} box={BOX} />
      <At y={535}><In at={4} out={36} outTo="right"><T font="InterTight" size={74} weight={400}>{say(data, "lead", "You're")}</T></In></At>
      <At y={625} style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <In at={1} out={38} outTo="right"><T font="Italianno" size={146} weight={400} color={LIME} shadow="0 0 30px rgba(232,255,58,0.5)">{say(data, "script", "competing")}</T></In>
        <In at={5} out={39} outTo="right"><T font="InterTight" size={70} weight={400}>{say(data, "joiner", "on")}</T></In>
      </At>
      <At y={775}>
        <In at={7} mode="grow" len={9}>
          <span style={{ display: "inline-flex", alignItems: "baseline" }}>
            <T font="InterTight" size={232} weight={700} track={-0.055} fill={WHITE_FADE} fit={700}>{say(data, "hero", "value")}</T>
            <T font="InterTight" size={232} weight={800} color={LIME}>.</T>
          </span>
        </In>
      </At>
    </Cut>
  );
};

const Question: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const turn = kf(f, [0, 12, 45], [-40, 0, 14]);
  return (
    <Cut frames={frames} exit="defocus" len={4}>
      <AbsoluteFill style={{ background: "#030403" }} />
      <AbsoluteFill style={{ backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.16) 2px, transparent 3px)", backgroundSize: "220px 220px", translate: `0px ${-f * 1.2}px` }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 45% 14% at 50% 46%, rgba(232,255,58,0.13), transparent 75%)" }} />
      <AbsoluteFill style={{ scale: String(kf(f, [0, 9, 45], [1.18, 1, 0.95])), translate: `${kf(f, [0, 10], [-190, 0])}px 0px` }}>
        <At y={735}><In at={0} len={6}><T font="InterTight" size={66} weight={500}>{say(data, "lead", "Does your content")}</T></In></At>
        <At y={885}>
          <In at={0} len={7} mode="left">
            <T font="InterTight" size={300} weight={800} track={-0.06} fit={880} fill={`linear-gradient(100deg, #fff 30%, ${LIME} ${kf(f, [6, 40], [55, 68])}%, #fff 90%)`}>{say(data, "hero", "show")}</T>
          </In>
        </At>
        <At x={760} y={1048}><In at={9}><T font="InterTight" size={62} weight={500}>{say(data, "tail", "it?")}</T></In></At>
        <svg width={1080} height={1920} style={{ position: "absolute", opacity: go(f, 0, 6) }}>
          {[{ x: 790, y: 840, a: -78 }, { x: 290, y: 970, a: 102 }].map((c, i) => (
            <circle key={i} cx={c.x} cy={c.y} r={165} fill="none" stroke="#fff" strokeWidth={24} strokeLinecap="round" pathLength={360} strokeDasharray="72 400" transform={`rotate(${c.a + turn} ${c.x} ${c.y})`} />
          ))}
        </svg>
      </AbsoluteFill>
    </Cut>
  );
};

const Payoff: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" len={10}>
      <Stage />
      <Person data={data} box={BOX} />
      <At y={520}><In at={0}><T font="InterTight" size={68} weight={500}>{say(data, "lead", "Let's make it")}</T></In></At>
      <At y={660}>
        <In at={5} mode="shrink">
          <span style={{ display: "inline-flex", alignItems: "baseline" }}>
            <T font="InterTight" size={260} weight={800} track={-0.06} fit={640} fill={`linear-gradient(105deg, ${LIME} 15%, #fbffe0 55%, ${LIME} 95%)`}>{say(data, "hero", "pay")}</T>
            <T font="InterTight" size={260} weight={800} color={LIME}>.</T>
          </span>
        </In>
      </At>
      {/* Three rings drifting up and to the left. */}
      {[0, 1, 2].map((i) => {
        const x = kf(f, [0, 12, 43], [610 + i * 150, 400 + i * 80, 300 + i * 82]);
        const y = kf(f, [0, 12, 43], [260 + i * 45, 300 - i * 30, 395 - i * 48]);
        return <Draw key={i} d={blob(x, y, 44 - i * 12, 0.28, `bubble${i}`, f * 2)} at={i * 2} len={8} color="#fff" width={5} opacity={0.75} />;
      })}
    </Cut>
  );
};

export const noir: Record<string, ShotDef> = {
  "noir/price": { C: Price, seconds: 90 / 30 },
  "noir/value": { C: Value, seconds: 49 / 30 },
  "noir/question": { C: Question, seconds: 41 / 30 },
  "noir/payoff": { C: Payoff, seconds: 43 / 30 },
};
