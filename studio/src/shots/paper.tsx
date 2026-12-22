// Rebuild of 4.mp4 (paper-sun). Local frames are at 30 fps (the reference is 25 fps; times match).
// Phrases: "small|BIG|BIG" = small lead over big lines; without "|" = one medium line.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Icon } from "../stylepacks/parts";
import { At, back, blob, Cut, Draw, Footage, go, In, io, kf, many, Person, say, T, useF, type ShotData, type ShotDef, type ShotProps } from "./kit";

const YEL = "#FBFF1F";
const YFADE = "linear-gradient(180deg, #FFFF1C 20%, #FFF98E 100%)";
const OLIVE = "linear-gradient(95deg, #0c0c08 30%, #6d7005 62%, #E4EA12 100%)";
const INK = "#10110d";

const Shade: React.FC = () => <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.62) 0%, transparent 30%, transparent 56%, rgba(0,0,0,0.5) 100%)" }} />;
const Paper: React.FC = () => <AbsoluteFill style={{ background: "#F0F2EA" }} />;
const Sun: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r, background: "radial-gradient(circle at 60% 40%, #F8FF00 35%, rgba(248,255,0,0.75) 55%, transparent 70%)" }} />;

type Phrase = [number, string];

/** The style's captions: words darken as they are spoken; the payoff phrase is stacked and big. */
const Phrases: React.FC<{ data: ShotData; name: string; at: Phrase[]; y: number; paper?: boolean }> = ({ data, name, at, y, paper }) => {
  const f = useF();
  const texts = many(data, name, at.map((p) => p[1]));
  const i = at.reduce((n, p, k) => (f >= p[0] ? k : n), -1);
  if (i < 0) return null;
  const from = at[i][0];
  const text = texts[i] ?? at[i][1];
  const color = paper ? INK : "#fff";
  const shadow = paper ? "none" : "0 5px 20px rgba(0,0,0,0.55)";
  if (!text.includes("|")) {
    return (
      <At y={y} style={{ display: "flex", columnGap: 18 }}>
        {text.split(" ").map((w, k) => (
          <span key={`${i}-${k}`} style={{ opacity: 0.2 + 0.8 * go(f, from + k * 5, 6) }}>
            <T font="InterTight" size={78} weight={600} track={-0.045} color={color} shadow={shadow}>{w}</T>
          </span>
        ))}
      </At>
    );
  }
  const [lead, ...big] = text.split("|");
  return (
    <div style={{ position: "absolute", left: 540, top: y, translate: "-50% -30%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      {lead ? <In key={`l${i}`} at={from} len={5}><T font="InterTight" size={62} weight={600} track={-0.045} color={color} shadow={shadow}>{lead}</T></In> : null}
      {big.map((line, k) => (
        <In key={`${i}-${k}`} at={from + (lead ? 5 : 0) + k * 3} len={7} mode="up">
          <T font="InterTight" size={140} weight={800} track={-0.055} fill={paper ? undefined : YFADE} color={INK} fit={900}>{line}</T>
        </In>
      ))}
    </div>
  );
};

const IconTile: React.FC<{ icon: string; size?: number; crossed?: number }> = ({ icon, size = 150, crossed = 0 }) => (
  <div style={{ width: size, height: size * 1.2, borderRadius: size * 0.2, background: "linear-gradient(180deg, #14150a 8%, #6f7300 48%, #F6FF12 96%)", boxShadow: "0 18px 34px rgba(0,0,0,0.4)", border: "2px solid rgba(255,255,255,0.25)", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: size * 0.14, position: "relative" }}>
    <Icon name={icon} size={size * 0.46} color="#fff" />
    <div style={{ width: size * 0.5, height: size * 0.07, borderRadius: 9, background: "#26270c" }} />
    {crossed > 0 ? <div style={{ position: "absolute", left: size * 0.14, top: size * 0.2, width: size * 1.05 * crossed, height: 9, borderRadius: 5, background: "#fff", rotate: "42deg", transformOrigin: "0 50%" }} /> : null}
  </div>
);

const DocWindow: React.FC<{ w: number; at: number; light?: boolean; mark?: number }> = ({ w, at, light, mark }) => {
  const f = useF();
  return (
    <div style={{ width: w, height: w * 1.08, borderRadius: 28, background: light ? "linear-gradient(180deg,#15160b,#7d8200 55%,#F6FF12)" : "rgba(14,14,14,0.88)", border: "2px solid rgba(255,255,255,0.28)", boxSizing: "border-box", padding: w * 0.1, boxShadow: "0 24px 46px rgba(0,0,0,0.45)" }}>
      <div style={{ display: "flex", gap: 9, marginBottom: w * 0.07 }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 11, height: 11, borderRadius: 6, background: "#ddd" }} />)}</div>
      {[0.9, 0.76, 1, 0.66, 0.84, 0.58].map((l, i) => (
        <div key={i} style={{ height: w * 0.045, borderRadius: 9, marginBottom: w * 0.062, width: `${l * 100 * go(f, at + i * 4, 9)}%`, background: mark !== undefined && f >= mark + i * 3 ? YEL : light ? "#fff" : "#cfd0cc", boxShadow: mark !== undefined && f >= mark + i * 3 ? `0 0 16px ${YEL}` : undefined }} />
      ))}
    </div>
  );
};

