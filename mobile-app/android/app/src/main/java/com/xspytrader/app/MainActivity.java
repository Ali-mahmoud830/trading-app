package com.xspytrader.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.BridgeActivity;

import java.util.concurrent.TimeUnit;

public class MainActivity extends BridgeActivity {

    private static final int REQ_NOTIF_PERMISSION = 1001;
    private static final String BASE_ORIGIN = "https://www.xspy-trader.com";

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private ProgressBar topProgressBar;
    private TextView offlineBanner;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private long lastBackPressMs = 0L;

    private final Runnable progressPoller = new Runnable() {
        @Override
        public void run() {
            WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv != null && topProgressBar != null) {
                int p = wv.getProgress();
                if (p > 0 && p < 100) {
                    if (topProgressBar.getVisibility() != View.VISIBLE) {
                        topProgressBar.setVisibility(View.VISIBLE);
                    }
                    topProgressBar.setProgress(p);
                } else if (p >= 100 && topProgressBar.getVisibility() == View.VISIBLE) {
                    topProgressBar.setProgress(100);
                    uiHandler.postDelayed(() -> {
                        if (topProgressBar != null) {
                            topProgressBar.setVisibility(View.GONE);
                        }
                    }, 180);
                }
            }
            uiHandler.postDelayed(this, 120);
        }
    };

    public class XspyNativeInterface {
        @JavascriptInterface
        public void showNotification(String notifId, String title, String message, String targetPath) {
            runOnUiThread(() ->
                    NotificationHelper.showNotification(MainActivity.this, notifId, title, message, targetPath)
            );
        }

        @JavascriptInterface
        public void triggerHaptic() {
            runOnUiThread(() -> {
                View decor = getWindow() != null ? getWindow().getDecorView() : null;
                if (decor != null) {
                    decor.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        NotificationHelper.ensureChannel(this);
        requestNotificationPermissionIfNeeded();
        scheduleBackgroundNotificationSync();
        configureWebViewBridge();
        attachNativeChromeOverlays();
        registerNetworkMonitor();
        uiHandler.post(progressPoller);

        handleDeepLinkIntent(getIntent());

        // Native WebView history back navigation with double-back confirmation on root
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - lastBackPressMs < 2000) {
                    finish();
                } else {
                    lastBackPressMs = now;
                    Toast.makeText(MainActivity.this, "Press back again to exit XSPY Trader", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleDeepLinkIntent(intent);
    }

    private void handleDeepLinkIntent(Intent intent) {
        if (intent == null) return;
        String targetPath = intent.getStringExtra("target_path");
        if (targetPath != null && targetPath.startsWith("/")) {
            uiHandler.postDelayed(() -> {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.loadUrl(BASE_ORIGIN + targetPath);
                }
            }, 350);
        }
    }

    private void configureWebViewBridge() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;

        WebSettings settings = webView.getSettings();
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new XspyNativeInterface(), "XspyNative");
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_NOTIF_PERMISSION
                );
            }
        }
    }

    private void scheduleBackgroundNotificationSync() {
        try {
            Constraints constraints = new Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build();

            PeriodicWorkRequest workRequest = new PeriodicWorkRequest.Builder(
                    NotificationSyncWorker.class,
                    15,
                    TimeUnit.MINUTES
            )
                    .setConstraints(constraints)
                    .build();

            WorkManager.getInstance(getApplicationContext()).enqueueUniquePeriodicWork(
                    "xspy_notif_sync_v1",
                    ExistingPeriodicWorkPolicy.KEEP,
                    workRequest
            );
        } catch (Exception ignored) {
        }
    }

    private void attachNativeChromeOverlays() {
        ViewGroup root = findViewById(android.R.id.content);
        if (root == null) return;

        float density = getResources().getDisplayMetrics().density;

        // Sleek 3dp cyan top loading bar
        topProgressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        topProgressBar.setMax(100);
        topProgressBar.setProgressTintList(ColorStateList.valueOf(Color.parseColor("#38BDF8")));
        topProgressBar.setProgressBackgroundTintList(ColorStateList.valueOf(Color.TRANSPARENT));
        topProgressBar.setVisibility(View.GONE);
        FrameLayout.LayoutParams pbParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (int) (3 * density),
                Gravity.TOP
        );
        root.addView(topProgressBar, pbParams);

        // Floating connectivity banner (visible only when offline)
        offlineBanner = new TextView(this);
        offlineBanner.setText("No internet connection — Reconnecting...");
        offlineBanner.setTextColor(Color.parseColor("#FDE68A"));
        offlineBanner.setTextSize(12f);
        offlineBanner.setGravity(Gravity.CENTER);
        offlineBanner.setBackgroundResource(R.drawable.status_pill_bg);
        int padH = (int) (16 * density);
        int padV = (int) (8 * density);
        offlineBanner.setPadding(padH, padV, padH, padV);
        offlineBanner.setVisibility(View.GONE);
        FrameLayout.LayoutParams bannerParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.CENTER_HORIZONTAL
        );
        bannerParams.topMargin = (int) (14 * density);
        root.addView(offlineBanner, bannerParams);
    }

    private void registerNetworkMonitor() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return;
        connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connectivityManager == null) return;

        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(@NonNull Network network) {
                runOnUiThread(() -> {
                    if (offlineBanner != null) {
                        offlineBanner.setVisibility(View.GONE);
                    }
                });
            }

            @Override
            public void onLost(@NonNull Network network) {
                runOnUiThread(() -> {
                    if (offlineBanner != null) {
                        offlineBanner.setVisibility(View.VISIBLE);
                    }
                });
            }
        };
        try {
            connectivityManager.registerDefaultNetworkCallback(networkCallback);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        uiHandler.removeCallbacksAndMessages(null);
        if (connectivityManager != null && networkCallback != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception ignored) {
            }
        }
    }
}
