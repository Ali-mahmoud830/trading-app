"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Package,
  Wallet,
  PieChart,
  CreditCard,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { marketDataService, type MarketData } from "@/lib/market-data";
import { supabase } from "@/lib/supabase/client";
import { useLanguage } from "@/contexts/language-context";
import NotificationBell from "@/components/dashboard/NotificationBell";
import { formatDateTime, formatNumber } from "@/lib/format";

// ------------------ Interfaces ------------------
interface UserProfile {
  balance: number;
  total_referrals: number;
  total_trades: number;
}

interface UserWallet {
  currency: string;
  balance: number;
  total_profit: number;
  total_loss: number;
  total_deposited: number;
}

interface BinaryTrade {
  id: string;
  asset: string;
  type: string;
  amount: number;
  profit_loss: number | null;
  created_at: string;
  roi_percentage: number | null;
  result: string | null;
}

interface InvestmentPackage {
  id: string;
  title: string;
  min_investment: number;
  max_investment: number;
  roi_daily_percentage: number;
  duration_days: number;
  image_url: string | null;
  is_active: boolean;
}

interface UserPackagePurchase {
  id: string;
  amount: number;
  status: string;
  daily_profit: number;
  total_credited: number;
  days_completed: number;
  package: InvestmentPackage;
}

type DashboardClientProps = {
  userName: string;
  userId: string;
  balance: number;
  totalReferrals: number;
  totalTrades: number;
};

