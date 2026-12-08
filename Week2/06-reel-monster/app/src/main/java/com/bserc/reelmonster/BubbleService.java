package com.bserc.reelmonster;

import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Floats the monster over other apps ("display over other apps"). */
public class BubbleService extends Service implements Store.Listener {
    private WindowManager wm;
    private LinearLayout root;
    private MonsterView monster;
    private TextView speech;
    private WindowManager.LayoutParams lp;
    private final Handler h = new Handler(Looper.getMainLooper());
    private int lastCount = -1;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        startAsForeground();
        if (!Settings.canDrawOverlays(this)) { stopSelf(); return; }
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        float d = getResources().getDisplayMetrics().density;

        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        monster = new MonsterView(this);
        speech = new TextView(this);
        speech.setTextSize(13); speech.setTextColor(0xFF111111); speech.setMaxWidth((int) (200 * d));
        speech.setPadding((int) (10 * d), (int) (6 * d), (int) (10 * d), (int) (6 * d));
        GradientDrawable bg = new GradientDrawable(); bg.setColor(0xFFFFFFFF); bg.setCornerRadius(12 * d); speech.setBackground(bg);
        speech.setVisibility(View.GONE);
        root.addView(monster);
        root.addView(speech);

        lp = new WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START; lp.x = (int) (16 * d); lp.y = (int) (140 * d);
        wm.addView(root, lp);
        attachTouch();
        Store.listen(this);
        onChanged();
    }

    private void attachTouch() {
        root.setOnTouchListener(new View.OnTouchListener() {
            int sx, sy; float tx, ty; boolean moved;
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN: sx = lp.x; sy = lp.y; tx = e.getRawX(); ty = e.getRawY(); moved = false; return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (e.getRawX() - tx), dy = (int) (e.getRawY() - ty);
                        if (Math.abs(dx) + Math.abs(dy) > 12) moved = true;
                        if (moved) { lp.x = sx + dx; lp.y = sy + dy; wm.updateViewLayout(root, lp); }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            if (Store.level(BubbleService.this) == 1) Store.add(BubbleService.this, 1);
                            else say("Level 2: I count by myself! Switch to Level 1 to tap.");
                        }
                        return true;
                }
                return false;
            }
        });
    }

    /** Called whenever the count, level or foreground app changes. */
    @Override public void onChanged() {
        h.post(() -> {
            if (monster == null) return;
            int c = Store.today(this);
            monster.setCount(c);
            if (lastCount >= 0 && c > lastCount) {
                chomp();
                if (c % 5 == 0) say(Store.line(c));
                else if (c == 1) say(Store.level(this) == 1 ? "Tap me after every reel! +1" : "I'm watching. Nom.");
            }
            lastCount = c;
            // If automatic mode knows the foreground app, only show over Instagram / YouTube.
            String fg = Store.foregroundPkg;
            boolean known = !fg.isEmpty();
            boolean show = !known || fg.equals("com.instagram.android") || fg.equals("com.google.android.youtube");
            root.setVisibility(show ? View.VISIBLE : View.GONE);
            wm.updateViewLayout(root, lp);
        });
    }

    private void chomp() {
        ValueAnimator a = ValueAnimator.ofFloat(0f, 1f, 0f);
        a.setDuration(350);
        a.addUpdateListener(v -> { monster.chomp = (float) v.getAnimatedValue(); monster.invalidate(); });
        a.start();
    }
    private void say(String s) {
        speech.setText(s); speech.setVisibility(View.VISIBLE);
        wm.updateViewLayout(root, lp);
        h.removeCallbacksAndMessages("say");
        h.postAtTime(() -> { speech.setVisibility(View.GONE); wm.updateViewLayout(root, lp); }, "say", android.os.SystemClock.uptimeMillis() + 3500);
    }

    private void startAsForeground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("monster", "Reel Monster bubble", NotificationManager.IMPORTANCE_MIN));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "monster")
                .setSmallIcon(R.drawable.ic_monster).setContentTitle("Reel Monster is counting")
                .setContentText("Today: " + Store.today(this) + " reels").setContentIntent(open).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(1, n);
    }

    @Override public void onDestroy() {
        Store.unlisten(this);
        if (root != null && root.isAttachedToWindow()) wm.removeView(root);
        super.onDestroy();
    }
}
