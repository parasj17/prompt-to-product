package com.bserc.reelmonster;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;

/** The pink monster: grows and changes face as the count rises. */
public class MonsterView extends View {
    private final Paint body = new Paint(Paint.ANTI_ALIAS_FLAG), white = new Paint(Paint.ANTI_ALIAS_FLAG), dark = new Paint(Paint.ANTI_ALIAS_FLAG),
            badge = new Paint(Paint.ANTI_ALIAS_FLAG), txt = new Paint(Paint.ANTI_ALIAS_FLAG), ring = new Paint(Paint.ANTI_ALIAS_FLAG);
    int count = 0;
    float chomp = 0f; // 0..1 mouth animation after a +1

    public MonsterView(Context c) {
        super(c);
        body.setColor(0xFFEC4899); white.setColor(0xFFFFFFFF); dark.setColor(0xFF111111);
        badge.setColor(0xFFFACC15); txt.setColor(0xFF111111); txt.setTextAlign(Paint.Align.CENTER); txt.setFakeBoldText(true);
        ring.setColor(0xFFFFFFFF); ring.setStyle(Paint.Style.STROKE);
    }
    public void setCount(int c) { count = c; requestLayout(); invalidate(); }

    /** Size in px: starts at 64dp and grows up to 120dp. */
    public int sizePx() { float d = getResources().getDisplayMetrics().density; return (int) ((64 + Math.min(count, 140) * 0.4f) * d); }

    @Override protected void onMeasure(int w, int h) { int s = sizePx(); setMeasuredDimension(s, s + s / 4); }

    @Override protected void onDraw(Canvas c) {
        float s = sizePx(), r = s * 0.42f, cx = s / 2f, cy = s / 2f + s * 0.05f;
        // colour shifts from pink to angry red as the count rises
        int t = Math.min(count, 100);
        body.setColor(0xFF000000 | (236 << 16) | ((72 - t * 40 / 100) << 8) | (153 - t * 90 / 100));
        ring.setStrokeWidth(s * 0.04f);
        c.drawCircle(cx, cy, r, body);
        c.drawCircle(cx, cy, r, ring);
        // horns after 30 reels
        if (count >= 30) {
            Path horn = new Path();
            horn.moveTo(cx - r * 0.7f, cy - r * 0.55f); horn.lineTo(cx - r * 0.95f, cy - r * 1.15f); horn.lineTo(cx - r * 0.35f, cy - r * 0.85f); horn.close();
            horn.moveTo(cx + r * 0.7f, cy - r * 0.55f); horn.lineTo(cx + r * 0.95f, cy - r * 1.15f); horn.lineTo(cx + r * 0.35f, cy - r * 0.85f); horn.close();
            c.drawPath(horn, body);
        }
        float ey = cy - r * 0.18f, ex = r * 0.36f, er = r * 0.22f;
        c.drawCircle(cx - ex, ey, er, white); c.drawCircle(cx + ex, ey, er, white);
        float look = count >= 60 ? -er * 0.3f : er * 0.15f; // dizzy eyes look up when very full
        c.drawCircle(cx - ex + er * 0.15f, ey + look, er * 0.5f, dark); c.drawCircle(cx + ex + er * 0.15f, ey + look, er * 0.5f, dark);
        // mouth: smile → big open chomp
        float mw = r * (0.35f + Math.min(count, 60) / 200f), mh = r * (0.12f + chomp * 0.3f + Math.min(count, 60) / 400f);
        c.drawOval(new RectF(cx - mw, cy + r * 0.3f - mh, cx + mw, cy + r * 0.3f + mh), dark);
        // count badge
        String n = String.valueOf(count);
        txt.setTextSize(s * 0.2f);
        float bw = Math.max(s * 0.34f, txt.measureText(n) + s * 0.16f), bh = s * 0.26f, bx = cx + r * 0.35f, by = cy + r * 0.62f;
        c.drawRoundRect(new RectF(bx - bw / 2, by, bx + bw / 2, by + bh), bh / 2, bh / 2, badge);
        c.drawText(n, bx, by + bh * 0.75f, txt);
    }
}
