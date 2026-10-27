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

/** What you can spend per day until the next pay day, plus where today sits in the pay period. */
export function dailyAllowance(net: number, payday: number, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Next pay date after today. Moving a weekend pay day back to Friday can pull
  // it into the previous month, so keep stepping until it is in the future.
  let month = now.getMonth();
  let target = payDateFor(now.getFullYear(), month, payday);
  while (target <= start) target = payDateFor(now.getFullYear(), ++month, payday);

  // The pay date before it opens the period we are in.
  const periodStart = payDateFor(now.getFullYear(), month - 1, payday);

  const days = Math.max(1, Math.ceil((target.getTime() - start.getTime()) / DAY));
  const length = Math.max(1, Math.round((target.getTime() - periodStart.getTime()) / DAY));
  const elapsed = Math.min(length, Math.max(0, Math.round((start.getTime() - periodStart.getTime()) / DAY)));

  return {
    amount: net / days,
    days,
    dateLabel: target.toLocaleDateString("en-GB", SHORT_DATE),
    /** Set when the pay day lands on a weekend, so the date shown is the Friday before it. */
    movedFrom: nominalDate(target, payday)?.toLocaleDateString("en-GB", SHORT_DATE) ?? null,
    /** The pay period as a line: where it starts and ends, and how far along today is (0-100). */
    cycle: {
      startLabel: periodStart.toLocaleDateString("en-GB", DAY_MONTH),
      endLabel: target.toLocaleDateString("en-GB", DAY_MONTH),
      dayLabel: `Day ${Math.min(length, elapsed + 1)} of ${length}`,
      percent: (elapsed / length) * 100,
    },
  };
}

/** The weekend date a moved pay date came from, or null when it was not moved. */
function nominalDate(target: Date, payday: number) {
  // The pay date is the pay day itself, or 1-2 days before it.
  for (let ahead = 1; ahead <= 2; ahead++) {
    const candidate = new Date(target.getFullYear(), target.getMonth(), target.getDate() + ahead);
    if (candidate.getDate() === payday && (candidate.getDay() === 0 || candidate.getDay() === 6)) return candidate;
  }
  return null;
}
