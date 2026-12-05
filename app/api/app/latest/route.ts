import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SUPABASE_BASE = (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://asxvwtqfnpsabyjaafwc.supabase.co"
).replace(/\/+$/, "");

const DEFAULT_META = {
  version: "3.0.0",
  versionCode: 3,
  sizeMB: "8.49",
  updatedAt: "2026-12-05T21:00:00Z",
  apkUrl: `${SUPABASE_BASE}/storage/v1/object/public/app-downloads/XSPY-Trader.apk`,
};

export async function GET() {
  try {
    const res = await fetch(
      `${SUPABASE_BASE}/storage/v1/object/public/app-downloads/version.json?t=${Date.now()}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(
        {
          ...DEFAULT_META,
          ...data,
          downloadEndpoint: "/api/app/download",
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        }
      );
    }
  } catch {}

  return NextResponse.json(
    {
      ...DEFAULT_META,
      downloadEndpoint: "/api/app/download",
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
