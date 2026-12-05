"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { useLanguage } from "@/contexts/language-context";

type PlatformNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  metadata?: Record<string, any>;
  created_at: string;
};

type XspyNativeBridge = {
  showNotification?: (
    id: string,
    title: string,
    message: string,
    targetPath: string
  ) => void;
  triggerHaptic?: () => void;
};

const SEEN_IDS_KEY = "xspy_notified_ids_v1";
const MAX_SEEN_IDS = 200;

function getSeenSet(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SEEN_IDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenSet(seen: Set<string>) {
  try {
    const list = Array.from(seen).slice(-MAX_SEEN_IDS);
    localStorage.setItem(SEEN_IDS_KEY, JSON.stringify(list));
  } catch {}
}

function resolveTargetPath(type: string): string {
  switch (type) {
    case "trading_alert":
      return "/dashboard/trading";
    case "welcome":
      return "/dashboard/deposit";
    case "success":
      return "/dashboard/referrals";
    default:
      return "/dashboard";
  }
}

let sharedAudioCtx: AudioContext | null = null;

function playAlertChime() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, sharedAudioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, sharedAudioCtx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.1, sharedAudioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, sharedAudioCtx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start();
    osc.stop(sharedAudioCtx.currentTime + 0.32);
  } catch {}
}

export default function GlobalNotificationSync() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const langRef = useRef(language);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    langRef.current = language;
  }, [language]);

  const dispatchToDevice = useCallback((n: PlatformNotification) => {
    const activeLang =
      langRef.current && ["en", "ar", "fr", "de"].includes(langRef.current)
        ? langRef.current
        : "en";
    const trTitle = n.metadata?.translations?.[activeLang]?.title || n.title;
    const trMsg = n.metadata?.translations?.[activeLang]?.message || n.message;
    const targetPath = resolveTargetPath(n.type);

    // 1. Native Android APK Notification Bridge
    const bridge = (window as unknown as { XspyNative?: XspyNativeBridge })
      .XspyNative;
    if (bridge?.showNotification) {
      try {
        bridge.showNotification(n.id, trTitle, trMsg, targetPath);
        bridge.triggerHaptic?.();
      } catch {}
    } else if (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      // 2. Web / iOS 16.4+ / Android Chrome PWA OS Notification
      const showWebNotif = async () => {
        try {
          if ("serviceWorker" in navigator) {
            const reg = await navigator.serviceWorker.ready;
            await reg.showNotification(trTitle, {
              body: trMsg,
              icon: "/icons/xspy-3d-192.png",
              badge: "/icons/xspy-3d-192.png",
              tag: n.id,
              data: { url: targetPath },
            });
            return;
          }
        } catch {}
        try {
          const notif = new Notification(trTitle, {
            body: trMsg,
            icon: "/icons/xspy-3d-192.png",
            tag: n.id,
          });
          notif.onclick = () => {
            window.focus();
            window.location.href = targetPath;
          };
        } catch {}
      };
      void showWebNotif();
    }

    // 3. In-app toast + chime on pages outside /dashboard (where NotificationBell handles toast)
    if (pathnameRef.current !== "/dashboard") {
      playAlertChime();
      toast.info(trTitle, {
        description: trMsg.slice(0, 110),
        duration: 6000,
      });
    }
  }, []);

  const syncRecentNotifications = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: PlatformNotification[] = data.notifications ?? [];
      if (list.length === 0) return;

      let seen = getSeenSet();
      const isFirstInit = seen === null;
      if (!seen) seen = new Set<string>();

      const tenMinsAgo = Date.now() - 10 * 60 * 1000;
      const newOnes: PlatformNotification[] = [];

      for (const n of list) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        const createdMs = new Date(n.created_at).getTime();
        // On first initialization, notify only unread notifications created recently (< 10 mins)
        if (!n.read && (!isFirstInit || createdMs >= tenMinsAgo)) {
          newOnes.push(n);
        }
      }

      saveSeenSet(seen);

      // Dispatch oldest-to-newest so newest ends on top
      for (const n of newOnes.reverse()) {
        dispatchToDevice(n);
      }
    } catch {}
  }, [user?.id, dispatchToDevice]);

  useEffect(() => {
    if (!user?.id) return;

    // Defer initial notification sync so page rendering & hydration finish first
    const initTimer = setTimeout(() => {
      void syncRecentNotifications();
    }, 1500);
    const poll = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        void syncRecentNotifications();
      }
    }, 45_000);

    const channel = supabase
      .channel(`global-phone-notifs-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const n = payload.new as PlatformNotification;
          const seen = getSeenSet() ?? new Set<string>();
          if (seen.has(n.id)) return;
          seen.add(n.id);
          saveSeenSet(seen);
          dispatchToDevice(n);
        }
      )
      .subscribe();

    return () => {
      clearTimeout(initTimer);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, syncRecentNotifications, dispatchToDevice]);

  return null;
}
