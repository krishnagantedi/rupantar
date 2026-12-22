// Rebuild of 6.mp4 (promo-red). Frame numbers follow the reference at 30 fps.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Icon } from "../stylepacks/parts";
import { At, blob, Cut, Draw, go, In, io, kf, Letters, many, Media, Person, rnd, say, T, useF, Words, type ShotData, type ShotDef, type ShotProps } from "./kit";

const RED = "#E30B22";
const REDFADE = "linear-gradient(180deg, #D8001A 25%, #F0525F 75%, #F7A7AD 100%)";
const picture = (d: ShotData, i: number) => d.media?.pictures?.[i % (d.media.pictures.length || 1)];

const White: React.FC<{ tint?: boolean }> = ({ tint }) => <AbsoluteFill style={{ background: tint ? "linear-gradient(180deg, #FDFDFD 55%, #F3F2F8 100%)" : "#FDFDFD" }} />;

/** A field of squares that appears or clears like dissolving print. */
const Dissolve: React.FC<{ k: number; color: string; cell?: number; seed: string }> = ({ k, color, cell = 36, seed }) =>
  k <= 0 ? null : (
    <svg width={1080} height={1920} style={{ position: "absolute" }}>
      {Array.from({ length: Math.ceil(1080 / cell) * Math.ceil(1920 / cell) }, (_, i) => {
        const cols = Math.ceil(1080 / cell);
        return rnd(`${seed}${i}`) < k ? <rect key={i} x={(i % cols) * cell} y={Math.floor(i / cols) * cell} width={cell * (0.35 + 0.65 * k)} height={cell * (0.35 + 0.65 * k)} fill={color} /> : null;
      })}
    </svg>
  );

const Star: React.FC<{ x: number; y: number; r: number; color: string; turn: number }> = ({ x, y, r, color, turn }) => (
  <svg width={r * 2} height={r * 2} viewBox="-1 -1 2 2" style={{ position: "absolute", left: x - r, top: y - r, rotate: `${turn}deg` }}>
    <path d="M0 -1 Q0.12 -0.12 1 0 Q0.12 0.12 0 1 Q-0.12 0.12 -1 0 Q-0.12 -0.12 0 -1Z" fill={color} />
  </svg>
);

