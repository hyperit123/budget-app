import {
  addSavingsAccount,
  changeSavingsBalance,
  deleteSavingsAccount,
} from "../actions";
import { getDB } from "@/lib/db";
import SavingsAffordability from "@/components/SavingsAffordability";

export const dynamic = "force-dynamic";

const accountTypes = {
  emergency: "emergency fund",
  holiday: "holiday",
  home: "home deposit",
  retirement: "retirement",
  general: "general savings",
} as const;

export default async function SavingsPage() {
  const db = await getDB();
  const result = await db
    .prepare("SELECT * FROM savings_accounts ORDER BY type, name")
    .all();
  const accounts = (result.results || []) as SavingsAccountRow[];
  const totalBalance = accounts.reduce((sum, account) => sum + account.balance, 0);
  const totalMonthly = accounts.reduce((sum, account) => sum + account.monthly_contribution, 0);
  const projectedTotal = accounts.reduce((sum, account) => sum + project(account, 12), 0);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Summary label="saved now" value={totalBalance} />
        <Summary label="monthly planned" value={totalMonthly} />
        <Summary label="12-month forecast" value={projectedTotal} />
      </div>

      <div className="bg-panel border border-border rounded-lg p-4">
        <div className="text-xs text-muted mb-3">new savings account</div>
        <form
          action={addSavingsAccount}
          className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-6 lg:gap-2"
        >
          <Field label="name">
            <input name="name" required className="input" placeholder="e.g. rainy day" />
          </Field>
          <Field label="account type">
            <select name="type" className="input" defaultValue="general">
              {Object.entries(accountTypes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="starting balance">
            <input name="balance" type="number" min="0" step="0.01" className="input" defaultValue="0" />
          </Field>
          <Field label="target">
            <input name="target" type="number" min="0" step="0.01" className="input" defaultValue="0" />
          </Field>
          <Field label="monthly saving">
            <input
              name="monthly_contribution"
              type="number"
              min="0"
              step="0.01"
              className="input"
              defaultValue="0"
            />
          </Field>
          <Field label="annual interest %">
            <input name="interest_rate" type="number" min="0" step="0.01" className="input" defaultValue="0" />
          </Field>
          <button className="col-span-1 sm:col-span-2 lg:col-span-6 mt-1 bg-accent text-bg text-sm py-2 rounded hover:opacity-90 transition-opacity">
            add account
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {accounts.map((account) => {
          const forecast = project(account, 12);
          const monthsToTarget = account.target > account.balance
            ? getMonthsToTarget(account)
            : 0;
          const progress = account.target > 0
            ? Math.min(100, (account.balance / account.target) * 100)
            : 0;

          return (
            <div key={account.id} className="bg-panel border border-border rounded-lg p-4 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base">{account.name}</h2>
                    <span className="text-[10px] text-muted border border-border rounded px-2 py-0.5">
                      {accountTypes[account.type]}
                    </span>
                  </div>
                  <div className="text-xs text-muted mt-1">
                    {account.monthly_contribution.toFixed(2)} kr/month · {account.interest_rate.toFixed(2)}% annual interest
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-xl text-green-400">{account.balance.toFixed(2)} kr</div>
                  {account.target > 0 && (
                    <div className="text-xs text-muted">target {account.target.toFixed(2)} kr</div>
                  )}
                </div>
              </div>

              {account.target > 0 && (
                <div>
                  <div className="h-2 rounded bg-bg overflow-hidden">
                    <div className="h-full bg-green-400" style={{ width: `${progress}%` }} />
                  </div>
                  <div className="flex justify-between text-[10px] text-muted mt-1">
                    <span>{progress.toFixed(0)}% funded</span>
                    <span>{monthsToTarget ? `about ${monthsToTarget} months to target` : "target reached"}</span>
                  </div>
                </div>
              )}

              <SavingsAffordability
                accountId={account.id}
                balance={account.balance}
                target={account.target}
                initiallyEnabled={account.affordability_visible === 1}
              />

              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3 sm:items-end">
                <div className="text-muted">12-month forecast: <span className="text-green-400">{forecast.toFixed(2)} kr</span></div>
                <form action={changeSavingsBalance} className="flex gap-2">
                  <input type="hidden" name="id" value={account.id} />
                  <input name="amount" type="number" min="0.01" step="0.01" required className="input" placeholder="amount" />
                  <input type="hidden" name="direction" value="deposit" />
                  <button className="shrink-0 bg-green-400/15 text-green-400 rounded px-3 py-2">deposit</button>
                </form>
                <div className="flex gap-2">
                  <form action={changeSavingsBalance} className="flex min-w-0 flex-1 gap-2">
                    <input type="hidden" name="id" value={account.id} />
                    <input name="amount" type="number" min="0.01" step="0.01" required className="input" placeholder="amount" />
                    <input type="hidden" name="direction" value="withdraw" />
                    <button className="shrink-0 bg-red-400/15 text-red-400 rounded px-3 py-2">withdraw</button>
                  </form>
                  <form action={deleteSavingsAccount.bind(null, account.id)}>
                    <button className="text-muted hover:text-red-400 rounded px-2 py-2">delete</button>
                  </form>
                </div>
              </div>
            </div>
          );
        })}
        {accounts.length === 0 && (
          <div className="text-center text-muted py-6 text-sm">no savings accounts yet</div>
        )}
      </div>
    </div>
  );
}

type SavingsAccountRow = {
  id: number;
  name: string;
  type: keyof typeof accountTypes;
  balance: number;
  target: number;
  monthly_contribution: number;
  interest_rate: number;
  affordability_visible: number;
};

function project(account: SavingsAccountRow, months: number) {
  let balance = account.balance;
  const monthlyRate = account.interest_rate / 100 / 12;
  for (let month = 0; month < months; month += 1) {
    balance = balance * (1 + monthlyRate) + account.monthly_contribution;
  }
  return balance;
}

function getMonthsToTarget(account: SavingsAccountRow) {
  let balance = account.balance;
  const monthlyRate = account.interest_rate / 100 / 12;
  for (let month = 1; month <= 600; month += 1) {
    balance = balance * (1 + monthlyRate) + account.monthly_contribution;
    if (balance >= account.target) return month;
  }
  return 0;
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-panel border border-border rounded-lg p-3 sm:p-4">
      <div className="text-xs text-muted mb-1">{label}</div>
      <div className="text-xl sm:text-2xl text-green-400">{value.toFixed(2)} kr</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[10px] text-muted mb-1">{label}</label>
      {children}
    </div>
  );
}