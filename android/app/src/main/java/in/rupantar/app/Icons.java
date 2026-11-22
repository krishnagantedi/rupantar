package in.rupantar.app;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/** Simple line icons, drawn on a size x size box (shared by the AI video renderers) */
final class Icons {
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF r = new RectF();

    Icons() {
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
    }

    void draw(Canvas c, String name, float x, float y, float s, int color) {
        stroke.setColor(color);
        p.setColor(color);
        float u = s / 24f;
        c.save();
        c.translate(x, y);
        c.scale(u, u);
        stroke.setStrokeWidth(2f);
        switch (name == null ? "" : name) {
            case "card": rr(c, 2, 5, 22, 19, 2.5f); c.drawLine(2, 10, 22, 10, stroke); c.drawLine(6, 15, 10, 15, stroke); break;
            case "chat": path.reset(); path.moveTo(4, 4); path.lineTo(20, 4); path.lineTo(20, 16); path.lineTo(9, 16); path.lineTo(4, 20); path.close(); c.drawPath(path, stroke); break;
            case "search": c.drawCircle(10, 10, 6.5f, stroke); c.drawLine(15, 15, 21, 21, stroke); break;
            case "key": c.drawCircle(16, 8, 5, stroke); c.drawLine(12.5f, 11.5f, 3, 21, stroke); c.drawLine(6, 18, 8.5f, 20.5f, stroke); break;
            case "sparkle": star4(c, 11, 11, 8); c.drawLine(19, 17, 19, 23, stroke); c.drawLine(16, 20, 22, 20, stroke); break;
            case "download": c.drawLine(12, 3, 12, 15, stroke); c.drawLine(7, 10, 12, 15, stroke); c.drawLine(17, 10, 12, 15, stroke); c.drawLine(5, 20, 19, 20, stroke); break;
            case "upload": c.drawLine(12, 15, 12, 3, stroke); c.drawLine(7, 8, 12, 3, stroke); c.drawLine(17, 8, 12, 3, stroke); c.drawLine(5, 20, 19, 20, stroke); break;
            case "coffee": rr(c, 4, 9, 16, 20, 2); c.drawArc(new RectF(14, 11, 20, 17), -90, 180, false, stroke); c.drawLine(8, 3, 8, 6, stroke); c.drawLine(12, 3, 12, 6, stroke); break;
            case "food": c.drawLine(7, 3, 7, 21, stroke); c.drawLine(4, 3, 4, 8, stroke); c.drawLine(10, 3, 10, 8, stroke); c.drawArc(new RectF(4, 4, 10, 11), 0, 180, false, stroke); c.drawLine(17, 3, 17, 21, stroke); c.drawArc(new RectF(14, 3, 20, 13), 180, 180, false, stroke); break;
            case "users": c.drawCircle(9, 8, 3.5f, stroke); c.drawArc(new RectF(3, 14, 15, 26), 180, 180, false, stroke); c.drawCircle(17, 9, 3, stroke); c.drawArc(new RectF(14, 15, 22, 25), 200, 140, false, stroke); break;
            case "phone": rr(c, 6, 2, 18, 22, 3); c.drawLine(10, 19, 14, 19, stroke); break;
            case "rupee": c.drawLine(6, 4, 18, 4, stroke); c.drawLine(6, 9, 18, 9, stroke); c.drawArc(new RectF(2, 4, 14, 14), -90, 180, false, stroke); c.drawLine(8, 14, 16, 21, stroke); break;
            case "dollar": c.drawLine(12, 2, 12, 22, stroke); path.reset(); path.moveTo(17, 7); path.cubicTo(15, 4, 7, 4, 7, 8.5f); path.cubicTo(7, 13, 17, 11, 17, 15.5f); path.cubicTo(17, 20, 9, 20, 7, 17); c.drawPath(path, stroke); break;
            case "chart": c.drawLine(4, 20, 20, 20, stroke); c.drawLine(7, 20, 7, 13, stroke); c.drawLine(12, 20, 12, 8, stroke); c.drawLine(17, 20, 17, 4, stroke); break;
            case "check": c.drawLine(4, 12.5f, 9.5f, 18, stroke); c.drawLine(9.5f, 18, 20, 6, stroke); break;
            case "cross": c.drawLine(5, 5, 19, 19, stroke); c.drawLine(19, 5, 5, 19, stroke); break;
            case "calendar": rr(c, 3, 5, 21, 21, 2.5f); c.drawLine(3, 10, 21, 10, stroke); c.drawLine(8, 3, 8, 7, stroke); c.drawLine(16, 3, 16, 7, stroke); break;
            case "link": rr(c, 2, 9, 13, 16, 3.5f); rr(c, 11, 8, 22, 15, 3.5f); break;
            case "plus": c.drawLine(12, 4, 12, 20, stroke); c.drawLine(4, 12, 20, 12, stroke); break;
            case "grid": rr(c, 3, 3, 10.5f, 10.5f, 1.5f); rr(c, 13.5f, 3, 21, 10.5f, 1.5f); rr(c, 3, 13.5f, 10.5f, 21, 1.5f); rr(c, 13.5f, 13.5f, 21, 21, 1.5f); break;
            case "doc": rr(c, 5, 2, 19, 22, 2); c.drawLine(9, 9, 15, 9, stroke); c.drawLine(9, 13, 15, 13, stroke); c.drawLine(9, 17, 13, 17, stroke); break;
            case "copy": rr(c, 8, 8, 21, 21, 2); path.reset(); path.moveTo(4, 16); path.lineTo(4, 4); path.lineTo(16, 4); c.drawPath(path, stroke); break;
            case "clock": c.drawCircle(12, 12, 9, stroke); c.drawLine(12, 7, 12, 12, stroke); c.drawLine(12, 12, 16, 14, stroke); break;
            case "rocket": path.reset(); path.moveTo(12, 2); path.cubicTo(17, 6, 17, 13, 15, 17); path.lineTo(9, 17); path.cubicTo(7, 13, 7, 6, 12, 2); c.drawPath(path, stroke); c.drawCircle(12, 9, 2, stroke); c.drawLine(10, 20, 10, 22, stroke); c.drawLine(14, 20, 14, 22, stroke); break;
            case "globe": c.drawCircle(12, 12, 9, stroke); c.drawLine(3, 12, 21, 12, stroke); c.drawOval(new RectF(8, 3, 16, 21), stroke); break;
            case "lock": rr(c, 5, 10, 19, 21, 2); c.drawArc(new RectF(8, 3, 16, 13), 180, 180, false, stroke); break;
            case "mic": rr(c, 9, 2, 15, 14, 3); c.drawArc(new RectF(5, 7, 19, 17), 0, 180, false, stroke); c.drawLine(12, 17, 12, 21, stroke); break;
            case "video": rr(c, 2, 6, 16, 18, 2); path.reset(); path.moveTo(16, 10); path.lineTo(22, 7); path.lineTo(22, 17); path.lineTo(16, 14); c.drawPath(path, stroke); break;
            case "bulb": c.drawCircle(12, 9, 6, stroke); c.drawLine(9, 17, 15, 17, stroke); c.drawLine(10, 20, 14, 20, stroke); break;
            case "target": c.drawCircle(12, 12, 9, stroke); c.drawCircle(12, 12, 5, stroke); c.drawCircle(12, 12, 1.5f, p); break;
            case "heart": path.reset(); path.moveTo(12, 20); path.cubicTo(2, 13, 4, 4, 12, 8); path.cubicTo(20, 4, 22, 13, 12, 20); c.drawPath(path, stroke); break;
            case "star": star4(c, 12, 12, 9); break;
            case "bell": path.reset(); path.moveTo(5, 17); path.cubicTo(7, 14, 6, 5, 12, 5); path.cubicTo(18, 5, 17, 14, 19, 17); path.close(); c.drawPath(path, stroke); c.drawLine(10, 20, 14, 20, stroke); break;
            case "code": c.drawLine(8, 7, 3, 12, stroke); c.drawLine(3, 12, 8, 17, stroke); c.drawLine(16, 7, 21, 12, stroke); c.drawLine(21, 12, 16, 17, stroke); break;
            case "gift": rr(c, 3, 9, 21, 21, 2); c.drawLine(12, 9, 12, 21, stroke); c.drawLine(3, 13, 21, 13, stroke); c.drawCircle(9.5f, 6.5f, 2.5f, stroke); c.drawCircle(14.5f, 6.5f, 2.5f, stroke); break;
            case "home": path.reset(); path.moveTo(3, 11); path.lineTo(12, 3); path.lineTo(21, 11); c.drawPath(path, stroke); rr(c, 6, 10, 18, 21, 1); break;
            case "trend": path.reset(); path.moveTo(3, 18); path.lineTo(9, 12); path.lineTo(13, 15); path.lineTo(21, 6); c.drawPath(path, stroke); path.reset(); path.moveTo(15, 6); path.lineTo(21, 6); path.lineTo(21, 12); c.drawPath(path, stroke); break;
            case "play": path.reset(); path.moveTo(7, 4); path.lineTo(20, 12); path.lineTo(7, 20); path.close(); c.drawPath(path, stroke); break;
            case "eye": path.reset(); path.moveTo(2, 12); path.quadTo(12, 2, 22, 12); path.quadTo(12, 22, 2, 12); c.drawPath(path, stroke); c.drawCircle(12, 12, 3.2f, stroke); break;
            case "share": c.drawCircle(18, 5, 2.8f, stroke); c.drawCircle(6, 12, 2.8f, stroke); c.drawCircle(18, 19, 2.8f, stroke); c.drawLine(8.5f, 10.7f, 15.5f, 6.3f, stroke); c.drawLine(8.5f, 13.3f, 15.5f, 17.7f, stroke); break;
            case "bookmark": path.reset(); path.moveTo(6, 3); path.lineTo(18, 3); path.lineTo(18, 21); path.lineTo(12, 16); path.lineTo(6, 21); path.close(); c.drawPath(path, stroke); break;
            case "scissors": c.drawCircle(6, 18, 3, stroke); c.drawCircle(18, 18, 3, stroke); c.drawLine(8, 16, 17, 3, stroke); c.drawLine(16, 16, 7, 3, stroke); break;
            case "hash": c.drawLine(9, 3, 7, 21, stroke); c.drawLine(17, 3, 15, 21, stroke); c.drawLine(4, 9, 21, 9, stroke); c.drawLine(3, 15, 20, 15, stroke); break;
            case "bolt": path.reset(); path.moveTo(13, 2); path.lineTo(5, 14); path.lineTo(12, 14); path.lineTo(11, 22); path.lineTo(19, 10); path.lineTo(12, 10); path.close(); c.drawPath(path, stroke); break;
            case "wallet": rr(c, 3, 6, 21, 20, 2.5f); path.reset(); path.moveTo(15, 11); path.lineTo(21, 11); path.lineTo(21, 15); path.lineTo(15, 15); path.close(); c.drawPath(path, stroke); c.drawLine(5, 6, 16, 3, stroke); break;
            case "shield": path.reset(); path.moveTo(12, 2); path.lineTo(20, 5); path.cubicTo(20, 13, 17, 18, 12, 22); path.cubicTo(7, 18, 4, 13, 4, 5); path.close(); c.drawPath(path, stroke); break;
            default: star4(c, 12, 12, 8);
        }
        c.restore();
    }

    private void rr(Canvas c, float l, float t, float rgt, float b, float rad) {
        r.set(l, t, rgt, b);
        c.drawRoundRect(r, rad, rad, stroke);
    }

    private void star4(Canvas c, float cx, float cy, float s) {
        path.reset();
        path.moveTo(cx, cy - s);
        path.quadTo(cx, cy, cx + s, cy);
        path.quadTo(cx, cy, cx, cy + s);
        path.quadTo(cx, cy, cx - s, cy);
        path.quadTo(cx, cy, cx, cy - s);
        c.drawPath(path, stroke);
    }
}
