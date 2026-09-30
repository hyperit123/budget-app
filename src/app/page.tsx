import { getDB, getPaydayForUser } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { processDueRecurring, updatePayday } from "./actions";
import CategoryChart from "@/components/CategoryChart";
import MonthlyChart from "@/components/MonthlyChart";

export const dynamic = "force-dynamic";


export default async function Dashboard() {
  const userId = await getCurrentUserId();
  if (!userId) return null; // layout renders the sign-in screen
  await processDueRecurring();
  const db = await getDB();

  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const totals = await db
    .prepare(
      `SELECT type, COALESCE(SUM(amount),0) as total
       FROM transactions
       WHERE user_id = ? AND date >= ? AND savings_account_id IS NULL
       GROUP BY type`
    )
    .bind(userId, monthStart)
    .all();

  const savingsMovements = await db
    .prepare(
      `SELECT type, COALESCE(SUM(amount), 0) as total
       FROM transactions
       WHERE user_id = ? AND date >= ? AND savings_account_id IS NOT NULL
       GROUP BY type`
    )
    .bind(userId, monthStart)
    .all();

  let income = 0;
  let expense = 0;
  for (const row of (totals.results || []) as any[]) {
    if (row.type === "income") income = row.total;
    if (row.type === "expense") expense = row.total;
  }

  let savingsDeposits = 0;
  let savingsWithdrawals = 0;
  for (const row of (savingsMovements.results || []) as any[]) {
    if (row.type === "expense") savingsDeposits = row.total;
    if (row.type === "income") savingsWithdrawals = row.total;
  }

  const byCategory = await db
    .prepare(
      `SELECT c.name as name, c.color as color, COALESCE(SUM(t.amount),0) as value
      FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.type = 'expense' AND t.date >= ?
      GROUP BY c.id ORDER BY value DESC`
    )
    .bind(userId, monthStart)
    .all();

  const monthly = await db
    .prepare(
      `SELECT strftime('%Y-%m', date) as month,
        SUM(CASE WHEN type='income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) as expense
        FROM transactions
        WHERE user_id = ? AND date >= date('now', '-6 months')
        GROUP BY month ORDER BY month ASC`
    )
    .bind(userId)
    .all();

  const netWorthResult = await db
    .prepare(
      `SELECT COALESCE(SUM(balance), 0) as total
       FROM savings_accounts
       WHERE user_id = ? AND include_in_net = 1`
    )
    .bind(userId)
    .all();
  const netWorthRows = (netWorthResult.results || []) as any[];
  const netWorth = netWorthRows.length > 0 ? Number(netWorthRows[0].total) || 0 : 0;

  const payday = await getPaydayForUser(userId);

  const net = income - expense - savingsDeposits + savingsWithdrawals + netWorth;
  const dailyAllowance = getDailyAllowance(net, payday);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="income (mtd)" value={income} color="text-green-400" />
        <StatCard label="expense (mtd)" value={expense} color="text-accent" />
        <StatCard label="net available" value={net} color={net >= 0 ? "text-green-400" : "text-red-400"} />
      </div>

      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-1">daily available from net income</div>
        <div className={`text-2xl ${dailyAllowance.amount >= 0 ? "text-green-400" : "text-red-400"}`}>
          {dailyAllowance.amount.toFixed(2)} kr/day
        </div>
        <div className="text-xs text-muted mt-1">
          {dailyAllowance.days} days until {dailyAllowance.dateLabel} · based on {net.toFixed(2)} kr net available
        </div>
        <div className="text-[10px] text-muted mt-2">
          Savings deposits reduce this amount; withdrawals increase it. Savings accounts marked
          "count toward net worth" are also included.
        </div>
        <form action={updatePayday} className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-border">
          <label htmlFor="payday_of_month" className="text-xs text-muted sm:text-[10px]">
            pay day (day of month)
          </label>
          <input
            id="payday_of_month"
            name="payday_of_month"
            type="number"
            min="1"
            max="28"
            defaultValue={payday}
            className="input w-20 text-xs py-1.5 sm:w-16 sm:py-1"
          />
          <button className="text-sm bg-accent text-bg px-3 py-1.5 rounded sm:text-[10px] sm:px-2 sm:py-1 hover:opacity-90 transition-opacity">
            save
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
        <Panel title="spend by category (this month)">
          <CategoryChart data={(byCategory.results || []) as any} />
        </Panel>
        <Panel title="last 6 months">
          <MonthlyChart data={(monthly.results || []) as any} />
        </Panel>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-panel border border-border rounded-lg p-3 sm:p-4">
      <div className="text-xs text-muted mb-1">{label}</div>
      <div className={`text-xl sm:text-2xl ${color}`}>{value.toFixed(2)} kr</div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 bg-panel border border-border rounded-lg p-4">
      <div className="text-xs text-muted mb-2">{title}</div>
      {children}
    </div>
  );
}

function getDailyAllowance(net: number, payday: number) {
  const today = new Date();
  const target = new Date(today.getFullYear(), today.getMonth(), payday);
  if (today.getDate() >= payday) target.setMonth(target.getMonth() + 1);

  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.max(1, Math.ceil((target.getTime() - start.getTime()) / 86400000));

  return {
    amount: net / days,
    days,
    dateLabel: target.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
  };
}
