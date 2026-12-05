import { isSupabaseConfigured } from "@/lib/supabase/server"
import LoginForm from "@/components/auth/login-form"

export default async function LoginPage({ searchParams }: { searchParams?: { email?: string; verify?: string } }) {
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
        <h1 className="text-2xl font-bold mb-4 text-white">
          Connect Supabase to get started
        </h1>
      </div>
    )
  }

  // ✅ لاحظ أن هنا مفيش redirect
  // الميدل وير (middleware.ts) هو اللي هيعمل التوجيه

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#050b18] flex items-center justify-center p-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.16),_transparent_55%),radial-gradient(ellipse_at_bottom,_rgba(37,99,235,0.14),_transparent_55%)]" />
      <div className="relative z-10 w-full max-w-md">
        <LoginForm
          initialEmail={searchParams?.email}
          initialVerify={searchParams?.verify === "true"}
        />
      </div>
    </div>
  )
}
