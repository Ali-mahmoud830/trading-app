import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  SITE_URL,
  OFFICIAL_REF_LINK,
  getLivePlatformKnowledge,
} from "@/lib/telegram-bot-knowledge";
import { getGroupBotToken } from "@/lib/telegram-tokens";
import {
  TUTORIAL_VIDEOS,
  VideoTopic,
  detectVideoTopic,
  sendTutorialVideo,
} from "@/lib/telegram-tutorial-videos";

// ─── Admin Supabase Client ────────────────────────────────────────────────────
const adminClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);

const BOT_TOKEN = getGroupBotToken();
const BOT_ID = Number(BOT_TOKEN.split(":")[0]) || 8255653698;
const OTP_BOT_USERNAME = "@XSpyTraderOtp_bot";
const GEMINI_API_KEY = (
  process.env.GEMINI_API_KEY ||
  process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
  ""
).trim();

// ─── Rate Limiting (in-memory, per deployment instance) ──────────────────────
const rateLimitMap = new Map<number, number>();
const RATE_LIMIT_WINDOW_MS = 15000; // 15 seconds between AI responses per user

function isRateLimited(userId: number): boolean {
  const lastResponse = rateLimitMap.get(userId);
  if (lastResponse && Date.now() - lastResponse < RATE_LIMIT_WINDOW_MS) {
    return true;
  }
  rateLimitMap.set(userId, Date.now());
  return false;
}

// ─── Debug GET endpoint ───────────────────────────────────────────────────────
export async function GET() {
  await registerBotCommands().catch(() => {});
  return NextResponse.json({
    status: "ok",
    bot: "XSpyAIBot (Group & Q&A Bot)",
    hasBotToken: !!BOT_TOKEN,
    botTokenPrefix: BOT_TOKEN ? BOT_TOKEN.substring(0, 10) + "..." : "NOT SET",
    hasGeminiKey: !!GEMINI_API_KEY,
    geminiKeyPrefix: GEMINI_API_KEY
      ? GEMINI_API_KEY.substring(0, 10) + "..."
      : "NOT SET",
    model: "gemini-2.0-flash",
    version: "v10-video-tutorials",
    tutorialVideos: Object.keys(TUTORIAL_VIDEOS),
    commandsRegistered: true,
  });
}

// ─── URL Detection & Spam Guard ──────────────────────────────────────────────
const ALLOWED_DOMAINS = [
  "xspy-trader.com",
  "xspy-trader.vercel.app",
  "xspy_trader",
  "xspytrader",
  "t.me/xspytraderbot",
  "t.me/xspytraderotp_bot",
  "t.me/xspy_ai_bot",
  "t.me/xspyaibot",
];

function containsExternalLink(text: string): boolean {
  const urlRegex = /(https?:\/\/[^\s]+)|(t\.me\/[^\s]+)/gi;
  const matches = text.match(urlRegex) || [];

  for (const url of matches) {
    const lower = url.toLowerCase();
    if (ALLOWED_DOMAINS.some((domain) => lower.includes(domain))) continue;
    return true;
  }
  return false;
}

// ─── Advanced Anti-Fraud & Staff Impersonation Detection ─────────────────────
function containsImpersonationAttempt(text: string): boolean {
  const lower = text.toLowerCase();

  const impersonationTriggers = [
    // Arabic support impersonation / phishing
    "انا الدعم",
    "أنا الدعم",
    "خدمة العملاء",
    "فريق الدعم",
    "ادارة المنصة",
    "إدارة المنصة",
    "ادمن المنصة",
    "أدمن المنصة",
    "أنا المدير",
    "انا المدير",
    "أنا المشرف",
    "انا المشرف",
    "مسؤول الدعم",
    "موظف المنصة",
    "كلمني خاص",
    "تواصل معي خاص",
    "راسلني خاص",
    "تعال خاص",
    "ابعتلي خاص",
    "ارسل كود",
    "أرسل الكود",
    "رمز السحب",
    "كود التحقق",
    "رمز التحقق",
    "كلمة المرور",
    "كلمات المرور",
    "هات الكود",
    "ابعث الكود",
    // English
    "i am admin",
    "i am support",
    "official support",
    "xspy support",
    "xspy admin",
    "support agent",
    "head of support",
    "i work at xspy",
    "contact me in dm",
    "dm me for help",
    "send me your code",
    "give me your otp",
    "send me private message",
    "text me privately",
    "send your credentials",
    "send me your seed",
    // French
    "je suis le support",
    "admin officiel",
    "support officiel",
    "écrivez-moi en privé",
    "envoyez votre code",
    // German
    "ich bin der support",
    "offizieller support",
    "schreib mir privat",
    "sende deinen code",
    // Spanish
    "soy soporte",
    "soporte oficial",
    "escríbeme por privado",
    "escribeme por privado",
    "envía tu código",
    // Russian
    "я поддержка",
    "я администратор",
    "официальная поддержка",
    "напиши мне в лс",
    "отправь свой код",
  ];

  return impersonationTriggers.some((trigger) => lower.includes(trigger));
}

