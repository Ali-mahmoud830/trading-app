import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SUPABASE_BASE = (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://asxvwtqfnpsabyjaafwc.supabase.co"
).replace(/\/+$/, "");

const FALLBACK_APK_URL = `${SUPABASE_BASE}/storage/v1/object/public/app-downloads/XSPY-Trader.apk`;

export async function GET() {
  let targetUrl = FALLBACK_APK_URL;
  let versionCode = String(Date.now());

  try {
    const res = await fetch(
      `${SUPABASE_BASE}/storage/v1/object/public/app-downloads/version.json?t=${Date.now()}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.apkUrl) targetUrl = String(data.apkUrl);
      if (data?.versionCode) versionCode = String(data.versionCode);
    }
  } catch {}

  const sep = targetUrl.includes("?") ? "&" : "?";
  const redirectUrl = `${targetUrl}${sep}v=${encodeURIComponent(versionCode)}`;

  const response = NextResponse.redirect(redirectUrl, 302);
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return response;
}
