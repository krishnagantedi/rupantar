// Rebuild of 5.mp4 (warm-gold). Frame numbers follow the reference at 30 fps.
import React from "react";
import { AbsoluteFill } from "remotion";
import { At, Cut, Footage, go, In, io, kf, Letters, many, Person, rnd, say, Squares, T, useF, Words, type ShotDef, type ShotProps } from "./kit";

const YEL = "#FFE30B";
const GLOW = "0 0 34px rgba(255,220,0,0.75), 0 4px 16px rgba(0,0,0,0.55)";
const DEEP = "#C60C1F";
const Shade: React.FC = () => <AbsoluteFill style={{ background: "linear-gradient(180deg, transparent 60%, rgba(0,0,0,0.85) 86%, #000 100%)" }} />;
const Dots: React.FC<{ color: string; size?: number; mask?: string; opacity?: number }> = ({ color, size = 40, mask, opacity = 1 }) => (
  <AbsoluteFill style={{ backgroundImage: `radial-gradient(circle, ${color} ${size * 0.22}px, transparent ${size * 0.3}px)`, backgroundSize: `${size}px ${size}px`, maskImage: mask, opacity }} />
);

const Hook: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const negative = f >= 18 && f < 24;
  const second = f >= 33;
  return (
    <Cut frames={frames}>
      <AbsoluteFill style={{ filter: negative ? "invert(1)" : undefined }}>
        <Footage data={data} zoom={kf(f, [0, 30, 33, 86], [1.06, 1.1, 1, 1.05], io)} />
        <Shade />
        {!second ? (
          <>
            <At y={1070}><In at={0}><T font="Montserrat" size={92} weight={500} color={YEL} shadow={GLOW}>{say(data, "leadA", "Want")}</T></In></At>
            <At y={1190}><In at={3} mode="up"><T font="Montserrat" size={190} weight={700} track={-0.04} color={YEL} shadow={GLOW} fit={860}>{say(data, "heroA", "better")}</T></In></At>
          </>
        ) : (
          <>
            <At x={kf(f, [33, 48], [1150, 720])} y={345}>
              <div style={{ width: 720, height: 290, borderRadius: 150, border: "4px solid rgba(255,255,255,0.65)", background: "rgba(255,255,255,0.07)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <In at={40}><T font="Montserrat" size={200} weight={800} color={YEL} fit={600}>{say(data, "big", "2026")}</T></In>
              </div>
            </At>
            <At y={1080}><In at={36} mode="pop"><div style={{ border: "3px solid rgba(255,255,255,0.5)", background: "rgba(0,0,0,0.4)", borderRadius: 40, padding: "14px 34px" }}><T font="Montserrat" size={56} weight={700} color={YEL} fit={760}>{say(data, "pill", "Search visibility")}</T></div></In></At>
          </>
        )}
      </AbsoluteFill>
      {/* Three yellow tiles tumbling past. */}
      {[0, 1, 2].map((i) => {
        const x = second ? kf(f, [33, 60, 86], [40 + i * 90, 500 + i * 60, 720 + i * 70]) : kf(f, [0, 18], [100 + i * 110, 250 + i * 90]);
        const y = second ? kf(f, [33, 60, 86], [640 + i * 40, 390 + i * 30, 260 + i * 40]) : 880 + i * 90;
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: 82, height: 82, borderRadius: 20, background: YEL, rotate: `${20 + f * 3 + i * 25}deg`, opacity: 1 - i * 0.28, boxShadow: `0 0 30px ${YEL}` }} />;
      })}
    </Cut>
  );
};

const Black: React.FC<ShotProps> = ({ data, frames }) => (
  <Cut frames={frames} enter="defocus" len={4}>
    <AbsoluteFill style={{ background: "#1B1C1B" }} />
    {Array.from({ length: 260 }, (_, i) => <div key={i} style={{ position: "absolute", left: rnd(`gx${i}`) * 1080, top: rnd(`gy${i}`) * 1920, width: 3, height: 3, background: "#fff", opacity: rnd(`go${i}`) * 0.14 }} />)}
    <At y={960}><In at={1}><T font="Montserrat" size={56} weight={700}>{say(data, "line", "Start with the")}</T></In></At>
  </Cut>
);

