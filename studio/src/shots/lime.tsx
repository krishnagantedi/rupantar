// Rebuild of 1.mp4 (studio-lime). Frame numbers follow the reference at 30 fps.
import React from "react";
import { AbsoluteFill } from "remotion";
import { countUp, Icon } from "../stylepacks/parts";
import { At, back, blob, Cut, Draw, go, In, io, kf, many, Media, Person, rnd, say, Sliced, Squares, T, Typed, useF, type ShotData, type ShotDef, type ShotProps } from "./kit";

const LIME = "#C6FF0E";
const INK = "#0E0D10";
const box = (x: number, top = 640) => ({ x, top, width: 820, bottom: 1920 });

const Stage: React.FC = () => <AbsoluteFill style={{ background: "radial-gradient(ellipse 88% 62% at 50% 44%, #F3EEF4 0%, #ECE5ED 56%, #D9D0DC 100%)" }} />;

const Serif: React.FC<{ y: number; x?: number; size?: number; at?: number; typed?: boolean; left?: boolean; children: string }> = ({ y, x = 540, size = 60, at = 0, typed, left, children }) => (
  <At x={x} y={y} style={left ? { translate: "0 -50%" } : undefined}>
    {typed ? <Typed text={children} at={at} font="InstrumentSerif" italic size={size} weight={400} color={INK} track={0} /> : <In at={at}><T font="InstrumentSerif" italic size={size} weight={400} color={INK} track={0}>{children}</T></In>}
  </At>
);
const Big: React.FC<{ y: number; x?: number; size?: number; at?: number; left?: boolean; fit?: number; children: string }> = ({ y, x = 540, size = 168, at = 0, left, fit = 900, children }) => (
  <At x={x} y={y} style={left ? { translate: "0 -50%" } : undefined}>
    <In at={at} len={9}><T font="InterTight" size={size} weight={800} track={-0.055} color={INK} fit={fit}>{children}</T></In>
  </At>
);

const picture = (d: ShotData, i: number) => d.media?.pictures?.[i % (d.media.pictures.length || 1)];
const Photo: React.FC<{ data: ShotData; i: number; w: number; h: number; label?: string; r?: number }> = ({ data, i, w, h, label, r = 30 }) => (
  <div style={{ width: w, height: h, borderRadius: r, border: "7px solid #fff", boxSizing: "border-box", boxShadow: "0 26px 48px rgba(50,30,60,0.28)", position: "relative", overflow: "hidden", background: "#fff" }}>
    <Media src={picture(data, i)} empty="linear-gradient(160deg,#e9c9d4,#b79bc4)" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    {label ? <div style={{ position: "absolute", left: 14, bottom: 14, background: LIME, borderRadius: 30, padding: "6px 18px" }}><T font="InterTight" size={26} weight={700} color={INK}>{label}</T></div> : null}
  </div>
);

const Pill: React.FC<{ icon: string; text: string; size?: number }> = ({ icon, text, size = 32 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14, background: LIME, borderRadius: 60, padding: "12px 28px 12px 12px", boxShadow: "0 18px 34px rgba(90,130,0,0.3)" }}>
    <div style={{ width: size * 1.6, height: size * 1.6, borderRadius: size, background: INK, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={size} color="#fff" /></div>
    <T font="InterTight" size={size} weight={700} color={INK}>{text}</T>
  </div>
);

const Hook: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const labels = many(data, "cards", ["Before", "Results", "Process"]);
  const cards = [{ x: 255, y: 800, w: 195, h: 270, at: 33, r: -3 }, { x: 235, y: 990, w: 255, h: 330, at: 58, r: -5 }, { x: 280, y: 1190, w: 262, h: 360, at: 84, r: 3 }];
  return (
    <Cut frames={frames} exit="whip" len={6}>
      <Stage />
      <Person data={data} box={box(540, 660)} />
      <Serif x={315} y={298} size={66} at={5}>{say(data, "leadA", "If someone's")}</Serif>
      <Serif x={768} y={298} size={66} at={9}>{say(data, "leadB", "considering")}</Serif>
      <At y={432}><Sliced text={say(data, "hero", "Botox")} at={12} font="InterTight" size={262} weight={800} track={-0.055} color={INK} fit={700} /></At>
      <Typed2 y={566} at={22} text={say(data, "tail", "or any treatment")} />
      <Squares x={560} y={430} w={720} h={340} color={LIME} at={11} until={31} count={12} size={42} />
      {[112, 998].map((x, i) => <Draw key={x} d={blob(x, 428, 24, 0.1, `hex${i}`, f)} at={16} color={INK} width={4} />)}
      <Draw d="M 150 760 C 160 1060, 250 1260, 420 1400" at={32} len={9} out={39} color={LIME} width={8} />
      {cards.map((c, i) => (
        <At key={i} x={c.x} y={c.y + Math.sin((f + i * 20) / 16) * 9} style={{ rotate: `${c.r}deg` }}>
          <In at={c.at} mode="pop" len={10}><Photo data={data} i={i} w={c.w} h={c.h} label={labels[i]} /></In>
        </At>
      ))}
      <AbsoluteFill style={{ background: "#fff", opacity: 1 - go(f, 0, 9) }} />
    </Cut>
  );
};