const Intro: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const p = go(f, 6, 13, io);
  const w = 1080 - 580 * p;
  const h = 1920 - 1360 * p;
  const top = 0 + 415 * p;
  return (
    <Cut frames={frames}>
      <AbsoluteFill style={{ background: "#FEFFF8" }} />
      <AbsoluteFill style={{ backgroundImage: "linear-gradient(rgba(0,0,0,0.16) 2px, transparent 2px), linear-gradient(90deg, rgba(0,0,0,0.16) 2px, transparent 2px)", backgroundSize: "540px 560px", backgroundPosition: "270px 415px", opacity: 1 - go(f, 24, 12) }} />
      <AbsoluteFill style={{ opacity: 1 - go(f, 2, 12) }}>
        {[0, 940].map((x) => <div key={x} style={{ position: "absolute", left: x, top: 0, width: 140, height: 1920, background: YEL, zIndex: 3 }} />)}
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 540 - w / 2, top: top - 30 * go(f, 24, 10), width: w, height: h, borderRadius: 54 * p, overflow: "hidden", boxShadow: p > 0.5 ? "0 24px 50px rgba(0,0,0,0.25)" : undefined }}>
        <div style={{ position: "absolute", left: -(1080 - w) / 2, top: -(1920 - h) * 0.24, width: 1080, height: 1920, scale: String(1 - 0.38 * p), transformOrigin: "50% 28%" }}><Footage data={data} /></div>
      </div>
      {f < 28 ? (
        <>
          <At x={440} y={1115}><In at={5}><T font="InterTight" size={96} weight={700} track={-0.05} color={p > 0.8 ? INK : "#fff"}>{say(data, "lead", "your")}</T></In></At>
          <At y={1225}><In at={12} mode="left"><T font="InstrumentSerif" italic size={180} weight={400} color="#E0121B" fit={800}>{say(data, "hero", "competitor")}</T></In></At>
        </>
      ) : (
        <At y={1120}><In at={28}><T font="InterTight" size={96} weight={700} track={-0.05} color="#77786f">{say(data, "tail", "has a")}</T></In></At>
      )}
    </Cut>
  );
};

const Worst: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const zoom = go(f, 0, 13, io);
  const word = say(data, "hero", "worse");
  return (
    <Cut frames={frames}>
      <AbsoluteFill style={{ background: "#FEFFF8" }} />
      {f >= 12 ? (
        <>
          <Sun x={kf(f, [12, 42], [-60, 120])} y={kf(f, [12, 42], [260, 90])} r={430} />
          <Sun x={kf(f, [12, 42], [1120, 900])} y={kf(f, [12, 42], [1780, 1660])} r={440} />
        </>
      ) : null}
      {f < 13 ? (
        <At x={kf(f, [0, 13], [1250, 480], io)} y={960} style={{ scale: String(5.2 - 3.4 * zoom), filter: `blur(${Math.sin(zoom * Math.PI) * 6}px)` }}>
          <T font="InterTight" size={180} weight={700} track={-0.055} fill={OLIVE}>{word}</T>
        </At>
      ) : (
        <>
          <At x={565} y={900}><T font="InterTight" size={150} weight={700} track={-0.055} fill={OLIVE} fit={800}>{word}</T></At>
          <At x={480} y={1045}><In at={16}><T font="InterTight" size={130} weight={600} track={-0.055} color="#76776e" fit={800}>{say(data, "tail", "than you")}</T></In></At>
        </>
      )}
    </Cut>
  );
};

