import type { Dashboard } from "./types";

const currencyFormatter = new Intl.NumberFormat("nb-NO", {
  style: "currency",
  currency: "NOK",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

export function formatCurrency(amount: number) {
  return currencyFormatter.format(amount);
}

// Dates are stored as "YYYY-MM-DD". Building the Date from its parts keeps it in
// local time, so the day shown is the same as the day in the data.
export function formatDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return dateFormatter.format(new Date(year, month - 1, day));
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Today as YYYY-MM-DD in the viewer's own time zone. */
export function todayLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** First day of the viewer's current month, as YYYY-MM-01. */
export const monthStart = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-09" -> "Sep". */
export const monthLabel = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

const SHORT_DATE: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };

/**
 * The day pay actually lands in a month: the pay day itself, or -- when that is
 * a Saturday or Sunday -- the closest weekday before it (the Friday).
 */
export function payDateFor(year: number, month: number, payday: number) {
  const date = new Date(year, month, payday);
  while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() - 1);
  return date;
}

const DAY_MONTH: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
const DAY = 86_400_000;

/** "Mon, 27 Oct": the heading for a group of transactions on one day. */
export function formatDay(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", SHORT_DATE);
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export interface PayPeriod {
  /** The pay date that opened this period. */
  start: Date;
  /** The next pay date, when the period ends. */
  end: Date;
  /** Year and month index (may run past 11) of `end`: the anchor for the periods around this one. */
  y: number;
  m: number;
}

/**
 * The pay period we are in: from one pay date up to the next, not calendar months.
 * Moving a weekend pay day back to Friday can pull a pay date into the previous
 * month, so keep stepping until the end is in the future.
 */
export function payPeriod(payday: number, now = new Date()): PayPeriod {
  const today = startOfDay(now);
  const y = now.getFullYear();
  let m = now.getMonth();
  let end = payDateFor(y, m, payday);
  while (end <= today) end = payDateFor(y, ++m, payday);
  return { start: payDateFor(y, m - 1, payday), end, y, m };
}

/** The period `k` periods after (or before, when negative) the current one, with the month its pay is named after. */
export function periodAt<K extends number>(per: PayPeriod, payday: number, k: K) {
  return {
    k,
    start: payDateFor(per.y, per.m - 1 + k, payday),
    end: payDateFor(per.y, per.m + k, payday),
    month: new Date(per.y, per.m - 1 + k, 1).toLocaleDateString("en-GB", { month: "long" }),
  };
}

/** "Fri 20 Nov". */
export const formatWeekday = (d: Date) => d.toLocaleDateString("en-GB", SHORT_DATE);
/** "20 Nov". */
export const formatDayMonth = (d: Date) => d.toLocaleDateString("en-GB", DAY_MONTH);

/** 1 -> "1st", 22 -> "22nd". */
export const ordinal = (n: number) =>
  n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

/** What you can spend per day until the next pay day, plus where today sits in the pay period. */
export function dailyAllowance(net: number, payday: number, now = new Date()) {
  const today = startOfDay(now);
  const period = payPeriod(payday, now);
  const { start: periodStart, end: target } = period;

  const days = Math.max(1, Math.ceil((target.getTime() - today.getTime()) / DAY));
  const length = Math.max(1, Math.round((target.getTime() - periodStart.getTime()) / DAY));
  const elapsed = Math.min(length, Math.max(0, Math.round((today.getTime() - periodStart.getTime()) / DAY)));

  return {
    amount: net / days,
    days,
    dateLabel: formatWeekday(target),
    /** Set when the pay day lands on a weekend, so the date shown is the Friday before it. */
    movedFrom: nominalDate(target, payday) ? formatWeekday(nominalDate(target, payday)!) : null,
    period,
    /** The pay period as a line: where it starts and ends, and how far along today is (0-100). */
    cycle: {
      startLabel: formatDayMonth(periodStart),
      endLabel: formatDayMonth(target),
      dayLabel: `Day ${Math.min(length, elapsed + 1)} of ${length}`,
      percent: (elapsed / length) * 100,
      length,
      dayNumber: Math.min(length, elapsed + 1),
    },
  };
}

/** The weekend date a moved pay date came from, or null when it was not moved. */
export function nominalDate(target: Date, payday: number) {
  // The pay date is the pay day itself, or 1-2 days before it.
  for (let ahead = 1; ahead <= 2; ahead++) {
    const candidate = new Date(target.getFullYear(), target.getMonth(), target.getDate() + ahead);
    if (candidate.getDate() === payday && (candidate.getDay() === 0 || candidate.getDay() === 6)) return candidate;
  }
  return null;
}

/** The dashboard totals the money figures are worked out from. */
export type Totals = Pick<Dashboard, "income" | "expense" | "savingsDeposits" | "savingsWithdrawals" | "fromSavings">;

/** Money you can spend: this month's income less spending and savings moves, plus what savings add. */
export function netAvailable(d: Totals) {
  return looseCash(d) + d.fromSavings;
}

/** Money not sitting in a savings account: this month's income less spending and savings moves. */
export function looseCash(d: Totals) {
  return d.income - d.expense - d.savingsDeposits + d.savingsWithdrawals;
}
