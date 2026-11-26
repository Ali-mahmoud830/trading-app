export function getIntlLocale(lang?: string): string {
  switch (lang) {
    case "ar":
      return "ar-EG-u-nu-latn";
    case "fr":
      return "fr-FR";
    case "de":
      return "de-DE";
    case "en":
    default:
      return "en-US";
  }
}

export function formatDateTime(
  value: string | number | Date,
  lang?: string,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleString(getIntlLocale(lang), options);
}

export function formatDate(
  value: string | number | Date,
  lang?: string,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(getIntlLocale(lang), options);
}

export function formatTime(
  value: string | number | Date,
  lang?: string,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString(getIntlLocale(lang), options);
}

export function formatNumber(
  value: number,
  lang?: string,
  options?: Intl.NumberFormatOptions
): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString(getIntlLocale(lang), options);
}

export function formatCurrency(
  value: number,
  lang?: string,
  maximumFractionDigits: number = 2
): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "$0.00";
  return num.toLocaleString(getIntlLocale(lang), {
    style: "currency",
    currency: "USD",
    maximumFractionDigits,
  });
}
