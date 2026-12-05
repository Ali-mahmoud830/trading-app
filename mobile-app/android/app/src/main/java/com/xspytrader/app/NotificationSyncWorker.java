package com.xspytrader.app;

import android.content.Context;
import android.webkit.CookieManager;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class NotificationSyncWorker extends Worker {

    private static final String BASE_URL = "https://www.xspy-trader.com";

    public NotificationSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        HttpURLConnection conn = null;
        try {
            String cookies = CookieManager.getInstance().getCookie(BASE_URL);
            if (cookies == null || cookies.trim().isEmpty()) {
                return Result.success();
            }

            URL url = new URL(BASE_URL + "/api/notifications");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestProperty("Cookie", cookies);
            conn.setRequestProperty("Accept", "application/json");

            int code = conn.getResponseCode();
            if (code != 200) {
                return Result.success();
            }

            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
            }

            JSONObject json = new JSONObject(sb.toString());
            JSONArray list = json.optJSONArray("notifications");
            if (list == null || list.length() == 0) {
                return Result.success();
            }

            Context ctx = getApplicationContext();
            boolean hadHistory = NotificationHelper.hasHistory(ctx);
            int limit = Math.min(list.length(), 15);
            int shownCount = 0;

            for (int i = limit - 1; i >= 0; i--) {
                JSONObject item = list.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                boolean read = item.optBoolean("read", false);
                if (id.isEmpty() || read || NotificationHelper.hasNotified(ctx, id)) {
                    continue;
                }

                // On the very first background run without local history, show at most 2 newest unread items and mark older ones seen
                if (!hadHistory && i >= 2) {
                    NotificationHelper.markNotified(ctx, id);
                    continue;
                }

                String type = item.optString("type", "info");
                String title = item.optString("title", "XSPY Trader");
                String message = item.optString("message", "");
                String targetPath = resolveTargetPath(type);

                NotificationHelper.showNotification(ctx, id, title, message, targetPath);
                shownCount++;
                if (shownCount >= 3) break;
            }

            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private String resolveTargetPath(String type) {
        if ("trading_alert".equals(type)) return "/dashboard/trading";
        if ("welcome".equals(type)) return "/dashboard/deposit";
        if ("success".equals(type)) return "/dashboard/referrals";
        return "/dashboard";
    }
}
