// Rebuild of 2.mp4 (spotlight-navy). Frame numbers follow the reference at 30 fps.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Icon } from "../stylepacks/parts";
import { At, back, Cut, Draw, go, In, io, kf, many, Person, rnd, say, Squares, T, useF, type ShotDef, type ShotProps } from "./kit";

const BOX = { x: 590, top: 760, width: 880 };

const Blue: React.FC = () => (
  <AbsoluteFill style={{ background: "radial-gradient(ellipse 80% 55% at 55% 36%, #103766 0%, #0A2448 48%, #05142C 100%)" }}>
    <AbsoluteFill style={{ background: "linear-gradient(180deg, transparent 72%, rgba(40,90,160,0.28) 86%, transparent)" }} />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 30% 3% at 55% 89%, rgba(0,0,0,0.6), transparent 80%)" }} />
  </AbsoluteFill>
);

const Growing: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const breathe = 1 + Math.sin(f / 17) * 0.02;
  const orbit = go(f, 40, 22, io);
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={7}>
      <Blue />
      <AbsoluteFill style={{ scale: String(kf(f, [0, 16], [1.16, 1]) * breathe) }}>
        <div style={{ position: "absolute", left: 238, top: 225, width: 604, height: 1220, borderRadius: 110, background: "linear-gradient(170deg, #4C93E8 0%, #1E5CB8 32%, rgba(20,70,150,0.55) 62%, rgba(10,40,90,0) 96%)" }} />
        <div style={{ position: "absolute", left: 640, top: 240, width: 190, height: 190, borderRadius: 95, background: "rgba(255,214,225,0.5)", filter: "blur(46px)" }} />
        <At x={kf(f, [0, 30, 62], [505, 470, 535])} y={278} style={{ rotate: `${kf(f, [0, 30, 62], [0, -9, 4])}deg` }}>
          <div style={{ width: 170, height: 36, borderRadius: 18, background: "#fff", boxShadow: "0 0 30px rgba(255,255,255,0.7)" }} />
        </At>
      </AbsoluteFill>
      <Draw d="M 520 370 C 505 345, 535 325, 545 350 C 552 375, 530 392, 535 372 C 545 340, 575 335, 578 362 C 580 385, 560 392, 566 374 C 575 352, 590 360, 600 372" at={8} len={14} color="#fff" width={6} />
      <At y={445}><In at={11}><T font="InterTight" size={86} weight={500} track={-0.04}>{say(data, "lead", "You are")}</T></In></At>
      <At y={548}><In at={16} mode="up"><T font="InterTight" size={140} weight={800} track={-0.045} fit={640}>{say(data, "hero", "Growing")}</T></In></At>
      <Person data={data} box={BOX} />
      <At x={850} y={400 + Math.sin(f / 11) * 18}>
        <In at={4} mode="right">
          <div style={{ width: 160, height: 160, borderRadius: 44, rotate: "12deg", background: "linear-gradient(150deg, #1c4e96, #0a2954)", boxShadow: "0 0 0 4px rgba(130,190,255,0.55), 0 24px 40px rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 62, height: 62, borderRadius: 31, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={42} color="#0a2954" /></div>
          </div>
        </In>
      </At>
      <At x={kf(f, [4, 18, 62], [-60, 245, 215])} y={675}>
        <In at={4}>
          <div style={{ width: 180, height: 86, borderRadius: 43, background: "linear-gradient(90deg, #0d3770, #2a74c9)", boxShadow: "0 0 0 4px rgba(130,220,255,0.7)", display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 30, boxSizing: "border-box", color: "#fff", fontSize: 48, fontWeight: 700 }}>↗</div>
        </In>
      </At>
      {/* A single bright arc circles the person. */}
      <svg width={1080} height={1920} style={{ position: "absolute", opacity: orbit > 0 && orbit < 1 ? 1 : 0 }}>
        <ellipse cx={540} cy={800} rx={520} ry={420} fill="none" stroke="#fff" strokeWidth={26} strokeLinecap="round" pathLength={360} strokeDasharray="62 400" strokeDashoffset={-(215 - orbit * 215)} />
      </svg>
    </Cut>
  );
};

