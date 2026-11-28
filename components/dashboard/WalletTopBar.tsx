"use client";

import Link from "next/link";
import { ChevronLeft, Wallet } from "lucide-react";
import { useLanguage } from "@/contexts/language-context";
import { formatNumber } from "@/lib/format";

interface WalletTopBarProps {
  balance: number;
}

export function WalletTopBar({ balance }: WalletTopBarProps) {
  const { t, language } = useLanguage();

  return (
    <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
      <Link
        href="/dashboard"
        className="group inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full bg-slate-800/75 hover:bg-slate-800 border border-slate-700/80 hover:border-blue-500/40 transition-all duration-200 shadow-sm backdrop-blur-sm"
      >
        <span className="w-7 h-7 rounded-full bg-slate-900/90 border border-slate-700/80 group-hover:border-blue-500/40 flex items-center justify-center text-slate-300 group-hover:text-white transition-colors">
          <ChevronLeft className="w-4 h-4 rtl:rotate-180 transition-transform duration-200 group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" />
        </span>
        <span className="text-xs sm:text-sm font-medium text-slate-200 group-hover:text-white whitespace-nowrap">
          {t("nav.dashboard") || "Dashboard"}
        </span>
      </Link>

      <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-800/75 border border-slate-700/80 shadow-inner backdrop-blur-sm">
        <span className="w-6 h-6 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
          <Wallet className="w-3.5 h-3.5 text-emerald-400" />
        </span>
        <div className="flex items-baseline gap-1.5">
          <span className="text-[11px] sm:text-xs text-slate-400 font-medium">
            {t("common.balance")}:
          </span>
          <span className="text-xs sm:text-sm font-bold font-mono text-emerald-400">
            ${formatNumber(Number(balance) || 0, language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>
    </div>
  );
}
