package com.bserc.reelmonster;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;

/** The in-app screen: today's count, time lost, last 7 days, and setup buttons. */
public class MainActivity extends Activity implements Store.Listener {
    private TextView big, lost, line, status;
    private WeekChart chart;
    private MonsterView monster;
    private Button startBtn, overlayBtn, a11yBtn;
    private RadioGroup levels;
    private float d;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        d = getResources().getDisplayMetrics().density;
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(20), dp(28), dp(20), dp(28));
        col.setBackgroundColor(0xFFFDF2F8);

        TextView title = text("Reel Monster", 26, true, 0xFF831843);
        col.addView(title);
        col.addView(text("It eats every reel you watch.", 14, false, 0xFF9D5C7D));

        LinearLayout card = card();
        LinearLayout top = new LinearLayout(this); top.setGravity(Gravity.CENTER_VERTICAL);
        monster = new MonsterView(this);
        top.addView(monster);
        LinearLayout nums = new LinearLayout(this); nums.setOrientation(LinearLayout.VERTICAL); nums.setPadding(dp(16), 0, 0, 0);
        nums.addView(text("Today", 14, false, 0xFF6B7280));
        big = text("0", 48, true, 0xFF111111); nums.addView(big);
        lost = text("", 15, false, 0xFF6B7280); nums.addView(lost);
        top.addView(nums);
        card.addView(top);
        chart = new WeekChart(this);
        card.addView(text("Last 7 days", 13, true, 0xFF6B7280));
        card.addView(chart, new LinearLayout.LayoutParams(-1, dp(140)));
        line = text("", 15, false, 0xFF831843);
        line.setPadding(dp(12), dp(10), dp(12), dp(10));
        GradientDrawable lb = new GradientDrawable(); lb.setColor(0xFFFCE7F3); lb.setCornerRadius(dp(12)); line.setBackground(lb);
        card.addView(line);
        col.addView(card);

        LinearLayout setup = card();
        setup.addView(text("Choose your level", 16, true, 0xFF111111));
        levels = new RadioGroup(this);
        RadioButton l1 = new RadioButton(this); l1.setText("Level 1 · Manual: tap the monster after each reel"); l1.setId(1);
        RadioButton l2 = new RadioButton(this); l2.setText("Level 2 · Automatic: it counts each new reel itself"); l2.setId(2);
        levels.addView(l1); levels.addView(l2);
        levels.check(Store.level(this));
        levels.setOnCheckedChangeListener((g, id) -> { Store.setLevel(this, id); refresh(); });
        setup.addView(levels);

        overlayBtn = button("1. Allow \"display over other apps\"", v ->
                startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))));
        a11yBtn = button("2. Turn on automatic counting (Accessibility → Reel Monster)", v ->
                startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        startBtn = button("Start the monster", v -> {
            if (!Settings.canDrawOverlays(this)) { overlayBtn.performClick(); return; }
            boolean run = !Store.running(this);
            Store.setRunning(this, run);
            Intent i = new Intent(this, BubbleService.class);
            if (run) startForegroundService(i); else stopService(i);
            refresh();
        });
        startBtn.setBackgroundColor(0xFFEC4899); startBtn.setTextColor(0xFFFFFFFF);
        setup.addView(overlayBtn); setup.addView(a11yBtn); setup.addView(startBtn);
        status = text("", 13, false, 0xFF6B7280); setup.addView(status);
        setup.addView(button("Reset today's count", v -> Store.resetToday(this)));
        col.addView(setup);
        col.addView(text("No internet, no login. Everything stays on this phone.", 12, false, 0xFF9CA3AF));

        ScrollView sv = new ScrollView(this); sv.addView(col);
        setContentView(sv);
    }

    @Override protected void onResume() { super.onResume(); Store.listen(this); refresh(); }
    @Override protected void onPause() { Store.unlisten(this); super.onPause(); }
    @Override public void onChanged() { runOnUiThread(this::refresh); }

    private void refresh() {
        int c = Store.today(this);
        big.setText(String.valueOf(c));
        lost.setText("reels · " + Store.timeLost(this, c));
        monster.setCount(c);
        chart.setData(Store.last7(this));
        line.setText(c == 0 ? "Nothing eaten yet today. Good human." : Store.line(c));
        boolean ov = Settings.canDrawOverlays(this), a11y = a11yOn();
        overlayBtn.setText((ov ? "✓ " : "1. ") + "Display over other apps " + (ov ? "allowed" : "(tap to allow)"));
        a11yBtn.setText((a11y ? "✓ " : "2. ") + "Automatic counting " + (a11y ? "is on" : "(Accessibility → Reel Monster)"));
        a11yBtn.setVisibility(Store.level(this) == 2 || a11y ? View.VISIBLE : View.GONE);
        startBtn.setText(Store.running(this) ? "Stop the monster" : "Start the monster");
        status.setText(Store.level(this) == 2 && !a11y ? "Level 2 needs automatic counting turned on (step 2)." :
                Store.running(this) ? "The monster is floating. Open Instagram or YouTube." : "");
    }
    private boolean a11yOn() {
        String s = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        return s != null && s.contains(getPackageName());
    }

    private int dp(float v) { return (int) (v * d); }
    private TextView text(String s, float size, boolean bold, int color) {
        TextView t = new TextView(this); t.setText(s); t.setTextSize(size); t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(4), 0, dp(4)); return t;
    }
    private Button button(String s, View.OnClickListener l) {
        Button b = new Button(this); b.setText(s); b.setAllCaps(false); b.setOnClickListener(l);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(8); b.setLayoutParams(p); return b;
    }
    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this); c.setOrientation(LinearLayout.VERTICAL); c.setPadding(dp(16), dp(16), dp(16), dp(16));
        GradientDrawable g = new GradientDrawable(); g.setColor(0xFFFFFFFF); g.setCornerRadius(dp(18)); c.setBackground(g);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2); p.topMargin = dp(16); c.setLayoutParams(p); return c;
    }

    /** Simple bar chart of the last 7 days. */
    static class WeekChart extends View {
        int[] data = new int[7];
        final Paint bar = new Paint(Paint.ANTI_ALIAS_FLAG), lbl = new Paint(Paint.ANTI_ALIAS_FLAG);
        WeekChart(Context c) { super(c); bar.setColor(0xFFEC4899); lbl.setColor(0xFF6B7280); lbl.setTextAlign(Paint.Align.CENTER); lbl.setTextSize(11 * c.getResources().getDisplayMetrics().density); }
        void setData(int[] d) { data = d; invalidate(); }
        @Override protected void onDraw(Canvas c) {
            int max = 1; for (int v : data) max = Math.max(max, v);
            float w = getWidth() / 7f, top = lbl.getTextSize() * 1.4f, bottom = getHeight() - lbl.getTextSize() * 1.6f;
            String[] names = {"", "", "", "", "", "", "Today"};
            java.util.Calendar cal = java.util.Calendar.getInstance();
            for (int i = 6; i >= 0; i--) { if (i < 6) names[i] = new java.text.SimpleDateFormat("EEE", java.util.Locale.US).format(cal.getTime()); cal.add(java.util.Calendar.DAY_OF_YEAR, -1); }
            for (int i = 0; i < 7; i++) {
                float h = (bottom - top) * data[i] / max, x = i * w;
                bar.setAlpha(i == 6 ? 255 : 150);
                c.drawRoundRect(new RectF(x + w * 0.18f, bottom - Math.max(h, 4), x + w * 0.82f, bottom), 8, 8, bar);
                c.drawText(String.valueOf(data[i]), x + w / 2, bottom - h - 6, lbl);
                c.drawText(names[i], x + w / 2, getHeight() - 4, lbl);
            }
        }
    }
}