const Typed2: React.FC<{ y: number; at: number; text: string }> = ({ y, at, text }) => <Serif y={y} size={64} at={at} typed>{text}</Serif>;

const Phone: React.FC<{ w: number; h: number; children: React.ReactNode }> = ({ w, h, children }) => (
  <div style={{ width: w, height: h, borderRadius: w * 0.16, background: "#0d0d0f", padding: 15, boxSizing: "border-box", boxShadow: "0 40px 70px rgba(40,25,50,0.32)", position: "relative" }}>
    <div style={{ width: "100%", height: "100%", borderRadius: w * 0.135, overflow: "hidden", background: "#fff", position: "relative" }}>{children}</div>
    <div style={{ position: "absolute", top: 28, left: "35%", width: "30%", height: 36, borderRadius: 20, background: "#0d0d0f" }} />
  </div>
);

const Profile: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const circles = many(data, "highlights", ["Results", "Services", "FAQs", "Team"]);
  return (
    <Cut frames={frames} enter="whip" exit="defocus" len={7}>
      <Stage />
      <Serif y={272} size={58} at={6}>{say(data, "lead", "they check your")}</Serif>
      <Big y={362} size={170} at={8}>{say(data, "hero", "Profile")}</Big>
      <Serif y={468} size={56} at={22} typed>{say(data, "tail", "first, before they book")}</Serif>
      <At y={1012}>
        <In at={0} mode="up">
          <Phone w={545} h={1020}>
            <div style={{ padding: "84px 26px 0" }}>
              <T font="InterTight" size={26} weight={700} color={INK}>{say(data, "handle", "your.studio")}</T>
              <div style={{ display: "flex", alignItems: "center", gap: 30, marginTop: 14 }}>
                <div style={{ width: 118, height: 118, borderRadius: 60, background: "linear-gradient(140deg,#d9c3df,#9b86b4)" }} />
                {["Posts", "Followers", "Following"].map((s) => (
                  <div key={s} style={{ textAlign: "center" }}>
                    <div style={{ width: 54, height: 18, borderRadius: 9, background: INK, margin: "0 auto 8px" }} />
                    <T font="InterTight" size={19} weight={500} color="#777">{s}</T>
                  </div>
                ))}
              </div>
              {[300, 390].map((w) => <div key={w} style={{ width: w, height: 13, borderRadius: 7, background: "#c9c3cc", marginTop: 16 }} />)}
              <div style={{ height: 48, borderRadius: 12, background: "#b49ec2", marginTop: 18 }} />
              <div style={{ display: "flex", gap: 26, marginTop: 20 }}>
                {circles.slice(0, 4).map((c, i) => (
                  <In key={i} at={14 + i * 5} mode="pop">
                    <div style={{ textAlign: "center" }}>
                      <div style={{ width: 92, height: 92, borderRadius: 50, overflow: "hidden", border: "3px solid #d5cbd9" }}><Media src={picture(data, i)} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
                      <T font="InterTight" size={18} weight={500} color={INK}>{c}</T>
                    </div>
                  </In>
                ))}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, marginTop: 22 }}>
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} style={{ height: 122, overflow: "hidden", opacity: go(f, 12 + i * 3, 7) }}><Media src={picture(data, i)} empty={`hsl(${290 + i * 9} 22% ${68 + (i % 3) * 8}%)`} style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(1 + (i % 3) * 0.25) }} /></div>
              ))}
            </div>
          </Phone>
        </In>
      </At>
      <At x={850} y={650}><In at={24} mode="left"><Pill icon="check" text={say(data, "tagA", "Profile visit")} size={28} /></In></At>
      <At x={232} y={1075}><In at={32} mode="right"><Pill icon="bookmark" text={say(data, "tagB", "Saved")} size={28} /></In></At>
    </Cut>
  );
};