const Nodes: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const turn = kf(f, [0, 12, 36], [-0.2, 0, 0.75], io);
  const reach = go(f, 0, 14);
  const pts = [0, 1, 2, 3].map((i) => {
    const a = turn + Math.PI / 4 + (i * Math.PI) / 2;
    const r = 330 * reach * (1 + (i % 2) * 0.06);
    return [540 + Math.cos(a) * r, 1250 + Math.sin(a) * r];
  });
  return (
    <Cut frames={frames} exit="defocus" len={3}>
      <AbsoluteFill style={{ filter: f >= frames - 7 ? "invert(1)" : undefined }}>
      <AbsoluteFill style={{ background: "#FEFEFB" }} />
      <At y={395}><Letters text={say(data, "hero", "SEO")} at={1} step={2} font="Montserrat" size={340} weight={800} fill="linear-gradient(100deg, #8f1023, #D20A1E)" fit={800} /></At>
      <At y={630}><Words text={say(data, "sub", "BASICS THAT MATTER")} at={6} step={4} font="Montserrat" size={62} weight={500} color="#7d1020" /></At>
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        {[[0, 2], [1, 3]].map(([a, b], i) => <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke="#D6384C" strokeWidth={6} opacity={go(f, 5, 8) * 0.75} />)}
        {pts.map(([x, y], i) => <rect key={i} x={x - 55} y={y - 55} width={110} height={110} fill="#8f1023" opacity={1 - i * 0.24} transform={`rotate(${(turn * 180) / Math.PI} ${x} ${y})`} />)}
      </svg>
      </AbsoluteFill>
    </Cut>
  );
};

const First: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} exit="defocus" len={3}>
      <Footage data={data} zoom={1.08} />
      <Shade />
      <AbsoluteFill style={{ top: 900, backgroundImage: "linear-gradient(rgba(255,255,255,0.35) 3px, transparent 3px), linear-gradient(90deg, rgba(255,255,255,0.35) 3px, transparent 3px)", backgroundSize: "180px 180px", opacity: go(f, 0, 6) }} />
      {Array.from({ length: 3 }, (_, i) => {
        const step = Math.floor(f / 3);
        return <div key={i} style={{ position: "absolute", left: Math.floor(rnd(`fx${i}-${step}`) * 6) * 180, top: 900 + Math.floor(rnd(`fy${i}-${step}`) * 5) * 180, width: 180, height: 180, background: YEL, boxShadow: `0 0 60px ${YEL}`, opacity: i ? 0.8 : 1 }} />;
      })}
      <At y={830}><In at={1} mode="grow"><T font="PlayfairDisplay" italic size={250} weight={800} color={YEL} shadow={GLOW} fit={800}>{say(data, "word", "First")}</T></In></At>
    </Cut>
  );
};

const Understand: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const purple = 1 - go(f, 4, 12);
  return (
    <Cut frames={frames} enter="defocus" len={6}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, #FFFDF2 0%, #FCEEA8 38%, #F3D55C 62%, #FFFDF2 94%)" }} />
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        {[560, 700].map((r, i) => <circle key={r} cx={620} cy={1330} r={r * go(f, i * 4, 20)} fill="none" stroke="#F5C100" strokeWidth={7} opacity={0.55} />)}
        {Array.from({ length: 5 }, (_, i) => {
          const a = -2.9 + i * 0.68 + f * 0.007;
          const r = i % 2 ? 700 : 560;
          const x = 620 + Math.cos(a) * r;
          const y = 1330 + Math.sin(a) * r;
          return (
            <g key={i} opacity={go(f, 8 + i * 4, 8)} transform={`translate(${x} ${y})`}>
              <circle cx={0} cy={-26} r={30} fill="#F5B800" />
              <path d="M -52 52 C -52 -4, 52 -4, 52 52 Z" fill="#F5B800" />
            </g>
          );
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, maskImage: "linear-gradient(180deg, #000 78%, transparent 92%)", filter: "sepia(0.55) saturate(1.4)" }}><Person data={data} box={{ x: 660, top: 760, width: 780, bottom: 1760 }} /></div>
      <At x={80} y={400} style={{ translate: "0 -50%" }}><Letters text={say(data, "hero", "Understand")} at={3} step={1} font="Montserrat" size={140} weight={800} color={DEEP} fit={820} /></At>
      {many(data, "lines", ["what your customers", "are really asking"]).slice(0, 2).map((l, i) => (
        <At key={i} x={110} y={512 + i * 70} style={{ translate: "0 -50%" }}><In at={18 + i * 18}><T font="Montserrat" size={52} weight={500} color={DEEP} fit={700}>{l}</T></In></At>
      ))}
      <svg width={230} height={290} viewBox="-1 -1.25 2 2.5" style={{ position: "absolute", left: 830, top: 130, rotate: `${Math.sin(f / 14) * 12}deg`, scale: String(go(f, 6, 12)) }}>
        <path d="M0 -1.25 Q0.13 -0.13 1 0 Q0.13 0.13 0 1.25 Q-0.13 0.13 -1 0 Q-0.13 -0.13 0 -1.25Z" fill="#F7BC00" />
      </svg>
      <AbsoluteFill style={{ background: "#e9d4ff", opacity: purple * 0.85 }} />
      <Dots color="#8a12d8" size={38} opacity={purple} />
    </Cut>
  );
};