const Arrow: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const red = go(f, 11, 7);
  const down = go(f, 12, 10, io);
  return (
    <Cut frames={frames} enter="zoom" len={7}>
      <AbsoluteFill style={{ background: "#03070f" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 40% at 80% 70%, #0b2a52, transparent 70%)", opacity: 1 - red }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 80% 60% at 30% 40%, #3d0410, #0a0103 75%)", opacity: red }} />
      <svg width={1080} height={1920} style={{ position: "absolute", filter: "blur(22px)", opacity: red }}>
        <path d="M -60 430 L 190 850 L 330 780 L 90 1490 L -80 1420" fill="none" stroke="#E0071B" strokeWidth={62} strokeLinejoin="round" />
      </svg>
      {/* Chevrons rushing in from the left. */}
      <div style={{ position: "absolute", opacity: 1 - go(f, 5, 8), translate: `${kf(f, [0, 12], [-120, 260])}px 0px`, filter: "blur(7px)" }}>
        <svg width={420} height={1920}><path d="M 200 760 L 40 960 L 200 1160 M 320 760 L 160 960 L 320 1160" fill="none" stroke="#7fa6d8" strokeWidth={34} opacity={0.7} /></svg>
        <div style={{ position: "absolute", left: 40, top: 936, width: 330, height: 48, borderRadius: 24, background: "#fff" }} />
      </div>
      <AbsoluteFill style={{ scale: String(kf(f, [0, 12, 40], [0.86, 1, 1.06])) }}>
        <At y={960}>
          <div style={{ width: 640, height: 640, borderRadius: 150, background: red > 0.5 ? "linear-gradient(150deg, #31040c, #180105)" : "linear-gradient(150deg, #0c1c33, #050b16)", boxShadow: `0 0 0 6px ${red > 0.5 ? "rgba(224,20,45,0.75)" : "rgba(60,110,180,0.4)"}, 0 0 90px ${red > 0.5 ? "rgba(224,20,45,0.45)" : "rgba(40,90,160,0.25)"}` }} />
        </At>
        <At y={900} style={{ rotate: `${down * 43}deg` }}>
          <svg width={330} height={330} viewBox="0 0 100 100"><path d="M 10 50 H 86 M 55 18 L 88 50 L 55 82" fill="none" stroke={red > 0.5 ? "#FFA3AE" : "#fff"} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" /></svg>
        </At>
        <At y={1150}><In at={16}><T font="InterTight" size={58} weight={500}>{say(data, "caption", "Your profits aren't")}</T></In></At>
      </AbsoluteFill>
    </Cut>
  );
};

/** A mossy ball: layered random dots under a soft light. */
const Ball: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => {
  const f = useF();
  return (
    <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, overflow: "hidden", boxShadow: "0 50px 90px rgba(20,40,0,0.45)", background: "#35520f" }}>
      <svg width={r * 2} height={r * 2} style={{ rotate: `${f * 0.5}deg` }}>
        {Array.from({ length: 2200 }, (_, i) => {
          const a = rnd(`a${i}`) * Math.PI * 2;
          const d = Math.sqrt(rnd(`d${i}`)) * r;
          const tone = ["#24390a", "#4d7318", "#6f9a26", "#8fb53a", "#b8d35c", "#31500f"][Math.floor(rnd(`c${i}`) * 6)];
          return <circle key={i} cx={r + Math.cos(a) * d} cy={r + Math.sin(a) * d} r={2 + rnd(`s${i}`) * 8} fill={tone} />;
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, borderRadius: r, background: "radial-gradient(circle at 34% 26%, rgba(250,255,200,0.62), transparent 55%), radial-gradient(circle at 60% 66%, transparent 42%, rgba(5,15,0,0.75) 100%)" }} />
    </div>
  );
};

const CARDS = [
  { x: 190, y: 905, w: 300, tag: "High", c: "#ffb0a0" }, { x: 875, y: 985, w: 290, tag: "Low", c: "#e6ff9a" },
  { x: 125, y: 1180, w: 290, tag: "High", c: "#ffb0a0" }, { x: 835, y: 1340, w: 360, tag: "Medium", c: "#fff08a" },
  { x: 370, y: 1440, w: 320, tag: "Medium", c: "#fff08a" },
];

const Card: React.FC<{ x: number; y: number; w: number; tag: string; c: string; label: string; at: number; small?: boolean }> = ({ x, y, w, tag, c, label, at, small }) => {
  const f = useF();
  const p = go(f, at, 9);
  const s = small ? 0.52 : 1;
  const fly = 1 - p;
  return (
    <div style={{ position: "absolute", left: x - (w * s) / 2 + (540 - x) * fly * 0.8, top: y - 90 * s + (1020 - y) * fly * 0.8 + Math.sin(f / 12 + x) * 7, width: w * s, height: 180 * s, borderRadius: 42 * s, background: "linear-gradient(160deg, rgba(238,252,190,0.82), rgba(196,224,128,0.66))", boxShadow: "inset 0 0 0 3px rgba(255,255,255,0.55), 0 22px 40px rgba(30,50,0,0.28)", scale: String(0.3 + 0.7 * back(p)), opacity: p, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 * s }}>
      <div style={{ background: c, borderRadius: 30, padding: `${4 * s}px ${20 * s}px` }}><T font="InterTight" size={30 * s} weight={600} color="#35380f">{tag}</T></div>
      <T font="InterTight" size={34 * s} weight={500} color="#1f2a08" fit={w * s - 30}>{label}</T>
    </div>
  );
};