const Intro: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const wipe = f < 22 ? go(f, 16, 6) : 1 - go(f, 22, 9);
  const second = f >= 22;
  return (
    <Cut frames={frames}>
      <White />
      {!second ? (
        <>
          <div style={{ position: "absolute", left: 285, top: 1130, width: 200, height: 190, background: "#FFE08A", rotate: "6deg", opacity: go(f, 0, 6) }} />
          <Person data={data} box={{ x: 540, top: 660, width: 560, bottom: 1330 }} style={{ filter: "grayscale(1)" }} />
          <At y={400}><Words text={say(data, "ask", "ARE YOU A")} at={0} step={4} font="Montserrat" size={106} weight={800} color={RED} /></At>
        </>
      ) : null}
      {!second ? null : (
        <>
          <At y={415}><In at={23} mode="grow"><T font="Montserrat" size={178} weight={700} track={-0.03} fill="linear-gradient(95deg, #F58B93, #E30B22 55%)" fit={800}>{say(data, "hero", "CONTENT")}</T></In></At>
          <At x={252} y={538}><In at={29} mode="left"><T font="Montserrat" size={82} weight={500} color={RED}>{say(data, "tail", "creator")}</T></In></At>
          {/* Props: tripod, lamp and two floating tiles. */}
          <Draw d="M 245 900 L 245 1350 M 245 1010 L 160 1370 M 245 1010 L 335 1370 M 180 940 L 300 890" at={24} len={10} color="#26262b" width={14} />
          <Draw d="M 850 690 L 850 1360 M 850 690 L 790 640" at={26} len={10} color="#26262b" width={16} />
          <At x={775} y={625}><In at={30} mode="pop"><div style={{ width: 120, height: 120, borderRadius: 60, background: "radial-gradient(circle, #fff7d6 30%, #333 62%)" }} /></In></At>
          <div style={{ position: "absolute", inset: 0, maskImage: "linear-gradient(180deg, #000 66%, transparent 74%)" }}><Person data={data} box={{ x: 540, top: 640, width: 660, bottom: 1420 }} /></div>
          {[{ x: 225, c: "#FF0033", i: "play" }, { x: 850, c: "linear-gradient(135deg,#7638fa,#d300c5,#ffb300)", i: "spark" }].map((t, i) => (
            <At key={i} x={t.x} y={830 + Math.sin((f + i * 20) / 8) * 16}><In at={30 + i * 3} mode="pop"><div style={{ width: 120, height: 100, borderRadius: 26, background: t.c, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name={t.i} size={64} color="#fff" /></div></In></At>
          ))}
        </>
      )}
      <Star x={150} y={1790} r={190 * (1 - go(f, 16, 8))} color="#E4546F" turn={f * 2} />
      {[{ x: 135, y: 535, r: 70 }, { x: 990, y: 800, r: 34 }, { x: 220, y: 850, r: 18 }].map((c, i) => (
        <div key={i} style={{ position: "absolute", left: c.x - c.r, top: c.y - c.r + Math.sin(f / 5 + i) * 20, width: c.r * 2, height: c.r * 2, borderRadius: c.r, background: "radial-gradient(circle at 35% 30%, #d9fbff, #8fe3f2)", opacity: 0.8 * (1 - go(f, 18, 6)) }} />
      ))}
      <Dissolve k={wipe} color="#FDFDFD" cell={34} seed="wipe" />
      <AbsoluteFill style={{ background: RED, opacity: go(f, frames - 2, 2) }} />
    </Cut>
  );
};

const IdCard: React.FC<{ data: ShotData; name: string; role: string; accent: string; soft: string; i: number }> = ({ data, name, role, accent, soft, i }) => (
  <div style={{ width: 680, height: 900, borderRadius: 52, background: "#fff", position: "relative", overflow: "hidden", boxShadow: "0 50px 80px rgba(40,20,50,0.3)" }}>
    <div style={{ position: "absolute", left: -80, right: -80, bottom: -130, height: 360, borderRadius: "50% 50% 0 0", background: accent, rotate: "-9deg" }} />
    <div style={{ position: "absolute", right: -30, top: 280, width: 440, height: 430, borderRadius: "46% 0 0 40%", background: soft }} />
    <div style={{ position: "absolute", right: 0, top: 250, width: 400, height: 480 }}><Media src={data.media?.person ?? picture(data, i)} style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%" }} /></div>
    <div style={{ position: "absolute", left: 60, top: 90, display: "flex", gap: 18, alignItems: "center" }}>
      <Icon name="bolt" size={62} color={accent} />
      <T font="Montserrat" size={34} weight={700} color="#17171c">{role}</T>
    </div>
    <div style={{ position: "absolute", left: 60, top: 250, width: 320 }}><T font="Montserrat" size={70} weight={800} color="#17171c" style={{ whiteSpace: "pre-line", lineHeight: 1.05 }}>{name.replace(" ", "\n")}</T></div>
    <div style={{ position: "absolute", left: 60, top: 440 }}><T font="Montserrat" size={28} weight={500} color="#44424c">{role}</T></div>
    <div style={{ position: "absolute", left: 60, bottom: 90, display: "flex", gap: 40 }}>
      {["ID No.", "Department"].map((s) => (
        <div key={s}><T font="Montserrat" size={25} weight={500} color="#35333d">{s}</T><div style={{ width: 130, height: 12, borderRadius: 6, background: accent, marginTop: 8 }} /></div>
      ))}
    </div>
    <div style={{ position: "absolute", right: 70, top: 60 }}><T font="Montserrat" size={24} weight={700} color="#35333d">SAMPLE ID</T></div>
  </div>
);

const Ids: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const second = f >= 35;
  const g = second ? f - 35 : f;
  const accent = second ? RED : "#5A5290";
  const slash = f >= 31 && f < 39;
  return (
    <Cut frames={frames}>
      <White />
      {!second ? <AbsoluteFill style={{ background: "linear-gradient(180deg, transparent 45%, rgba(150,140,150,0.45) 74%, rgba(224,50,70,0.75) 90%)" }} /> : null}
      <div style={{ position: "absolute", left: -140, top: 380, width: 360, height: 360, borderRadius: 180, background: "rgba(120,110,110,0.14)" }} />
      <div style={{ position: "absolute", left: 170, top: 640, translate: `${kf(g, [0, 10], [500, 0])}px ${kf(g, [0, 10], [260, 0]) + Math.sin(g / 9) * 8}px`, rotate: `${kf(g, [0, 12, 34], [36, second ? -12 : 14, second ? -9 : 11])}deg`, transformOrigin: "50% -20%" }}>
        <div style={{ position: "absolute", left: 40, top: -26, width: 680, height: 900, borderRadius: 52, background: "#ececf2", rotate: second ? "-5deg" : "5deg" }} />
        <IdCard data={data} i={second ? 1 : 0} name={second ? say(data, "nameB", "Your Name") : say(data, "nameA", "Your Name")} role={second ? say(data, "roleB", "Shop Owner") : say(data, "roleA", "Business Coach")} accent={accent} soft={second ? "#B8061B" : "#8f89b8"} />
        {/* Strap and clip. */}
        <div style={{ position: "absolute", left: 520, top: -760, width: 130, height: 800, background: accent, rotate: "24deg", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ rotate: "90deg" }}><T font="Montserrat" size={46} weight={700}>{second ? say(data, "roleB", "Shop Owner") : say(data, "roleA", "Business Coach")}</T></div>
        </div>
        <div style={{ position: "absolute", left: 372, top: -50, width: 92, height: 150, borderRadius: 46, border: "16px solid #cfd3da", boxSizing: "border-box", boxShadow: "0 8px 14px rgba(0,0,0,0.2)" }} />
      </div>
      <At y={385}><In at={second ? 35 : 3} mode="left"><T font="Anton" size={172} weight={400} fill={REDFADE} fit={760}>{second ? say(data, "heroB", "SHOP OWNER") : say(data, "heroA", "BUSINESS")}</T></In></At>
      <At x={second ? 790 : 325} y={528}><In at={second ? 41 : 9} mode="pop"><div style={{ background: "#EE6675", borderRadius: 24, padding: "6px 30px" }}><T font="Montserrat" size={58} weight={600}>{second ? say(data, "tagB", "TOO?") : say(data, "tagA", "COACH")}</T></div></In></At>
      {slash ? [{ x: -40, w: 380 }, { x: 640, w: 480 }].map((s, i) => <div key={i} style={{ position: "absolute", left: s.x, top: 850, width: s.w, height: 34, background: RED, clipPath: "polygon(0 50%, 75% 0, 100% 50%, 75% 100%)" }} />) : null}
      <Dissolve k={1 - go(f, 0, 7)} color={RED} cell={18} seed="burst" />
    </Cut>
  );
};