// ─── Telegram Markdown v1 Sanitizer ───────────────────────────────────────────
function escapeMarkdownV1Name(text: string): string {
  return (text || "Member").replace(/([*_`\[\]])/g, "\\$1");
}

function sanitizeTelegramMarkdown(text: string): string {
  return (text || "")
    // Convert CommonMark **bold** to Telegram Markdown v1 *bold*
    .replace(/\*\*([^*\n]+?)\*\*/g, "*$1*")
    // Convert Markdown headings (### Title) to bold lines
    .replace(/^#{1,6}\s+(.+)$/gm, "*$1*")
    // Prevent unescaped underscores inside @mentions (e.g. @XSpyTraderOtp_bot) from breaking Markdown v1
    .replace(/(^|[\s([\]])@([A-Za-z0-9_]+)/g, (_m, prefix, handle) => {
      return `${prefix}@${handle.replace(/_/g, "\\_")}`;
    })
    .trim();
}

// ─── Telegram API Helper ──────────────────────────────────────────────────────
async function callTelegram(method: string, body: object) {
  const res = await fetch(
    `https://api.telegram.org/bot${BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  return res.json();
}

// ─── Check Group Admin Permission (prevents muting group admins) ──────────────
async function isGroupAdmin(
  chatId: number | string,
  userId: number
): Promise<boolean> {
  try {
    const res = await callTelegram("getChatMember", {
      chat_id: chatId,
      user_id: userId,
    });
    const status = res?.result?.status;
    return status === "administrator" || status === "creator";
  } catch {
    return false;
  }
}

// ─── Register Telegram Bot Commands Menu ───────────────────────────────────────
async function registerBotCommands() {
  try {
    const commands = [
      { command: "start", description: "🚀 Main Menu & Welcome" },
      { command: "videos", description: "🎬 Step-by-Step Video Guides" },
      { command: "deposit", description: "💰 Manual & Instant Deposits" },
      { command: "instant", description: "⚡ Instant Automated Deposit" },
      { command: "withdraw", description: "💸 Withdraw Funds & Wallets" },
      { command: "deals", description: "📊 Today's Trades & Signals" },
      { command: "packages", description: "⛏️ Cloud Mining Packages" },
      { command: "referral", description: "🤝 Referral Program (3 Tiers)" },
      { command: "register", description: "📝 Create & Verify Account" },
      { command: "profile", description: "👤 Profile Setup & Security" },
      { command: "help", description: "🆘 Help & Support Guide" },
    ];
    await callTelegram("setMyCommands", { commands });
  } catch {}
}

// ─── Send Message (with Markdown sanitization & plaintext fallback) ───────────
async function sendMessage(
  chatId: number | string,
  text: string,
  options: {
    replyToMessageId?: number;
    replyMarkup?: object;
    parseMode?: "Markdown" | "HTML" | "MarkdownV2";
  } = {}
) {
  const { replyToMessageId, replyMarkup, parseMode = "Markdown" } = options;
  const formattedText =
    parseMode === "Markdown" ? sanitizeTelegramMarkdown(text) : text;

  let res = await callTelegram("sendMessage", {
    chat_id: chatId,
    text: formattedText,
    parse_mode: parseMode,
    ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });

  // Fallback to plaintext if Markdown parsing still fails
  if (!res.ok) {
    console.warn(
      `[GroupBot] Parse mode failed, retrying plaintext. Error:`,
      res.description
    );
    res = await callTelegram("sendMessage", {
      chat_id: chatId,
      text: formattedText,
      ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }
  return res;
}

// ─── Send Topic Response (Tutorial Video Above + Detailed Text Guide Below) ──
async function sendTopicResponse(
  chatId: number | string,
  topic: VideoTopic | null,
  text: string,
  lang: SupportedLang,
  options: {
    replyToMessageId?: number;
    replyMarkup?: object;
  } = {}
) {
  const { replyToMessageId, replyMarkup } = options;

  // Send the tutorial video first so it sits cleanly above the written explanation
  if (topic) {
    await sendTutorialVideo(BOT_TOKEN, chatId, topic, lang, {
      replyToMessageId,
    });
  }

  return sendMessage(chatId, text, {
    replyToMessageId,
    replyMarkup,
  });
}

// ─── Delete Message ───────────────────────────────────────────────────────────
async function deleteMessage(chatId: number | string, messageId: number) {
  return callTelegram("deleteMessage", {
    chat_id: chatId,
    message_id: messageId,
  });
}

// ─── Mute User (restrict permissions for 24h) ─────────────────────────────────
async function muteUser(chatId: number | string, userId: number) {
  const until = Math.floor(Date.now() / 1000) + 86400;
  return callTelegram("restrictChatMember", {
    chat_id: chatId,
    user_id: userId,
    permissions: {
      can_send_messages: false,
      can_send_audios: false,
      can_send_documents: false,
      can_send_photos: false,
      can_send_videos: false,
      can_send_video_notes: false,
      can_send_voice_notes: false,
      can_send_polls: false,
      can_send_other_messages: false,
      can_add_web_page_previews: false,
    },
    until_date: until,
  });
}

// ─── Ban User On Platform for 24h ────────────────────────────────────────────
async function banUserOnSite(telegramUserId: number): Promise<boolean> {
  try {
    const bannedUntil = new Date(Date.now() + 86400 * 1000).toISOString();

    const { data: profile } = await adminClient
      .from("user_profiles")
      .select("uid")
      .eq("telegram_chat_id", String(telegramUserId))
      .single();

    if (profile?.uid) {
      await adminClient
        .from("user_profiles")
        .update({
          status: "banned",
          banned_until: bannedUntil,
          ban_reason: "Posting external links in the official Telegram group",
        })
        .eq("uid", profile.uid);
      return true;
    }
  } catch (err) {
    console.error("[GroupBot] Failed to ban user on site:", err);
  }
  return false;
}

// ─── Log Admin Notification ───────────────────────────────────────────────────
async function logAdminNotification(
  type: string,
  title: string,
  message: string,
  data?: object
) {
  try {
    await adminClient.from("admin_notifications").insert({
      type,
      title,
      message,
      data: data || {},
      is_read: false,
      created_at: new Date().toISOString(),
    });
  } catch {
    // Non-critical — swallow error silently
  }
}

// ─── Supported Languages ──────────────────────────────────────────────────────
export type SupportedLang = "en" | "fr" | "de" | "ru";

interface BotResponse {
  text: string;
  topic: VideoTopic | null;
  replyMarkup?: object;
}

// ─── Language Detection ───────────────────────────────────────────────────────
function detectLanguage(text: string, userLang?: string): SupportedLang {
  // Arabic is strictly excluded from the bot: route any Arabic input or user to English
  if (/[\u0600-\u06FF]/.test(text)) return "en";
  if ((userLang || "").toLowerCase().startsWith("ar")) return "en";

  // 1. Script checks
  if (/[\u0400-\u04FF]/.test(text)) return "ru";

  const lower = (text || "").toLowerCase();

  // 2. Keyword detection for Latin-script languages
  if (
    /\b(bonjour|salut|retrait|retirer|depot|dépôt|déposer|comment|pourquoi|combien|parrainage|compte|sécurité|securite|argent|gagner|investir|merci)\b/i.test(
      lower
    )
  ) {
    return "fr";
  }

  if (
    /\b(hallo|guten|auszahlung|auszahlen|einzahlung|einzahlen|wie|warum|wieviel|überweisung|konto|sicherheit|geld|verdienen|anlegen|danke)\b/i.test(
      lower
    )
  ) {
    return "de";
  }

  // 3. User's Telegram interface language code
  const code = (userLang || "").toLowerCase();
  if (code.startsWith("fr")) return "fr";
  if (code.startsWith("de")) return "de";
  if (code.startsWith("ru")) return "ru";

  return "en";
}

// ─── Inline Keyboards ─────────────────────────────────────────────────────────
function buildWithdrawalInlineKeyboard(lang: SupportedLang) {
  const labels: Record<
    SupportedLang,
    { withdraw: string; profile: string }
  > = {
    en: {
      withdraw: "💸 Go to Withdraw Page",
      profile: "👤 Verify Profile Details",
    },
    fr: {
      withdraw: "💸 Page de retrait",
      profile: "👤 Mon Profil",
    },
    de: {
      withdraw: "💸 Auszahlungsseite öffnen",
      profile: "👤 Mein Profil",
    },
    ru: {
      withdraw: "💸 Перейти к выводу",
      profile: "👤 Настройки профиля",
    },
  };
  const l = labels[lang] || labels.en;
  return {
    inline_keyboard: [
      [{ text: l.withdraw, url: `${SITE_URL}/dashboard/withdraw` }],
      [{ text: l.profile, url: `${SITE_URL}/dashboard/profile` }],
    ],
  };
}

function buildVerificationInlineKeyboard(lang: SupportedLang) {
  const labels: Record<SupportedLang, { bot: string; profile: string }> = {
    en: { bot: "💬 Enable Telegram Alerts", profile: "👤 Open Profile Settings" },
    fr: {
      bot: "💬 Alertes Telegram",
      profile: "👤 Ouvrir le Profil",
    },
    de: { bot: "💬 Telegram Benachrichtigungen", profile: "👤 Profil öffnen" },
    ru: {
      bot: "💬 Уведомления Telegram",
      profile: "👤 Открыть профиль",
    },
  };
  const l = labels[lang] || labels.en;
  return {
    inline_keyboard: [
      [{ text: l.profile, url: `${SITE_URL}/dashboard/profile` }],
      [{ text: l.bot, url: "https://t.me/XSpyTraderOtp_bot" }],
    ],
  };
}

function buildDepositInlineKeyboard(
  lang: SupportedLang,
  mode: "manual" | "automatic" = "manual"
) {
  const labels: Record<
    SupportedLang,
    { manual: string; instant: string; watchInstant: string; watchManual: string }
  > = {
    en: {
      manual: "💰 Manual Deposit Page",
      instant: "⚡ Instant Automated Deposit",
      watchInstant: "🎬 Watch Instant Deposit Video",
      watchManual: "🎬 Watch Manual Deposit Video",
    },
    fr: {
      manual: "💰 Dépôt Manuel",
      instant: "⚡ Dépôt Instantané",
      watchInstant: "🎬 Voir vidéo Dépôt Instantané",
      watchManual: "🎬 Voir vidéo Dépôt Manuel",
    },
    de: {
      manual: "💰 Manuelle Einzahlung",
      instant: "⚡ Sofortige Einzahlung",
      watchInstant: "🎬 Video: Sofort-Einzahlung",
      watchManual: "🎬 Video: Manuelle Einzahlung",
    },
    ru: {
      manual: "💰 Ручной депозит",
      instant: "⚡ Мгновенный депозит",
      watchInstant: "🎬 Видео: Авто-депозит",
      watchManual: "🎬 Видео: Ручной депозит",
    },
  };
  const l = labels[lang] || labels.en;

  const altVideoBtn =
    mode === "automatic"
      ? { text: l.watchManual, callback_data: "video_manual_deposit" }
      : { text: l.watchInstant, callback_data: "video_automatic_deposit" };

  return {
    inline_keyboard: [
      [
        { text: l.instant, url: `${SITE_URL}/dashboard/instant-deposit` },
        { text: l.manual, url: `${SITE_URL}/dashboard/deposit` },
      ],
      [altVideoBtn],
    ],
  };
}

function buildTradingInlineKeyboard(lang: SupportedLang) {
  const labels: Record<SupportedLang, string> = {
    en: "📊 Go to Trading Page",
    fr: "📊 Aller sur la page de trading",
    de: "📊 Zur Trading-Seite",
    ru: "📊 Перейти к сделкам",
  };
  return {
    inline_keyboard: [
      [{ text: labels[lang] || labels.en, url: `${SITE_URL}/dashboard/trading` }],
    ],
  };
}

function buildPackagesInlineKeyboard(lang: SupportedLang) {
  const labels: Record<SupportedLang, string> = {
    en: "⛏️ View Investment Packages",
    fr: "⛏️ Voir les packs d'investissement",
    de: "⛏️ Pakete ansehen",
    ru: "⛏️ Посмотреть пакеты",
  };
  return {
    inline_keyboard: [
      [{ text: labels[lang] || labels.en, url: `${SITE_URL}/dashboard/packages` }],
    ],
  };
}

function buildReferralsInlineKeyboard(lang: SupportedLang) {
  const labels: Record<SupportedLang, string> = {
    en: "🤝 My Referrals & Team",
    fr: "🤝 Mes parrainages et équipe",
    de: "🤝 Meine Partner & Team",
    ru: "🤝 Моя партнёрская сеть",
  };
  return {
    inline_keyboard: [
      [{ text: labels[lang] || labels.en, url: `${SITE_URL}/dashboard/referrals` }],
    ],
  };
}

function buildRegisterInlineKeyboard(lang: SupportedLang) {
  const labels: Record<SupportedLang, string> = {
    en: "📝 Create Account Now",
    fr: "📝 Créer un compte maintenant",
    de: "📝 Jetzt Konto eröffnen",
    ru: "📝 Зарегистрироваться сейчас",
  };
  return {
    inline_keyboard: [
      [{ text: labels[lang] || labels.en, url: OFFICIAL_REF_LINK }],
    ],
  };
}

function buildTopicInlineKeyboard(
  topic: VideoTopic | null,
  lang: SupportedLang
): object | undefined {
  switch (topic) {
    case "withdraw":
      return buildWithdrawalInlineKeyboard(lang);
    case "manual_deposit":
      return buildDepositInlineKeyboard(lang, "manual");
    case "automatic_deposit":
      return buildDepositInlineKeyboard(lang, "automatic");
    case "trading":
      return buildTradingInlineKeyboard(lang);
    case "packages":
      return buildPackagesInlineKeyboard(lang);
    case "referrals":
      return buildReferralsInlineKeyboard(lang);
    case "register":
      return buildRegisterInlineKeyboard(lang);
    case "profile":
      return buildVerificationInlineKeyboard(lang);
    default:
      return undefined;
  }
}

function buildVideoMenuKeyboard(lang: SupportedLang) {
  const topics: VideoTopic[] = [
    "register",
    "profile",
    "automatic_deposit",
    "manual_deposit",
    "withdraw",
    "trading",
    "packages",
    "referrals",
  ];
  const rows: { text: string; callback_data: string }[][] = [];
  for (let i = 0; i < topics.length; i += 2) {
    const t1 = topics[i];
    const t2 = topics[i + 1];
    const row = [
      {
        text: TUTORIAL_VIDEOS[t1].titles[lang] || TUTORIAL_VIDEOS[t1].titles.en,
        callback_data: `video_${t1}`,
      },
    ];
    if (t2) {
      row.push({
        text: TUTORIAL_VIDEOS[t2].titles[lang] || TUTORIAL_VIDEOS[t2].titles.en,
        callback_data: `video_${t2}`,
      });
    }
    rows.push(row);
  }
  return { inline_keyboard: rows };
}

// ─── Persistent Reply Keyboard ────────────────────────────────────────────────
function buildPersistentReplyKeyboard(lang: SupportedLang) {
  const keyboards: Record<
    SupportedLang,
    {
      deals: string;
      packages: string;
      deposit: string;
      withdraw: string;
      referral: string;
      register: string;
    }
  > = {
    en: {
      deals: "📊 Today's Trades",
      packages: "⛏️ Mining Packages",
      deposit: "💰 Deposit Funds",
      withdraw: "💸 Withdraw Funds",
      referral: "🤝 Referral System",
      register: "🚀 Register Account",
    },
    fr: {
      deals: "📊 Trades du jour",
      packages: "⛏️ Packs Minage",
      deposit: "💰 Déposer",
      withdraw: "💸 Retirer",
      referral: "🤝 Parrainage",
      register: "🚀 Inscription",
    },
    de: {
      deals: "📊 Heutige Trades",
      packages: "⛏️ Mining-Pakete",
      deposit: "💰 Einzahlen",
      withdraw: "💸 Auszahlen",
      referral: "🤝 Empfehlungssystem",
      register: "🚀 Registrieren",
    },
    ru: {
      deals: "📊 Сделки сегодня",
      packages: "⛏️ Майнинг пакеты",
      deposit: "💰 Пополнить",
      withdraw: "💸 Вывести",
      referral: "🤝 Реферальная система",
      register: "🚀 Регистрация",
    },
  };

  const k = keyboards[lang] || keyboards.en;
  return {
    keyboard: [
      [{ text: k.deals }, { text: k.packages }],
      [{ text: k.deposit }, { text: k.withdraw }],
      [{ text: k.referral }, { text: k.register }],
    ],
    resize_keyboard: true,
    is_persistent: true,
  };
}

// ─── Command & Shortcut Matchers ──────────────────────────────────────────────
function extractCommand(text: string): string | null {
  const trimmed = (text || "").trim();
  if (!trimmed.startsWith("/")) return null;
  const firstToken = trimmed.split(/\s+/)[0].toLowerCase();
  // Strip @BotUsername suffix (e.g. /deposit@XSpyAIBot -> /deposit)
  return firstToken.split("@")[0];
}

function isDealsShortcut(text: string, cmd: string | null): boolean {
  if (cmd === "/deals" || cmd === "/trade" || cmd === "/trades") return true;
  const t = text.trim().toLowerCase();
  return (
    t.includes("صفقات اليوم") ||
    t.includes("today's trades") ||
    t.includes("trades du jour") ||
    t.includes("heutige trades") ||
    t.includes("сделки сегодня")
  );
}

function isPackagesShortcut(text: string, cmd: string | null): boolean {
  if (cmd === "/packages" || cmd === "/plans" || cmd === "/mining") return true;
  const t = text.trim().toLowerCase();
  return (
    t.includes("باقات التعدين") ||
    t.includes("mining packages") ||
    t.includes("packs minage") ||
    t.includes("mining-pakete") ||
    t.includes("майнинг пакеты")
  );
}

function isDepositShortcut(text: string, cmd: string | null): boolean {
  if (cmd === "/deposit") return true;
  const t = text.trim().toLowerCase();
  return (
    t === "💰 deposit funds" ||
    t === "💰 déposer" ||
    t === "💰 einzahlen" ||
    t === "💰 пополнить"
  );
}

function isInstantDepositShortcut(cmd: string | null): boolean {
  return cmd === "/instant" || cmd === "/autodeposit";
}

function isWithdrawShortcut(text: string, cmd: string | null): boolean {
  if (cmd === "/withdraw") return true;
  const t = text.trim().toLowerCase();
  return (
    t === "💸 withdraw funds" ||
    t === "💸 retirer" ||
    t === "💸 auszahlen" ||
    t === "💸 вывести"
  );
}

function isReferralShortcut(text: string, cmd: string | null): boolean {
  if (cmd === "/referral" || cmd === "/referrals") return true;
  const t = text.trim().toLowerCase();
  return (
    t.includes("نظام الإحالة") ||
    t.includes("برنامج الإحالة") ||
    t.includes("referral system") ||
    t.includes("parrainage") ||
    t.includes("empfehlungssystem") ||
    t.includes("реферальная система")
  );
}

function isRegisterShortcut(text: string, cmd: string | null): boolean {
  if (cmd === "/register") return true;
  const t = text.trim().toLowerCase();
  return (
    t.includes("تسجيل حساب") ||
    t.includes("register account") ||
    t.includes("inscription") ||
    t.includes("registrieren") ||
    t.includes("регистрация")
  );
}

function isProfileShortcut(cmd: string | null): boolean {
  return cmd === "/profile" || cmd === "/verify" || cmd === "/security";
}

function isWithdrawalQuery(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("withdraw") ||
    lower.includes("سحب") ||
    lower.includes("السحب") ||
    lower.includes("اسحب") ||
    lower.includes("retrait") ||
    lower.includes("retirer") ||
    lower.includes("auszahlung") ||
    lower.includes("auszahlen") ||
    lower.includes("abheben") ||
    lower.includes("вывод") ||
    lower.includes("вывести")
  );
}

// ─── Multilingual Knowledge Dictionary ────────────────────────────────────────
const FALLBACK_CONTENT: Record<
  SupportedLang,
  {
    withdraw: string;
    deposit: string;
    automaticDeposit: string;
    trade: string;
    package: string;
    referral: string;
    register: string;
    verify: string;
    defaultSupport: string;
  }
> = {
  en: {
    withdraw:
      `💸 *Withdrawal Policy & Guide — XSPY Trader*\n\n` +
      `*Minimum Withdrawal:* $21 | *Fee:* 8% only | *Processing Time:* 1 to 24 hours max\n` +
      `⚠️ *Frequency:* Only 1 withdrawal per 24 hours is permitted.\n\n` +
      `📋 *Withdrawal Steps:*\n` +
      `1️⃣ *Verify Profile:* Make sure your profile details are fully filled and saved.\n` +
      `2️⃣ *Add Wallet:* Open *Withdraw › Withdrawal Wallets* and click *Add New Wallet* (newly added wallets have a 24h security hold).\n` +
      `3️⃣ *Submit Request:* Switch to *Withdraw*, select your saved wallet, enter amount ($21+ or tap *MAX*), and submit.\n` +
      `4️⃣ *Email OTP Authorization:* A secure 6-digit confirmation code is sent to your registered *Gmail* address. Enter the code to confirm your payout.\n\n` +
      `🔒 *Note:* Withdrawals are protected exclusively via Gmail OTP. Never share your security code with anyone!\n\n` +
      `🌐 *Withdrawal Page:* ${SITE_URL}/dashboard/withdraw`,

    deposit:
      `💰 *How to Deposit on XSPY Trader*\n\n` +
      `*Minimum Deposit:* $51 to get started.\n\n` +
      `You can fund your account using two fast methods:\n\n` +
      `⚡ *1. Instant Automated Deposit (Recommended):*\n` +
      `• Choose *TRON (TRC-20)* or *BNB Chain (BEP-20)*\n` +
      `• Enter your amount and generate a unique address that credits your balance automatically on-chain.\n` +
      `🔗 ${SITE_URL}/dashboard/instant-deposit\n\n` +
      `📝 *2. Manual Deposit & Proof:*\n` +
      `1️⃣ Open *Dashboard › Deposit › Manual Deposit & Proof*\n` +
      `2️⃣ Select your preferred crypto network (USDT BEP20, TRC20, etc.)\n` +
      `3️⃣ Copy the displayed platform wallet address and transfer the exact amount\n` +
      `4️⃣ Upload a clear transaction screenshot and submit (reviewed in 5–15 minutes).\n` +
      `🔗 ${SITE_URL}/dashboard/deposit`,

    automaticDeposit:
      `⚡ *Instant Automated Crypto Deposit — XSPY Trader*\n\n` +
      `*Minimum Deposit:* $51 USDT | *Credit Speed:* Automatic upon blockchain confirmation\n\n` +
      `📋 *How It Works:*\n` +
      `1️⃣ Open *Instant Automated Deposit* from your Dashboard or Deposit tabs\n` +
      `2️⃣ Select your preferred network: *TRON (TRC-20)* or *BNB Chain (BEP-20)*\n` +
      `3️⃣ Choose a preset amount or enter any amount from *$51 USDT*\n` +
      `4️⃣ Review the Fee & Transfer Summary, then click *Generate Instant Deposit Address*\n` +
      `5️⃣ Transfer the exact displayed total — your balance credits automatically!\n\n` +
      `🌐 *Instant Deposit Page:* ${SITE_URL}/dashboard/instant-deposit`,

    trade:
      `📊 *Daily Trading Deals on XSPY Trader*\n\n` +
      `Guaranteed daily trading deals opened by administration (Monday through Friday) with high profit margins:\n\n` +
      `⏱️ *30-second trade:* *2% profit*\n` +
      `⏱️ *45-second trade:* *2.5% profit*\n` +
      `⏱️ *60-second trade:* *3% profit*\n\n` +
      `📋 *How to Participate:*\n` +
      `1️⃣ Open *Dashboard › Trading* and select your trading asset (e.g. EUR/USD, GBP/USD, Gold)\n` +
      `2️⃣ Enter your trade stake ($51+) and select the active *Period*\n` +
      `3️⃣ Click *BUY* or *SELL* — profits are credited automatically upon expiration!\n\n` +
      `💡 *Example:* Joining a 60-second trade with $100 earns +$3 net profit in 60 seconds (Total: $103).\n\n` +
      `🌐 *Trading Page:* ${SITE_URL}/dashboard/trading`,

    package:
      `⛏️ *Mining Packages on XSPY Trader*\n\n` +
      `Choose a package to earn automated daily earnings credited every 24 hours:\n\n` +
      `1️⃣ *Beginner Package:*\n` +
      `💵 Investment: $51 to $100 | 🔹 Daily Commission: *1.5%* | ⏳ Duration: *7 days*\n\n` +
      `2️⃣ *Professional Plan:*\n` +
      `💵 Investment: $101 to $150 | 🔹 Daily Commission: *1.8%* | ⏳ Duration: *18 days*\n\n` +
      `3️⃣ *VIP Plan:*\n` +
      `💵 Investment: $151 to $200 | 🔹 Daily Commission: *2.0%* | ⏳ Duration: *30 days*\n\n` +
      `🔹 *How to Activate:* Open *Packages*, enter your amount (or use the slider), review the *Profit Calculator*, and click *Activate Package*. Your full principal is returned at completion!\n\n` +
      `🌐 *Packages Page:* ${SITE_URL}/dashboard/packages`,

    referral:
      `🤝 *Referral Program on XSPY Trader*\n\n` +
      `Earn generous rewards across 3 streams and 3 team levels:\n\n` +
      `🎁 *1. Basic Deposit Referrals:*\n` +
      `🥇 Level 1: *7%* | 🥈 Level 2: *4%* | 🥉 Level 3: *2%*\n\n` +
      `📈 *2. Trading Referral Earnings (from team's profits):*\n` +
      `🥇 Level 1: *7%* | 🥈 Level 2: *4%* | 🥉 Level 3: *2%*\n\n` +
      `📦 *3. Mining Plan Referral Earnings:*\n` +
      `🥇 Level 1: *7%* | 🥈 Level 2: *4%* | 🥉 Level 3: *2%*\n\n` +
      `🔗 *Your Referral Link:* ${SITE_URL}/dashboard/referrals`,

    register:
      `🚀 *How to Register & Verify Your XSPY Trader Account*\n\n` +
      `Follow these quick steps to get started:\n` +
      `1️⃣ Open the official registration page: ${OFFICIAL_REF_LINK}\n` +
      `2️⃣ Enter your full name, active email address, and a strong password (8+ chars)\n` +
      `3️⃣ Make sure the *Referral Code* field is filled, then click *Create Account*\n` +
      `4️⃣ Check your inbox for the *6-digit verification code* and click *Verify Account*\n\n` +
      `💵 *Min Deposit:* $51 | 💸 *Min Withdrawal:* $21 (8% fee)\n\n` +
      `🔗 *Register here:* ${OFFICIAL_REF_LINK}`,

    verify:
      `🔐 *Profile Setup, Security & Alerts on XSPY Trader*\n\n` +
      `1️⃣ Open *Dashboard › Profile* and click *Edit Profile* to save your full personal details & address.\n` +
      `2️⃣ *Telegram Alerts (Optional):* Open [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot), click *START*, copy your *Chat ID*, paste it in your Profile, and verify via Gmail code.\n` +
      `3️⃣ *Security Tab:* Update your password anytime using your current password + 6-digit Gmail OTP.\n` +
      `4️⃣ *Activity Tab:* Track all your deposits, trades, and withdrawals in real time.\n\n` +
      `🛡️ *Note:* Withdrawals are authorized exclusively via *Gmail OTP*. Never share codes with anyone!\n\n` +
      `🌐 *Profile Page:* ${SITE_URL}/dashboard/profile`,

    defaultSupport:
      `🤖 *XSPY Trader Official Support AI*\n\n` +
      `Welcome! I am here 24/7 with full guides and step-by-step tutorial videos for:\n\n` +
      `📊 *Daily Trading (2% - 3%)*\n` +
      `⛏️ *Mining Packages (1.5% - 2% daily, 7-30 days)*\n` +
      `🤝 *3-Tier Referral Rewards (7% - 4% - 2%)*\n` +
      `💰 *Deposits ($51 min — Instant & Manual)*\n` +
      `💸 *Withdrawals ($21 min, 8% fee, Gmail 2FA)*\n\n` +
      `💡 Use /videos to browse all video tutorials or ask any question directly!\n\n` +
      `🌐 *Register:* ${OFFICIAL_REF_LINK}`,
  },

  fr: {
    withdraw:
      `💸 *Comment effectuer un retrait sur XSPY Trader*\n\n` +
      `*Minimum :* 21 $ | *Frais :* 8 % seulement | *Délai de traitement :* 1h à 24h maximum\n` +
      `⚠️ *Limite :* Un seul retrait toutes les 24 heures est autorisé.\n\n` +
      `📋 *Étapes de retrait et sécurité :*\n` +
      `1️⃣ *Complétez votre profil :* Vos informations doivent être enregistrées.\n` +
      `2️⃣ *Portefeuille de retrait :* Dans *Retirer › Portefeuilles de retrait*, cliquez *Ajouter un portefeuille* (délai de sécurité de 24h pour les nouveaux ajouts).\n` +
      `3️⃣ *Demande de retrait :* Sélectionnez votre adresse, saisissez le montant (min 21 $) et validez.\n` +
      `4️⃣ *Validation par Gmail OTP :* Un code de sécurité secret à 6 chiffres est envoyé sur votre adresse *Gmail* enregistrée pour valider la transaction.\n\n` +
      `🔒 *Sécurité :* Le retrait est protégé exclusivement par votre code Gmail. Ne le partagez jamais !\n\n` +
      `🌐 *Page de retrait :* ${SITE_URL}/dashboard/withdraw`,

    deposit:
      `💰 *Comment effectuer un dépôt sur XSPY Trader*\n\n` +
      `*Dépôt minimum :* 51 $ pour démarrer.\n\n` +
      `Deux méthodes simples sont disponibles :\n\n` +
      `⚡ *1. Dépôt Automatisé Instantané (Recommandé) :*\n` +
      `• Choisissez *TRON (TRC-20)* ou *BNB Chain (BEP-20)*\n` +
      `• Générez une adresse unique : votre solde est crédité automatiquement dès confirmation.\n` +
      `🔗 ${SITE_URL}/dashboard/instant-deposit\n\n` +
      `📝 *2. Dépôt Manuel & Preuve :*\n` +
      `1️⃣ Allez dans *Tableau de bord › Dépôt Manuel*\n` +
      `2️⃣ Choisissez le réseau (USDT BEP20, TRC20, etc.) et copiez l'adresse\n` +
      `3️⃣ Transférez le montant exact et téléversez la capture d'écran du reçu\n` +
      `4️⃣ Validation rapide en 5 à 15 minutes.\n` +
      `🔗 ${SITE_URL}/dashboard/deposit`,

    automaticDeposit:
      `⚡ *Dépôt Crypto Automatisé Instantané — XSPY Trader*\n\n` +
      `*Dépôt minimum :* 51 $ USDT | *Crédit :* Automatique sur la blockchain\n\n` +
      `📋 *Étapes :*\n` +
      `1️⃣ Ouvrez *Dépôt Automatisé Instantané*\n` +
      `2️⃣ Sélectionnez *TRON (TRC-20)* ou *BNB Chain (BEP-20)*\n` +
      `3️⃣ Choisissez un montant à partir de *51 $ USDT*\n` +
      `4️⃣ Cliquez sur *Générer l'adresse de dépôt* et envoyez le montant exact indiqué.\n\n` +
      `🌐 *Page Dépôt Instantané :* ${SITE_URL}/dashboard/instant-deposit`,

    trade:
      `📊 *Trading Quotidien sur XSPY Trader*\n\n` +
      `Des sessions de trading quotidiennes garanties ouvertes par l'administration (du lundi au vendredi) :\n\n` +
      `⏱️ *Trade de 30 secondes :* *2 % de profit*\n` +
      `⏱️ *Trade de 45 secondes :* *2,5 % de profit*\n` +
      `⏱️ *Trade de 60 secondes :* *3 % de profit*\n\n` +
      `📋 *Comment participer :*\n` +
      `1️⃣ Ouvrez *Tableau de bord › Trading* et choisissez l'actif (EUR/USD, GBP/USD, Or)\n` +
      `2️⃣ Choisissez votre mise (51 $+) et la durée\n` +
      `3️⃣ Cliquez *BUY* ou *SELL* — vos bénéfices sont crédités à la fin du chrono !\n\n` +
      `💡 *Exemple :* 100 $ misés sur 60s rapportent *3 $ de profit net* (Total : 103 $).\n\n` +
      `🌐 *Page de trading :* ${SITE_URL}/dashboard/trading`,

    package:
      `⛏️ *Packs d'Investissement & Minage sur XSPY Trader*\n\n` +
      `Choisissez un pack et recevez des profits automatiques chaque 24 heures :\n\n` +
      `1️⃣ *Pack Débutant (Beginner) :*\n` +
      `💵 Investissement : 51 $ à 100 $ | 🔹 Commission journalière : *1,5 %* | ⏳ Durée : *7 jours*\n\n` +
      `2️⃣ *Pack Professionnel (Professional) :*\n` +
      `💵 Investissement : 101 $ à 150 $ | 🔹 Commission journalière : *1,8 %* | ⏳ Durée : *18 jours*\n\n` +
      `3️⃣ *Pack VIP :*\n` +
      `💵 Investissement : 151 $ à 200 $ | 🔹 Commission journalière : *2,0 %* | ⏳ Durée : *30 jours*\n\n` +
      `🔹 *Système de profit :* Vos gains sont versés chaque 24 heures et votre capital initial est restitué à la fin du pack !\n\n` +
      `🌐 *Page des packs :* ${SITE_URL}/dashboard/packages`,

    referral:
      `🤝 *Programme de Parrainage sur XSPY Trader*\n\n` +
      `Touchez des commissions généreuses sur 3 niveaux d'équipe et 3 filières :\n\n` +
      `🎁 *1. Parrainage sur les dépôts :*\n` +
      `🥇 Niveau 1 : *7 %* | 🥈 Niveau 2 : *4 %* | 🥉 Niveau 3 : *2 %*\n\n` +
      `📈 *2. Parrainage sur les gains de trading :*\n` +
      `🥇 Niveau 1 : *7 %* | 🥈 Niveau 2 : *4 %* | 🥉 Niveau 3 : *2 %*\n\n` +
      `📦 *3. Parrainage sur les packs de minage :*\n` +
      `🥇 Niveau 1 : *7 %* | 🥈 Niveau 2 : *4 %* | 🥉 Niveau 3 : *2 %*\n\n` +
      `🔗 *Votre lien de parrainage :* ${SITE_URL}/dashboard/referrals`,

    register:
      `🚀 *Créer et vérifier votre compte XSPY Trader*\n\n` +
      `1️⃣ Ouvrez le lien officiel : ${OFFICIAL_REF_LINK}\n` +
      `2️⃣ Saisissez votre nom complet, votre e-mail actif et un mot de passe sécurisé\n` +
      `3️⃣ Vérifiez que le *Code de parrainage* est renseigné puis cliquez *Créer un compte*\n` +
      `4️⃣ Entrez le *code à 6 chiffres* reçu par e-mail pour activer votre profil.\n\n` +
      `💵 *Dépôt minimum :* 51 $ | 💸 *Retrait minimum :* 21 $ (frais 8 %)\n\n` +
      `🔗 *Inscription :* ${OFFICIAL_REF_LINK}`,

    verify:
      `🔐 *Profil, Sécurité & Alertes sur XSPY Trader*\n\n` +
      `1️⃣ Dans *Profil › Modifier le profil*, complétez vos informations personnelles.\n` +
      `2️⃣ *Alertes Telegram (Optionnel) :* Ouvrez [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot), cliquez *START*, copiez votre *Chat ID* et enregistrez-le dans votre Profil.\n` +
      `3️⃣ *Onglet Sécurité :* Modifiez votre mot de passe avec validation par code OTP Gmail.\n\n` +
      `🛡️ *Rappel :* Les retraits sont autorisés *exclusivement par code OTP Gmail*.\n\n` +
      `🌐 *Mon Profil :* ${SITE_URL}/dashboard/profile`,

    defaultSupport:
      `🤖 *Support Officiel XSPY Trader*\n\n` +
      `Bienvenue ! Je suis à votre service 24h/24 avec des guides détaillés et vidéos :\n\n` +
      `📊 *Trading Quotidien (2% - 3%)*\n` +
      `⛏️ *Packs Minage (1,5% - 2%/jour, 7-30 jours)*\n` +
      `🤝 *Parrainage (7% - 4% - 2%)*\n` +
      `💰 *Dépôt (51 $ min — Instantané & Manuel)*\n` +
      `💸 *Retrait (21 $ min, frais 8%)*\n\n` +
      `💡 Utilisez /videos pour voir tous les tutoriels vidéo !\n\n` +
      `🌐 *Inscription :* ${OFFICIAL_REF_LINK}`,
  },

  de: {
    withdraw:
      `💸 *Auszahlungsrichtlinien & Anleitung — XSPY Trader*\n\n` +
      `*Mindestauszahlung:* 21 $ | *Gebühr:* nur 8 % | *Bearbeitungszeit:* 1 bis maximal 24 Stunden\n` +
      `⚠️ *Häufigkeit:* Es ist nur 1 Auszahlung alle 24 Stunden erlaubt.\n\n` +
      `📋 *Schritte zur Auszahlung:*\n` +
      `1️⃣ *Profil überprüfen:* Vergewissern Sie sich, dass Ihre Profildaten vollständig gespeichert sind.\n` +
      `2️⃣ *Wallet hinterlegen:* Unter *Auszahlungs-Wallets › Neue Wallet* hinzufügen (24h Sicherheitssperre für neue Wallets).\n` +
      `3️⃣ *Auszahlung beantragen:* Wallet wählen, Betrag eingeben (ab 21 $) und absenden.\n` +
      `4️⃣ *Gmail OTP Autorisierung:* Ein 6-stelliger Sicherheitscode wird an Ihre registrierte *Gmail-Adresse* gesendet. Geben Sie den Code zur Freigabe ein.\n\n` +
      `🔒 *Hinweis:* Auszahlungen sind exklusiv per Gmail OTP geschützt. Teilen Sie niemals Ihre Codes!\n\n` +
      `🌐 *Auszahlungsseite:* ${SITE_URL}/dashboard/withdraw`,

    deposit:
      `💰 *So funktioniert die Einzahlung auf XSPY Trader*\n\n` +
      `*Mindesteinzahlung:* 51 $ zum Starten.\n\n` +
      `Es stehen zwei Methoden zur Verfügung:\n\n` +
      `⚡ *1. Sofortige automatische Einzahlung (Empfohlen):*\n` +
      `• Wählen Sie *TRON (TRC-20)* oder *BNB Chain (BEP-20)*\n` +
      `• Generieren Sie eine eigene Adresse — die Gutschrift erfolgt automatisch nach Bestätigung.\n` +
      `🔗 ${SITE_URL}/dashboard/instant-deposit\n\n` +
      `📝 *2. Manuelle Einzahlung & Nachweis:*\n` +
      `1️⃣ Öffnen Sie *Dashboard › Einzahlen*\n` +
      `2️⃣ Netzwerk wählen (USDT BEP20, TRC20 usw.) und Adresse kopieren\n` +
      `3️⃣ Betrag überweisen und Zahlungsnachweis-Screenshot hochladen (Prüfung in 5–15 Min.).\n` +
      `🔗 ${SITE_URL}/dashboard/deposit`,

    automaticDeposit:
      `⚡ *Sofortige automatische Krypto-Einzahlung — XSPY Trader*\n\n` +
      `*Mindesteinzahlung:* 51 $ USDT | *Gutschrift:* Automatisch on-chain\n\n` +
      `📋 *So funktioniert es:*\n` +
      `1️⃣ Öffnen Sie *Sofortige automatische Einzahlung*\n` +
      `2️⃣ Wählen Sie *TRON (TRC-20)* oder *BNB Chain (BEP-20)*\n` +
      `3️⃣ Betrag ab *51 $ USDT* eingeben und *Einzahlungsadresse generieren* klicken\n` +
      `4️⃣ Exakten Betrag senden — Guthaben wird automatisch gutgeschrieben!\n\n` +
      `🌐 *Sofort-Einzahlung:* ${SITE_URL}/dashboard/instant-deposit`,

    trade:
      `📊 *Tägliche Trading-Runden auf XSPY Trader*\n\n` +
      `Garantierte tägliche Admin-Trades (Montag bis Freitag) mit attraktiven Renditen:\n\n` +
      `⏱️ *30-Sekunden-Trade:* *2 % Gewinn*\n` +
      `⏱️ *45-Sekunden-Trade:* *2,5 % Gewinn*\n` +
      `⏱️ *60-Sekunden-Trade:* *3 % Gewinn*\n\n` +
      `📋 *So nehmen Sie teil:*\n` +
      `1️⃣ Öffnen Sie *Dashboard › Trading* und wählen Sie ein Asset (EUR/USD, GBP/USD, Gold)\n` +
      `2️⃣ Einsatz (ab 51 $) und Dauer festlegen\n` +
      `3️⃣ *BUY* oder *SELL* klicken — Gewinne werden automatisch gutgeschrieben!\n\n` +
      `💡 *Beispiel:* 100 $ Einsatz im 60s-Trade = *3 $ Reingewinn* (Gesamt: 103 $).\n\n` +
      `🌐 *Trading-Seite:* ${SITE_URL}/dashboard/trading`,

    package:
      `⛏️ *Mining- & Anlagepakete auf XSPY Trader*\n\n` +
      `Wählen Sie Ihr Paket für automatische tägliche Erträge (Gutschrift alle 24 Std.):\n\n` +
      `1️⃣ *Beginner-Paket:*\n` +
      `💵 Anlage: 51 $ bis 100 $ | 🔹 Tägliche Rendite: *1,5 %* | ⏳ Laufzeit: *7 Tage*\n\n` +
      `2️⃣ *Professional-Paket:*\n` +
      `💵 Anlage: 101 $ bis 150 $ | 🔹 Tägliche Rendite: *1,8 %* | ⏳ Laufzeit: *18 Tage*\n\n` +
      `3️⃣ *VIP-Paket:*\n` +
      `💵 Anlage: 151 $ bis 200 $ | 🔹 Tägliche Rendite: *2,0 %* | ⏳ Laufzeit: *30 Tage*\n\n` +
      `🔹 *Auszahlungssystem:* Erträge alle 24 Stunden + 100 % Kapitalrückzahlung nach Ablauf!\n\n` +
      `🌐 *Pakete-Seite:* ${SITE_URL}/dashboard/packages`,

    referral:
      `🤝 *Partnerprogramm auf XSPY Trader*\n\n` +
      `Verdienen Sie Provisionen über 3 Ebenen und 3 Einnahmequellen:\n\n` +
      `🎁 *1. Basis-Partnerprovisionen (aus Einzahlungen):*\n` +
      `🥇 Ebene 1: *7 %* | 🥈 Ebene 2: *4 %* | 🥉 Ebene 3: *2 %*\n\n` +
      `📈 *2. Trading-Partnerprovisionen (aus Gewinnen):*\n` +
      `🥇 Ebene 1: *7 %* | 🥈 Ebene 2: *4 %* | 🥉 Ebene 3: *2 %*\n\n` +
      `📦 *3. Mining-Paket-Provisionen:*\n` +
      `🥇 Ebene 1: *7 %* | 🥈 Ebene 2: *4 %* | 🥉 Ebene 3: *2 %*\n\n` +
      `🔗 *Ihr Partnerlink:* ${SITE_URL}/dashboard/referrals`,

    register:
      `🚀 *Konto bei XSPY Trader erstellen & verifizieren*\n\n` +
      `1️⃣ Öffnen Sie die offizielle Registrierung: ${OFFICIAL_REF_LINK}\n` +
      `2️⃣ Name, aktive E-Mail und sicheres Passwort eingeben\n` +
      `3️⃣ Empfehlungscode prüfen und *Konto erstellen* klicken\n` +
      `4️⃣ Geben Sie den *6-stelligen Bestätigungscode* aus Ihrer E-Mail ein.\n\n` +
      `💵 *Mindesteinzahlung:* 51 $ | 💸 *Mindestauszahlung:* 21 $ (8 % Gebühr)\n\n` +
      `🔗 *Hier registrieren:* ${OFFICIAL_REF_LINK}`,

    verify:
      `🔐 *Profil, Sicherheit & Telegram-Alerts auf XSPY Trader*\n\n` +
      `1️⃣ Unter *Profil › Profil bearbeiten* alle persönlichen Daten vollständig speichern.\n` +
      `2️⃣ *Telegram-Alerts (Optional):* Öffnen Sie [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot), drücken *START*, kopieren Ihre *Chat-ID* und speichern sie im Profil.\n` +
      `3️⃣ *Sicherheit:* Passwort jederzeit per Gmail OTP ändern.\n\n` +
      `🛡️ *Hinweis:* Auszahlungen werden exklusiv per *Gmail OTP* autorisiert!\n\n` +
      `🌐 *Profilseite:* ${SITE_URL}/dashboard/profile`,

    defaultSupport:
      `🤖 *Offizieller XSPY Trader AI-Support*\n\n` +
      `Willkommen! Ich helfe Ihnen 24/7 mit Text- & Video-Anleitungen zu:\n\n` +
      `📊 *Trading (2% - 3%)*\n` +
      `⛏️ *Mining-Pakete (1,5% - 2% täglich, 7-30 Tage)*\n` +
      `🤝 *Partnerprogramm (7% - 4% - 2%)*\n` +
      `💰 *Einzahlung (ab 51 $ — Sofort & Manuell)*\n` +
      `💸 *Auszahlung (ab 21 $, 8% Gebühr)*\n\n` +
      `💡 Nutzen Sie /videos für alle Video-Anleitungen!\n\n` +
      `🌐 *Registrierung:* ${OFFICIAL_REF_LINK}`,
  },

  ru: {
    withdraw:
      `💸 *Инструкция и правила вывода средств — XSPY Trader*\n\n` +
      `*Минимальный вывод:* $21 | *Комиссия:* всего 8% | *Срок обработки:* от 1 до 24 часов\n` +
      `⚠️ *Лимит:* разрешён только 1 вывод каждые 24 часа.\n\n` +
      `📋 *Шаги для вывода средств:*\n` +
      `1️⃣ *Заполните профиль:* Убедитесь, что данные вашего профиля сохранены.\n` +
      `2️⃣ *Добавьте кошелёк:* В разделе *Кошельки для вывода* нажмите *Добавить кошелёк* (24ч защитный период для новых кошельков).\n` +
      `3️⃣ *Подайте заявку:* Выберите кошелёк, укажите сумму (от $21 или *MAX*) и отправьте.\n` +
      `4️⃣ *Авторизация через Gmail OTP:* 6-значный код безопасности отправляется на ваш зарегистрированный *Gmail*. Введите его для подтверждения.\n\n` +
      `🔒 *Безопасность:* Вывод защищён исключительно кодом через Gmail. Никогда не сообщайте коды третьим лицам!\n\n` +
      `🌐 *Страница вывода:* ${SITE_URL}/dashboard/withdraw`,

    deposit:
      `💰 *Как пополнить счёт на XSPY Trader*\n\n` +
      `*Минимальный депозит:* от $51.\n\n` +
      `Доступны два способа пополнения:\n\n` +
      `⚡ *1. Мгновенный автоматический депозит (Рекомендуется):*\n` +
      `• Выберите *TRON (TRC-20)* или *BNB Chain (BEP-20)*\n` +
      `• Сгенерируйте уникальный адрес — баланс зачислится автоматически.\n` +
      `🔗 ${SITE_URL}/dashboard/instant-deposit\n\n` +
      `📝 *2. Ручной депозит и скриншот чека:*\n` +
      `1️⃣ Откройте *Панель › Депозит*\n` +
      `2️⃣ Выберите сеть (USDT BEP20, TRC20 и др.) и скопируйте адрес\n` +
      `3️⃣ Переведите средства и загрузите скриншот перевода (проверка 5–15 минут).\n` +
      `🔗 ${SITE_URL}/dashboard/deposit`,

    automaticDeposit:
      `⚡ *Мгновенное автоматическое пополнение — XSPY Trader*\n\n` +
      `*Минимальный депозит:* $51 USDT | *Зачисление:* Автоматически в блокчейне\n\n` +
      `📋 *Шаги:*\n` +
      `1️⃣ Откройте *Мгновенный автоматический депозит*\n` +
      `2️⃣ Выберите сеть *TRON (TRC-20)* или *BNB Chain (BEP-20)*\n` +
      `3️⃣ Укажите сумму от *$51 USDT* и нажмите *Создать адрес для депозита*\n` +
      `4️⃣ Переведите точную сумму — баланс пополнится автоматически!\n\n` +
      `🌐 *Авто-депозит:* ${SITE_URL}/dashboard/instant-deposit`,

    trade:
      `📊 *Ежедневный трейдинг на платформе XSPY Trader*\n\n` +
      `Гарантированные ежедневные торговые сделки от администрации (с понедельника по пятницу):\n\n` +
      `⏱️ *Сделка 30 сек:* *2% прибыли*\n` +
      `⏱️ *Сделка 45 сек:* *2.5% прибыли*\n` +
      `⏱️ *Сделка 60 сек:* *3% прибыли*\n\n` +
      `📋 *Как участвовать:*\n` +
      `1️⃣ Перейдите в *Трейдинг* и выберите актив (EUR/USD, GBP/USD, Gold)\n` +
      `2️⃣ Укажите ставку (от $51) и длительность\n` +
      `3️⃣ Нажмите *BUY* или *SELL* — прибыль зачисляется автоматически после завершения таймера!\n\n` +
      `💡 *Пример:* Вход на $100 в раунд 60 секунд приносит *$3 чистой прибыли* (Итого: $103).\n\n` +
      `🌐 *Страница трейдинга:* ${SITE_URL}/dashboard/trading`,

    package:
      `⛏️ *Пакеты майнинга на платформе XSPY Trader*\n\n` +
      `Выберите пакет и получайте пассивный доход каждые 24 часа:\n\n` +
      `1️⃣ *Пакет Beginner:*\n` +
      `💵 Инвестиция: $51 – $100 | 🔹 Доход в день: *1.5%* | ⏳ Срок: *7 дней*\n\n` +
      `2️⃣ *Пакет Professional:*\n` +
      `💵 Инвестиция: $101 – $150 | 🔹 Доход в день: *1.8%* | ⏳ Срок: *18 дней*\n\n` +
      `3️⃣ *Пакет VIP:*\n` +
      `💵 Инвестиция: $151 – $200 | 🔹 Доход в день: *2.0%* | ⏳ Срок: *30 дней*\n\n` +
      `🔹 *Система начислений:* Прибыль поступает каждые 24 часа, а по завершении срока весь депозит возвращается на баланс!\n\n` +
      `🌐 *Страница пакетов:* ${SITE_URL}/dashboard/packages`,

    referral:
      `🤝 *Партнёрская программа XSPY Trader*\n\n` +
      `Получайте доход по 3 направлениям и 3 уровням команды:\n\n` +
      `🎁 *1. Партнёрка с депозитов:*\n` +
      `🥇 Уровень 1: *7%* | 🥈 Уровень 2: *4%* | 🥉 Уровень 3: *2%*\n\n` +
      `📈 *2. Партнёрка с дохода от трейдинга команды:*\n` +
      `🥇 Уровень 1: *7%* | 🥈 Уровень 2: *4%* | 🥉 Уровень 3: *2%*\n\n` +
      `📦 *3. Партнёрка с пакетов майнинга:*\n` +
      `🥇 Уровень 1: *7%* | 🥈 Уровень 2: *4%* | 🥉 Уровень 3: *2%*\n\n` +
      `🔗 *Ваша партнёрская ссылка:* ${SITE_URL}/dashboard/referrals`,

    register:
      `🚀 *Регистрация и активация аккаунта XSPY Trader*\n\n` +
      `1️⃣ Откройте официальную ссылку: ${OFFICIAL_REF_LINK}\n` +
      `2️⃣ Укажите имя, активный email и надёжный пароль\n` +
      `3️⃣ Убедитесь, что *реферальный код* заполнен, и нажмите *Создать аккаунт*\n` +
      `4️⃣ Введите *6-значный код* из письма для подтверждения аккаунта.\n\n` +
      `💵 *Мин. депозит:* $51 | 💸 *Мин. вывод:* $21 (комиссия 8%)\n\n` +
      `🔗 *Регистрация:* ${OFFICIAL_REF_LINK}`,

    verify:
      `🔐 *Настройка профиля, безопасность и Telegram — XSPY Trader*\n\n` +
      `1️⃣ В разделе *Профиль › Редактировать* заполните и сохраните все личные данные.\n` +
      `2️⃣ *Оповещения Telegram (Опционально):* Откройте [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot), нажмите *START*, скопируйте *Chat ID* и вставьте в профиле.\n` +
      `3️⃣ *Безопасность:* Смена пароля и вывод подтверждаются исключительно кодом через *Gmail OTP*.\n\n` +
      `🌐 *Профиль:* ${SITE_URL}/dashboard/profile`,

    defaultSupport:
      `🤖 *Официальная поддержка XSPY Trader*\n\n` +
      `Приветствую! Я отвечу на любые вопросы и отправлю видео-инструкции:\n\n` +
      `📊 *Трейдинг (2% - 3%)*\n` +
      `⛏️ *Пакеты майнинга (1.5% - 2% в день, 7-30 дней)*\n` +
      `🤝 *Партнёрская программа (7% - 4% - 2%)*\n` +
      `💰 *Депозит (от $51 — Авто и Ручной)*\n` +
      `💸 *Вывод (от $21, комиссия 8%)*\n\n` +
      `💡 Отправьте /videos чтобы посмотреть все видео-руководства!\n\n` +
      `🌐 *Регистрация:* ${OFFICIAL_REF_LINK}`,
  },
};

// ─── Keyword Fallback Answers ─────────────────────────────────────────────────
function getKeywordFallback(
  userMessage: string,
  lang: SupportedLang = "en"
): BotResponse {
  const c = FALLBACK_CONTENT[lang] || FALLBACK_CONTENT.en;
  const topic = detectVideoTopic(userMessage);

  switch (topic) {
    case "withdraw":
      return {
        text: c.withdraw,
        topic: "withdraw",
        replyMarkup: buildTopicInlineKeyboard("withdraw", lang),
      };
    case "automatic_deposit":
      return {
        text: c.automaticDeposit,
        topic: "automatic_deposit",
        replyMarkup: buildTopicInlineKeyboard("automatic_deposit", lang),
      };
    case "manual_deposit":
      return {
        text: c.deposit,
        topic: "manual_deposit",
        replyMarkup: buildTopicInlineKeyboard("manual_deposit", lang),
      };
    case "trading":
      return {
        text: c.trade,
        topic: "trading",
        replyMarkup: buildTopicInlineKeyboard("trading", lang),
      };
    case "packages":
      return {
        text: c.package,
        topic: "packages",
        replyMarkup: buildTopicInlineKeyboard("packages", lang),
      };
    case "referrals":
      return {
        text: c.referral,
        topic: "referrals",
        replyMarkup: buildTopicInlineKeyboard("referrals", lang),
      };
    case "register":
      return {
        text: c.register,
        topic: "register",
        replyMarkup: buildTopicInlineKeyboard("register", lang),
      };
    case "profile":
      return {
        text: c.verify,
        topic: "profile",
        replyMarkup: buildTopicInlineKeyboard("profile", lang),
      };
    default:
      return {
        text: c.defaultSupport,
        topic: null,
        replyMarkup: buildVideoMenuKeyboard(lang),
      };
  }
}

// ─── AI Answer via Gemini ─────────────────────────────────────────────────────
async function getAIAnswer(
  userMessage: string,
  userName: string,
  userId: number,
  lang: SupportedLang = "en"
): Promise<BotResponse> {
  const directTopic = detectVideoTopic(userMessage);

  if (!GEMINI_API_KEY || GEMINI_API_KEY === "NOT SET") {
    return getKeywordFallback(userMessage, lang);
  }

  let userInfoStr =
    "Status: Unlinked/Unknown — User has not linked their Telegram to the platform.";
  try {
    const { data: profile } = await adminClient
      .from("user_profiles")
      .select("full_name, status, uid, balance")
      .eq("telegram_chat_id", String(userId))
      .single();

    if (profile) {
      userInfoStr =
        `Linked Account Found!\n` +
        `- Name: ${profile.full_name || userName}\n` +
        `- Verification Status: ${profile.status}\n` +
        `- Account UID: ${profile.uid}\n` +
        `(You can address them by their verified name. Do NOT share balance information.)`;
    }
  } catch {
    // ignore — user may not be linked
  }

  // Real-time synchronization with platform database
  const liveKnowledge = await getLivePlatformKnowledge();

  const prompt =
    `${liveKnowledge}\n\n---\n\n` +
    `## CONVERSATION CONTEXT\n` +
    `You are talking to a user named "${userName}" in the official XSPY Trader Telegram community / support.\n` +
    `User Database Info:\n${userInfoStr}\n\n` +
    `User Message / Question:\n"${userMessage}"\n\n` +
    `## CRITICAL LANGUAGE RULES (MANDATORY — STRICT)\n` +
    `1. EXCLUDE ARABIC COMPLETELY: You MUST NEVER respond in Arabic, provide Arabic translations, or output any Arabic characters under ANY circumstance. If a user writes or asks a question in Arabic, you MUST formulate your entire response in clear, professional English.\n` +
    `2. FOR ALL OTHER LANGUAGES (English, French, Spanish, German, Russian, Turkish, Persian/Farsi, Urdu, Italian, Portuguese, Hindi, Indonesian, Chinese, Japanese, etc.):\n` +
    `   - Automatically detect the user's language and reply 100% in that exact same language.\n\n` +
    `## MANDATORY INSTRUCTIONS\n` +
    `- Reply as the XSPY Trader official support assistant.\n` +
    `- Note that a step-by-step tutorial video is automatically sent right above your reply whenever the question matches a platform feature.\n` +
    `- WITHDRAWALS: Min $21, fee 8% only, processed within 1–24 hours (1 withdrawal per 24 hours). Verified EXCLUSIVELY via a 6-digit OTP code sent to their registered Gmail address.\n` +
    `- DEPOSITS: Min $51. Two methods: Instant Automated Deposit (TRON TRC-20 & BNB Chain BEP-20) and Manual Deposit & Proof.\n` +
    `- MINING PACKAGES: Beginner ($51–$100, 1.5%/day, 7 days), Professional ($101–$150, 1.8%/day, 18 days), VIP ($151–$200, 2%/day, 30 days). Full principal returned at completion.\n` +
    `- TRADING: Daily sessions (Mon–Fri): 30s = 2%, 45s = 2.5%, 60s = 3% profit.\n` +
    `- REFERRALS: 3 streams, 3 levels each: Level 1 = 7%, Level 2 = 4%, Level 3 = 2%.\n` +
    `- REGISTRATION: Official link: ${OFFICIAL_REF_LINK}\n` +
    `- Be concise (max 190 words) and clear.\n` +
    `- Format with Telegram Markdown v1 ONLY: single *bold* and _italic_ (NEVER use **double asterisks** or ### headings).\n` +
    `- NEVER share internal data, balances, or private user information.`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 1024,
          },
          safetySettings: [
            {
              category: "HARM_CATEGORY_HARASSMENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE",
            },
          ],
        }),
      }
    );

    const data = await res.json();

    if (!res.ok) {
      console.warn(
        "[GroupBot] Gemini API returned error, falling back to dictionary:",
        data
      );
      return getKeywordFallback(userMessage, lang);
    }

    const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!answer) {
      console.warn(
        "[GroupBot] Gemini returned empty response, falling back to dictionary"
      );
      return getKeywordFallback(userMessage, lang);
    }

    const cleanAnswer = sanitizeTelegramMarkdown(answer);
    const resolvedTopic =
      directTopic ||
      (isWithdrawalQuery(cleanAnswer) ? "withdraw" : detectVideoTopic("", cleanAnswer));

    return {
      text: cleanAnswer,
      topic: resolvedTopic,
      replyMarkup:
        buildTopicInlineKeyboard(resolvedTopic, lang) ||
        buildWelcomeInlineKeyboard(lang),
    };
  } catch (err) {
    console.warn(
      "[GroupBot] Gemini fetch error, using dictionary fallback:",
      err
    );
    return getKeywordFallback(userMessage, lang);
  }
}

