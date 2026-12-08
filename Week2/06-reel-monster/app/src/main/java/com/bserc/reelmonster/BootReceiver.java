package com.bserc.reelmonster;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;

/** After a phone restart, bring the monster back if it was running. Counts are already saved. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()) && Store.running(c) && Settings.canDrawOverlays(c)) {
            c.startForegroundService(new Intent(c, BubbleService.class));
        }
    }
}