const Pill: React.FC<{ rank: number; hot: boolean; icon: string }> = ({ rank, hot, icon }) => (
  <div style={{ width: hot ? 800 : 740, height: hot ? 190 : 150, borderRadius: 100, background: hot ? "linear-gradient(100deg,#FFFEC2,#FFE30A)" : "rgba(30,30,28,0.72)", boxShadow: hot ? "0 0 60px rgba(255,235,0,0.55)" : "0 20px 40px rgba(0,0,0,0.4)", border: "2px solid rgba(255,255,255,0.3)", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 36, padding: "0 40px" }}>
    <div style={{ width: 88, height: 88, borderRadius: 44, background: hot ? "#111" : "#f2f2ee", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><T font="InterTight" size={52} weight={800} color={hot ? YEL : "#111"}>{String(rank)}</T></div>
    <Icon name={icon} size={72} color={hot ? "#111" : "#eee"} />
    <div style={{ flex: 1 }}>{[0.85, 1].map((l, i) => <div key={i} style={{ height: i ? 13 : 22, width: `${l * 100}%`, borderRadius: 11, background: hot ? (i ? "#a58f00" : "#3d3500") : "#cfcfc8", marginBottom: 18 }} />)}</div>
  </div>
);

const Above: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const words = many(data, "top", ["But", "show up", "above you"]);
  const swap = go(f, 24, 12, io);
  const k = f < 14 ? 0 : f < 28 ? 1 : 2;
  return (
    <Cut frames={frames}>
      <Footage data={data} zoom={1.02} />
      <Shade />
      <At y={385}>
        <In key={k} at={[2, 14, 28][k]}>
          {k < 2 ? <T font="InterTight" size={k ? 110 : 170} weight={700} track={-0.05} shadow="0 5px 20px rgba(0,0,0,0.5)">{words[k]}</T> : (
            <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
              <T font="InterTight" size={110} weight={700} track={-0.05}>{words[2].split(" ")[0]}</T>
              <In at={36} mode="pop"><div style={{ width: 170, height: 170, borderRadius: 40, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", rotate: `${kf(f, [36, 52], [-16, 0])}deg` }}><Icon name="spark" size={110} color="#111" /></div></In>
              <T font="InterTight" size={110} weight={700} track={-0.05}>{words[2].split(" ").slice(1).join(" ")}</T>
            </div>
          )}
        </In>
      </At>
      <At y={1450 - swap * 190}><In at={12} mode="up"><Pill rank={swap > 0.5 ? 1 : 2} hot icon="play" /></In></At>
      <At y={1215 + swap * 270}><In at={14} mode="left"><Pill rank={swap > 0.5 ? 2 : 1} hot={false} icon="chat" /></In></At>
      {f < 3 ? <AbsoluteFill style={{ background: "rgba(0,0,0,0.35)" }}><Person data={data} box={{ x: 540, top: 560, width: 1000, bottom: 1920 }} silhouette={f < 1 ? "yellow" : "white"} /></AbsoluteFill> : null}
    </Cut>
  );
};

const Reason: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const lines = many(data, "lines", ["Now here's", "the", "reason."]);
  return (
    <Cut frames={frames} exit="defocus" len={4}>
      <AbsoluteFill style={{ background: "#FEFFF8" }} />
      <Sun x={200} y={420} r={520} />
      <div style={{ maskImage: f < 6 ? `radial-gradient(circle at 40% 45%, #000 ${go(f, 0, 6) * 70}%, transparent ${go(f, 0, 6) * 90 + 1}%)` : undefined, position: "absolute", inset: 0 }}>
        <Person data={data} box={{ x: 400, top: 560, width: 900, bottom: 1920 }} />
      </div>
      {lines.slice(0, 3).map((l, i) => (
        <At key={i} x={660} y={640 + i * 100} style={{ translate: "0 -50%" }}>
          <In at={3 + i * 6}>
            <div style={{ background: i === 2 ? YEL : undefined, padding: "0 14px" }}><T font="InterTight" size={i === 2 ? 100 : 74} weight={i === 2 ? 800 : 500} track={-0.04} color={INK} fit={390}>{l}</T></div>
          </In>
        </At>
      ))}
    </Cut>
  );
};

const PhoneShot: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const rows = go(f, 122, 8) * (1 - go(f, 180, 8));
  const zoomed = go(f, 214, 10, io);
  const lift = kf(f, [120, 150, 170], [0, 0, 50]);
  const y = 190 + lift;
  return (
    <Cut frames={frames} enter="defocus" len={6}>
      <Paper />
      <div style={{ opacity: 1 - zoomed }}>
        <In at={0} len={10} mode="up">
          <div style={{ position: "absolute", left: 295, top: y, width: 490, height: 840, borderRadius: 72, border: "4px solid #23241f", background: "#FAFBF5" }} />
          <div style={{ position: "absolute", left: 470, top: y + 30, width: 140, height: 20, borderRadius: 10, background: "#141510" }} />
        </In>
        <div style={{ opacity: rows }}>
          {f >= 122 ? <At y={y + 165} style={{ display: "flex", gap: 34, alignItems: "center" }}><Icon name="check" size={70} color={INK} /><div style={{ width: 290 * go(f, 126, 8), height: 38, borderRadius: 19, background: INK }} /></At> : null}
          {f >= 142 ? <At x={535} y={y + 270} style={{ display: "flex", gap: 34, alignItems: "center" }}><Icon name="bookmark" size={64} color={INK} /><div style={{ width: 260 * go(f, 145, 8), height: 26, borderRadius: 13, background: "#8b8d82" }} /></At> : null}
          {f >= 156 ? <At y={y + 385}><In at={156} mode="pop"><div style={{ width: 390, height: 90, borderRadius: 45, background: INK, color: "#fff", fontSize: 44, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 34, boxSizing: "border-box" }}>›</div></In></At> : null}
        </div>
      </div>
      {f >= 186 ? <In at={186}><div style={{ position: "absolute", left: 335, top: y + 70, width: 410, height: 290, borderRadius: 24, background: "#DBDDD3" }} /></In> : null}
      {f >= 66 && f < 214 ? <Draw d={`M 505 ${y + 520} l 35 34 l 35 -34`} at={66} len={8} color={INK} width={8} /> : null}
      <div style={{ opacity: 1 - zoomed }}>
        {[0.9, 0.78, 0.66].map((l, i) => <div key={i} style={{ position: "absolute", left: 540 - 180 * l, top: y + 605 + i * 55, width: 360 * l, height: 19, borderRadius: 10, background: "#D7D9CF", opacity: go(f, 4 + i * 5, 8) }} />)}
      </div>
      {f < 214 ? (
        <Phrases data={data} name="phrases" paper y={1335} at={[[2, "Look at what"], [18, "each page says"], [52, "before|you scroll."], [96, "Theirs says"], [112, "the|service,"], [138, "and"], [166, "and|how to book"], [186, "and yours says"]]} />
      ) : (
        <>
          <At y={kf(f, [214, 232], [960, 870])} style={{ scale: String(kf(f, [214, 222, 232], [5, 2, 1], io)) }}><T font="InterTight" size={178} weight={700} track={-0.055} fill={OLIVE} fit={760}>{say(data, "welcome", "Welcome")}</T></At>
          <At y={1030}><In at={240}><T font="InterTight" size={96} weight={600} track={-0.05} color="#76776e" fit={800}>{say(data, "welcomeTail", "to our website.")}</T></In></At>
        </>
      )}
    </Cut>
  );
};

const Services: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const slide = go(f, 76, 12, io);
  return (
    <Cut frames={frames} enter="defocus" len={5}>
      <Footage data={data} zoom={kf(f, [0, 40, 41, 150], [1.05, 1.1, 1, 1.05], (x) => x)} />
      <Shade />
      {["check", "bookmark", "chat"].map((icon, i) => (
        <At key={icon} x={540 + (i - 1) * 180 - slide * 190} y={400}><In at={14 + i * 8} mode="pop"><IconTile icon={icon} /></In></At>
      ))}
      <At x={890} y={400}><In at={92} mode="right"><DocWindow w={230} at={104} /></In></At>
      <Phrases data={data} name="phrases" y={1330} at={[[0, "|one page|per service."], [44, "You have"], [62, "|one page"], [80, "called \"services\""], [92, "with|9 things|on it."]]} />
    </Cut>
  );
};