const Collage: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const words = many(data, "words", ["Take", "Videos", "To", "Next level"]);
  const starts = [4, 28, 44, 54];
  const now = starts.reduce((n, s, i) => (f >= s ? i : n), 0);
  const gather = go(f, frames - 20, 20, io);
  const spots = [[560, 205, 460, 540], [205, 690, 300, 520], [330, 1540, 470, 620], [980, 900, 300, 470], [880, 1330, 300, 430]];
  return (
    <Cut frames={frames} enter="zoom" len={6}>
      <White />
      {spots.map(([x, y, w, h], i) => {
        const p = go(f, i * 2, 14);
        const dx = (x - 540) * (1.9 - 0.9 * p) * (1 - f * 0.0022);
        const dy = (y - 960) * (1.9 - 0.9 * p) * (1 - f * 0.0022);
        const s = (1 - f * 0.0036) * (1 - gather * 0.72);
        return (
          <At key={i} x={540 + dx * (1 - gather * 0.75)} y={960 + dy * (1 - gather * 0.75)} style={{ scale: String(s), rotate: `${Math.sin(f / 20 + i) * 4}deg` }}>
            <div style={{ position: "relative", opacity: p }}>
              <div style={{ position: "absolute", left: -26, top: -18, width: w, height: h, background: "rgba(150,150,160,0.18)" }} />
              <div style={{ position: "relative", width: w, height: h, overflow: "hidden", background: i % 2 ? "#3a2bb0" : "#ddd" }}><Media src={picture(data, i)} style={{ width: "100%", height: "100%", objectFit: "cover", filter: i === 1 ? "grayscale(1)" : i === 2 ? "sepia(0.7)" : undefined }} /></div>
            </div>
          </At>
        );
      })}
      <At y={970}><In key={now} at={starts[now]} len={7}><T font="InstrumentSerif" italic size={124} weight={400} color="#4A3FD0" fit={640}>{words[now]}</T></In></At>
    </Cut>
  );
};

const Logo: React.FC<ShotProps> = ({ data }) => {
  const f = useF();
  return (
    <AbsoluteFill>
      <White />
      <At y={965}><div style={{ width: kf(f, [0, 9, 22], [120, 640, 380]), height: kf(f, [0, 9, 22], [120, 640, 380]), borderRadius: 400, background: "#E4EAFD", opacity: 1 - go(f, 18, 10) }} /></At>
      <At y={965}><In at={0} mode="pop" len={10}><div style={{ width: 310, height: 310, borderRadius: 160, background: "#0b0b0d", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }}><T font="Montserrat" size={110} weight={800} fit={250}>{say(data, "initials", "YOU")}</T></div></In></At>
    </AbsoluteFill>
  );
};

