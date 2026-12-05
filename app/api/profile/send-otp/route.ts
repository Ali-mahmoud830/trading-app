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

    const body = await req.json();
    const { firstName, lastName, phone, country, city, address, zipCode, telegramChatId } = body;

    if (!firstName?.trim() || !lastName?.trim()) {
      return NextResponse.json({ error: "First and last name are required" }, { status: 400 });
    }

    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    // Invalidate any previous unused OTPs for this user
    await adminClient
      .from("profile_update_otps")
      .update({ used: true })
      .eq("user_id", user.id)
      .eq("used", false);

    // Generate new OTP
    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

    const stagingData = {
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      full_name: fullName,
      phone: phone?.trim() || null,
      country: country?.trim() || null,
      city: city?.trim() || null,
      address: address?.trim() || null,
      zip_code: zipCode?.trim() || null,
      telegram_chat_id: telegramChatId?.trim() || null,
    };

    const { data: otpRow, error: otpErr } = await adminClient
      .from("profile_update_otps")
      .insert([{
        user_id: user.id,
        email_otp: otp,
        new_data: stagingData,
        expires_at: expiresAt.toISOString(),
      }])
      .select("id")
      .single();

    if (otpErr || !otpRow) {
      console.error("[profile/send-otp] DB insert failed:", otpErr);
      return NextResponse.json({ error: "Failed to create verification session" }, { status: 500 });
    }

    // Send OTP email using the unified email utility
    const emailResult = await sendEmail({
      to: user.email!,
      subject: "🛡️ Verify Your Profile Update – XSPY Trader",
      html: buildBrandedSecurityEmail({
        title: "Verify Profile Changes",
        subtitle: "Profile Update Authorization",
        recipientName: fullName || "Trader",
        intro:
          "You recently requested to update your profile information. Enter the one-time security code below to confirm these changes:",
        otp,
        expiryText: "⏱ Expires in 10 minutes",
        warningText:
          '<span style="color:#f87171;"><strong>⚠️ If you did not make this request, please change your password immediately.</strong></span>',
      }),
    });
    console.log("[profile/send-otp] Email result:", emailResult);

    return NextResponse.json({
      sessionId: otpRow.id,
      expiresAt: expiresAt.toISOString(),
    });

  } catch (err: any) {
    console.error("[profile/send-otp] Unexpected error:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
