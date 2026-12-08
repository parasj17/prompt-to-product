package com.bserc.reelmonster;

import android.content.Context;
import android.content.SharedPreferences;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/** All data lives in SharedPreferences on the phone, so counts survive restarts. */
public final class Store {
    public interface Listener { void onChanged(); }
    private static final List<Listener> listeners = new ArrayList<>();
    public static volatile String foregroundPkg = "";

    static final String[] LINES = {
        "Yum! Your evening tastes great.", "Burp. Your homework says hi.", "One more? That's what you said 20 reels ago.",
        "I'm growing. Are you?", "Om nom nom… delicious attention span.", "Your exam is not on Instagram.",
        "Fun fact: I eat 30 seconds per reel.", "Wow, a whole hour. I'm so full.", "Maybe a glass of water instead?",
        "Your future self is waving at you.", "Swipe, swipe, swipe… I could do this all day. Could you?"
    };

    private static SharedPreferences p(Context c) { return c.getApplicationContext().getSharedPreferences("reelmonster", Context.MODE_PRIVATE); }
    static String day(int offset) {
        Calendar cal = Calendar.getInstance(); cal.add(Calendar.DAY_OF_YEAR, offset);
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.getTime());
    }
    public static int today(Context c) { return p(c).getInt("c_" + day(0), 0); }
    public static int[] last7(Context c) { int[] a = new int[7]; for (int i = 0; i < 7; i++) a[i] = p(c).getInt("c_" + day(i - 6), 0); return a; }
    public static synchronized int add(Context c, int n) {
        int v = Math.max(0, today(c) + n);
        p(c).edit().putInt("c_" + day(0), v).apply();
        for (Listener l : new ArrayList<>(listeners)) l.onChanged();
        return v;
    }
    public static void resetToday(Context c) { p(c).edit().putInt("c_" + day(0), 0).apply(); for (Listener l : new ArrayList<>(listeners)) l.onChanged(); }
    public static int level(Context c) { return p(c).getInt("level", 1); }
    public static void setLevel(Context c, int l) { p(c).edit().putInt("level", l).apply(); for (Listener x : new ArrayList<>(listeners)) x.onChanged(); }
    public static int secsPerReel(Context c) { return p(c).getInt("secs", 30); }
    public static boolean running(Context c) { return p(c).getBoolean("running", false); }
    public static void setRunning(Context c, boolean r) { p(c).edit().putBoolean("running", r).apply(); }
    public static void listen(Listener l) { listeners.add(l); }
    public static void unlisten(Listener l) { listeners.remove(l); }
    public static void foregroundChanged() { for (Listener l : new ArrayList<>(listeners)) l.onChanged(); }

    public static String timeLost(Context c, int count) {
        int s = count * secsPerReel(c), h = s / 3600, m = (s / 60) % 60;
        return h > 0 ? h + "h " + m + "m lost" : m + " min lost";
    }
    public static String line(int count) { return LINES[(count / 5) % LINES.length]; }
}