// ------------------ Component ------------------
export default function DashboardClient({
  userName,
  userId,
  balance: initialBalance,
  totalReferrals,
  totalTrades,
}: DashboardClientProps) {
  const [marketData, setMarketData] = useState<MarketData[]>([]);
  const [wallets, setWallets] = useState<UserWallet[]>([]);
  const [recentTrades, setRecentTrades] = useState<BinaryTrade[]>([]);
  const [totalTradesCount, setTotalTradesCount] = useState<number>(totalTrades);
  const [packages, setPackages] = useState<InvestmentPackage[]>([]);
  const [userPackages, setUserPackages] = useState<UserPackagePurchase[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [liveBalance, setLiveBalance] = useState<number>(initialBalance);
  const [loading, setLoading] = useState(true);
  const [isImpersonating, setIsImpersonating] = useState(false);
  const { t, language } = useLanguage();

  // Check if admin is viewing as user
  useEffect(() => {
    const flag = localStorage.getItem("_admin_impersonating");
    if (flag) setIsImpersonating(true);
  }, []);

  const returnToAdmin = async () => {
    localStorage.removeItem("_admin_impersonating");
    localStorage.removeItem("_admin_impersonating_name");
    window.location.href = "/admin/dashboard";
  };


  // ------------------ Fetch Data ------------------
  const fetchUserData = async () => {
    try {
      const [
        { data: profileData },
        { data: walletsData },
        { data: tradesRows },
        { count: tradesCount },
        { data: packagesData },
        { data: userPackagesData },
      ] = await Promise.all([
        supabase
          .from("user_profiles")
          .select("balance, total_referrals, total_trades")
          .eq("uid", userId)
          .single(),
        supabase.from("user_wallets").select("*").eq("user_id", userId),
        supabase
          .from("trades")
          .select(
            "id, asset, type, amount, profit_loss, created_at, roi_percentage, result"
          )
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(4),
        supabase
          .from("trades")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId),
        supabase
          .from("investment_packages")
          .select("*")
          .eq("is_active", true)
          .limit(3),
        supabase
          .from("user_package_purchases")
          .select(`*, package:investment_packages(*)`)
          .eq("user_id", userId)
          .in("status", ["active", "running"]),
      ]);

      if (profileData) {
        setProfile({ ...profileData, total_trades: tradesCount ?? profileData.total_trades });
        setLiveBalance(Number(profileData.balance) || 0);
      }
      setWallets(walletsData || []);
      setRecentTrades(tradesRows || []);
      setTotalTradesCount(tradesCount ?? 0);
      setPackages(packagesData || []);
      setUserPackages(userPackagesData || []);
    } catch (err) {
      console.error("[Dashboard] fetchUserData exception:", err);
    } finally {
      setLoading(false);
    }
  };

  // ------------------ Realtime ------------------
  useEffect(() => {
    if (!userId) return;
    if (typeof window === "undefined") return;
    if (!supabase || !supabase.channel) return;

    let tradesChannel: any = null;
    let balanceChannel: any = null;
    try {
      // Refresh trades list on new trade insert
      tradesChannel = supabase
        .channel(`dashboard-trades-${userId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "trades", filter: `user_id=eq.${userId}` },
          () => {
            fetchUserData().catch((e) =>
              console.error("[Dashboard] fetchUserData error", e)
            );
          }
        )
        .subscribe();

      // Live balance: instant update when admin approves deposit / trade resolves
      balanceChannel = supabase
        .channel(`dashboard-balance-${userId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "user_profiles", filter: `uid=eq.${userId}` },
          (payload) => {
            if (payload.new?.balance !== undefined) {
              setLiveBalance(Number(payload.new.balance));
              setProfile((prev) => prev ? { ...prev, balance: Number(payload.new.balance) } : prev);
            }
          }
        )
        .subscribe();
    } catch (err) {
      console.error("[Dashboard] realtime subscribe failed:", err);
    }

    return () => {
      try {
        if (tradesChannel) supabase.removeChannel(tradesChannel);
        if (balanceChannel) supabase.removeChannel(balanceChannel);
      } catch (e) {
        console.warn("[Dashboard] removeChannel failed:", e);
      }
    };
  }, [userId]);

  // ------------------ Market Data ------------------
  useEffect(() => {
    const initialData = marketDataService.getAllMarketData();
    setMarketData(initialData);

    const cryptoPairs = ["BTC/USD", "ETH/USD", "BNB/USD", "SOL/USD"];
    const unsubscribers = cryptoPairs.map((symbol) =>
      marketDataService.subscribe(symbol, (updatedData) => {
        setMarketData((prev) =>
          prev.map((item) =>
            item.symbol === updatedData.symbol ? updatedData : item
          )
        );
      })
    );

    fetchUserData();
    return () => {
      try {
        unsubscribers.forEach((unsub) => unsub && unsub());
      } catch (e) {
        console.warn("[Dashboard] market unsub error:", e);
      }
    };
  }, [userId]);

  // ------------------ Derived Values ------------------
  // Use liveBalance (updated by realtime) as primary source; fallback to profile or initial prop
  const totalBalance = liveBalance || profile?.balance || initialBalance;
  const todayProfit = wallets.reduce(
    (sum, w) => sum + (w.total_profit ?? 0),
    0
  );
  const todayProfitPercent =
    totalBalance > 0 ? (todayProfit / totalBalance) * 100 : 0;

  // Onboarding banner: show for users with zero balance and no trades
  const showOnboarding = !loading && totalBalance === 0 && totalTradesCount === 0;

  // ------------------ Loading State ------------------
  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-6 pb-24"
        translate="no"
        data-react-protected
      >
        <div className="text-white text-xl">Loading your dashboard...</div>
      </div>
    );
  }

  const cryptoData = marketData
    .filter((item) =>
      ["EUR/USD", "USD/JPY", "GBP/USD", "USD/CAD", "EUR/GBP"].includes(
        item.symbol
      )
    )
    .slice(0, 5);

  // ------------------ UI ------------------
  return (
    <div
      className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-4 sm:p-6 pb-24"
      translate="no"
      data-react-protected
    >
      <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8">
        {/* Welcome Header */}
        <div className="flex items-start justify-between gap-3" translate="no">
          <div className="w-9 shrink-0 hidden sm:block" aria-hidden="true" />
          <div className="text-center space-y-1.5 sm:space-y-2 flex-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-white break-words">
              {t('dashboard.welcomeBackUser').replace('{name}', userName)}
            </h1>
            <p className="text-sm sm:text-base text-blue-200">
              {t('dashboard.overviewSubtitle')}
            </p>
          </div>
          <div className="shrink-0 mt-1">
            <NotificationBell userId={userId} />
          </div>
        </div>

        {/* Admin Impersonation Banner */}
        {isImpersonating && (
          <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-orange-500/15 border border-orange-500/40">
            <div className="flex items-center gap-2">
              <span className="text-orange-400 text-sm font-semibold">👁 Admin View Mode</span>
              <span className="text-orange-300/70 text-xs">You are viewing this dashboard as the user above.</span>
            </div>
            <button
              onClick={returnToAdmin}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-500/20 text-orange-300 border border-orange-500/40 hover:bg-orange-500/30 transition-colors"
            >
              ← Return to Admin Panel
            </button>
          </div>
        )}

        {/* Onboarding Banner — shown only to new users */}
        {showOnboarding && (
          <div className="bg-gradient-to-r from-blue-600/20 to-purple-600/20 border border-blue-500/40 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-white font-bold text-xl mb-1">{t('dashboard.onboardingTitle') || "🚀 Welcome to XSpy Trader!"}</h2>
              <p className="text-blue-200 text-sm">{t('dashboard.onboardingDesc') || "Get started by making your first deposit. Funds appear instantly after admin approval."}</p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link href="/dashboard/deposit">
                <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                  <CreditCard className="w-4 h-4 mr-2" /> {t('dashboard.makeDepositBtn') || "Make a Deposit"}
                </Button>
              </Link>
              <Link href="/dashboard/trading">
                <Button variant="outline" className="border-slate-500 text-slate-300 bg-transparent hover:bg-slate-700">
                  <TrendingUp className="w-4 h-4 mr-2" /> {t('dashboard.startTrading') || "Start Trading"}
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Stats Cards */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6"
          translate="no"
        >
          {/* Total Balance */}
          <Card className="trading-card" translate="no">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-300">
                    {t('dashboard.totalBalance')}
                  </h2>
                  <p className="text-3xl font-bold text-white mt-2">
                    $
                    {formatNumber(Number(totalBalance ?? 0), language, {
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </div>
                <div className="p-3 bg-blue-500/20 rounded-full">
                  <Wallet className="w-6 h-6 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Total Referrals */}
          <Card className="trading-card" translate="no">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-300">
                    {t('dashboard.totalReferrals')}
                  </h2>
                  <p className="text-3xl font-bold text-white mt-2">
                    {totalReferrals}
                  </p>
                  <p
                    className={`text-sm flex items-center ${todayProfit >= 0 ? "text-green-400" : "text-red-400"
                      }`}
                  >
                    {todayProfit >= 0 ? (
                      <TrendingUp className="w-4 h-4 mr-1" />
                    ) : (
                      <TrendingDown className="w-4 h-4 mr-1" />
                    )}
                    {todayProfit >= 0 ? "+" : ""}
                    {todayProfitPercent.toFixed(2)}%
                  </p>
                </div>
                <div className="p-3 bg-green-500/20 rounded-full">
                  <TrendingUp className="w-6 h-6 text-green-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Total Trades */}
          <Card className="trading-card" translate="no">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-muted-foreground text-sm">{t('dashboard.totalTrades')}</p>
                  <p className="text-2xl font-bold text-white">
                    {totalTradesCount}
                  </p>
                </div>
                <div className="p-3 bg-orange-500/20 rounded-full">
                  <PieChart className="w-6 h-6 text-orange-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Top Assets */}
        <Card className="trading-card" translate="no">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-white">{t('dashboard.topAssets')}</CardTitle>
              <Link href="/dashboard/trading">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-slate-600 text-slate-300 hover:bg-slate-700/60 bg-transparent"
                >
                  <Eye className="w-4 h-4 mr-2" />
                  {t('dashboard.viewAll')}
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {cryptoData.map((asset) => {
              const price = Number(asset.price ?? 0);
              return (
                <div
                  key={asset.symbol}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center">
                      <span className="text-white text-xs font-bold">
                        {asset.symbol.includes("/")
                          ? asset.symbol.split("/")[0].slice(0, 2)
                          : asset.symbol.slice(0, 2)}
                      </span>
                    </div>
                    <div>
                      <p className="text-white font-medium">{asset.symbol}</p>
                      <p className="text-muted-foreground text-sm">
                        {t('dashboard.volume').replace('{vol}', (asset.volume ?? 0 / 1000).toFixed(0))}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-white font-medium">
                      {asset.symbol.includes("XAU")
                        ? `$${price.toFixed(1)}`
                        : asset.symbol.includes("JPY")
                          ? price.toFixed(2)
                          : price >= 1000
                            ? `$${formatNumber(price, language)}`
                            : `$${price.toFixed(4)}`}
                    </p>
                    <p
                      className={`text-sm flex items-center justify-end ${(asset.changePercent ?? 0) >= 0
                        ? "text-green-400"
                        : "text-red-400"
                        }`}
                    >
                      {(asset.changePercent ?? 0) >= 0 ? (
                        <ArrowUpRight className="w-3 h-3 mr-1" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3 mr-1" />
                      )}
                      {(asset.changePercent ?? 0) >= 0 ? "+" : ""}
                      {(asset.changePercent ?? 0).toFixed(2)}%
                    </p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Recent Trading Activity */}
        <Card className="trading-card" translate="no">
          <CardHeader>
            <CardTitle className="text-white flex items-center">
              <Activity className="w-5 h-5 mr-2" />
              {t('dashboard.recentTrades')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {recentTrades.length > 0 ? (
              recentTrades.map((trade) => (
                <div
                  key={trade.id}
                  className="p-4 bg-slate-800/50 rounded-lg border border-slate-700/50"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-3">
                      <div className="w-2 h-2 rounded-full bg-yellow-400" />
                      <span className="text-white font-medium">
                        {trade.asset}
                      </span>
                      <Badge
                        variant={
                          trade.type === "CALL" ? "default" : "secondary"
                        }
                        className="text-xs"
                      >
                        {trade.type}
                      </Badge>
                    </div>
                    <span
                      className={`text-sm font-medium ${(trade.profit_loss ?? 0) > 0
                        ? "text-green-400"
                        : (trade.profit_loss ?? 0) < 0
                          ? "text-red-400"
                          : "text-slate-300"
                        }`}
                    >
                      {trade.result === "win"
                        ? `+$${(trade.profit_loss ?? 0).toFixed(2)}`
                        : trade.result === "lose"
                          ? `-$${Math.abs(trade.profit_loss ?? 0).toFixed(2)}`
                          : t('common.pending')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span>{t('common.amount')}: ${Number(trade.amount ?? 0).toFixed(2)}</span>
                    <span>{t('packages.roi')}: {trade.roi_percentage ?? 0}%</span>
                    <span>
                      {trade.created_at
                        ? formatDateTime(trade.created_at, language)
                        : ""}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center text-muted-foreground py-8">
                <Activity className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>{t('dashboard.noRecentTrades')}</p>
                <p className="text-sm">{t('dashboard.startTradingDesc')}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Investment Packages */}
        <Card className="trading-card" translate="no">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-white flex items-center">
                <Package className="w-5 h-5 mr-2" />
                {t('dashboard.investmentPackages')}
              </CardTitle>
              <Link href="/dashboard/packages">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-slate-600 text-slate-300 hover:bg-slate-700/60 bg-transparent"
                >
                  <Eye className="w-4 h-4 mr-2" />
                  {t('dashboard.viewAll')}
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {packages.length > 0 ? (
                packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="p-4 bg-slate-800/50 rounded-lg border border-slate-700/50"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-white font-medium">{pkg.title}</h3>
                      <Badge variant="secondary">{t('common.available')}</Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-4 text-sm mb-4">
                      <div>
                        <p className="text-muted-foreground">{t('dashboard.min')}</p>
                        <p className="text-white font-medium">
                          ${formatNumber(pkg.min_investment, language)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t('packages.duration')}</p>
                        <p className="text-white font-medium">
                          {pkg.duration_days} {t('packages.daysActive').split(' ')[0]}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t('packages.dailyRoi')}</p>
                        <p className="text-green-400 font-medium">
                          {pkg.roi_daily_percentage}%
                        </p>
                      </div>
                    </div>
                    <Link href="/dashboard/packages">
                      <Button className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700" size="sm">
                        {t('packages.investNow')}
                      </Button>
                    </Link>
                  </div>
                ))
              ) : (
                <div className="col-span-3 text-center text-muted-foreground py-8">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>{t('dashboard.noPackages')}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="trading-card" translate="no">
          <CardHeader>
            <CardTitle className="text-white">{t('dashboard.quickActions')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
              <Link href="/dashboard/trading" className="block">
                <Button className="w-full h-full min-h-[4.75rem] py-3 px-2.5 whitespace-normal leading-tight rounded-xl bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-md">
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center w-full">
                    <TrendingUp className="w-5 h-5 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium">{t('dashboard.buyCrypto')}</span>
                  </div>
                </Button>
              </Link>
              <Link href="/dashboard/trading" className="block">
                <Button className="w-full h-full min-h-[4.75rem] py-3 px-2.5 whitespace-normal leading-tight rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white shadow-md">
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center w-full">
                    <TrendingDown className="w-5 h-5 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium">{t('dashboard.sellCrypto')}</span>
                  </div>
                </Button>
              </Link>
              <Link href="/dashboard/instant-deposit" className="block col-span-2 md:col-span-1">
                <Button className="w-full h-full min-h-[4.75rem] py-3 px-3 whitespace-normal leading-tight rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold shadow-lg shadow-amber-500/20">
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center w-full">
                    <Zap className="w-5 h-5 shrink-0 fill-current" />
                    <span className="text-xs sm:text-sm font-bold leading-tight">{t('wallet.tabInstant') || "Instant Automated Deposit"}</span>
                  </div>
                </Button>
              </Link>
              <Link href="/dashboard/deposit" className="block">
                <Button className="w-full h-full min-h-[4.75rem] py-3 px-2.5 whitespace-normal leading-tight rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-md">
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center w-full">
                    <CreditCard className="w-5 h-5 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium">{t('dashboard.deposit')}</span>
                  </div>
                </Button>
              </Link>
              <Link href="/dashboard/withdraw" className="block">
                <Button className="w-full h-full min-h-[4.75rem] py-3 px-2.5 whitespace-normal leading-tight rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700 text-white shadow-md">
                  <div className="flex flex-col items-center justify-center gap-1.5 text-center w-full">
                    <DollarSign className="w-5 h-5 shrink-0" />
                    <span className="text-xs sm:text-sm font-medium">{t('dashboard.withdraw')}</span>
                  </div>
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
