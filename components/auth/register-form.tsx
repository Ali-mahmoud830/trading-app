"use client";

import { useState, useTransition, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2, Mail, Lock, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signUp, type ActionState } from "@/lib/auth-actions";

import { useLanguage } from "@/contexts/language-context";

type Props = {
  referralCode?: string;
};

function SubmitButton({ pending, t }: { pending: boolean, t: (key: string) => string }) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="w-full professional-gradient h-12 text-base font-medium"
    >
      {pending ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {t('auth.creatingAccount')}
        </>
      ) : (
        t('auth.createAccount')
      )}
    </Button>
  );
}

export default function RegisterForm({ referralCode: referralCodeFromUrl }: Props) {
  const router = useRouter();
  const [state, setState] = useState<ActionState>({});
  const [isPending, startTransition] = useTransition();
  const [referralCode, setReferralCode] = useState(referralCodeFromUrl || "");
  const { t } = useLanguage();

  async function handleSubmit(formData: FormData) {
    // ✅ تحقق أن كود الإحالة موجود
    if (!referralCode) {
      setState({ error: t('auth.referralRequired') });
      return;
    }

    startTransition(async () => {
      formData.set("referralCode", referralCode);
      const result = await signUp(state, formData);
      setState(result);

      if (result?.success) {
        if (result.requiresVerification && result.email) {
          setTimeout(() => {
            router.push(`/auth/login?email=${encodeURIComponent(result.email!)}&verify=true`);
          }, 1500);
        } else if (!result.success.toLowerCase().includes("verify")) {
          router.push("/dashboard");
        }
      }
    });
  }

  return (
    <Card className="w-full max-w-md trading-card border-cyan-500/20 bg-slate-950/80 backdrop-blur-xl shadow-2xl">
      <CardHeader className="space-y-2.5 text-center pb-4">
        <div className="mx-auto flex flex-col items-center gap-2">
          <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-cyan-400/35 shadow-[0_0_24px_rgba(56,189,248,0.28)]">
            <img
              src="/icons/icon-192x192.png"
              alt="XSPY Trader"
              className="h-full w-full object-cover"
            />
          </div>
          <span className="text-[11px] font-bold tracking-[0.28em] text-cyan-300/90 uppercase">
            XSPY Trader
          </span>
        </div>
        <CardTitle className="text-2xl sm:text-3xl font-bold text-white">{t('auth.getStarted')}</CardTitle>
        <CardDescription className="text-slate-300 text-sm">
          {t('auth.createAccountSubtitle')}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <form action={handleSubmit} className="space-y-4">
          {state?.error && (
            <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-lg text-sm">
              {state.error}
            </div>
          )}

          {state?.success && (
            <div className="bg-emerald-500/10 border border-emerald-500/50 text-emerald-400 px-4 py-3 rounded-lg text-sm space-y-2">
              <div className="font-medium">{state.success}</div>
              {state.requiresVerification && (
                <div className="text-xs text-slate-300">
                  Redirecting to enter your verification code... Or{" "}
                  <Link
                    href={`/auth/login?email=${encodeURIComponent(state.email || "")}&verify=true`}
                    className="text-blue-400 underline font-semibold hover:text-blue-300"
                  >
                    click here now
                  </Link>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="fullName" className="text-slate-200 font-medium">
              {t('auth.username')}
            </Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="fullName"
                name="fullName"
                type="text"
                placeholder={t('auth.enterName')}
                required
                className="professional-input pl-10 h-12"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="text-slate-200 font-medium">
              {t('auth.emailAddress')}
            </Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="email"
                name="email"
                type="email"
                placeholder={t('auth.enterEmail')}
                required
                className="professional-input pl-10 h-12"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-slate-200 font-medium">
              {t('auth.password')}
            </Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                id="password"
                name="password"
                type="password"
                placeholder={t('auth.enterPassword')}
                required
                minLength={8}
                className="professional-input pl-10 h-12"
              />
            </div>
          </div>

          {/* Referral Code (إجباري) */}
          <div className="space-y-2">
            <Label htmlFor="referralCode" className="text-slate-200 font-medium">
              {t('auth.inviteCode')}
            </Label>
            <Input
              id="referralCode"
              name="referralCode"
              type="text"
              placeholder={t('auth.enterInviteCode')}
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              readOnly={!!referralCodeFromUrl} // إذا جاي من الرابط → لا يتعدل
              required
              className="professional-input h-12"
            />
          </div>

          <div className="text-xs text-slate-400 leading-relaxed">
            {t('auth.agreeTermsStart')}{" "}
            <Link href="/terms" className="text-blue-400 hover:text-blue-300">
              {t('auth.termsOfService')}
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-blue-400 hover:text-blue-300">
              {t('auth.privacyPolicy')}
            </Link>
            .
          </div>

          <SubmitButton pending={isPending} t={t} />
        </form>

        <div className="text-center text-slate-400">
          {t('auth.alreadyHaveAccount')}{" "}
          <Link
            href="/auth/login"
            className="text-blue-400 hover:text-blue-300 font-medium transition-colors"
          >
            {t('auth.signIn')}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
