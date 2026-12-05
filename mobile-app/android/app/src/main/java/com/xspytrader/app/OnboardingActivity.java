package com.xspytrader.app;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager2.widget.ViewPager2;

import java.util.Arrays;
import java.util.List;

public class OnboardingActivity extends AppCompatActivity {

    private static class Slide {
        final int imageRes;
        final String badge;
        final String title;
        final String description;

        Slide(int imageRes, String badge, String title, String description) {
            this.imageRes = imageRes;
            this.badge = badge;
            this.title = title;
            this.description = description;
        }
    }

    private ViewPager2 pager;
    private LinearLayout dotsContainer;
    private Button btnNext;
    private List<Slide> slides;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_onboarding);

        pager = findViewById(R.id.onboardingPager);
        dotsContainer = findViewById(R.id.dotsContainer);
        btnNext = findViewById(R.id.btnNext);
        TextView btnSkip = findViewById(R.id.btnSkip);

        slides = Arrays.asList(
                new Slide(
                        R.drawable.onboard_trading,
                        "LIVE MARKET TRADING",
                        "Precision Daily Trading",
                        "Execute guided 30s, 45s & 60s market sessions Monday through Friday with transparent instant settlement."
                ),
                new Slide(
                        R.drawable.onboard_mining,
                        "CLOUD MINING ENGINE",
                        "Automated Daily Yields",
                        "Activate mining packages for consistent 24-hour returns with 100% principal protection upon maturity."
                ),
                new Slide(
                        R.drawable.onboard_security,
                        "VAULT SECURITY & 2FA",
                        "Instant Crypto & Gmail 2FA",
                        "Fund automatically via TRC-20 or BEP-20 and authorize withdrawals safely with 6-digit Gmail OTP protection."
                )
        );

        pager.setAdapter(new SlideAdapter(slides));
        setupDots(0);

        pager.registerOnPageChangeCallback(new ViewPager2.OnPageChangeCallback() {
            @Override
            public void onPageSelected(int position) {
                setupDots(position);
                if (position == slides.size() - 1) {
                    btnNext.setText("Continue to Sign In");
                    btnSkip.setVisibility(View.INVISIBLE);
                } else {
                    btnNext.setText("Next");
                    btnSkip.setVisibility(View.VISIBLE);
                }
            }
        });

        btnNext.setOnClickListener(v -> {
            int current = pager.getCurrentItem();
            if (current < slides.size() - 1) {
                pager.setCurrentItem(current + 1, true);
            } else {
                finishOnboarding();
            }
        });

        btnSkip.setOnClickListener(v -> finishOnboarding());
    }

    private void setupDots(int activePosition) {
        dotsContainer.removeAllViews();
        float density = getResources().getDisplayMetrics().density;
        for (int i = 0; i < slides.size(); i++) {
            View dot = new View(this);
            boolean active = (i == activePosition);
            dot.setBackgroundResource(active ? R.drawable.dot_active : R.drawable.dot_inactive);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    (int) ((active ? 26 : 8) * density),
                    (int) (6 * density)
            );
            params.setMargins((int) (4 * density), 0, (int) (4 * density), 0);
            dot.setLayoutParams(params);
            dotsContainer.addView(dot);
        }
    }

    private void finishOnboarding() {
        SharedPreferences prefs = getSharedPreferences(SplashActivity.PREFS_NAME, MODE_PRIVATE);
        prefs.edit().putBoolean(SplashActivity.KEY_ONBOARDING_DONE, true).apply();
        startActivity(new Intent(this, MainActivity.class));
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
        finish();
    }

    private static class SlideAdapter extends RecyclerView.Adapter<SlideAdapter.SlideVH> {
        private final List<Slide> items;

        SlideAdapter(List<Slide> items) {
            this.items = items;
        }

        @NonNull
        @Override
        public SlideVH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            View v = LayoutInflater.from(parent.getContext())
                    .inflate(R.layout.item_onboarding_slide, parent, false);
            return new SlideVH(v);
        }

        @Override
        public void onBindViewHolder(@NonNull SlideVH holder, int position) {
            Slide s = items.get(position);
            holder.image.setImageResource(s.imageRes);
            holder.badge.setText(s.badge);
            holder.title.setText(s.title);
            holder.desc.setText(s.description);
        }

        @Override
        public int getItemCount() {
            return items.size();
        }

        static class SlideVH extends RecyclerView.ViewHolder {
            final ImageView image;
            final TextView badge;
            final TextView title;
            final TextView desc;

            SlideVH(@NonNull View itemView) {
                super(itemView);
                image = itemView.findViewById(R.id.slideImage);
                badge = itemView.findViewById(R.id.slideBadge);
                title = itemView.findViewById(R.id.slideTitle);
                desc = itemView.findViewById(R.id.slideDesc);
            }
        }
    }
}
