"use client";

/* Simple line icons on a 24-unit box, the same set the Android renderers draw (Icons.java) */

type C = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export function drawIcon(c: C, name: string, x: number, y: number, s: number, color: string) {
  const u = s / 24;
  c.save();
  c.translate(x, y);
  c.scale(u, u);
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 2;
  c.lineCap = "round";
  c.lineJoin = "round";
  let P = new Path2D();
  const stroke = (p: Path2D) => c.stroke(p);
  const line = (a: number, b: number, d: number, e: number) => {
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(d, e);
    c.stroke();
  };
  const circle = (cx: number, cy: number, r: number, fill = false) => {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    if (fill) c.fill();
    else c.stroke();
  };
  const rr = (l: number, t: number, r: number, b: number, rad: number) => {
    c.beginPath();
    c.roundRect(l, t, r - l, b - t, rad);
    c.stroke();
  };
  // Android arcs: oval box, start and sweep in degrees
  const arc = (box: number[], start: number, sweep: number, _center = false) => {
    void _center;
    const [l, t, r, b] = box;
    c.beginPath();
    c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, (start * Math.PI) / 180, ((start + sweep) * Math.PI) / 180);
    c.stroke();
  };
  const oval = (box: number[]) => arc(box, 0, 360);
  const star4 = (cx: number, cy: number, s: number) => {
    const p = new Path2D();
    p.moveTo(cx, cy - s);
    p.quadraticCurveTo(cx, cy, cx + s, cy);
    p.quadraticCurveTo(cx, cy, cx, cy + s);
    p.quadraticCurveTo(cx, cy, cx - s, cy);
    p.quadraticCurveTo(cx, cy, cx, cy - s);
    c.stroke(p);
  };
  switch (name) {
    case "card": { rr(2, 5, 22, 19, 2.5); line(2, 10, 22, 10); line(6, 15, 10, 15); break; }
    case "chat": { P = new Path2D(); P.moveTo(4, 4); P.lineTo(20, 4); P.lineTo(20, 16); P.lineTo(9, 16); P.lineTo(4, 20); P.closePath(); stroke(P); break; }
    case "search": { circle(10, 10, 6.5); line(15, 15, 21, 21); break; }
    case "key": { circle(16, 8, 5); line(12.5, 11.5, 3, 21); line(6, 18, 8.5, 20.5); break; }
    case "sparkle": { star4(11, 11, 8); line(19, 17, 19, 23); line(16, 20, 22, 20); break; }
    case "download": { line(12, 3, 12, 15); line(7, 10, 12, 15); line(17, 10, 12, 15); line(5, 20, 19, 20); break; }
    case "upload": { line(12, 15, 12, 3); line(7, 8, 12, 3); line(17, 8, 12, 3); line(5, 20, 19, 20); break; }
    case "coffee": { rr(4, 9, 16, 20, 2); arc([14, 11, 20, 17], -90, 180, false); line(8, 3, 8, 6); line(12, 3, 12, 6); break; }
    case "food": { line(7, 3, 7, 21); line(4, 3, 4, 8); line(10, 3, 10, 8); arc([4, 4, 10, 11], 0, 180, false); line(17, 3, 17, 21); arc([14, 3, 20, 13], 180, 180, false); break; }
    case "users": { circle(9, 8, 3.5); arc([3, 14, 15, 26], 180, 180, false); circle(17, 9, 3); arc([14, 15, 22, 25], 200, 140, false); break; }
    case "phone": { rr(6, 2, 18, 22, 3); line(10, 19, 14, 19); break; }
    case "rupee": { line(6, 4, 18, 4); line(6, 9, 18, 9); arc([2, 4, 14, 14], -90, 180, false); line(8, 14, 16, 21); break; }
    case "dollar": { line(12, 2, 12, 22); P = new Path2D(); P.moveTo(17, 7); P.bezierCurveTo(15, 4, 7, 4, 7, 8.5); P.bezierCurveTo(7, 13, 17, 11, 17, 15.5); P.bezierCurveTo(17, 20, 9, 20, 7, 17); stroke(P); break; }
    case "chart": { line(4, 20, 20, 20); line(7, 20, 7, 13); line(12, 20, 12, 8); line(17, 20, 17, 4); break; }
    case "check": { line(4, 12.5, 9.5, 18); line(9.5, 18, 20, 6); break; }
    case "cross": { line(5, 5, 19, 19); line(19, 5, 5, 19); break; }
    case "calendar": { rr(3, 5, 21, 21, 2.5); line(3, 10, 21, 10); line(8, 3, 8, 7); line(16, 3, 16, 7); break; }
    case "link": { rr(2, 9, 13, 16, 3.5); rr(11, 8, 22, 15, 3.5); break; }
    case "plus": { line(12, 4, 12, 20); line(4, 12, 20, 12); break; }
    case "grid": { rr(3, 3, 10.5, 10.5, 1.5); rr(13.5, 3, 21, 10.5, 1.5); rr(3, 13.5, 10.5, 21, 1.5); rr(13.5, 13.5, 21, 21, 1.5); break; }
    case "doc": { rr(5, 2, 19, 22, 2); line(9, 9, 15, 9); line(9, 13, 15, 13); line(9, 17, 13, 17); break; }
    case "copy": { rr(8, 8, 21, 21, 2); P = new Path2D(); P.moveTo(4, 16); P.lineTo(4, 4); P.lineTo(16, 4); stroke(P); break; }
    case "clock": { circle(12, 12, 9); line(12, 7, 12, 12); line(12, 12, 16, 14); break; }
    case "rocket": { P = new Path2D(); P.moveTo(12, 2); P.bezierCurveTo(17, 6, 17, 13, 15, 17); P.lineTo(9, 17); P.bezierCurveTo(7, 13, 7, 6, 12, 2); stroke(P); circle(12, 9, 2); line(10, 20, 10, 22); line(14, 20, 14, 22); break; }
    case "globe": { circle(12, 12, 9); line(3, 12, 21, 12); oval([8, 3, 16, 21]); break; }
    case "lock": { rr(5, 10, 19, 21, 2); arc([8, 3, 16, 13], 180, 180, false); break; }
    case "mic": { rr(9, 2, 15, 14, 3); arc([5, 7, 19, 17], 0, 180, false); line(12, 17, 12, 21); break; }
    case "video": { rr(2, 6, 16, 18, 2); P = new Path2D(); P.moveTo(16, 10); P.lineTo(22, 7); P.lineTo(22, 17); P.lineTo(16, 14); stroke(P); break; }
    case "bulb": { circle(12, 9, 6); line(9, 17, 15, 17); line(10, 20, 14, 20); break; }
    case "target": { circle(12, 12, 9); circle(12, 12, 5); circle(12, 12, 1.5, true); break; }
    case "heart": { P = new Path2D(); P.moveTo(12, 20); P.bezierCurveTo(2, 13, 4, 4, 12, 8); P.bezierCurveTo(20, 4, 22, 13, 12, 20); stroke(P); break; }
    case "star": { star4(12, 12, 9); break; }
    case "bell": { P = new Path2D(); P.moveTo(5, 17); P.bezierCurveTo(7, 14, 6, 5, 12, 5); P.bezierCurveTo(18, 5, 17, 14, 19, 17); P.closePath(); stroke(P); line(10, 20, 14, 20); break; }
    case "code": { line(8, 7, 3, 12); line(3, 12, 8, 17); line(16, 7, 21, 12); line(21, 12, 16, 17); break; }
    case "gift": { rr(3, 9, 21, 21, 2); line(12, 9, 12, 21); line(3, 13, 21, 13); circle(9.5, 6.5, 2.5); circle(14.5, 6.5, 2.5); break; }
    case "home": { P = new Path2D(); P.moveTo(3, 11); P.lineTo(12, 3); P.lineTo(21, 11); stroke(P); rr(6, 10, 18, 21, 1); break; }
    case "trend": { P = new Path2D(); P.moveTo(3, 18); P.lineTo(9, 12); P.lineTo(13, 15); P.lineTo(21, 6); stroke(P); P = new Path2D(); P.moveTo(15, 6); P.lineTo(21, 6); P.lineTo(21, 12); stroke(P); break; }
    case "play": { P = new Path2D(); P.moveTo(7, 4); P.lineTo(20, 12); P.lineTo(7, 20); P.closePath(); stroke(P); break; }
    case "eye": { P = new Path2D(); P.moveTo(2, 12); P.quadraticCurveTo(12, 2, 22, 12); P.quadraticCurveTo(12, 22, 2, 12); stroke(P); circle(12, 12, 3.2); break; }
    case "share": { circle(18, 5, 2.8); circle(6, 12, 2.8); circle(18, 19, 2.8); line(8.5, 10.7, 15.5, 6.3); line(8.5, 13.3, 15.5, 17.7); break; }
    case "bookmark": { P = new Path2D(); P.moveTo(6, 3); P.lineTo(18, 3); P.lineTo(18, 21); P.lineTo(12, 16); P.lineTo(6, 21); P.closePath(); stroke(P); break; }
    case "scissors": { circle(6, 18, 3); circle(18, 18, 3); line(8, 16, 17, 3); line(16, 16, 7, 3); break; }
    case "hash": { line(9, 3, 7, 21); line(17, 3, 15, 21); line(4, 9, 21, 9); line(3, 15, 20, 15); break; }
    case "bolt": { P = new Path2D(); P.moveTo(13, 2); P.lineTo(5, 14); P.lineTo(12, 14); P.lineTo(11, 22); P.lineTo(19, 10); P.lineTo(12, 10); P.closePath(); stroke(P); break; }
    case "wallet": { rr(3, 6, 21, 20, 2.5); P = new Path2D(); P.moveTo(15, 11); P.lineTo(21, 11); P.lineTo(21, 15); P.lineTo(15, 15); P.closePath(); stroke(P); line(5, 6, 16, 3); break; }
    case "shield": { P = new Path2D(); P.moveTo(12, 2); P.lineTo(20, 5); P.bezierCurveTo(20, 13, 17, 18, 12, 22); P.bezierCurveTo(7, 18, 4, 13, 4, 5); P.closePath(); stroke(P); break; }
    default:
      star4(12, 12, 8);
  }
  void P;
  c.restore();
}
