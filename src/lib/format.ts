/**
 * Nigerian-first formatting helpers.
 *
 * Currency: Nigerian Naira (NGN / ₦)
 * Dates: DD/MM/YYYY
 * Time zone: Africa/Lagos
 * Phone: Nigerian international format (+234)
 */

const NGN_LOCALE = "en-NG";
const TIMEZONE = "Africa/Lagos";

const nairaFormatter = new Intl.NumberFormat(NGN_LOCALE, {
  style: "currency",
  currency: "NGN",
  currencyDisplay: "symbol",
  maximumFractionDigits: 2,
});

const plainNumber = new Intl.NumberFormat(NGN_LOCALE);

/** Format an amount in Nigerian Naira, e.g. ₦250,000.00 */
export function formatNaira(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "None";
  return nairaFormatter.format(amount);
}

/** Format a plain number with locale grouping. */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "None";
  return plainNumber.format(value);
}

function toDate(value: string | number | Date): Date | null {
  if (!value && value !== 0) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** DD/MM/YYYY — the SYNTRIX default date format. */
export function formatDate(value: string | number | Date | null | undefined): string {
  if (!value) return "None";
  const date = toDate(value);
  if (!date) return "None";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: TIMEZONE,
  }).format(date);
}

/** DD/MM/YYYY, HH:MM in Africa/Lagos. */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (!value) return "None";
  const date = toDate(value);
  if (!date) return "None";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TIMEZONE,
  }).format(date);
}

/** Compact relative label for feeds, e.g. "3 days ago". */
export function formatRelative(value: string | number | Date | null | undefined): string {
  const date = toDate(value ?? "");
  if (!date) return "None";
  const diffMs = date.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const minutes = Math.round(diffMs / 60000);
  if (abs < 60000) return rtf.format(0, "second");
  if (abs < 3600000) return rtf.format(minutes, "minute");
  const hours = Math.round(diffMs / 3600000);
  if (abs < 86400000) return rtf.format(hours, "hour");
  const days = Math.round(diffMs / 86400000);
  if (abs < 2592000000) return rtf.format(days, "day");
  const months = Math.round(diffMs / 2592000000);
  if (abs < 31536000000) return rtf.format(months, "month");
  return rtf.format(Math.round(diffMs / 31536000000), "year");
}

/**
 * Normalize a Nigerian phone number to +234 international format.
 * Accepts 08031234567, 2348031234567, +2348031234567 and similar.
 */
export function formatNigerianPhone(input: string): string {
  const digits = input.replace(/[^\d]/g, "");
  if (digits.startsWith("234") && digits.length === 13) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `+234${digits.slice(1)}`;
  if (digits.length === 10) return `+234${digits}`;
  return input.startsWith("+") ? input : `+${digits}`;
}

/** Human-readable file size. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes < 0) return "None";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

/** Duration in minutes rendered as "4h 30m". */
export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes || minutes < 0) return "None";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Validate the shape of a +234 Nigerian phone number. */
export function isValidNigerianPhone(input: string): boolean {
  return /^\+234[789][01]\d{8}$/.test(formatNigerianPhone(input).replace(/[^\d+]/g, ""));
}

/** Timezone-safe "is this deadline in the past" check for Lagos. */
export function hasPassed(value: string | number | Date | null | undefined): boolean {
  const date = toDate(value ?? "");
  return date ? date.getTime() < Date.now() : false;
}

/** Days remaining until a timestamp (0 when past). */
export function daysUntil(value: string | number | Date | null | undefined): number {
  const date = toDate(value ?? "");
  if (!date) return 0;
  return Math.max(0, Math.ceil((date.getTime() - Date.now()) / 86400000));
}
