import { Resend } from "resend";

// Verified production domain sender — do not change this address.
const FROM_ADDRESS = "Xspy Trader Security <no-reply@xspy-trader.com>";
const BRAND_LOGO_URL = "https://www.xspy-trader.com/icons/icon-192x192.png";

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

interface BrandedOtpEmailOptions {
  title: string;
  subtitle: string;
  recipientName?: string;
  intro: string;
  otp: string;
  expiryText: string;
  warningText: string;
}

export function buildBrandedSecurityEmail({
  title,
  subtitle,
  recipientName,
  intro,
  otp,
  expiryText,
  warningText,
}: BrandedOtpEmailOptions): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#050b18;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#050b18;padding:36px 12px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;background:#0b132b;border-radius:18px;border:1px solid #1e3a5f;overflow:hidden;">
        <tr>
          <td style="background:linear-gradient(135deg,#09142c,#0f172a);padding:28px 32px;text-align:center;border-bottom:1px solid #1e293b;">
            <img src="${BRAND_LOGO_URL}" alt="XSPY Trader" width="60" height="60" style="display:block;margin:0 auto 12px;border-radius:14px;border:1px solid #38bdf8;" />
            <p style="margin:0;font-size:20px;font-weight:800;color:#ffffff;letter-spacing:2px;text-transform:uppercase;">XSPY TRADER</p>
            <p style="margin:6px 0 0;font-size:13px;color:#38bdf8;font-weight:600;">${subtitle}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px 32px 28px;">
            <h2 style="margin:0 0 12px;font-size:20px;color:#f8fafc;font-weight:700;">${title}</h2>
            <p style="margin:0 0 8px;font-size:15px;color:#cbd5e1;">Hello <strong style="color:#ffffff;">${recipientName || "Trader"}</strong>,</p>
            <p style="margin:0 0 24px;font-size:14px;color:#94a3b8;line-height:1.6;">${intro}</p>
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="background:linear-gradient(135deg,#102548,#0f1e3a);border:1px solid #38bdf8;border-radius:14px;padding:24px;text-align:center;">
                  <p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#38bdf8;letter-spacing:2px;text-transform:uppercase;">Your Security Code</p>
                  <p style="margin:10px 0 6px;font-size:42px;font-weight:900;letter-spacing:12px;color:#ffffff;font-variant-numeric:tabular-nums;">${otp}</p>
                  <p style="margin:6px 0 0;font-size:12px;color:#fbbf24;font-weight:600;">${expiryText}</p>
                </td>
              </tr>
            </table>
            <p style="margin:22px 0 0;font-size:13px;color:#94a3b8;line-height:1.6;">${warningText}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:18px 32px;border-top:1px solid #1e293b;text-align:center;background:#070d1f;">
            <p style="margin:0;font-size:11px;color:#64748b;">© ${new Date().getFullYear()} XSPY Trader · <a href="https://www.xspy-trader.com" style="color:#38bdf8;text-decoration:none;">xspy-trader.com</a></p>
            <p style="margin:4px 0 0;font-size:10px;color:#475569;">Sent securely from no-reply@xspy-trader.com</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/**
 * Sends a transactional email via the Resend SDK using our verified
 * production domain (xspy-trader.com).
 *
 * Falls back gracefully if RESEND_API_KEY is absent (e.g. local dev
 * without credentials).
 */
export async function sendEmail({ to, subject, html }: SendEmailOptions) {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey || apiKey.startsWith("re_placeholder")) {
    console.warn(
      "[email] RESEND_API_KEY not configured — skipping email dispatch."
    );
    return { ok: true, skipped: true };
  }

  try {
    const resend = new Resend(apiKey);

    const { data, error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to: [to],
      subject,
      html,
    });

    if (error) {
      console.error("[email] Resend SDK error:", error);
      return { ok: false, error };
    }

    console.log("[email] Email dispatched via Resend. ID:", data?.id);
    return { ok: true, id: data?.id };
  } catch (err) {
    console.error("[email] Unexpected Resend error:", err);
    return { ok: false, error: err };
  }
}