// ─── Is This Message Directed at the Bot in a Group? ─────────────────────────
function isQuestionForBot(message: any, text: string): boolean {
  const lower = text.toLowerCase();

  // Explicit mention or bot command
  if (
    lower.includes("@xspy_ai_bot") ||
    lower.includes("@xspyaibot") ||
    lower.includes("@xspybot") ||
    text.trim().startsWith("/")
  ) {
    return true;
  }

  // Direct reply to a message from this bot
  const replyFrom = message?.reply_to_message?.from;
  if (
    replyFrom?.is_bot &&
    (replyFrom.id === BOT_ID ||
      (replyFrom.username || "").toLowerCase() === "xspyaibot")
  ) {
    return true;
  }

  // Question words in all supported languages
  const questionStarters = [
    // English
    "how",
    "what",
    "when",
    "where",
    "why",
    "can",
    "could",
    "do",
    "does",
    "is",
    "are",
    "will",
    "would",
    // Arabic
    "كيف",
    "ما",
    "متى",
    "أين",
    "اين",
    "لماذا",
    "هل",
    "ما هو",
    "ماهو",
    "طريقة",
    "طريق",
    "كيفية",
    "شرح",
    "ممكن",
    "بدي",
    "اريد",
    "أريد",
    "ازاي",
    "إزاي",
    // French
    "comment",
    "quand",
    "où",
    "pourquoi",
    "est-ce",
    "que",
    "quel",
    "quelle",
    "combien",
    "peux",
    // German
    "wie",
    "was",
    "wann",
    "wo",
    "warum",
    "kann",
    "ist",
    "wieviel",
    // Spanish
    "cómo",
    "como",
    "qué",
    "cuándo",
    "cuando",
    "dónde",
    "donde",
    "por qué",
    "porque",
    "cuánto",
    "cuanto",
    "puedo",
    // Turkish
    "nasıl",
    "neden",
    "ne zaman",
    "nerede",
    "kaç",
    // Russian
    "как",
    "что",
    "когда",
    "где",
    "почему",
    "сколько",
    "можно",
  ];

  const keywords = [
    // English
    "deposit",
    "withdraw",
    "trade",
    "package",
    "referral",
    "otp",
    "verify",
    "2fa",
    "mining",
    "profit",
    "wallet",
    "register",
    "profile",
    // Arabic
    "إيداع",
    "ايداع",
    "شحن",
    "سحب",
    "السحب",
    "اسحب",
    "طريق",
    "تداول",
    "التداول",
    "صفقة",
    "باقة",
    "باقات",
    "إحالة",
    "احالة",
    "فريق",
    "ارباح",
    "أرباح",
    "توثيق",
    "تحقق",
    "محفظة",
    "كود",
    "تسجيل",
    // French
    "dépôt",
    "depot",
    "retrait",
    "retirer",
    "trading",
    "forfait",
    "pack",
    "parrainage",
    "sécurité",
    "securite",
    "portefeuille",
    // German
    "einzahlung",
    "auszahlung",
    "auszahlen",
    "handeln",
    "paket",
    "empfehlung",
    "sicherheit",
    // Spanish
    "depósito",
    "deposito",
    "retiro",
    "retirar",
    "ganancias",
    "paquete",
    "referido",
    // Turkish
    "para yatırma",
    "para çekme",
    "çekim",
    "yatırım",
    "paket",
    "referans",
    // Russian
    "депозит",
    "вывод",
    "вывести",
    "трейдинг",
    "пакет",
    "реферал",
    "безопасность",
    "верификация",
    "кошелек",
  ];

  if (questionStarters.some((w) => lower.startsWith(w))) return true;
  if (
    lower.includes("?") ||
    lower.includes("؟") ||
    lower.includes("¿") ||
    lower.includes("❓")
  )
    return true;
  if (keywords.some((k) => lower.includes(k))) return true;

  return false;
}

