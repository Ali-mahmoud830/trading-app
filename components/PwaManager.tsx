"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "xspy_pwa_prompt_dismissed_v1";

export default function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [showAndroidBanner, setShowAndroidBanner] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register standard PWA service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    // Do not show install banner inside installed PWA or Capacitor WebView
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    const isCapacitor = Boolean(
      (window as Window & { Capacitor?: unknown }).Capacitor
    );
    if (isStandalone || isCapacitor) return;

    try {
      if (localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {}

    const ua = window.navigator.userAgent || "";
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);

    if (isIos && isSafari) {
      setShowIosGuide(true);
      return;
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowAndroidBanner(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const dismiss = () => {
    setShowIosGuide(false);
    setShowAndroidBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      dismiss();
    }
    setDeferredPrompt(null);
  };

  if (!showIosGuide && !showAndroidBanner) return null;

  return (
    <div className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border border-cyan-500/30 bg-slate-950/95 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md">
      <div className="flex items-start gap-3">
        <img
          src="/icons/icon-192x192.png"
          alt="XSPY Trader"
          className="h-11 w-11 shrink-0 rounded-xl border border-cyan-400/30 object-cover"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-white">
              Install XSPY Trader App
            </p>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss install prompt"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {showIosGuide ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              For the iPhone app experience, tap{" "}
              <Share className="mx-0.5 inline h-3.5 w-3.5 text-cyan-400" />{" "}
              <span className="font-medium text-white">Share</span> in Safari,
              then choose{" "}
              <span className="font-medium text-cyan-300">
                Add to Home Screen
              </span>
              .
            </p>
          ) : (
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-slate-300">
                Add to your home screen for fast app access.
              </p>
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