const Review: React.FC<{ stars: number; faded?: boolean }> = ({ stars, faded }) => (
  <div style={{ width: 620, height: 125, borderRadius: 30, border: `3px ${faded ? "dashed #b9bbb0" : "solid #54564c"}`, background: "#FAFBF5", boxSizing: "border-box", padding: "18px 60px", position: "relative", opacity: faded ? 0.7 : 1 }}>
    <div style={{ fontSize: 36, letterSpacing: 8, color: faded ? "#a8aaa0" : INK, lineHeight: 1 }}>{"★".repeat(stars)}<span style={{ color: "#cfd1c6" }}>{"★".repeat(5 - stars)}</span></div>
    <div style={{ width: "72%", height: 16, borderRadius: 8, background: faded ? "#d8dacf" : "#8f9187", marginTop: 20 }} />
    <div style={{ position: "absolute", right: 34, top: 28, width: 15, height: 15, borderRadius: 8, background: faded ? "#cfd1c6" : INK }} />
  </div>
);

const Reviews: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const y = kf(f, [30, 60, 95], [770, 660, 560]);
  return (
    <Cut frames={frames} enter="defocus" len={6}>
      <Paper />
      {[26, 44, 60].map((at, i) => (
        <At key={at} y={y + i * 155}><In at={at} mode="up"><Review stars={5} /></In></At>
      ))}
      <At y={y + 560}><In at={88}><Review stars={3} faded /></In></At>
      <At x={870} y={y + 155}><In at={66} mode="pop"><div style={{ width: 130, height: 130, borderRadius: 70, border: "4px solid #23241f", background: "#F0F2EA", display: "flex", alignItems: "center", justifyContent: "center", scale: String(1 + 0.06 * Math.sin(f / 6)) }}><Icon name="clock" size={72} color={INK} /></div></In></At>
      <Phrases data={data} name="phrases" paper y={1360} at={[[0, "They even got"], [30, "new"], [46, "new|Google|reviews"], [62, "|this month"], [76, "and your"], [94, "last one"], [116, "is|a year old."]]} />
    </Cut>
  );
};