const Reel: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const clip = Math.floor(f / 8);
  return (
    <Cut frames={frames} enter="defocus" len={5}>
      <AbsoluteFill style={{ background: "#EAEFF0" }} />
      <At y={308}><In at={0}><T font="PixelifySans" size={96} weight={500} color="#7d0c18">{say(data, "lead", "I have")}</T></In></At>
      <At y={420}><In at={5}><T font="PixelifySans" size={140} weight={700} color="#9d0d1c" fit={860}>{say(data, "hero", "EDITED OVER")}</T></In></At>
      <At y={1115}>
        <In at={0} mode="up">
          <div style={{ width: 780, height: 1090, borderRadius: 52, border: "6px solid #3B6BE0", boxSizing: "border-box", overflow: "hidden" }}>
            <Media src={clip % 3 === 0 ? data.media?.footage : picture(data, clip)} style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(1 + (f % 8) * 0.012), filter: clip % 2 ? "saturate(0.4) brightness(0.75)" : undefined }} />
          </div>
        </In>
      </At>
      <Dissolve k={0.35 * (1 - go(f, 0, 12))} color="#8d1020" cell={46} seed="reel" />
    </Cut>
  );
};

const Counter: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const labels = many(data, "labels", ["VIDEOS", "FOR", "CLIENTS"]);
  // "3,000", "$49M" and "150" all count up: the digits move, what's around them stays
  const [, before, digits, after] = /^(\D*)([\d,]*(?:\.\d+)?)(.*)$/.exec(say(data, "count", "300").trim()) ?? ["", "", "300", ""];
  const n = Number(digits.replace(/,/g, "")) || 0, dp = digits.split(".")[1]?.length ?? 0;
  const shown = (v: number) => before + v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp, useGrouping: digits.includes(",") }) + after;
  return (
    <Cut frames={frames} exit="defocus" len={4}>
      <AbsoluteFill style={{ background: "#F3F2F7" }} />
      <svg width={1080} height={1920} style={{ position: "absolute" }}>
        <path d={`M 1080 ${kf(f, [0, 14], [900, 110])} C 960 560, 880 1100, 0 1470 L 0 1680 L 1080 1680 Z`} fill="#D90A1F" />
      </svg>
      <At y={278} style={{ width: 800, display: "flex", justifyContent: "space-between" }}>
        {labels.slice(0, 3).map((l, i) => <In key={i} at={6 + i * 5}><T font="Montserrat" size={46} weight={500} color="#C20D20">{l}</T></In>)}
      </At>
      <At y={470}><In at={0}><T font="Montserrat" size={370} weight={800} track={-0.04} fill="linear-gradient(180deg, #E30B22 40%, #F4606C)" fit={870}>{shown(n * go(f, 0, 22))}</T></In></At>
      <div style={{ maskImage: "linear-gradient(180deg, #000 82%, transparent 96%)", position: "absolute", inset: 0 }}><Person data={data} box={{ x: 570, top: 640, width: 800, bottom: 1700 }} /></div>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, transparent 72%, rgba(222,10,32,0.85) 82%, #F3F2F7 93%)" }} />
      <Draw d={blob(560, 1010, 400, 0.05, "swoosh")} at={14} len={16} color="#C4061A" width={16} />
      {[[950, 690, 50, "#9d1626"], [920, 1630, 26, "#fff"], [190, 1560, 20, "#fff"], [945, 1250, 16, "#fff"]].map(([x, y, r, c], i) => (
        <At key={i} x={x as number} y={y as number} style={{ rotate: `${f * 3}deg` }}><T font="Montserrat" size={(r as number) * 4} weight={700} color={c as string}>*</T></At>
      ))}
    </Cut>
  );
};

