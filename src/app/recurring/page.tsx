import { getDB, getCategoriesForUser } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { addRecurring, addRecurringSavings, deleteRecurring, toggleRecurring } from "../actions";

export const dynamic = "force-dynamic";


export default async function RecurringPage() {
  const userId = await getCurrentUserId();
  if (!userId) return null;
  const db = await getDB();
  const cats = await getCategoriesForUser(userId);
  const savingsResult = await db
    .prepare("SELECT id, name FROM savings_accounts WHERE user_id = ? ORDER BY name")
    .bind(userId)
    .all();
  const savings = (savingsResult.results || []) as { id: number; name: string }[];
  const recurring = await db
    .prepare(
      `SELECT r.*, c.name as category_name, c.color as category_color, s.name as savings_name
       FROM recurring r
       LEFT JOIN categories c ON c.id = r.category_id
       LEFT JOIN savings_accounts s ON s.id = r.savings_account_id
       WHERE r.user_id = ?
       ORDER BY r.next_due ASC`
    )
    .bind(userId)
    .all();

  const items = (recurring.results || []) as any[];

  return (
    <div className="space-y-8">
      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">
          new recurring item — auto-logs as a transaction each time it's due
        </div>
        <form action={addRecurring} className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-6 lg:gap-2">
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">amount</label>
            <input name="amount" type="number" step="0.01" min="0" required className="input" />
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">type</label>
            <select name="type" className="input" defaultValue="expense">
              <option value="expense">expense</option>
              <option value="income">income</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">category</label>
            <select name="category_id" className="input">
              <option value="">—</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">frequency</label>
            <select name="frequency" className="input" defaultValue="monthly">
              <option value="weekly">weekly</option>
              <option value="monthly">monthly</option>
              <option value="yearly">yearly</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">next due</label>
            <input
              name="next_due"
              type="date"
              className="input"
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[10px] text-muted mb-1">description</label>
            <input name="description" type="text" className="input" placeholder="e.g. Rent" />
          </div>
          <button className="col-span-1 sm:col-span-2 lg:col-span-6 mt-1 bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
            add
          </button>
        </form>
      </div>

      {savings.length > 0 && (
        <div className="bg-panel border border-border rounded-lg p-4">
          <div className="text-xs text-muted mb-3">
            new recurring savings transfer — auto-moves money in or out of a savings account each time it's due
          </div>
          <form action={addRecurringSavings} className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-6 lg:gap-2">
            <div className="min-w-0">
              <label className="block text-[10px] text-muted mb-1">amount</label>
              <input name="amount" type="number" step="0.01" min="0.01" required className="input" />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] text-muted mb-1">account</label>
              <select name="savings_account_id" className="input" required>
                {savings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] text-muted mb-1">movement</label>
              <select name="direction" className="input" defaultValue="deposit">
                <option value="deposit">deposit</option>
                <option value="withdraw">withdrawal</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] text-muted mb-1">frequency</label>
              <select name="frequency" className="input" defaultValue="monthly">
                <option value="weekly">weekly</option>
                <option value="monthly">monthly</option>
                <option value="yearly">yearly</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] text-muted mb-1">next due</label>
              <input
                name="next_due"
                type="date"
                className="input"
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] text-muted mb-1">description</label>
              <input name="description" type="text" className="input" placeholder="optional" />
            </div>
            <button className="col-span-1 sm:col-span-2 lg:col-span-6 mt-1 bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
              add
            </button>
          </form>
        </div>
      )}

      <div className="space-y-2">
        {items.map((r) => (
          <div
            key={r.id}
            className="bg-panel border border-border rounded-lg p-3 flex flex-col items-stretch gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span
                className={`px-2 py-0.5 rounded text-xs ${
                  r.active ? "bg-green-400/20 text-green-400" : "bg-gray-500/20 text-muted"
                }`}
              >
                {r.active ? "active" : "paused"}
              </span>
              <span>{r.description || "—"}</span>
              {r.savings_name && (
                <span className="text-green-400 text-xs">
                  {r.savings_direction === "withdraw" ? "withdraw from" : "deposit to"} {r.savings_name}
                </span>
              )}
              {r.category_name && (
                <span className="text-xs" style={{ color: r.category_color }}>
                  {r.category_name}
                </span>
              )}
              <span className="text-muted text-xs">
                {r.frequency} · next {r.next_due}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0 sm:justify-end">
              <span className={r.type === "income" ? "text-green-400" : "text-accent"}>
                {r.type === "income" ? "+" : "-"}
                {r.amount.toFixed(2)}
              </span>
              <form action={toggleRecurring.bind(null, r.id, !r.active)}>
                <button className="tap text-muted hover:text-accent text-xs">
                  {r.active ? "pause" : "resume"}
                </button>
              </form>
              <form action={deleteRecurring.bind(null, r.id)}>
                <button className="tap text-muted hover:text-red-400 text-xs">delete</button>
              </form>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="text-center text-muted py-6 text-sm">no recurring items yet</div>
        )}
      </div>
    </div>
  );
}
