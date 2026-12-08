package com.bserc.reelmonster;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * Level 2 (automatic). Notices which app is in front, and counts a reel when the
 * full-screen reel / shorts pager scrolls to a new item in Instagram or YouTube.
 * It only looks at view IDs and class names, never at text or video content.
 */
public class ReelAccessibilityService extends AccessibilityService {
    private static final String IG = "com.instagram.android", YT = "com.google.android.youtube";
    private long lastCount = 0;
    private int lastIndex = -1;
    private String lastPager = "";

    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        CharSequence pk = e.getPackageName();
        if (pk == null) return;
        String pkg = pk.toString();

        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && !pkg.equals("com.android.systemui") && !pkg.equals(getPackageName())) {
            if (!pkg.equals(Store.foregroundPkg)) { Store.foregroundPkg = pkg; Store.foregroundChanged(); }
        }
        if (Store.level(this) != 2 || !(pkg.equals(IG) || pkg.equals(YT))) return;
        if (e.getEventType() != AccessibilityEvent.TYPE_VIEW_SCROLLED) return;

        AccessibilityNodeInfo src = e.getSource();
        String id = src != null && src.getViewIdResourceName() != null ? src.getViewIdResourceName().toLowerCase() : "";
        String cls = e.getClassName() != null ? e.getClassName().toString() : "";
        boolean reelPager = id.contains("clips") || id.contains("reel") || id.contains("shorts")
                || (pkg.equals(IG) && cls.contains("ViewPager")) || (pkg.equals(YT) && id.contains("reel_recycler"));
        if (!reelPager) return;

        // Prefer the item index the pager reports: count only when it moves to a new item.
        int idx = e.getFromIndex();
        long now = System.currentTimeMillis();
        if (idx >= 0) {
            if (id.equals(lastPager) && idx == lastIndex) return;
            boolean newPager = !id.equals(lastPager);
            lastPager = id; lastIndex = idx;
            if (newPager) return;            // first event after opening: that's the reel you're already on
        } else if (now - lastCount < 1200) return; // no index available: debounce swipes
        if (now - lastCount < 600) return;
        lastCount = now;
        Store.add(this, 1);
    }

    @Override public void onInterrupt() { }
}
