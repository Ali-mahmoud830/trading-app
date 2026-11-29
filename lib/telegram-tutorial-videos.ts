import fs from "fs";
import path from "path";
import { SITE_URL } from "@/lib/telegram-bot-knowledge";

export type BotSupportedLang = "en" | "fr" | "de" | "ru";

export type VideoTopic =
  | "register"
  | "manual_deposit"
  | "automatic_deposit"
  | "withdraw"
  | "trading"
  | "profile"
  | "packages"
  | "referrals";

export interface TutorialVideoMeta {
  topic: VideoTopic;
  filename: string;
  srtFilename?: string;
  pageUrl: string;
  titles: Record<BotSupportedLang, string>;
  captions: Record<BotSupportedLang, string>;
}

export const TUTORIAL_VIDEOS: Record<VideoTopic, TutorialVideoMeta> = {
  register: {
    topic: "register",
    filename: "00_register_en.mp4",
    srtFilename: "00_register_en.srt",
    pageUrl: `${SITE_URL}/auth/register`,
    titles: {
      en: "📝 Account Registration & Email Verification",
      fr: "📝 Inscription et vérification d'e-mail",
      de: "📝 Kontoerstellung & E-Mail-Verifizierung",
      ru: "📝 Регистрация и подтверждение почты",
    },
    captions: {
      en: "🎬 *Video Guide: How to Create & Verify Your XSPY Trader Account*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Créer et vérifier votre compte XSPY Trader*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: XSPY Trader Konto erstellen & verifizieren*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Регистрация и активация аккаунта XSPY Trader*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  manual_deposit: {
    topic: "manual_deposit",
    filename: "01_manual_deposit_en.mp4",
    srtFilename: "01_manual_deposit_en.srt",
    pageUrl: `${SITE_URL}/dashboard/deposit`,
    titles: {
      en: "💰 Manual Deposit & Payment Proof",
      fr: "💰 Dépôt Manuel & Preuve de Paiement",
      de: "💰 Manuelle Einzahlung & Zahlungsnachweis",
      ru: "💰 Ручное пополнение и чек",
    },
    captions: {
      en: "🎬 *Video Guide: How to Make a Manual Deposit & Upload Proof*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Effectuer un dépôt manuel et envoyer le reçu*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Manuelle Einzahlung & Zahlungsnachweis*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Пополнение счёта и загрузка скриншота*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  automatic_deposit: {
    topic: "automatic_deposit",
    filename: "02_automatic_deposit_en.mp4",
    srtFilename: "02_automatic_deposit_en.srt",
    pageUrl: `${SITE_URL}/dashboard/instant-deposit`,
    titles: {
      en: "⚡ Instant Automated Deposit (TRC-20 / BEP-20)",
      fr: "⚡ Dépôt Automatisé Instantané",
      de: "⚡ Sofortige automatische Einzahlung",
      ru: "⚡ Мгновенное автоматическое пополнение",
    },
    captions: {
      en: "🎬 *Video Guide: Instant Automated Crypto Deposit (TRC-20 / BEP-20)*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Dépôt Crypto Automatisé Instantané*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Sofortige automatische Krypto-Einzahlung*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Мгновенное автоматическое пополнение USDT*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  withdraw: {
    topic: "withdraw",
    filename: "03_withdraw_en.mp4",
    srtFilename: "03_withdraw_en.srt",
    pageUrl: `${SITE_URL}/dashboard/withdraw`,
    titles: {
      en: "💸 Withdraw Funds & Add Wallet",
      fr: "💸 Retirer des fonds & Ajouter un portefeuille",
      de: "💸 Auszahlung beantragen & Wallet hinzufügen",
      ru: "💸 Вывод средств и добавление кошелька",
    },
    captions: {
      en: "🎬 *Video Guide: How to Add a Wallet & Withdraw Earnings*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Ajouter un portefeuille et effectuer un retrait*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Wallet hinzufügen & Gewinn auszahlen*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Добавление кошелька и вывод средств*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  trading: {
    topic: "trading",
    filename: "04_trading_en.mp4",
    srtFilename: "04_trading_en.srt",
    pageUrl: `${SITE_URL}/dashboard/trading`,
    titles: {
      en: "📊 Daily Binary Trading Guide",
      fr: "📊 Guide du Trading Quotidien",
      de: "📊 Tägliche Trading-Anleitung",
      ru: "📊 Инструкция по ежедневному трейдингу",
    },
    captions: {
      en: "🎬 *Video Guide: How to Join Daily Trading Deals*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Comment participer aux sessions de trading*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Teilnahme an täglichen Trading-Runden*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Как участвовать в торговых сделках*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  profile: {
    topic: "profile",
    filename: "05_profile_setup_en.mp4",
    srtFilename: "05_profile_setup_en.srt",
    pageUrl: `${SITE_URL}/dashboard/profile`,
    titles: {
      en: "👤 Profile Setup, Security & Telegram Alerts",
      fr: "👤 Configuration du Profil, Sécurité & Alertes",
      de: "👤 Profil-Einrichtung, Sicherheit & Telegram-Alerts",
      ru: "👤 Настройка профиля, безопасность и Telegram",
    },
    captions: {
      en: "🎬 *Video Guide: Complete Profile Setup, Security & Alerts*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Configurer votre profil et la sécurité*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Profil einrichten & Sicherheit verwalten*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Настройка профиля и безопасности*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  packages: {
    topic: "packages",
    filename: "06_packages_en.mp4",
    srtFilename: "06_packages_en.srt",
    pageUrl: `${SITE_URL}/dashboard/packages`,
    titles: {
      en: "⛏️ Mining & Investment Packages",
      fr: "⛏️ Packs de Minage et d'Investissement",
      de: "⛏️ Mining- & Anlagepakete",
      ru: "⛏️ Пакеты майнинга и инвестиций",
    },
    captions: {
      en: "🎬 *Video Guide: How to Activate Mining Packages*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Activer un pack de minage quotidien*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Mining-Pakete aktivieren & Erträge verdienen*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Активация пакетов майнинга*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
  referrals: {
    topic: "referrals",
    filename: "07_referrals_en.mp4",
    pageUrl: `${SITE_URL}/dashboard/referrals`,
    titles: {
      en: "🤝 3-Tier Referral Program & Rewards",
      fr: "🤝 Programme de Parrainage (3 Niveaux)",
      de: "🤝 Partnerprogramm & Team-Provisionen",
      ru: "🤝 Партнёрская программа (3 уровня)",
    },
    captions: {
      en: "🎬 *Video Guide: Referral Program, Link Sharing & Rewards*\n_Watch step-by-step with English subtitles._",
      fr: "🎬 *Tutoriel Vidéo : Programme de parrainage et commissions*\n_Guide étape par étape (sous-titres anglais)._",
      de: "🎬 *Video-Anleitung: Partnerprogramm & Empfehlungsprämien*\n_Schritt-für-Schritt-Anleitung (englische Untertitel)._",
      ru: "🎬 *Видео-инструкция: Партнёрская программа и бонусы*\n_Пошаговое руководство (английские субтитры)._",
    },
  },
};

// In-memory Telegram file_id cache per serverless instance for instant video delivery
const videoFileIdCache = new Map<VideoTopic, string>();

/**
 * Classifies a user question (or fallback answer) into the matching tutorial video topic.
 * Returns null for general greetings or unrelated chat so videos aren't spammed unnecessarily.
 */
export function detectVideoTopic(
  userMessage: string,
  fallbackText?: string
): VideoTopic | null {
  const classify = (raw: string): VideoTopic | null => {
    const lower = (raw || "").toLowerCase();
    if (!lower.trim()) return null;

    const hasManualIntent =
      /\b(manual|manually|proof|receipt|screenshot|manuel|manuell|nachweis)\b/i.test(
        lower
      ) ||
      /(يدوي|إيصال|ايصال|صورة|سكرين|إثبات|اثبات|preuve|ручн|скрин|чек)/i.test(
        lower
      );

    const hasInstantIntent =
      /\b(instant|auto|automatic|automated|nexus)\b/i.test(lower) ||
      /(تلقائي|أوتوماتيك|اوتوماتيك|فوري|instantan[eé]|automatique|sofort|automatisch|мгновенн|автомат)/i.test(
        lower
      );

    const hasDepositIntent =
      /\b(deposit|deposits|fund|funds|funding|top\s*up|topup|recharge|depot|deposer|einzahlung|einzahlen)\b/i.test(
        lower
      ) ||
      /(إيداع|ايداع|الإيداع|الايداع|شحن|أودع|اودع|dépôt|déposer|депозит|пополн)/i.test(
        lower
      );

    // 1. Automatic / Instant Deposit vs Manual Deposit
    if (hasDepositIntent && hasManualIntent) {
      return "manual_deposit";
    }
    if (hasDepositIntent && hasInstantIntent) {
      return "automatic_deposit";
    }
    if (
      hasInstantIntent &&
      /\b(usdt|crypto|tron|trc-?20|bnb|bsc|bep-?20|address|invoice|pay|payment)\b/i.test(
        lower
      )
    ) {
      return "automatic_deposit";
    }
    if (
      hasManualIntent &&
      /\b(proof|receipt|screenshot|transfer|tx|transaction|payment)\b/i.test(
        lower
      )
    ) {
      return "manual_deposit";
    }
    if (hasDepositIntent) {
      return "manual_deposit";
    }

    // 2. Withdrawals (checked before profile/verify so "withdraw otp" sends withdraw video)
    if (
      /\b(withdraw|withdrawal|withdrawals|payout|payouts|cash\s*out|cashout|retrait|retirer|auszahlung|auszahlen|abheben)\b/i.test(
        lower
      ) ||
      /(سحب|السحب|اسحب|вывод|вывести|снят)/i.test(lower)
    ) {
      return "withdraw";
    }

    // 3. Registration & Account Creation (checked before referrals if user asks how to sign up)
    if (
      /\b(register|registration|sign\s*up|signup|create\s+account|new\s+account|open\s+account|inscription|registrieren|registrierung)\b/i.test(
        lower
      ) ||
      /(تسجيل|انشاء حساب|إنشاء حساب|حساب جديد|اسجل|سجل في|регистрац|зарегистрир|создать аккаунт)/i.test(
        lower
      )
    ) {
      return "register";
    }

    // 4. Profile Setup, KYC, Password, 2FA, Telegram Chat ID Linking
    if (
      /\b(profile|kyc|verify|verification|2fa|otp|security|password|chat\s*id|link\s+telegram|securite|sicherheit|passwort|profil)\b/i.test(
        lower
      ) ||
      /(ملف|بروفايل|توثيق|تحقق|أمان|امان|كلمة المرور|كلمة السر|ربط|تفعيل|sécurité|профил|верификац|безопасност|парол|привяз)/i.test(
        lower
      )
    ) {
      return "profile";
    }

    // 5. Mining / Investment Packages (checked before trading so "buy a package" matches packages)
    if (
      /\b(package|packages|mining|plan|plans|roi|invest|investment|forfait|pack|packs|paket|pakete|minage)\b/i.test(
        lower
      ) ||
      /(باقة|باقات|الباقات|تعدين|التعدين|استثمار|الاستثمار|خطط|خطة|пакет|майнинг|инвестиц)/i.test(
        lower
      )
    ) {
      return "packages";
    }

    // 6. Trading
    if (
      /\b(trade|trades|trading|deal|deals|signal|signals|binary|buy|sell|trader|handeln|handel)\b/i.test(
        lower
      ) ||
      /(تداول|التداول|اتداول|صفقة|صفقات|الصفقات|شراء|بيع|трейдинг|торгов|сделк)/i.test(
        lower
      )
    ) {
      return "trading";
    }

    // 7. Referrals & Team Commissions
    if (
      /\b(referral|referrals|refer|invite|affiliate|commission|commissions|team|milestone|parrainage|parrain|empfehlung)\b/i.test(
        lower
      ) ||
      /(إحالة|احالة|احالات|الاحالات|فريق|عمولة|عمولات|دعوة|رابط الدعوة|реферал|партнер|приглас)/i.test(
        lower
      )
    ) {
      return "referrals";
    }

    return null;
  };

  return classify(userMessage) || (fallbackText ? classify(fallbackText) : null);
}

const SUPABASE_STORAGE_BASE = (
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://asxvwtqfnpsabyjaafwc.supabase.co"
).replace(/\/+$/, "");

function getVideoCandidateUrls(filename: string): string[] {
  return [
    `${SUPABASE_STORAGE_BASE}/storage/v1/object/public/tutorial-videos/${filename}`,
    `${SITE_URL}/outputs/${filename}`,
  ];
}

/**
 * Sends the matching tutorial video via Telegram Bot API:
 * 1) Reuses cached Telegram file_id if available (instant).
 * 2) Sends via public HTTPS CDN URLs (Supabase Storage CDN -> canonical SITE_URL) with streaming support.
 * 3) Falls back to direct multipart upload from public/outputs/... if URL fetch fails.
 */
export async function sendTutorialVideo(
  botToken: string,
  chatId: number | string,
  topic: VideoTopic,
  lang: BotSupportedLang = "en",
  options: {
    replyToMessageId?: number;
    replyMarkup?: object;
  } = {}
): Promise<boolean> {
  const meta = TUTORIAL_VIDEOS[topic];
  if (!meta || !botToken) return false;

  const caption = meta.captions[lang] || meta.captions.en;
  const { replyToMessageId, replyMarkup } = options;

  const sendViaJson = async (videoParam: string, useMarkdown = true) => {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendVideo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        video: videoParam,
        caption,
        ...(useMarkdown ? { parse_mode: "Markdown" } : {}),
        supports_streaming: true,
        ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    return res.json();
  };

  try {
    // 1. Try cached file_id first
    const cachedId = videoFileIdCache.get(topic);
    if (cachedId) {
      const cachedRes = await sendViaJson(cachedId, true);
      if (cachedRes?.ok) return true;
      // Clear stale file_id and fall back to URL / upload
      videoFileIdCache.delete(topic);
    }

    // 2. Try CDN HTTPS URLs (Supabase Storage public CDN, then canonical site URL)
    for (const videoUrl of getVideoCandidateUrls(meta.filename)) {
      let urlRes = await sendViaJson(videoUrl, true);
      if (!urlRes?.ok && urlRes?.description?.toLowerCase().includes("parse")) {
        urlRes = await sendViaJson(videoUrl, false);
      }
      if (urlRes?.ok) {
        const fid = urlRes.result?.video?.file_id;
        if (fid) videoFileIdCache.set(topic, fid);
        return true;
      }
      console.warn(
        `[TutorialVideo] URL sendVideo failed for ${videoUrl}:`,
        urlRes?.description
      );
    }

    // 3. Fallback: direct multipart upload from local public/outputs
    const filePath = path.join(process.cwd(), "public", "outputs", meta.filename);
    if (fs.existsSync(filePath)) {
      const buffer = await fs.promises.readFile(filePath);
      const formData = new FormData();
      formData.append("chat_id", String(chatId));
      formData.append(
        "video",
        new Blob([new Uint8Array(buffer)], { type: "video/mp4" }),
        meta.filename
      );
      formData.append("caption", caption);
      formData.append("parse_mode", "Markdown");
      formData.append("supports_streaming", "true");
      if (replyToMessageId) {
        formData.append("reply_to_message_id", String(replyToMessageId));
      }
      if (replyMarkup) {
        formData.append("reply_markup", JSON.stringify(replyMarkup));
      }

      const uploadRes = await fetch(
        `https://api.telegram.org/bot${botToken}/sendVideo`,
        { method: "POST", body: formData }
      ).then((r) => r.json());

      if (uploadRes?.ok) {
        const fid = uploadRes.result?.video?.file_id;
        if (fid) videoFileIdCache.set(topic, fid);
        return true;
      }

      console.error(
        `[TutorialVideo] Multipart upload failed for ${meta.filename}:`,
        uploadRes?.description
      );
    }
  } catch (err) {
    console.error(`[TutorialVideo] Unexpected error sending ${topic}:`, err);
  }

  return false;
}