const Message: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const pulse = (f % 24) / 24;
  return (
    <Cut frames={frames} enter="zoom" exit="defocus" len={6}>
      <White tint />
      <At y={945}><div style={{ width: 280 + pulse * 480, height: 280 + pulse * 480, borderRadius: 500, background: "#6F93EC", opacity: 0.5 * (1 - pulse) }} /></At>
      <At y={945}>
        <In at={2} mode="pop" len={9}>
          <div style={{ width: 690, borderRadius: 34, background: "#fff", boxShadow: "0 24px 50px rgba(30,20,50,0.28)", overflow: "hidden" }}>
            <div style={{ background: "#DCD6D8", display: "flex", justifyContent: "space-between", padding: "18px 36px" }}><T font="Montserrat" size={34} weight={600} color="#232026">{say(data, "app", "Messages")}</T><T font="Montserrat" size={28} weight={500} color="#555">Now</T></div>
            <div style={{ padding: "28px 36px" }}><T font="Montserrat" size={36} weight={500} color="#232026" fit={600}>{"●  " + say(data, "message", "Your client's message here")}</T></div>
          </div>
        </In>
      </At>
      <At x={kf(f, [6, 20, 40], [800, 540, 600])} y={kf(f, [6, 20, 40], [1300, 1030, 1060])}><svg width={90} height={100} viewBox="0 0 24 26"><path d="M8 12V4a1.8 1.8 0 013.6 0v6-2a1.8 1.8 0 013.6 0v3-1.4a1.7 1.7 0 013.4 0V17c0 5-3 8-7 8s-5.500-2-7.5-5.500L2.5 16c-1-2 1.500-3.200 2.800-1.500L8 17z" fill="#fff" stroke="#111" strokeWidth="1.4" strokeLinejoin="round" /></svg></At>
    </Cut>
  );
};

const Speaks: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={5}>
      <White />
      <At x={kf(f, [0, 12, 22], [400, 680, 540])} y={970}><div style={{ width: 560, height: 420, borderRadius: 300, background: "radial-gradient(circle, rgba(100,80,240,0.42), transparent 65%)", opacity: 1 - go(f, 16, 12) }} /></At>
      <At y={972}><Words text={say(data, "line", "That speaks for itself")} at={0} step={5} font="InstrumentSerif" italic size={96} weight={400} color="#4A3FC4" /></At>
    </Cut>
  );
};

const Ring: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const p = go(f, -5, 36, io);
  const r = 288;
  const a = p * Math.PI * 2 * 0.9999;
  return (
    <Cut frames={frames} exit="defocus" len={4}>
      <White tint />
      <Draw d="M -40 1580 C 260 1300, 560 1500, 960 940" at={4} len={20} color="#CFF59B" width={34} opacity={0.65} />
      <At y={640}>
        <In at={0} mode="pop">
          <svg width={r * 2} height={r * 2} viewBox={`${-r} ${-r} ${r * 2} ${r * 2}`}><path d={`M 0 0 L 0 ${-r} A ${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${Math.sin(a) * r} ${-Math.cos(a) * r} Z`} fill="#B6FF6A" /></svg>
        </In>
      </At>
      <At y={640}><T font="Montserrat" size={150} weight={800} color="#3d3d42" fit={480}>{say(data, "value", "100%")}</T></At>
      <At y={1232}><Words text={say(data, "lead", "WANT TO ELEVATE YOUR")} at={6} step={4} font="Montserrat" size={62} weight={600} color="#C20D20" /></At>
      <At y={1380}><Letters text={say(data, "hero", "VIDEO CONTENT?")} at={22} step={1} font="Anton" size={Math.min(190, 900 / (say(data, "hero", "VIDEO CONTENT?").length * 0.47))} weight={400} fill="linear-gradient(180deg, #D8001A 30%, #F7B0B6)" fit={880} /></At>
    </Cut>
  );
};

const Dm: React.FC<ShotProps> = ({ data }) => (
  <AbsoluteFill>
    <White />
    <At y={945}><div style={{ width: 700, height: 600, borderRadius: 350, background: "radial-gradient(circle, rgba(240,40,70,0.3), transparent 62%)" }} /></At>
    <At y={945}><Words text={say(data, "line", "DM me")} at={0} step={4} font="InstrumentSerif" italic size={104} weight={400} color="#D8001A" /></At>
  </AbsoluteFill>
);

export const red: Record<string, ShotDef> = {
  "red/intro": { C: Intro, seconds: 42 / 30 },
  "red/ids": { C: Ids, seconds: 66 / 30 },
  "red/collage": { C: Collage, seconds: 66 / 30 },
  "red/logo": { C: Logo, seconds: 30 / 30 },
  "red/reel": { C: Reel, seconds: 36 / 30 },
  "red/counter": { C: Counter, seconds: 40 / 30 },
  "red/message": { C: Message, seconds: 42 / 30 },
  "red/speaks": { C: Speaks, seconds: 32 / 30 },
  "red/ring": { C: Ring, seconds: 52 / 30 },
  "red/dm": { C: Dm, seconds: 17 / 30 },
};