const Reading: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={5}>
      <Footage data={data} zoom={1.03} />
      <Shade />
      <Draw d={blob(540, 1290, 330, 0.02, "orbitA")} at={4} len={16} color="rgba(255,255,255,0.55)" width={3} />
      <Draw d={blob(540, 1290, 250, 0.02, "orbitB")} at={8} len={16} color="rgba(255,255,255,0.45)" width={3} />
      <At y={1290}><In at={2} mode="grow"><div style={{ width: 400, height: 260, borderRadius: 26, background: "linear-gradient(180deg,#15160b,#7d8200 55%,#F6FF12)", border: "2px solid rgba(255,255,255,0.3)", padding: 34, boxSizing: "border-box" }}>{[0.7, 0.95, 0.8, 0.6].map((l, i) => <div key={i} style={{ height: 17, width: `${l * 100 * go(f, 12 + i * 5, 8)}%`, borderRadius: 9, background: "#fff", marginBottom: 27 }} />)}</div></In></At>
      {["spark", "play", "chat"].map((icon, i) => {
        const a = f * 0.035 + i * 2.1;
        return (
          <At key={icon} x={540 + Math.cos(a) * 330} y={1290 + Math.sin(a) * 230}><In at={18 + i * 6} mode="pop"><div style={{ width: 110, height: 110, borderRadius: 55, background: i === 2 ? "#111" : "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={62} color={i === 2 ? "#fff" : "#111"} /></div></In></At>
        );
      })}
      <Phrases data={data} name="phrases" y={330} at={[[0, "And Google"], [22, "isn't the|only one"], [60, "reading this."]]} />
    </Cut>
  );
};

