import type { Cents } from "./types";

// ----- Money -----------------------------------------------------------------

const formatters = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: string, compact = false): Intl.NumberFormat {
  const key = `${currency}-${compact}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, {
        style: "currency",
        currency,
        notation: compact ? "compact" : "standard",
        maximumFractionDigits: compact ? 1 : 2,
        minimumFractionDigits: compact ? 0 : 2,
      });
    } catch {
      // Unknown currency code: fall back to a plain number.
      f = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    formatters.set(key, f);
  }
  return f;
}

/** 123450 → "MAD 1,234.50" (format follows the computer's locale). */
export function formatMoney(cents: Cents, currency: string): string {
  return moneyFormatter(currency).format(cents / 100);
}

/** 123450 → "MAD 1.2K", for chart axes. */
export function formatMoneyCompact(cents: Cents, currency: string): string {
  return moneyFormatter(currency, true).format(cents / 100);
}

/**
 * Parses what the user typed into cents, without floating-point maths.
 * Accepts "12", "12.5", "12,50", "1 234.50", "1,234.50".
 * Returns null if it isn't a valid positive amount.
 */
export function parseAmountToCents(text: string): Cents | null {
  let s = text.trim().replace(/[\s ]/g, "");
  if (!s) return null;

  // If both separators are present, the last one is the decimal separator.
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    s = s.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma >= 0) {
    s = s.replace(",", ".");
  }

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const cents = whole * 100 + fraction;
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

/** 123450 → "1234.50", for pre-filling an input. */
export function centsToInput(cents: Cents): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

// ----- Dates -----------------------------------------------------------------

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Today as "YYYY-MM-DD" in local time. */
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Current month as "YYYY-MM". */
export function currentMonth(): string {
  return todayIso().slice(0, 7);
}

/** Moves "2026-10" by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "2026-10" → "October 2026" */
export function monthLabel(month: string, style: "long" | "short" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: style,
    year: style === "long" ? "numeric" : undefined,
  });
}

/** "2026-10-15" → "Thu 15 Oct" */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
