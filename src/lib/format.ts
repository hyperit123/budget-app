export const kr = (n: number) => `${n.toFixed(2)} kr`;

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

/** What you can spend per day until the next pay day. */
export function dailyAllowance(net: number, payday: number, now = new Date()) {
  const target = new Date(now.getFullYear(), now.getMonth(), payday);
  if (now.getDate() >= payday) target.setMonth(target.getMonth() + 1);

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.max(1, Math.ceil((target.getTime() - start.getTime()) / 86_400_000));

  return {
    amount: net / days,
    days,
    dateLabel: target.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
  };
}