const CantCall: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={5}>
      <Footage data={data} zoom={1.18} />
      <Shade />
      <At x={250} y={420}><In at={0} mode="pop"><div style={{ width: 130, height: 130, borderRadius: 70, border: "3px solid #fff", background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}><Icon name="mic" size={66} color="#fff" /><div style={{ position: "absolute", width: 150 * go(f, 14, 8), height: 11, borderRadius: 6, background: YEL, rotate: "45deg" }} /></div></In></At>
      <At x={790} y={420}><In at={2} mode="right"><DocWindow w={280} at={4} mark={92} /></In></At>
      <Phrases data={data} name="phrases" y={1300} at={[[0, "can't"], [10, "can't|phone you"], [32, "to ask"], [46, "what you do."], [88, "It|reads|your page."]]} />
    </Cut>
  );
};

const SoDo: React.FC<ShotProps> = ({ data, frames }) => {
  const chips = many(data, "chips", ["Chat apps", "AI answers"]);
  return (
    <Cut frames={frames} enter="defocus" len={5}>
      <Footage data={data} zoom={1.0} />
      <Shade />
      <At y={430}><In at={2} mode="grow"><DocWindow w={290} at={6} light /></In></At>
      <Draw d="M 265 440 L 385 440" at={16} len={8} color="rgba(255,255,255,0.8)" width={4} />
      <Draw d="M 695 440 L 800 440" at={46} len={8} color="rgba(255,255,255,0.8)" width={4} />
      {chips.slice(0, 2).map((c, i) => (
        <At key={i} x={i ? 890 : 190} y={440}><In at={i ? 50 : 18} mode="pop"><div style={{ background: i ? "#fff" : "#111", borderRadius: 50, padding: "18px 26px", display: "flex", alignItems: "center", gap: 12 }}><Icon name={i ? "spark" : "chat"} size={38} color={i ? "#111" : "#fff"} /><T font="InterTight" size={32} weight={600} color={i ? "#111" : "#fff"} fit={170}>{c}</T></div></In></At>
      ))}
      <Phrases data={data} name="phrases" y={1330} at={[[0, "So do|chat apps"], [42, "and|AI|answers."]]} />
    </Cut>
  );
};

const Vague: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const split = go(f, 40, 16, io);
  return (
    <Cut frames={frames} enter="defocus" len={6}>
      <Paper />
      <At y={560 - split * 290} style={{ scale: String(1 - split * 0.55) }}>
        <In at={0} mode="grow">
          <div style={{ width: 450, height: 530, borderRadius: 36, border: "3px solid #4a4c42", background: "#FAFBF5", padding: 55, boxSizing: "border-box" }}>
            {[0.95, 0.82, 1, 0.7, 0.88, 0.62].map((l, i) => <div key={i} style={{ height: 22, width: `${l * 100 * go(f, 3 + i * 3, 8)}%`, borderRadius: 11, background: "#4d4f46", marginBottom: 44, opacity: 1 - 0.62 * go(f, 28, 10) }} />)}
          </div>
        </In>
      </At>
      {["play", "chat", "spark"].map((icon, i) => (
        <At key={icon} x={540 + (i - 1) * 300} y={720}>
          <In at={44 + i * 6} mode="up">
            <div style={{ width: 280, height: 420, borderRadius: 34, border: "3px solid #4a4c42", background: "#FAFBF5", padding: 24, boxSizing: "border-box" }}>
              <Icon name={icon} size={64} color={INK} />
              <div style={{ height: 66, borderRadius: 16, border: "3px dashed #6d6f64", margin: "22px 0" }} />
              {[0, 1, 2].map((k) => <div key={k} style={{ height: 56, borderRadius: 14, background: "#DBDDD3", marginBottom: 18 }} />)}
            </div>
          </In>
        </At>
      ))}
      <Phrases data={data} name="phrases" paper y={1330} at={[[0, "So if"], [18, "is|vague,"], [40, "you don't"], [60, "show up|anywhere."]]} />
    </Cut>
  );
};

