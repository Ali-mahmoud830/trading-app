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
  // cryptographically secure 6-digit integer
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return String(100000 + (array[0] % 900000));
}



import { getOtpBotToken } from "@/lib/telegram-tokens";

async function sendTelegramOtp(chatId: string, otp: string) {
  const token = getOtpBotToken();
  if (!token) {
    console.warn("[send-otp] TELEGRAM_BOT_TOKEN not set — skipping Telegram.");
    return { ok: true, skipped: true };
  }

  const text =
    `🔐 *Xspy Trader Withdrawal Verification / تأكيد عملية السحب*\n\n` +
    `Your one-time security code is:\n` +
    `رمز الأمان الخاص بك لتأكيد السحب:\n\n` +
    `\`${otp}\` _(tap to copy / اضغط لنسخ الكود)_\n\n` +
    `⏱ Expires in *5 minutes* / صالح لمدة *5 دقائق* فقط.\n\n` +
    `⚠️ If you did not request this withdrawal, please contact support immediately.\n` +
    `إذا لم تكن أنت من طلب هذا السحب، يرجى التواصل مع الدعم الفني فوراً.`;

  const res = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "Markdown",
      }),
    }
  );

  return { ok: res.ok, status: res.status };
}

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate caller
    const supabase = createServerClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { walletId, amount, fee, netAmount } = body;

    if (!walletId || !amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const amt = Number(amount);
    const feeNum = Number(fee || 0);
    const netNum = Number(netAmount || amt - feeNum);

    // 2. Fetch user profile (email, telegram_chat_id, balance, full_name)
    const { data: profile, error: profileErr } = await adminClient
      .from("user_profiles")
      .select("balance, telegram_chat_id, full_name")
      .eq("uid", user.id)
      .single();

    if (profileErr || !profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    // 3. Check balance
    if (Number(profile.balance) < amt) {
      return NextResponse.json({ error: "Insufficient balance" }, { status: 422 });
    }

    // 4. Check daily withdrawal limit
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { data: todayRows } = await adminClient
      .from("withdrawals")
      .select("id")
      .eq("user_id", user.id)
      .gte("created_at", startOfDay.toISOString());

    if (todayRows && todayRows.length > 0) {
      return NextResponse.json({ error: "One withdrawal per day allowed" }, { status: 429 });
    }

    // 5. Invalidate any previous unused OTPs for this user
    await adminClient
      .from("withdrawal_otps")
      .update({ used: true })
      .eq("user_id", user.id)
      .eq("used", false);

    // 6. Generate OTP (Email verification solely)
    const emailOtp = generateOtp();
    const telegramOtp = emailOtp; // Keep populated for DB backward-compatibility

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // +5 minutes

    // 7. Store OTP session in DB
    const { data: otpRow, error: otpErr } = await adminClient
      .from("withdrawal_otps")
      .insert([{
        user_id: user.id,
        email_otp: emailOtp,
        telegram_otp: telegramOtp,
        wallet_id: walletId,
        amount: amt,
        fee: feeNum,
        net_amount: netNum,
        expires_at: expiresAt.toISOString(),
      }])
      .select("id")
      .single();

    if (otpErr || !otpRow) {
      console.error("[send-otp] DB insert failed:", otpErr);
      return NextResponse.json({ error: "Failed to create OTP session" }, { status: 500 });
    }

    // 8. Send Verification Code via Email (Gmail)
    const emailResult = await sendEmail({
      to: user.email!,
      subject: "🔐 Your Withdrawal Verification Code – XSPY Trader",
      html: buildBrandedSecurityEmail({
        title: "Withdrawal Authorization",
        subtitle: "2FA Payout Verification",
        recipientName: profile.full_name || "Trader",
        intro:
          "A withdrawal request was initiated on your account. Enter the one-time security code below to authorize this transaction:",
        otp: emailOtp,
        expiryText: "⏱ Expires in 5 minutes",
        warningText:
          'If you did not request this withdrawal, please <a href="https://www.xspy-trader.com/dashboard/support" style="color:#38bdf8;text-decoration:none;">contact our support team</a> immediately.',
      }),
    });

    console.log("[send-otp] Verification email result:", emailResult);

    return NextResponse.json({
      sessionId: otpRow.id,
      hasTelegram: false,
      expiresAt: expiresAt.toISOString(),
    });

  } catch (err: any) {
    console.error("[send-otp] Unexpected error:", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
