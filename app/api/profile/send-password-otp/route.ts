import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { sendEmail, buildBrandedSecurityEmail } from "@/lib/email";

const adminClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

function generateOtp(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return String(100000 + (array[0] % 900000));
}

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Fetch profile for name
    const { data: profile } = await adminClient
      .from("user_profiles")
      .select("full_name, first_name, last_name")
      .eq("uid", user.id)
      .single();

    const fullName = profile?.full_name ||
      `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() ||
      "Trader";

    // Invalidate any previous unused password-change OTPs
    await adminClient
      .from("profile_update_otps")
      .update({ used: true })
      .eq("user_id", user.id)
      .eq("used", false);

    // Generate OTP
    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store session — new_data marks this as a password_change type
    const { data: otpRow, error: otpErr } = await adminClient
      .from("profile_update_otps")
      .insert([{
        user_id: user.id,
        email_otp: otp,
        new_data: { type: "password_change" },
        expires_at: expiresAt.toISOString(),
      }])
      .select("id")
      .single();

    if (otpErr || !otpRow) {
      console.error("[password-otp] DB insert failed:", otpErr);
      return NextResponse.json({ error: "Failed to create verification session" }, { status: 500 });
    }

    // Send OTP email using unified utility
    const emailResult = await sendEmail({
      to: user.email!,
      subject: "🔐 Confirm Your Password Change – XSPY Trader",
      html: buildBrandedSecurityEmail({
        title: "Password Change Request",
        subtitle: "Account Security Verification",
        recipientName: fullName || "Trader",
        intro:
          "We received a request to change your account password. Enter the one-time security code below to confirm:",
        otp,
        expiryText: "⏱ Expires in 10 minutes",
        warningText:
          '<span style="color:#f87171;"><strong>⚠️ If you did not request a password change, please contact support immediately.</strong></span>',
      }),
    });
    console.log("[password-otp] Email result:", emailResult);

    return NextResponse.json({
      sessionId: otpRow.id,
      expiresAt: expiresAt.toISOString(),
    });

  } catch (err: any) {
    console.error("[password-otp] Unexpected error:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
