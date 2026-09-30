import { getDB, getCategoriesForUser } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { addSavingsMovement, addTransaction, deleteTransaction } from "../actions";

export const dynamic = "force-dynamic";


export default async function TransactionsPage() {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const db = await getDB();

  const cats = await getCategoriesForUser(userId);
  const savingsAccounts = await db
    .prepare("SELECT id, name, balance FROM savings_accounts WHERE user_id = ? ORDER BY name")
    .bind(userId)
    .all();
  const transactions = await db
    .prepare(
      `SELECT t.*, c.name as category_name, c.color as category_color
        FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ?
       ORDER BY t.date DESC, t.id DESC LIMIT 100`
    )
    .bind(userId)
    .all();

  const savings = (savingsAccounts.results || []) as any[];
  const txns = (transactions.results || []) as any[];

  return (
    <div className="space-y-8">
      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">log a transaction</div>
        <form action={addTransaction} className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-6 lg:gap-2">
          <Field label="amount">
            <input
              name="amount"
              type="number"
              step="0.01"
              min="0"
              required
              className="input"
              placeholder="0.00"
            />
          </Field>
          <Field label="transaction type">
            <select name="transaction_kind" className="input" defaultValue="expense">
              <option value="expense">expense</option>
              <option value="payment">payment</option>
              <option value="income">income</option>
            </select>
          </Field>
          <Field label="category">
            <select name="category_id" className="input">
              <option value="">—</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="date">
            <input
              name="date"
              type="date"
              className="input"
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
          </Field>
          <Field label="description" className="sm:col-span-2 lg:col-span-2">
            <input name="description" type="text" className="input" placeholder="optional" />
          </Field>
          <button className="sm:col-span-2 lg:col-span-6 mt-1 bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
            add
          </button>
        </form>
      </div>

      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">log a savings movement</div>
        <form action={addSavingsMovement} className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-5 lg:gap-2">
          <Field label="account">
            <select name="savings_account_id" className="input" required>
              <option value="">choose account</option>
              {savings.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.balance.toFixed(2)} kr)
                </option>
              ))}
            </select>
          </Field>
          <Field label="movement">
            <select name="direction" className="input" defaultValue="deposit">
              <option value="deposit">deposit</option>
              <option value="withdraw">withdrawal</option>
            </select>
          </Field>
          <Field label="amount">
            <input name="amount" type="number" step="0.01" min="0.01" required className="input" placeholder="0.00" />
          </Field>
          <Field label="date">
            <input name="date" type="date" className="input" defaultValue={new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label="description">
            <input name="description" type="text" className="input" placeholder="optional" />
          </Field>
          <p className="text-[10px] text-muted sm:col-span-2 lg:col-span-5">
            need this every month? set it up on the recurring tab as a savings transfer.
          </p>
          <button className="sm:col-span-2 lg:col-span-5 mt-1 bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
            log savings movement
          </button>
        </form>
      </div>

      {/* mobile: stacked cards */}
      <div className="space-y-2 sm:hidden">
        {txns.map((t) => (
          <div key={t.id} className="bg-panel border border-border rounded-lg p-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate">{t.description || "—"}</div>
                <div className="text-[10px] text-muted mt-0.5">{t.date}</div>
                {t.savings_account_id && (
                  <div className="text-[10px] text-green-400">
                    {t.type === "income" ? "withdrawal from" : "deposit to"} savings
                  </div>
                )}
              </div>
              <div
                className={`shrink-0 text-right ${
                  t.type === "income" ? "text-green-400" : "text-accent"
                }`}
              >
                {t.type === "income" ? "+" : "-"}
                {t.amount.toFixed(2)}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-xs ${
                    t.transaction_kind === "income"
                      ? "text-green-400"
                      : t.transaction_kind === "payment"
                        ? "text-sky-400"
                        : "text-accent"
                  }`}
                >
                  {t.transaction_kind || (t.type === "income" ? "income" : "expense")}
                </span>
                {t.category_name && (
                  <span
                    className="px-2 py-0.5 rounded text-xs"
                    style={{ background: `${t.category_color}22`, color: t.category_color }}
                  >
                    {t.category_name}
                  </span>
                )}
              </div>
              <form action={deleteTransaction.bind(null, t.id)}>
                <button className="tap text-muted hover:text-red-400 text-xs">delete</button>
              </form>
            </div>
          </div>
        ))}
        {txns.length === 0 && (
          <div className="text-center text-muted py-6 text-sm">no transactions yet</div>
        )}
      </div>

      {/* desktop: table */}
      <div className="hidden sm:block bg-panel border border-border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-muted text-xs border-b border-border">
            <tr>
              <th className="text-left p-3">date</th>
              <th className="text-left p-3">description</th>
              <th className="text-left p-3">type</th>
              <th className="text-left p-3">category</th>
              <th className="text-right p-3">amount</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {txns.map((t) => (
              <tr key={t.id} className="border-b border-border/50 last:border-0">
                <td className="p-3 text-muted">{t.date}</td>
                <td className="p-3">
                  {t.description || "—"}
                  {t.savings_account_id && (
                    <div className="text-[10px] text-green-400">
                      {t.type === "income" ? "withdrawal from" : "deposit to"} savings
                    </div>
                  )}
                </td>
                <td className="p-3">
                  <span className={t.transaction_kind === "income" ? "text-green-400" : t.transaction_kind === "payment" ? "text-sky-400" : "text-accent"}>
                    {t.transaction_kind || (t.type === "income" ? "income" : "expense")}
                  </span>
                </td>
                <td className="p-3">
                  {t.category_name ? (
                    <span
                      className="px-2 py-0.5 rounded text-xs"
                      style={{ background: `${t.category_color}22`, color: t.category_color }}
                    >
                      {t.category_name}
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td
                  className={`p-3 text-right ${
                    t.type === "income" ? "text-green-400" : "text-accent"
                  }`}
                >
                  {t.type === "income" ? "+" : "-"}
                  {t.amount.toFixed(2)}
                </td>
                <td className="p-3 text-right">
                  <form action={deleteTransaction.bind(null, t.id)}>
                    <button className="tap text-muted hover:text-red-400 text-xs">delete</button>
                  </form>
                </td>
              </tr>
            ))}
            {txns.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted">
                  no transactions yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label className="block text-[10px] text-muted mb-1">{label}</label>
      {children}
    </div>
  );
}