const Tiles: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const labels = many(data, "tiles", ["Results", "Services", "Who helps you?"]);
  const quote = say(data, "review", "Sample review");
  // Cards circle at waist height; the far half passes behind the person.
  const ring = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + f * 0.036;
    const depth = Math.cos(a);
    const appear = go(f, 8 + i * 2, 12);
    return { i, depth, x: 540 + Math.sin(a) * 390 * appear, y: 1420 + depth * 45, s: (0.72 + 0.28 * ((depth + 1) / 2)) * appear };
  }).sort((a, b) => a.depth - b.depth);
  const draw = (c: (typeof ring)[number]) => (
    <At key={c.i} x={c.x} y={c.y} style={{ scale: String(c.s), opacity: Math.min(1, c.s * 1.4) }}>
      {c.i % 3 === 1 ? (
        <div style={{ width: 200, height: 270, borderRadius: 26, background: "#fff", padding: 22, boxSizing: "border-box", boxShadow: "0 24px 40px rgba(50,30,60,0.25)", whiteSpace: "normal" }}>
          <div style={{ background: LIME, borderRadius: 20, padding: "4px 10px", fontSize: 24, display: "inline-block", color: INK }}>★★★★★</div>
          <div style={{ marginTop: 20 }}><T font="InstrumentSerif" italic size={40} weight={400} color={INK} style={{ whiteSpace: "normal" }}>{quote}</T></div>
        </div>
      ) : (
        <Photo data={data} i={c.i} w={215} h={285} />
      )}
    </At>
  );
  return (
    <Cut frames={frames} enter="defocus" len={9}>
      <Stage />
      {ring.filter((c) => c.depth < 0).map(draw)}
      <Person data={data} box={box(540, 700)} />
      {ring.filter((c) => c.depth >= 0).map(draw)}
      <Serif y={276} size={60} at={8} typed>{say(data, "lead", "they want to see")}</Serif>
      {labels.slice(0, 3).map((l, i) => (
        <At key={i} x={322 + i * 218} y={432}>
          <In at={6 + i * 6} mode="pop" len={10}>
            <div style={{ width: 188, height: 200, borderRadius: 38, background: `linear-gradient(150deg, #DCFF4F, ${LIME})`, boxShadow: "0 22px 40px rgba(110,160,0,0.28)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20 }}>
              <div style={{ width: 76, height: 76, borderRadius: 22, background: INK, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name={["spark", "bolt", "chat"][i]} size={46} color="#fff" /></div>
              <T font="InterTight" size={29} weight={700} color={INK} fit={166}>{l}</T>
            </div>
          </In>
        </At>
      ))}
    </Cut>
  );
};

const Who: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" exit="whip" len={6}>
      <Stage />
      <Person data={data} box={{ x: 325, top: 790, width: 660, bottom: 1920 }} />
      <At x={815} y={450} style={{ rotate: "5deg" }}>
        <In at={2} mode="pop" len={11}>
          <div style={{ position: "relative" }}>
            <div style={{ filter: "blur(9px)" }}><Photo data={data} i={0} w={270} h={340} /></div>
            <At x={135} y={170}><T font="InterTight" size={200} weight={800} color={INK}>?</T></At>
          </div>
        </In>
      </At>
      <At x={800} y={632}><In at={12} mode="up"><Pill icon="check" text={say(data, "tag", "Your specialist")} size={28} /></In></At>
      <Serif x={556} y={700} size={56} at={18} left>{say(data, "lead", "most importantly,")}</Serif>
      <At x={555} y={795} style={{ translate: "0 -50%" }}><In at={32} len={9} mode="shrink"><T font="InterTight" size={170} weight={800} track={-0.055} color={INK} fit={470}>{say(data, "hero", "Who?")}</T></In></At>
      <Serif x={560} y={888} size={50} at={46} typed left>{say(data, "tail", "is actually helping them")}</Serif>
      <AbsoluteFill style={{ opacity: 0 * f }} />
    </Cut>
  );
};

const Wall: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const words = many(data, "wall", ["BOOK NOW", "LIMITED OFFER", "NEW DEAL"]);
  const grey = go(f, 104, 16);
  const gone = go(f, frames - 12, 12, io);
  return (
    <Cut frames={frames} enter="whip" len={7}>
      <Stage />
      <AbsoluteFill style={{ top: 560, height: 1190, overflow: "hidden", filter: `grayscale(${grey})`, opacity: 1 - gone, maskImage: "linear-gradient(180deg, transparent, #000 12%, #000 82%, transparent)" }}>
        {[0, 1, 2].map((col) => (
          <div key={col} style={{ position: "absolute", left: col * 362 - 3, top: -900 + (col === 1 ? -1 : 1) * f * 5.2 + col * 130, width: 354 }}>
            {Array.from({ length: 11 }, (_, i) => {
              const isText = (i + col) % 3 === 1;
              return (
                <div key={i} style={{ height: 290, marginBottom: 8, overflow: "hidden", background: ["#E4D3EA", "#F1E6EA", "#DCCBE4"][(i + col) % 3], display: "flex", alignItems: "center", justifyContent: "center", filter: "blur(1.2px)" }}>
                  {isText ? <T font="InstrumentSerif" size={76} weight={400} italic color="#4a3350" style={{ whiteSpace: "normal", textAlign: "center", width: 260 }}>{words[(i + col) % words.length]}</T> : <Media src={picture(data, i + col)} empty="linear-gradient(160deg,#e8c1b6,#c79a92)" style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(1.2 + rnd(`w${i}${col}`) * 0.8) }} />}
                </div>
              );
            })}
          </div>
        ))}
      </AbsoluteFill>
      <div style={{ opacity: 1 - gone, filter: gone ? `blur(${gone * 12}px)` : undefined }}>
        <Serif y={272} size={58} at={4} typed>{say(data, "lead", "before and afters, promos")}</Serif>
        <Big y={412} size={160} at={62} fit={420}>{say(data, "hero", "Same")}</Big>
        <Draw d={blob(540, 408, 215, 0.05, "same", 0).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_m, x, y) => `${x} ${408 + (Number(y) - 408) * 0.46}`)} at={72} len={12} color={INK} width={5} />
        <Serif y={512} size={54} at={86} typed>{say(data, "tail", "as everyone else")}</Serif>
      </div>
      <At y={1470}><In at={104} mode="pop" out={frames - 12}><Pill icon="cross" text={say(data, "tag", "Scrolled past")} size={30} /></In></At>
    </Cut>
  );
};