const Developer: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={6}>
      <Footage data={data} zoom={1.14} />
      <Shade />
      <At x={kf(f, [50, 66], [450, 260], io)} y={430}><In at={2} mode="pop"><IconTile icon="file" size={140} crossed={go(f, 36, 8)} /></In></At>
      <At x={760} y={450}><In at={56} mode="right"><DocWindow w={360} at={68} /></In></At>
      <At x={945} y={250}><In at={134} mode="pop"><div style={{ width: 110, height: 110, borderRadius: 60, background: YEL, border: "6px solid #6c7000", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", scale: String(back(go(f, 134, 12))) }}><Icon name="check" size={66} color="#111" /></div></In></At>
      <Phrases data={data} name="phrases" y={1320} at={[[0, "needs"], [14, "needs|a developer"], [40, "because these"], [66, "are|words on|a page"], [118, "you|already|own."]]} />
    </Cut>
  );
};

const Audit: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  // Defocus "cuts" with a new framing each time.
  const cuts = [0, 118, 208, 312, 372];
  const k = cuts.reduce((n, c, i) => (f >= c ? i : n), 0);
  const blur = Math.max(...cuts.slice(1).map((c) => Math.max(0, 1 - Math.abs(f - c) / 6)));
  return (
    <Cut frames={frames} enter="defocus" len={6}>
      <Footage data={data} zoom={[1, 1.16, 1.06, 1.0, 1.1][k]} blur={blur * 26} />
      <Shade />
      <Phrases data={data} name="phrases" y={f >= 358 ? 330 : 1320} at={[[0, "Most local sites"], [20, "we audit"], [34, "have the same"], [56, "|4 or 5|Problems."], [104, "Fixing them takes"], [134, "|one|afternoon"], [150, "once you know"], [180, "which ones."], [210, "|your|business"], [228, "to show up"], [244, "when people ask"], [264, "|chat apps"], [286, "or|AI|answers"], [330, "|who to|call?"], [358, "Reach out to"]]} />
    </Cut>
  );
};

const EndCard: React.FC<ShotProps> = ({ data }) => {
  const f = useF();
  const name = say(data, "name", "your name");
  return (
    <AbsoluteFill style={{ background: "#FCFBEA" }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${kf(f, [0, 110], [10, 90])}% 6%, rgba(250,232,120,0.65), transparent 38%)` }} />
      <Draw d={blob(540, 890, 105, 0, "logo")} at={4} len={16} out={30} color="#D3B545" width={44} />
      <At y={955}><In at={34} mode="left" len={14}><T font="Outfit" size={230} weight={300} track={-0.02} color="#D3B545" fit={800}>{name}</T></In></At>
      <At y={1140}><In at={52} len={12}><T font="InterTight" size={56} weight={500} color={INK} fit={820}>{say(data, "tagline", "Your tagline goes here")}</T></In></At>
    </AbsoluteFill>
  );
};

export const paper: Record<string, ShotDef> = {
  "paper/intro": { C: Intro, seconds: 41 / 30 },
  "paper/worst": { C: Worst, seconds: 43 / 30 },
  "paper/above": { C: Above, seconds: 81 / 30 },
  "paper/reason": { C: Reason, seconds: 27 / 30 },
  "paper/phone": { C: PhoneShot, seconds: 270 / 30 },
  "paper/services": { C: Services, seconds: 150 / 30 },
  "paper/reviews": { C: Reviews, seconds: 150 / 30 },
  "paper/reading": { C: Reading, seconds: 90 / 30 },
  "paper/cantcall": { C: CantCall, seconds: 132 / 30 },
  "paper/sodo": { C: SoDo, seconds: 78 / 30 },
  "paper/vague": { C: Vague, seconds: 90 / 30 },
  "paper/developer": { C: Developer, seconds: 168 / 30 },
  "paper/audit": { C: Audit, seconds: 375 / 30 },
  "paper/end": { C: EndCard, seconds: 114 / 30 },
};
