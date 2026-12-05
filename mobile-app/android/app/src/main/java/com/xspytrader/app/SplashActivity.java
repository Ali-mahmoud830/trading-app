package com.xspytrader.app;

import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.widget.ProgressBar;

import androidx.appcompat.app.AppCompatActivity;

public class SplashActivity extends AppCompatActivity {

    public static final String PREFS_NAME = "xspy_app_prefs";
    public static final String KEY_ONBOARDING_DONE = "onboarding_done_v2";

    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_splash);

        View logoCard = findViewById(R.id.splashLogoCard);
        View glow = findViewById(R.id.splashGlow);
        View title = findViewById(R.id.splashTitle);
        View subtitle = findViewById(R.id.splashSubtitle);
        View securityBadge = findViewById(R.id.splashSecurityBadge);
        ProgressBar progressBar = findViewById(R.id.splashProgress);

        // Initial states for smooth cinematic reveal
        logoCard.setAlpha(0f);
        logoCard.setScaleX(0.76f);
        logoCard.setScaleY(0.76f);
        glow.setAlpha(0f);
        glow.setScaleX(0.6f);
        glow.setScaleY(0.6f);
        title.setAlpha(0f);
        title.setTranslationY(24f);
        subtitle.setAlpha(0f);
        subtitle.setTranslationY(18f);
        securityBadge.setAlpha(0f);

        AnimatorSet logoAnim = new AnimatorSet();
        logoAnim.playTogether(
                ObjectAnimator.ofFloat(logoCard, View.ALPHA, 0f, 1f),
                ObjectAnimator.ofFloat(logoCard, View.SCALE_X, 0.76f, 1f),
                ObjectAnimator.ofFloat(logoCard, View.SCALE_Y, 0.76f, 1f),
                ObjectAnimator.ofFloat(glow, View.ALPHA, 0f, 1f),
                ObjectAnimator.ofFloat(glow, View.SCALE_X, 0.6f, 1.08f),
                ObjectAnimator.ofFloat(glow, View.SCALE_Y, 0.6f, 1.08f)
        );
        logoAnim.setDuration(750);
        logoAnim.setInterpolator(new DecelerateInterpolator(1.6f));
        logoAnim.start();

        AnimatorSet textAnim = new AnimatorSet();
        textAnim.playTogether(
                ObjectAnimator.ofFloat(title, View.ALPHA, 0f, 1f),
                ObjectAnimator.ofFloat(title, View.TRANSLATION_Y, 24f, 0f),
                ObjectAnimator.ofFloat(subtitle, View.ALPHA, 0f, 1f),
                ObjectAnimator.ofFloat(subtitle, View.TRANSLATION_Y, 18f, 0f),
                ObjectAnimator.ofFloat(securityBadge, View.ALPHA, 0f, 1f)
        );
        textAnim.setStartDelay(220);
        textAnim.setDuration(600);
        textAnim.setInterpolator(new DecelerateInterpolator());
        textAnim.start();

        ObjectAnimator progressAnim = ObjectAnimator.ofInt(progressBar, "progress", 0, 100);
        progressAnim.setDuration(1750);
        progressAnim.setInterpolator(new AccelerateDecelerateInterpolator());
        progressAnim.start();

        handler.postDelayed(() -> {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            boolean onboardingDone = prefs.getBoolean(KEY_ONBOARDING_DONE, false);

            Intent next = onboardingDone
                    ? new Intent(SplashActivity.this, MainActivity.class)
                    : new Intent(SplashActivity.this, OnboardingActivity.class);

            startActivity(next);
            overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
            finish();
        }, 1850);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        handler.removeCallbacksAndMessages(null);
    }
}