const NameCard: React.FC<{ data: ShotData; i: number; name: string; note: string }> = ({ data, i, name, note }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, background: "#fff", borderRadius: 26, padding: "18px 30px 18px 18px", boxShadow: "0 22px 40px rgba(50,30,60,0.2)" }}>
    <div style={{ width: 82, height: 82, borderRadius: 42, overflow: "hidden", border: `4px solid ${LIME}` }}><Media src={picture(data, i)} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>
    <div style={{ display: "flex", flexDirection: "column" }}>
      <T font="InterTight" size={31} weight={700} color={INK}>{name}</T>
      <T font="InterTight" size={22} weight={500} color="#7a727e">{note}</T>
    </div>
  </div>
);

const Connect: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const names = many(data, "names", ["New lead", "Past client", "Referral"]);
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={7}>
      <Stage />
      <Person data={data} box={{ x: 690, top: 730, width: 700, bottom: 1920 }} />
      <At x={72} y={400} style={{ translate: "0 -50%" }}>
        <In at={2} mode="up">
          <div style={{ width: 450, background: "#fff", borderRadius: 22, padding: "16px 24px", boxShadow: "0 18px 34px rgba(50,30,60,0.18)" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><T font="InterTight" size={28} weight={700} color={INK}>{say(data, "meter", "Connection")}</T></div>
            <div style={{ height: 18, borderRadius: 9, background: INK, marginTop: 12, overflow: "hidden" }}><div style={{ height: "100%", width: `${kf(f, [10, 40], [1, 9])}%`, background: LIME }} /></div>
          </div>
        </In>
      </At>
      <Serif x={78} y={505} size={52} at={8} typed left>{say(data, "lead", "you're missing a chance to")}</Serif>
      <Big x={68} y={598} size={170} at={18} left fit={560}>{say(data, "hero", "Connect")}</Big>
      <Serif x={80} y={692} size={50} at={30} typed left>{say(data, "tail", "with new people")}</Serif>
      <Draw d="M 78 735 C 220 712, 360 742, 520 722" at={40} len={9} color={INK} width={8} />
      {[{ x: 868, y: 478, at: 26 }, { x: 300, y: 878, at: 34 }, { x: 215, y: 1130, at: 42 }].map((c, i) => (
        <At key={i} x={c.x} y={c.y + Math.sin((f + i * 30) / 15) * 8}><In at={c.at} mode={i ? "right" : "left"}><NameCard data={data} i={i} name={names[i]} note={say(data, "note", "Sample profile")} /></In></At>
      ))}
    </Cut>
  );
};

