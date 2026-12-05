package com.xspytrader.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.media.RingtoneManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import java.util.HashSet;
import java.util.Set;

public final class NotificationHelper {

    public static final String CHANNEL_ID = "xspy_alerts_v1";
    private static final String PREF_KEY_IDS = "notified_ids_set";
    private static final int MAX_STORED_IDS = 150;

    private NotificationHelper() {}

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = context.getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (nm.getNotificationChannel(CHANNEL_ID) != null) return;

            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "XSPY Trading & Account Alerts",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Live trading round alerts, rewards, deposits, and security updates.");
            channel.enableLights(true);
            channel.setLightColor(Color.parseColor("#38BDF8"));
            channel.enableVibration(true);
            channel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(channel);
        }
    }

    public static synchronized boolean hasNotified(Context context, String notifId) {
        if (notifId == null || notifId.isEmpty()) return false;
        SharedPreferences prefs = context.getSharedPreferences(SplashActivity.PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> set = prefs.getStringSet(PREF_KEY_IDS, null);
        return set != null && set.contains(notifId);
    }

    public static synchronized boolean hasHistory(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(SplashActivity.PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> set = prefs.getStringSet(PREF_KEY_IDS, null);
        return set != null && !set.isEmpty();
    }

    public static synchronized void markNotified(Context context, String notifId) {
        if (notifId == null || notifId.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(SplashActivity.PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> existing = prefs.getStringSet(PREF_KEY_IDS, null);
        Set<String> updated = existing != null ? new HashSet<>(existing) : new HashSet<>();
        if (updated.size() >= MAX_STORED_IDS) {
            updated.clear();
        }
        updated.add(notifId);
        prefs.edit().putStringSet(PREF_KEY_IDS, updated).apply();
    }

    public static void showNotification(
            Context context,
            String notifId,
            String title,
            String message,
            String targetPath
    ) {
        ensureChannel(context);

        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }

        if (notifId != null && !notifId.isEmpty()) {
            if (hasNotified(context, notifId)) {
                return;
            }
            markNotified(context, notifId);
        }

        String safeTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "XSPY Trader Alert";
        String safeBody = (message != null && !message.trim().isEmpty()) ? message.trim() : "New platform update available.";
        String safePath = (targetPath != null && targetPath.startsWith("/")) ? targetPath : "/dashboard";

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("target_path", safePath);

        int reqCode = (notifId != null ? notifId.hashCode() : (int) System.currentTimeMillis());
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                reqCode,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Bitmap largeIcon = BitmapFactory.decodeResource(context.getResources(), R.drawable.xspy_emblem);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notif_x)
                .setLargeIcon(largeIcon)
                .setColor(Color.parseColor("#38BDF8"))
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
                .setVibrate(new long[]{0, 220, 120, 220})
                .setAutoCancel(true)
                .setContentIntent(pendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(reqCode, builder.build());
        } catch (SecurityException ignored) {
        }
    }
}
