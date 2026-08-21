import { getDB } from "@/lib/db";
import { processDueRecurring } from "./actions";
import CategoryChart from "@/components/CategoryChart";
import MonthlyChart from "@/components/MonthlyChart";

export const dynamic = "force-dynamic";


export default async function Dashboard() {
  await processDueRecurring();
  const db = await getDB();

  const now = new Date();
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const totals = await db
    .prepare(
      `SELECT type, COALESCE(SUM(amount),0) as total FROM transactions WHERE date >= ? GROUP BY type`
    )
    .bind(monthStart)
    .all();

  let income = 0;
  let expense = 0;
  for (const row of (totals.results || []) as any[]) {
    if (row.type === "income") income = row.total;
    if (row.type === "expense") expense = row.total;
  }

  const byCategory = await db
    .prepare(
      `SELECT c.name as name, c.color as color, COALESCE(SUM(t.amount),0) as value
      FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.type = 'expense' AND t.date >= ?
      GROUP BY c.id ORDER BY value DESC`
    )
    .bind(monthStart)
    .all();

  const monthly = await db
    .prepare(
      `SELECT strftime('%Y-%m', date) as month,
        SUM(CASE WHEN type='income' THEN amount ELSE 0 END) as income,
        SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) as expense
        FROM transactions
        WHERE date >= date('now', '-6 months')
        GROUP BY month ORDER BY month ASC`
    )
    .all();

  const net = income - expense;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="income (mtd)" value={income} color="text-green-400" />
        <StatCard label="expense (mtd)" value={expense} color="text-accent" />
        <StatCard label="net" value={net} color={net >= 0 ? "text-green-400" : "text-red-400"} />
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
    <div className="bg-panel border border-border rounded-lg p-4">
      <div className="text-xs text-muted mb-2">{title}</div>
      {children}
    </div>
  );
}