const Reel: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const pills = many(data, "pills", ["FAQs", "Services", "Results"]);
  const comments = many(data, "comments", ["How long does it take?", "Just booked!", "Thank you, so clear", "Saving this"]);
  const heart = go(f, 66, 8);
  return (
    <Cut frames={frames} enter="defocus" exit="whip" len={7}>
      <Stage />
      <Serif y={272} size={58} at={6} typed>{say(data, "lead", "start creating")}</Serif>
      <Big y={362} size={170} at={10}>{say(data, "hero", "Videos")}</Big>
      <Serif y={462} size={54} at={22} typed>{say(data, "tail", "that answer real questions")}</Serif>
      <At y={955}>
        <In at={0} mode="up">
          <Phone w={520} h={915}>
            <Media src={data.media?.footage} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.4), transparent 22%, transparent 52%, rgba(0,0,0,0.75))" }} />
            <div style={{ position: "absolute", left: 30, top: 80 }}><T font="InterTight" size={36} weight={800}>Reels</T></div>
            {["♥", "💬", "➤"].map((s, i) => <div key={i} style={{ position: "absolute", right: 24, top: 500 + i * 80, fontSize: 40, color: i === 0 && f > 66 ? "#ff2d55" : "#fff" }}>{s}</div>)}
            {comments.map((c, i) => (
              <div key={i} style={{ position: "absolute", left: 24, top: 640 + i * 44 - go(f, 70, 40) * 40, opacity: go(f, 48 + i * 12, 8), background: "rgba(0,0,0,0.45)", borderRadius: 20, padding: "5px 18px" }}><T font="InterTight" size={21} weight={500}>{c}</T></div>
            ))}
            <div style={{ position: "absolute", left: 24, bottom: 42, display: "flex", alignItems: "center", gap: 12 }}><div style={{ width: 46, height: 46, borderRadius: 23, background: "#cbb6d6" }} /><T font="InterTight" size={24} weight={700}>{say(data, "handle", "your.studio")}</T></div>
          </Phone>
        </In>
      </At>
      <At y={890} style={{ rotate: "-4deg" }}><In at={26} mode="pop"><div style={{ background: LIME, borderRadius: 14, padding: "10px 24px" }}><T font="InterTight" size={44} weight={800} color={INK} fit={420}>{say(data, "sticker", "Does it hurt?")}</T></div></In></At>
      <At y={760} style={{ scale: String(back(heart)), opacity: heart * (1 - go(f, 82, 8)) }}><div style={{ fontSize: 230, color: "#fff" }}>♥</div></At>
      <At y={1480} style={{ display: "flex", gap: 22 }}>
        {pills.slice(0, 3).map((p, i) => <In key={i} at={34 + i * 5} mode="pop"><Pill icon={["chat", "bolt", "spark"][i]} text={p} size={29} /></In>)}
      </At>
    </Cut>
  );
};

const Specialist: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="whip" exit="defocus" len={7}>
      <Stage />
      <Person data={data} box={{ x: 330, top: 740, width: 660, bottom: 1920 }} />
      <At x={820} y={455} style={{ rotate: "4deg" }}><In at={3} mode="pop" len={11}><Photo data={data} i={1} w={272} h={345} /></In></At>
      <At x={815} y={640}><In at={10} mode="up"><Pill icon="check" text={say(data, "name", "Your expert")} size={27} /></In></At>
      <At x={668} y={755}>
        <In at={16} mode="left">
          <div style={{ width: 390, background: `linear-gradient(120deg, ${LIME} 45%, #EDFF9A ${kf(f, [20, 60], [30, 90])}%, ${LIME})`, borderRadius: 28, padding: "18px 30px", boxShadow: "0 22px 40px rgba(110,160,0,0.28)" }}>
            <T font="InterTight" size={26} weight={600} color={INK}>{say(data, "meter", "Experience")}</T>
            <div><T font="InterTight" size={82} weight={800} color={INK} fit={330}>{countUp(say(data, "count", "10+ yrs"), go(f, 18, 30))}</T></div>
          </div>
        </In>
      </At>
      <Serif x={690} y={855} size={52} at={22} left>{say(data, "lead", "introduce your")}</Serif>
      <Big x={540} y={925} size={150} at={26} left fit={500}>{say(data, "hero", "Specialist")}</Big>
      <Serif x={640} y={1010} size={50} at={44} typed left>{say(data, "tail", "and what to expect")}</Serif>
    </Cut>
  );
};

