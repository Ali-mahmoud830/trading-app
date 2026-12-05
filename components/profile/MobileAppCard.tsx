"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Smartphone, RefreshCw, Share, CheckCircle2 } from "lucide-react";

type AppReleaseMeta = {
  version: string;
  versionCode: number;
  sizeMB: string;
  updatedAt?: string;
  apkUrl: string;
  downloadEndpoint: string;
};

export default function MobileAppCard() {
  const [meta, setMeta] = useState<AppReleaseMeta>({
    version: "3.0.0",
    versionCode: 3,
    sizeMB: "8.49",
    apkUrl:
      "https://asxvwtqfnpsabyjaafwc.supabase.co/storage/v1/object/public/app-downloads/XSPY-Trader.apk",
    downloadEndpoint: "/api/app/download",
  });
  const [loading, setLoading] = useState(true);
  const [isNativeApk, setIsNativeApk] = useState(false);
  const [showIosSteps, setShowIosSteps] = useState(false);

  const fetchLatest = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/app/latest", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMeta(data);
      }
    } catch {
      // keep fallback metadata
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const win = window as unknown as {
        XspyNative?: unknown;
        Capacitor?: unknown;
      };
      setIsNativeApk(Boolean(win.XspyNative || win.Capacitor));
    } catch {}
    void fetchLatest();
  }, []);

  return (
    <Card className="trading-card border-cyan-500/30 bg-gradient-to-b from-slate-900/95 to-slate-950/95 shadow-lg shadow-cyan-950/20">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-white text-base flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-cyan-400" />
            Mobile App
          </CardTitle>
          <Badge
            variant="outline"
            className="border-cyan-500/40 bg-cyan-500/10 text-cyan-300 text-[11px]"
          >
            v{meta.version}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5">
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
          <img
            src="/icons/xspy-3d-192.png"
            alt="XSPY Trader App"
            className="h-12 w-12 shrink-0 rounded-xl border border-cyan-400/35 object-cover shadow-[0_0_16px_rgba(56,189,248,0.25)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white truncate">XSPY Trader</p>
            <p className="text-[11px] text-slate-400">
              Android APK · {meta.sizeMB} MB
            </p>
            {isNativeApk && (
              <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                Installed on device
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={fetchLatest}
            disabled={loading}
            title="Check for updates"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-300 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <a
          href={`${meta.downloadEndpoint || "/api/app/download"}?v=${meta.versionCode}`}
          download="XSPY-Trader.apk"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-2.5 text-xs font-semibold text-white shadow-md shadow-cyan-500/20 hover:from-cyan-400 hover:to-blue-500 transition-all"
        >
          <Download className="h-4 w-4" />
          {isNativeApk
            ? `Download Latest APK (v${meta.version})`
            : `Download Android App (v${meta.version})`}
        </a>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowIosSteps((v) => !v)}
          className="w-full border-slate-700 bg-slate-900/60 text-slate-200 hover:bg-slate-800 hover:text-white text-xs h-9"
        >
          <Share className="h-3.5 w-3.5 mr-1.5 text-cyan-400" />
          iPhone (iOS) App Setup
        </Button>

        {showIosSteps && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-[11px] leading-relaxed text-slate-300 space-y-1">
            <p className="font-semibold text-cyan-300">Install on iPhone:</p>
            <p>1. Open XSPY Trader in Safari.</p>
            <p>
              2. Tap <span className="font-semibold text-white">Share</span> and
              select{" "}
              <span className="font-semibold text-cyan-300">
                Add to Home Screen
              </span>
              .
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