const Answer: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" len={5}>
      <Footage data={data} zoom={kf(f, [0, 55], [1.14, 1.2], io)} />
      <Shade />
      <Dots color={YEL} size={46} mask="linear-gradient(180deg, transparent 66%, #000 92%)" opacity={1 - go(f, 8, 24)} />
      <At y={1050}><Words text={say(data, "lead", "Answer their questions")} at={2} step={5} mode="up" font="Montserrat" size={68} weight={500} color={YEL} shadow={GLOW} /></At>
      <At y={1170}><In at={24} mode="shrink"><T font="Montserrat" size={140} weight={700} track={-0.045} color={YEL} shadow={GLOW} fit={880}>{say(data, "hero", "with useful")}</T></In></At>
    </Cut>
  );
};

const Relevant: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} exit="zoom" len={4}>
      <Footage data={data} zoom={1.28} />
      <Shade />
      <Dots color="#fff" size={52} mask="linear-gradient(180deg, transparent 38%, #000 52%, transparent 72%)" opacity={0.28} />
      <At y={1110}><In at={0} mode="left" len={9}><T font="Anton" size={420} weight={400} color={YEL} shadow="0 10px 26px rgba(0,0,0,0.5)" fit={880} track={-0.01}>{say(data, "hero", "RELEVANT").toUpperCase()}</T></In></At>
      <At y={1345}><In at={9} mode="up"><T font="Montserrat" size={106} weight={700} shadow={GLOW} fit={800}>{say(data, "tail", "content")}</T></In></At>
      <div style={{ position: "absolute", left: -200, top: kf(f, [0, 10], [1020, 1180]), width: 1500, height: 14, background: YEL, filter: "blur(10px)", opacity: 1 - go(f, 3, 9) }} />
    </Cut>
  );
};

const Pale: React.FC<ShotProps> = ({ data, frames }) => (
  <Cut frames={frames} exit="defocus" len={4}>
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 75% 45% at 48% 48%, #FBE288 0%, #FDF3C8 45%, #FEFDF4 78%)" }} />
    <At y={960}><Words text={say(data, "line", "Not just keywords")} at={1} step={5} font="Montserrat" size={66} weight={700} color="#57534a" /></At>
  </Cut>
);

/** A drawn web page (illustration, no real site). */
const Page: React.FC<{ w: number }> = ({ w }) => (
  <div style={{ width: w, height: w * 1.45, background: "#f4f5f8", borderRadius: 14, overflow: "hidden" }}>
    <div style={{ height: w * 0.52, background: "linear-gradient(135deg,#10162c,#27376e)", position: "relative" }}>
      {[0.55, 0.42].map((l, i) => <div key={i} style={{ position: "absolute", left: w * 0.07, top: w * (0.13 + i * 0.08), width: w * l, height: w * 0.045, borderRadius: 9, background: "#fff" }} />)}
      <div style={{ position: "absolute", left: w * 0.07, top: w * 0.34, width: w * 0.2, height: w * 0.07, borderRadius: 30, background: "#4356d8" }} />
      <div style={{ position: "absolute", right: w * 0.08, top: w * 0.1, width: w * 0.28, height: w * 0.3, borderRadius: 20, background: "linear-gradient(150deg,#4a7dff,#1c2a66)", rotate: "12deg" }} />
    </div>
    {[0, 1, 2].map((i) => (
      <div key={i} style={{ display: "flex", gap: w * 0.05, padding: `${w * 0.05}px ${w * 0.07}px 0` }}>
        <div style={{ width: w * 0.3, height: w * 0.2, borderRadius: 10, background: ["#b9c4e8", "#c9d9d2", "#e6d3c3"][i] }} />
        <div style={{ flex: 1 }}>{[1, 0.85, 0.6].map((l, k) => <div key={k} style={{ height: w * 0.028, width: `${l * 100}%`, borderRadius: 8, background: k ? "#c3c6d2" : "#41455a", marginBottom: w * 0.032 }} />)}</div>
      </div>
    ))}
  </div>
);

