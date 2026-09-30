import { getDB } from "@/lib/db";
import { getCurrentUserId } from "@/lib/auth";
import { deleteAccount } from "../auth-actions";
import { deleteOldTransactions } from "../actions";
import PasswordInput from "@/components/PasswordInput";

export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const userId = await getCurrentUserId();
  if (!userId) return null;

  const { error } = await searchParams;
  const db = await getDB();
  const user = await db
    .prepare("SELECT email, created_at FROM users WHERE id = ?")
    .bind(userId)
    .first<{ email: string; created_at: string }>();

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const cutoffStr = sixMonthsAgo.toISOString().slice(0, 10);

  const counts = await db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN date < ? AND savings_account_id IS NULL THEN 1 ELSE 0 END), 0) AS old
       FROM transactions WHERE user_id = ?`
    )
    .bind(cutoffStr, userId)
    .first<{ total: number; old: number }>();

  return (
    <div className="space-y-8 max-w-md">
      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">account</div>
        <div className="text-sm">{user?.email}</div>
        <div className="text-[10px] text-muted mt-1">created {user?.created_at}</div>
      </div>

      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-2">clear old transactions</div>
        <p className="text-[11px] text-muted mb-3">
          You have {counts?.total ?? 0} transactions, {counts?.old ?? 0} of them older than
          6 months. Deleting old ones keeps the list tidy. Savings deposits/withdrawals are
          never removed, and account balances are unaffected. This cannot be undone.
        </p>
        <form action={deleteOldTransactions} className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-[11px] text-muted">
            older than
            <select name="months" defaultValue="6" className="input mt-1">
              <option value="3">3 months</option>
              <option value="5">5 months</option>
              <option value="6">6 months</option>
              <option value="12">12 months</option>
              <option value="24">24 months</option>
            </select>
          </label>
          <button
            type="submit"
            className="shrink-0 border border-border text-muted rounded px-3 py-2 text-sm hover:border-accent hover:text-accent transition-colors"
          >
            delete
          </button>
        </form>
      </div>

      <div className="bg-panel border border-red-500/40 rounded-lg p-4">
        <div className="text-xs text-red-400 mb-2">danger zone</div>
        <p className="text-[11px] text-muted mb-3">
          Deleting your account permanently removes your transactions, recurring items,
          savings accounts, your own categories, and settings. Shared categories stay.
          This cannot be undone.
        </p>
        {error === "invalid" && (
          <p className="text-[11px] text-red-400 mb-3">Wrong access code — account not deleted.</p>
        )}
        <form action={deleteAccount} className="flex flex-col gap-3">
          <PasswordInput
            name="access_code"
            label="confirm with your access code"
            autoComplete="current-password"
            required
          />
          <button
            type="submit"
            className="w-full border border-red-500 text-red-400 rounded px-3 py-2 text-sm hover:bg-red-500 hover:text-bg transition-colors"
          >
            delete my account
          </button>
        </form>
      </div>
    </div>
  );
}
