package com.xspytrader.app;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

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

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        attachNativeChromeOverlays();
        registerNetworkMonitor();
        uiHandler.post(progressPoller);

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
        // Ensure auth session cookies are immediately persisted to disk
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