const Screens: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const lines = many(data, "lines", ["Make sure search engines can", "crawl and understand", "your website"]);
  const stage = f < 40 ? 0 : f < 66 ? 1 : 2;
  const tilt = [kf(f, [0, 40], [-14, -7]), kf(f, [40, 66], [6, 0]), kf(f, [66, 96], [-16, -8])][stage];
  const width = [kf(f, [0, 40], [620, 760]), kf(f, [40, 66], [540, 600]), kf(f, [66, 96], [900, 980])][stage];
  const scan = ((f * 22) % 1500) + 220;
  return (
    <Cut frames={frames} enter="defocus" len={5}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 80% 55% at 50% 40%, #16263a, #04070d 75%)" }} />
      <div style={{ position: "absolute", left: 540, top: 900, translate: "-50% -50%", perspective: 1600 }}>
        {stage === 1 ? [-1, 1].map((s) => <div key={s} style={{ position: "absolute", left: s * 300, top: 80, opacity: 0.55, transform: `rotateY(${-s * 30}deg)` }}><Page w={380} /></div>) : null}
        <div style={{ position: "relative", transform: `rotateY(${tilt}deg) rotateZ(${stage === 2 ? -4 : 0}deg)`, boxShadow: "0 40px 90px rgba(0,0,0,0.6)", border: "14px solid #14161c", borderRadius: 26 }}><Page w={width} /></div>
      </div>
      <div style={{ position: "absolute", left: 80, right: 80, top: scan, height: 8, borderRadius: 4, background: "#cfe8ff", boxShadow: "0 0 50px 18px rgba(150,200,255,0.5)", opacity: stage ? 0.75 : 0 }} />
      <Shade />
      <At y={1210}><In at={4}><T font="Montserrat" size={58} weight={500} color={YEL} shadow={GLOW} fit={880}>{stage === 0 ? lines[0] : lines[1]}</T></In></At>
      {stage === 2 ? <At y={1300}><In at={68} mode="shrink"><T font="Montserrat" size={96} weight={700} color={YEL} shadow={GLOW} fit={880}>{lines[2]}</T></In></At> : null}
    </Cut>
  );
};

const Slide: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const words = many(data, "words", ["Content", "Helpful", "Clear"]);
  return (
    <Cut frames={frames} enter="defocus" len={5}>
      <AbsoluteFill style={{ background: "#ECE6EE" }} />
      <At y={640}><In at={2}><T font="Montserrat" size={66} weight={500} color="#262a72">{say(data, "lead", "Make your")}</T></In></At>
      <div style={{ position: "absolute", left: kf(f, [0, 62], [700, -2100], (x) => x), top: 760, display: "flex", gap: 120, alignItems: "center", opacity: 0.88 }}>
        {words.slice(0, 3).map((w, i) => <T key={i} font="Montserrat" size={310} weight={800} color={i === 1 ? "#6d73b8" : "#262a72"} style={{ filter: "blur(2px)" }}>{w}</T>)}
      </div>
      <Squares x={800} y={880} w={500} h={240} color="#9d0d1c" at={20} until={48} count={7} size={60} seed="slide" />
      <Person data={data} box={{ x: 540, top: 720, width: 760, bottom: 1840 }} />
    </Cut>
  );
};

export const gold: Record<string, ShotDef> = {
  "gold/hook": { C: Hook, seconds: 87 / 30 },
  "gold/black": { C: Black, seconds: 29 / 30 },
  "gold/nodes": { C: Nodes, seconds: 35 / 30 },
  "gold/first": { C: First, seconds: 21 / 30 },
  "gold/understand": { C: Understand, seconds: 80 / 30 },
  "gold/answer": { C: Answer, seconds: 55 / 30 },
  "gold/relevant": { C: Relevant, seconds: 35 / 30 },
  "gold/pale": { C: Pale, seconds: 36 / 30 },
  "gold/screens": { C: Screens, seconds: 96 / 30 },
  "gold/slide": { C: Slide, seconds: 62 / 30 },
};