const Tasks: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const grey = (f >= 57 && f < 59) || (f >= 63 && f < 69);
  const labels = many(data, "tasks", ["Update the sheet", "Reply to client", "Update the CRM", "Make the report", "Send the invoice"]);
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={7}>
      <AbsoluteFill style={{ filter: grey ? "grayscale(1) invert(0.12) contrast(1.35) brightness(0.75)" : undefined }}>
        <AbsoluteFill style={{ background: "linear-gradient(180deg, #3d551c 0%, #71903a 30%, #9dbd5e 62%, #b6d470 100%)" }} />
        <AbsoluteFill style={{ background: "radial-gradient(ellipse 45% 16% at 30% 5%, #14220a, transparent 75%), radial-gradient(ellipse 30% 14% at 92% 12%, #8da23f, transparent 75%)", filter: "blur(26px)" }} />
        {/* Bright wash as the shot opens. */}
        <AbsoluteFill style={{ background: "#e9f5c4", opacity: 1 - go(f, 0, 26) }} />
        <AbsoluteFill style={{ scale: String(kf(f, [0, 20, 82], [1.2, 1, 0.97])), transformOrigin: "50% 53%" }}>
          {[470, 395].map((r, i) => (
            <div key={r} style={{ position: "absolute", left: 540 - r, top: 1020 - r, width: r * 2, height: r * 2, borderRadius: r, border: `${i ? 4 : 30}px solid rgba(220,245,150,${i ? 0.35 : 0.42})`, boxSizing: "border-box", scale: String(1 + Math.sin(f / 9 + i * 2) * 0.025) }} />
          ))}
          <Ball x={540} y={1020} r={290} />
          <Squares x={600} y={430} w={520} h={300} color="#F2FF77" at={0} until={22} count={9} size={52} seed="moss" />
          {CARDS.map((c, i) => <Card key={i} {...c} label={labels[i % labels.length]} at={42 + i * 3} />)}
          {Array.from({ length: 10 }, (_, i) => (
            <Card key={`s${i}`} x={110 + rnd(`mx${i}`) * 880} y={i < 3 ? 760 + rnd(`my${i}`) * 80 : 1100 + rnd(`my${i}`) * 560} w={300} tag="New" c="#fff08a" label={labels[(i + 2) % labels.length]} at={62 + i * 2} small />
          ))}
        </AbsoluteFill>
        <At y={355}><In at={22}><T font="InterTight" size={66} weight={500}>{say(data, "lead", "More customers mean")}</T></In></At>
        <At y={455} style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <In at={30}><T font="InterTight" size={66} weight={500}>{say(data, "joiner", "more")}</T></In>
          <In at={38} mode="shrink"><T font="Italianno" size={150} weight={400} color="#E9FF5C" shadow="0 0 34px rgba(220,255,60,0.9)">{say(data, "script", "tasks")}</T></In>
        </At>
      </AbsoluteFill>
    </Cut>
  );
};

const Costs: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" len={14}>
      <Blue />
      <Person data={data} box={BOX} />
      <At y={455}><In at={10}><T font="InterTight" size={68} weight={500} track={-0.035}>{say(data, "lead", "more operational")}</T></In></At>
      <At y={575}><In at={18} mode="up" len={11}><T font="InterTight" size={204} weight={800} track={-0.05} fit={760}>{say(data, "hero", "costs")}</T></In></At>
      {[{ x: 232, y: 475, r: 13, at: 32 }, { x: 268, y: 505, r: 8, at: 34 }].map((d) => (
        <At key={d.at} x={d.x} y={d.y}><In at={d.at} mode="pop"><div style={{ width: d.r * 2, height: d.r * 2, borderRadius: d.r, background: "#fff" }} /></In></At>
      ))}
      <At x={185} y={410 + Math.sin(f / 10) * 10}>
        <In at={36} mode="pop">
          <div style={{ width: 130, height: 130, borderRadius: 65, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <T font="InterTight" size={74} weight={800} color="#2f7d4a">{say(data, "bubble", "₹")}</T>
          </div>
        </In>
      </At>
    </Cut>
  );
};

export const navy: Record<string, ShotDef> = {
  "navy/growing": { C: Growing, seconds: 62 / 30 },
  "navy/arrow": { C: Arrow, seconds: 38 / 30 },
  "navy/tasks": { C: Tasks, seconds: 82 / 30 },
  "navy/costs": { C: Costs, seconds: 61 / 30 },
};