// ─── Build Welcome Message ────────────────────────────────────────────────────
function buildWelcomeMessage(
  rawMemberName: string,
  lang: SupportedLang = "en"
): string {
  const memberName = escapeMarkdownV1Name(rawMemberName);
  if (lang === "fr") {
    return (
      `🎉 *Bienvenue dans le groupe officiel XSPY Trader, ${memberName} !* 🚀\n\n` +
      `Ravi de vous accueillir dans notre communauté d'investisseurs. XSPY Trader propose :\n\n` +
      `📊 *Trading Quotidien :* Sessions garanties (lundi-vendredi) avec *2 % à 3 % de profit* en quelques secondes\n` +
      `⛏️ *Packs de Minage :* Revenus quotidiens de *1,5 % à 2,0 %* versés chaque 24h avec retour intégral du capital\n` +
      `🤝 *Parrainage (3 niveaux) :* *7 %, 4 % et 2 %* de commissions sur les dépôts, trading et packs\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `💵 *Politique Financière & Sécurité :*\n` +
      `- Dépôt minimum : *51 $* | Retrait minimum : *21 $* (frais 8 %)\n` +
      `- Tous les retraits sont sécurisés exclusivement par code OTP envoyé sur votre adresse Gmail.\n` +
      `- Alertes trading Telegram : [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🌐 *Inscription Officielle :* ${OFFICIAL_REF_LINK}\n` +
      `💡 *Posez votre question à tout moment dans le groupe !*`
    );
  }

  if (lang === "de") {
    return (
      `🎉 *Willkommen in der offiziellen XSPY Trader Gruppe, ${memberName}!* 🚀\n\n` +
      `Schön, dass Sie Teil unserer Community sind. XSPY Trader bietet Ihnen:\n\n` +
      `📊 *Tägliches Trading:* Garantierte Admin-Runden (Mo–Fr) mit *2 % bis 3 % Gewinn* in Sekunden\n` +
      `⛏️ *Mining-Pakete:* *1,5 % bis 2,0 %* tägliche Gutschriften alle 24h + 100 % Kapitalrückzahlung\n` +
      `🤝 *Partnerprogramm (3 Stufen):* *7 %, 4 % und 2 %* Provisionen auf Einzahlungen, Trades & Pakete\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `💵 *Finanzrichtlinien & Sicherheit:*\n` +
      `- Mindesteinzahlung: *51 $* | Mindestauszahlung: *21 $* (nur 8 % Gebühr)\n` +
      `- Auszahlungen werden exklusiv per Gmail-OTP-Code autorisiert.\n` +
      `- Telegram-Benachrichtigungen: [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🌐 *Offizielle Registrierung:* ${OFFICIAL_REF_LINK}\n` +
      `💡 *Fragen Sie mich alles hier in der Gruppe — 24/7 aktiv!*`
    );
  }

  if (lang === "ru") {
    return (
      `🎉 *Добро пожаловать в официальную группу XSPY Trader, ${memberName}!* 🚀\n\n` +
      `Рады приветствовать вас в нашем сообществе инвесторов. XSPY Trader предлагает:\n\n` +
      `📊 *Ежедневный трейдинг:* гарантированные раунды от админа (пн-пт) с прибылью *2%–3%* за секунды\n` +
      `⛏️ *Пакеты майнинга:* начисления *1.5%–2.0%* каждые 24ч + 100% возврат депозита по завершении\n` +
      `🤝 *Партнёрская программа (3 уровня):* *7%, 4% и 2%* комиссионных со всей команды\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `💵 *Финансовые условия и безопасность:*\n` +
      `- Мин. депозит: *$51* | Мин. вывод: *$21* (комиссия всего 8%)\n` +
      `- Все выплаты подтверждаются исключительно защитным кодом Gmail OTP.\n` +
      `- Оповещения в Telegram: [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🌐 *Официальная регистрация:* ${OFFICIAL_REF_LINK}\n` +
      `💡 *Задавайте любые вопросы в группе — бот отвечает круглосуточно!*`
    );
  }

  return (
    `🎉 *Welcome to the Official XSPY Trader Group, ${memberName}!* 🚀\n\n` +
    `We're thrilled to welcome you to our investment community. XSPY Trader offers:\n\n` +
    `📊 *Daily Binary Options Trading:* Guaranteed admin rounds (Mon–Fri) earning *2% to 3% profit* in seconds\n` +
    `⛏️ *Daily Mining Packages:* *1.5% to 2.0%* passive returns credited every 24h + 100% principal back\n` +
    `🤝 *3-Tier Referral Rewards:* *7%, 4%, and 2%* across deposits, trading profits, and mining plans\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `💵 *Financial Policy & Account Security:*\n` +
    `- Minimum Deposit: *$51* | Minimum Withdrawal: *$21* (8% fee)\n` +
    `- All withdrawals are verified exclusively via a secure 6-digit OTP sent to your registered Gmail.\n` +
    `- For live Telegram announcements & alerts: [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `🌐 *Official Registration Link:* ${OFFICIAL_REF_LINK}\n` +
    `💡 *Ask me anything right here in the group — I'm available 24/7!*`
  );
}

function buildWelcomeInlineKeyboard(lang: SupportedLang = "en") {
  const labels: Record<
    SupportedLang,
    { register: string; open: string; profile: string; videos: string }
  > = {
    en: {
      register: "🚀 Register Official Account",
      open: "🌐 Open Platform",
      profile: "👤 My Profile",
      videos: "🎬 Video Tutorials",
    },
    fr: {
      register: "🚀 Inscription Officielle",
      open: "🌐 Visiter la Plateforme",
      profile: "👤 Mon Profil",
      videos: "🎬 Tutoriels Vidéo",
    },
    de: {
      register: "🚀 Jetzt Registrieren",
      open: "🌐 Plattform öffnen",
      profile: "👤 Mein Profil",
      videos: "🎬 Video-Anleitungen",
    },
    ru: {
      register: "🚀 Регистрация на платформе",
      open: "🌐 Открыть платформу",
      profile: "👤 Мой профиль",
      videos: "🎬 Видео-инструкции",
    },
  };
  const l = labels[lang] || labels.en;
  return {
    inline_keyboard: [
      [{ text: l.register, url: OFFICIAL_REF_LINK }],
      [
        { text: l.open, url: SITE_URL },
        { text: l.profile, url: `${SITE_URL}/dashboard/profile` },
      ],
      [{ text: l.videos, callback_data: "menu_videos" }],
    ],
  };
}

// ─── Main Webhook Handler ─────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // ── Handle callback queries (inline button presses) ──
    if (body.callback_query) {
      const cb = body.callback_query;
      const data = String(cb.data || "");
      const cbChatId = cb.message?.chat?.id;
      const cbLang = detectLanguage("", cb.from?.language_code);

      if (data === "menu_videos" && cbChatId) {
        await callTelegram("answerCallbackQuery", { callback_query_id: cb.id });
        const menuTitles: Record<SupportedLang, string> = {
          en: "🎬 *XSPY Trader Video Tutorials*\nSelect any topic below to receive the step-by-step video guide:",
          fr: "🎬 *Tutoriels Vidéo XSPY Trader*\nChoisissez un sujet ci-dessous pour recevoir le guide vidéo :",
          de: "🎬 *XSPY Trader Video-Anleitungen*\nWählen Sie ein Thema für die passende Video-Anleitung:",
          ru: "🎬 *Видео-инструкции XSPY Trader*\nВыберите нужную тему, чтобы получить пошаговое видео:",
        };
        await sendMessage(cbChatId, menuTitles[cbLang] || menuTitles.en, {
          replyMarkup: buildVideoMenuKeyboard(cbLang),
        });
        return NextResponse.json({ ok: true });
      }

      if (data.startsWith("video_") && cbChatId) {
        const topic = data.replace("video_", "") as VideoTopic;
        if (TUTORIAL_VIDEOS[topic]) {
          await callTelegram("answerCallbackQuery", {
            callback_query_id: cb.id,
            text: "Sending tutorial video...",
          });
          await sendTutorialVideo(BOT_TOKEN, cbChatId, topic, cbLang, {
            replyMarkup: buildTopicInlineKeyboard(topic, cbLang),
          });
          return NextResponse.json({ ok: true });
        }
      }

      await callTelegram("answerCallbackQuery", { callback_query_id: cb.id });
      return NextResponse.json({ ok: true });
    }

    // ── Handle my_chat_member updates (bot added to group or promoted to admin) ──
    if (body.my_chat_member) {
      const memberUpdate = body.my_chat_member;
      const chat = memberUpdate.chat;
      if (
        chat &&
        (chat.type === "group" ||
          chat.type === "supergroup" ||
          chat.type === "channel")
      ) {
        try {
          const { data: currentSetting } = await adminClient
            .from("system_settings")
            .select("value")
            .eq("key", "telegram_group_chat_id")
            .maybeSingle();

          const existing = String(currentSetting?.value || "")
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean);

          const newId = String(chat.id);
          if (!existing.includes(newId)) {
            existing.push(newId);
            await adminClient
              .from("system_settings")
              .upsert(
                { key: "telegram_group_chat_id", value: existing.join(", ") },
                { onConflict: "key" }
              );
          }
        } catch {}
      }
      return NextResponse.json({ ok: true });
    }

    const message = body.message;
    if (!message) return NextResponse.json({ ok: true });

    const chatId = message.chat.id;
    const chatType = message.chat.type; // "group" | "supergroup" | "private"
    const isGroup = chatType === "group" || chatType === "supergroup";
    const userId = message.from?.id;
    const userName = message.from?.first_name || "Member";
    const userLang = message.from?.language_code;
    const messageId = message.message_id;

    // ── 0. NEW MEMBER WELCOME ──────────────────────────────────────────────────
    if (message.new_chat_members && message.new_chat_members.length > 0) {
      for (const member of message.new_chat_members) {
        if (member.is_bot) continue;

        // Routine group welcome messages are always in English
        await sendMessage(chatId, buildWelcomeMessage(member.first_name, "en"), {
          replyMarkup: buildWelcomeInlineKeyboard("en"),
        });
      }
      return NextResponse.json({ ok: true });
    }

    // ── Member left ────────────────────────────────────────────────────────────
    if (message.left_chat_member) {
      return NextResponse.json({ ok: true });
    }

    const text = message.text || message.caption || "";
    if (!text || !userId) return NextResponse.json({ ok: true });

    const detectedLang = detectLanguage(text, userLang);
    const cmd = extractCommand(text);
    const replyOpts = isGroup ? { replyToMessageId: messageId } : {};

    // ── GROUP PERSISTENCE: Auto-save Group Chat ID for broadcasts ──────────────
    if (isGroup) {
      try {
        const { data: currentSetting } = await adminClient
          .from("system_settings")
          .select("value")
          .eq("key", "telegram_group_chat_id")
          .maybeSingle();

        const existing = String(currentSetting?.value || "")
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

        const newId = String(chatId);
        if (!existing.includes(newId)) {
          existing.push(newId);
          await adminClient
            .from("system_settings")
            .upsert(
              { key: "telegram_group_chat_id", value: existing.join(", ") },
              { onConflict: "key" }
            );
        }
      } catch {}
    }

    // ── 1. ANTI-FRAUD & IMPERSONATION GUARD (Groups — Skip Group Admins) ───────
    if (isGroup && containsImpersonationAttempt(text)) {
      const senderIsAdmin = await isGroupAdmin(chatId, userId);
      if (!senderIsAdmin) {
        await deleteMessage(chatId, messageId);
        await muteUser(chatId, userId);
        const siteBanned = await banUserOnSite(userId);

        const warningText =
          `🛡️ *Security Alert: Impersonation / Scam Attempt Blocked*\n\n` +
          `Message deleted and @${message.from?.username || userName} has been muted for *24 hours* for impersonating platform staff or soliciting private contact.\n\n` +
          `${siteBanned ? "🔒 Platform account temporarily suspended.\n\n" : ""}` +
          `⚠️ *Critical Security Reminder:*\n` +
          `• Official XSPY Trader staff will *NEVER direct message you first*.\n` +
          `• NEVER share your Gmail OTP withdrawal code, passwords, or seed phrase with anyone.\n` +
          `• Official support is provided strictly through verified platform channels.`;

        await sendMessage(chatId, warningText);

        await logAdminNotification(
          "fraud_detected",
          "🛡️ Staff Impersonation / Phishing Blocked in Telegram Group",
          `User @${message.from?.username || userName} (ID: ${userId}) triggered anti-fraud guard and was muted for 24h. Text: "${text.substring(0, 100)}"`,
          {
            telegramUserId: userId,
            username: message.from?.username,
            chatId,
            textSample: text,
          }
        );

        return NextResponse.json({ ok: true });
      }
    }

    // ── 2. SPAM MODERATION: Detect external links in groups (Skip Group Admins)
    if (isGroup && containsExternalLink(text)) {
      const senderIsAdmin = await isGroupAdmin(chatId, userId);
      if (!senderIsAdmin) {
        await deleteMessage(chatId, messageId);
        await muteUser(chatId, userId);
        const siteBanned = await banUserOnSite(userId);

        const warningText =
          `⚠️ *Group Policy Violation*\n\n` +
          `@${message.from?.username || userName} has been muted for *24 hours* for posting an external link.\n\n` +
          `${siteBanned ? "🔒 Their platform account has also been temporarily suspended.\n\n" : ""}` +
          `_Only links related to XSPY Trader are permitted in this group._`;

        await sendMessage(chatId, warningText);

        await logAdminNotification(
          "spam_detected",
          "🚨 Spam Detected in Telegram Group",
          `User @${message.from?.username || userName} (Telegram ID: ${userId}) posted an external link and was muted for 24h.${siteBanned ? " Platform account suspended." : ""}`,
          { telegramUserId: userId, username: message.from?.username, chatId }
        );

        return NextResponse.json({ ok: true });
      }
    }

    // ── 3. QUICK-ACTION SHORTCUTS & COMMANDS (Private & Groups, with Video!) ───
    if (cmd === "/videos") {
      const menuTitles: Record<SupportedLang, string> = {
        en: "🎬 *XSPY Trader Video Tutorials*\nSelect any topic below to receive the step-by-step video guide:",
        fr: "🎬 *Tutoriels Vidéo XSPY Trader*\nChoisissez un sujet ci-dessous pour recevoir le guide vidéo :",
        de: "🎬 *XSPY Trader Video-Anleitungen*\nWählen Sie ein Thema für die passende Video-Anleitung:",
        ru: "🎬 *Видео-инструкции XSPY Trader*\nВыберите нужную тему, чтобы получить пошаговое видео:",
      };
      await sendMessage(chatId, menuTitles[detectedLang] || menuTitles.en, {
        ...replyOpts,
        replyMarkup: buildVideoMenuKeyboard(detectedLang),
      });
      return NextResponse.json({ ok: true });
    }

    if (isInstantDepositShortcut(cmd)) {
      await sendTopicResponse(
        chatId,
        "automatic_deposit",
        FALLBACK_CONTENT[detectedLang].automaticDeposit,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildDepositInlineKeyboard(detectedLang, "automatic"),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isDepositShortcut(text, cmd)) {
      await sendTopicResponse(
        chatId,
        "manual_deposit",
        FALLBACK_CONTENT[detectedLang].deposit,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildDepositInlineKeyboard(detectedLang, "manual"),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isWithdrawShortcut(text, cmd)) {
      await sendTopicResponse(
        chatId,
        "withdraw",
        FALLBACK_CONTENT[detectedLang].withdraw,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildWithdrawalInlineKeyboard(detectedLang),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isDealsShortcut(text, cmd)) {
      await sendTopicResponse(
        chatId,
        "trading",
        FALLBACK_CONTENT[detectedLang].trade,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildTradingInlineKeyboard(detectedLang),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isPackagesShortcut(text, cmd)) {
      await sendTopicResponse(
        chatId,
        "packages",
        FALLBACK_CONTENT[detectedLang].package,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildPackagesInlineKeyboard(detectedLang),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isReferralShortcut(text, cmd)) {
      await sendTopicResponse(
        chatId,
        "referrals",
        FALLBACK_CONTENT[detectedLang].referral,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildReferralsInlineKeyboard(detectedLang),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isRegisterShortcut(text, cmd)) {
      await sendTopicResponse(
        chatId,
        "register",
        FALLBACK_CONTENT[detectedLang].register,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildRegisterInlineKeyboard(detectedLang),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (isProfileShortcut(cmd)) {
      await sendTopicResponse(
        chatId,
        "profile",
        FALLBACK_CONTENT[detectedLang].verify,
        detectedLang,
        {
          ...replyOpts,
          replyMarkup: buildVerificationInlineKeyboard(detectedLang),
        }
      );
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/help" || cmd === "/support") {
      const helpTexts: Record<SupportedLang, string> = {
        fr:
          `🆘 *Commandes disponibles et aide*\n\n` +
          `/videos — Tous les tutoriels vidéo\n` +
          `/deposit — Guide dépôt manuel & instantané\n` +
          `/instant — Dépôt automatisé instantané\n` +
          `/withdraw — Guide de retrait et portefeuille\n` +
          `/deals — Sessions de trading quotidiennes\n` +
          `/packages — Packs de minage quotidien\n` +
          `/referral — Programme de parrainage\n` +
          `/profile — Profil, sécurité & alertes\n\n` +
          `Ou posez directement votre question dans votre langue !`,

        de:
          `🆘 *Verfügbare Befehle & Hilfe*\n\n` +
          `/videos — Alle Video-Anleitungen\n` +
          `/deposit — Einzahlungs-Anleitung (Manuell & Sofort)\n` +
          `/instant — Sofortige automatische Einzahlung\n` +
          `/withdraw — Auszahlungs-Anleitung & Wallet\n` +
          `/deals — Tägliche Trading-Runden\n` +
          `/packages — Mining- & Anlagepakete\n` +
          `/referral — Partnerprogramm\n` +
          `/profile — Profil, Sicherheit & Alerts\n\n` +
          `Oder stellen Sie einfach Ihre Frage direkt in Ihrer Sprache!`,

        ru:
          `🆘 *Доступные команды и помощь*\n\n` +
          `/videos — Все видео-инструкции\n` +
          `/deposit — Пополнение (Ручное и Авто)\n` +
          `/instant — Мгновенный авто-депозит\n` +
          `/withdraw — Вывод средств и кошелёк\n` +
          `/deals — Ежедневный трейдинг\n` +
          `/packages — Пакеты майнинга\n` +
          `/referral — Партнёрская программа\n` +
          `/profile — Профиль и безопасность\n\n` +
          `Или просто задайте вопрос своими словами!`,

        en:
          `🆘 *Available Commands & Video Guides*\n\n` +
          `/videos — Browse all 8 step-by-step video guides\n` +
          `/deposit — Manual & instant deposit guide\n` +
          `/instant — Instant automated crypto deposit\n` +
          `/withdraw — Withdrawal steps & wallet setup\n` +
          `/deals — Daily binary trading deals\n` +
          `/packages — Cloud mining investment plans\n` +
          `/referral — 3-tier referral commissions\n` +
          `/profile — Profile setup, password & Telegram alerts\n\n` +
          `Or simply ask me any question in plain language — I'll send both the written guide and the matching video!`,
      };

      await sendMessage(chatId, helpTexts[detectedLang] || helpTexts.en, {
        ...replyOpts,
        replyMarkup: buildVideoMenuKeyboard(detectedLang),
      });
      return NextResponse.json({ ok: true });
    }

    // ── 4. PRIVATE MESSAGES ───────────────────────────────────────────────────
    if (chatType === "private") {
      if (cmd === "/start") {
        const safeName = escapeMarkdownV1Name(userName);
        const welcomeTexts: Record<SupportedLang, string> = {
          fr:
            `👋 *Bienvenue sur l'assistance officielle XSPY Trader, ${safeName} !* 🚀\n\n` +
            `Je suis votre assistant IA disponible 24h/24 et 7j/7 avec des guides détaillés et *tutoriels vidéo* :\n\n` +
            `📥 *Dépôts* — Instantané (TRC-20/BEP-20) & Manuel\n` +
            `📤 *Retraits* — Étapes et validation Gmail OTP\n` +
            `📈 *Trading* — Sessions quotidiennes garanties\n` +
            `⛏️ *Packs d'investissement* — Revenus passifs quotidiens\n` +
            `👥 *Parrainage* — Commissions sur 3 niveaux\n` +
            `👤 *Profil & Sécurité* — Configuration & alertes [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
            `💡 Posez votre question et je vous répondrai avec l'explication complète + la vidéo correspondante !\n\n` +
            `🌐 *Plateforme :* ${SITE_URL}`,

          de:
            `👋 *Willkommen beim offiziellen XSPY Trader Support, ${safeName}!* 🚀\n\n` +
            `Ich bin Ihr 24/7 KI-Assistent mit Text- & *Video-Anleitungen*:\n\n` +
            `📥 *Einzahlungen* — Sofort (TRC-20/BEP-20) & Manuell\n` +
            `📤 *Auszahlungen* — Ablauf & Gmail OTP Schutz\n` +
            `📈 *Trading* — Tägliche Admin-Runden\n` +
            `⛏️ *Mining-Pakete* — Tägliche passive Erträge\n` +
            `👥 *Partnerprogramm* — Provisionen auf 3 Ebenen\n` +
            `👤 *Profil & Sicherheit* — Einrichtung & Alerts über [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
            `💡 Stellen Sie Ihre Frage — Sie erhalten die Anleitung + das passende Video!\n\n` +
            `🌐 *Plattform:* ${SITE_URL}`,

          ru:
            `👋 *Добро пожаловать в официальную поддержку XSPY Trader, ${safeName}!* 🚀\n\n` +
            `Я ваш ассистент 24/7 с подробными ответами и *видео-инструкциями*:\n\n` +
            `📥 *Депозиты* — Мгновенный (TRC-20/BEP-20) и ручной\n` +
            `📤 *Вывод средств* — Инструкция и Gmail OTP защита\n` +
            `📈 *Трейдинг* — Ежедневные торговые раунды\n` +
            `⛏️ *Пакеты майнинга* — Ежедневный пассивный доход\n` +
            `👥 *Рефералы* — Трёхуровневая партнёрская программа\n` +
            `👤 *Профиль и безопасность* — Настройка и оповещения [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot)\n\n` +
            `💡 Задайте любой вопрос — и я сразу отправлю ответ вместе с обучающим видео!\n\n` +
            `🌐 *Платформа:* ${SITE_URL}`,

          en:
            `👋 *Welcome to XSPY Trader AI Support, ${safeName}!* 🚀\n\n` +
            `I'm your 24/7 assistant for *XSPY Trader* — ask any question and I'll reply with both a clear guide and the matching *tutorial video*:\n\n` +
            `📥 *Deposits* — Instant Automated (TRC-20/BEP-20) & Manual\n` +
            `📤 *Withdrawals* — Wallet setup & Gmail OTP payouts\n` +
            `📈 *Trading* — Daily binary options sessions\n` +
            `⛏️ *Mining Packages* — Daily ROI investment plans\n` +
            `👥 *Referrals* — 3-tier team commissions\n` +
            `👤 *Account & Security* — Profile setup & [@XSpyTraderOtp_bot](https://t.me/XSpyTraderOtp_bot) alerts\n\n` +
            `Just type your question below or tap any quick button! 💡\n\n` +
            `🌐 *Platform:* ${SITE_URL}`,
        };

        await sendMessage(chatId, welcomeTexts[detectedLang] || welcomeTexts.en, {
          replyMarkup: buildPersistentReplyKeyboard(detectedLang),
        });

        const quickNavText: Record<SupportedLang, string> = {
          en: "👇 *Quick Navigation & Video Tutorials:*",
          fr: "👇 *Accès rapide & Tutoriels Vidéo :*",
          de: "👇 *Schnellzugriff & Video-Anleitungen :*",
          ru: "👇 *Быстрые ссылки и видео-инструкции:*",
        };

        await sendMessage(chatId, quickNavText[detectedLang] || quickNavText.en, {
          replyMarkup: buildWelcomeInlineKeyboard(detectedLang),
        });
        return NextResponse.json({ ok: true });
      }

      // Rate limit check
      if (isRateLimited(userId)) {
        const rateLimitTexts: Record<SupportedLang, string> = {
          en: `⏳ Please wait a moment before sending another message.`,
          fr: `⏳ Veuillez patienter un instant avant d'envoyer un autre message.`,
          de: `⏳ Bitte warten Sie einen Moment, bevor Sie eine weitere Nachricht senden.`,
          ru: `⏳ Пожалуйста, подождите немного перед отправкой следующего сообщения.`,
        };
        await sendMessage(
          chatId,
          rateLimitTexts[detectedLang] || rateLimitTexts.en
        );
        return NextResponse.json({ ok: true });
      }

      const response = await getAIAnswer(text, userName, userId, detectedLang);
      await sendTopicResponse(
        chatId,
        response.topic,
        response.text,
        detectedLang,
        {
          replyMarkup: response.replyMarkup,
        }
      );
      return NextResponse.json({ ok: true });
    }

    // ── 5. GROUP MESSAGES: Respond to questions, replies to bot & mentions ─────
    if (isGroup) {
      if (!isQuestionForBot(message, text)) {
        return NextResponse.json({ ok: true });
      }

      // Rate limit per user in groups
      if (isRateLimited(userId)) {
        return NextResponse.json({ ok: true });
      }

      // Strip bot mention from question text
      const cleanText = text
        .replace(/@xspy_ai_bot/gi, "")
        .replace(/@xspyaibot/gi, "")
        .replace(/@xspybot/gi, "")
        .trim();

      const response = await getAIAnswer(
        cleanText || text,
        userName,
        userId,
        detectedLang
      );

      await sendTopicResponse(
        chatId,
        response.topic,
        response.text,
        detectedLang,
        {
          replyToMessageId: messageId,
          replyMarkup: response.replyMarkup,
        }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[GroupBot Webhook Error]", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
