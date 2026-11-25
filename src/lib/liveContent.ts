// What the live notification says. Plain functions with no browser APIs, so the API
// (functions/api/live.ts) can build the text for the app and for background updates alike.

import { dailyAllowance, formatCurrency, formatDate, netAvailable, type Totals } from "./format";

/** Which lines the notification shows. */
export interface LiveShow {
  last: boolean;
  daily: boolean;
  days: boolean;
  net: boolean;
}

export interface LastExpense {
  amount: number;
  description: string | null;
  category_name: string | null;
  date: string;
}

/** `today` is the phone's own date (YYYY-MM-DD), so "today" and the days left match the person, not the server. */
export function buildContent(totals: Totals & { payday: number }, last: LastExpense | null, show: LiveShow, today: string) {
  const [y, m, d] = today.split("-").map(Number);
  const now = new Date(y, m - 1, d, 12);
  const net = netAvailable(totals);
  const allowance = dailyAllowance(net, totals.payday, now);
  const lines: string[] = [];

  let title = "Budget";
  if (show.daily) title = `${formatCurrency(allowance.amount)} / day available`;

  if (show.last) {
    if (last) {
      const what = last.description || last.category_name || "Expense";
      const when = last.date === today ? "today" : formatDate(last.date);
      const line = `Last paid: ${formatCurrency(last.amount)} · ${what} (${when})`;
      if (show.daily) lines.push(line);
      else title = line;
    } else {
      lines.push("No expenses logged yet");
    }
  }
  if (show.net) lines.push(`Net available: ${formatCurrency(net)}`);
  if (show.days) {
    lines.push(`${allowance.days} ${allowance.days === 1 ? "day" : "days"} until pay day (${allowance.dateLabel})`);
  }
  return { title, body: lines.join("\n") };
}