const Trust: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  const line = go(f, 8, 40, io);
  return (
    <Cut frames={frames} enter="defocus" exit="defocus" len={7}>
      <Stage />
      <Person data={data} box={{ x: 720, top: 740, width: 660, bottom: 1920 }} />
      <At x={395} y={490}>
        <In at={2} mode="up">
          <div style={{ width: 490, height: 245, borderRadius: 32, background: `linear-gradient(115deg, #101012 40%, #3a3b3e ${kf(f, [0, 60], [20, 85])}%, #101012 70%)`, boxShadow: "0 30px 54px rgba(30,20,40,0.35)", position: "relative" }}>
            <div style={{ position: "absolute", left: 30, top: 128 }}><T font="InterTight" size={27} weight={600}>{say(data, "chart", "Bookings · illustration")}</T></div>
            <svg width={490} height={245} style={{ position: "absolute", left: 0, top: 0 }}><path d="M 32 210 L 130 188 L 230 196 L 310 150 L 360 138 L 455 72" fill="none" stroke={LIME} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray={`${line} 2`} /></svg>
            <At x={405} y={150}><In at={44} mode="pop"><div style={{ background: "#fff", borderRadius: 30, padding: "6px 20px" }}><T font="InterTight" size={27} weight={800} color={INK}>{say(data, "badge", "↑ up")}</T></div></In></At>
          </div>
        </In>
      </At>
      <Serif x={400} y={655} size={48} at={14} typed>{say(data, "lead", "people need to feel at ease before they")}</Serif>
      <Big x={396} y={738} size={176} at={40} fit={560}>{say(data, "hero", "Trust")}</Big>
      <Serif x={398} y={828} size={50} at={52} typed>{say(data, "tail", "you with their time")}</Serif>
      <Draw d="M 285 868 C 350 852, 440 878, 520 860" at={66} len={9} color={INK} width={7} />
    </Cut>
  );
};

const Outro: React.FC<ShotProps> = ({ data, frames }) => {
  const f = useF();
  return (
    <Cut frames={frames} enter="defocus" len={7}>
      <Stage />
      <Person data={data} box={box(540, 720)} />
      <Serif y={296} size={58} at={6}>{say(data, "lead", "upgrade your")}</Serif>
      <Big y={384} size={176} at={10}>{say(data, "hero", "Profile")}</Big>
      <Serif y={496} size={54} at={22} typed>{say(data, "tail", "with content that builds trust")}</Serif>
      <At y={1470}>
        <In at={34} mode="pop">
          <div style={{ width: kf(f, [34, 50], [90, 520]), height: 128, borderRadius: 70, background: `linear-gradient(100deg, #EEFF7A, ${LIME} 40%)`, boxShadow: "0 24px 46px rgba(110,160,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            <div style={{ opacity: go(f, 46, 6) }}><T font="InterTight" size={52} weight={800} color={INK} fit={460}>{say(data, "button", "Book a call")}</T></div>
          </div>
        </In>
      </At>
    </Cut>
  );
};

export const lime: Record<string, ShotDef> = {
  "lime/hook": { C: Hook, seconds: 108 / 30 },
  "lime/profile": { C: Profile, seconds: 64 / 30 },
  "lime/tiles": { C: Tiles, seconds: 86 / 30 },
  "lime/who": { C: Who, seconds: 74 / 30 },
  "lime/wall": { C: Wall, seconds: 158 / 30 },
  "lime/connect": { C: Connect, seconds: 72 / 30 },
  "lime/reel": { C: Reel, seconds: 128 / 30 },
  "lime/specialist": { C: Specialist, seconds: 114 / 30 },
  "lime/trust": { C: Trust, seconds: 91 / 30 },
  "lime/outro": { C: Outro, seconds: 59 / 30 },
};
