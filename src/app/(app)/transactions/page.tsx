"use client";

import { memo, useState } from "react";
import { del, post } from "@/lib/api";
import { formatCurrency, formatDay, todayLocal } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category, SavingsOption, Transaction, TransactionKind, TransactionsData } from "@/lib/types";
import {
  Dot,
  Empty,
  Field,
  Form,
  Loaded,
  Note,
  PageHeader,
  Seg,
  Skeleton,
  SubmitButton,
  TextButton,
} from "@/components/ui";

const KEY = "/api/transactions";

const PAGE_SIZE = 50;

export default function TransactionsPage() {
  const [kind, setKind] = useState("");
  const [category, setCategory] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const query = new URLSearchParams({ limit: String(limit) });
  if (kind) query.set("kind", kind);
  if (category) query.set("category", category);
  const listKey = `${KEY}?${query}`;

  // The forms and filter options come from a tiny separate load, so changing a
  // filter or loading more only refreshes the list below them.
  const base = useApi<TransactionsData>(`${KEY}?limit=1`);
  const list = useApi<TransactionsData>(listKey);

  // Keep showing the previous list while the next one loads, so "load more"
  // doesn't blank the page and jump the scroll position.
  const [previous, setPrevious] = useState<TransactionsData>();
  if (list.data && list.data !== previous) setPrevious(list.data);
  const shown = list.data ?? previous;

  const changeFilter = (set: (v: string) => void) => (v: string) => {
    set(v);
    setLimit(PAGE_SIZE);
  };

  return (
    <Loaded state={base}>
      {(d) => (
        <div className="flex flex-col gap-6 sm:gap-7">
          <PageHeader title="Transactions" />
          <LogForm categories={d.categories} savings={d.savings} />

          <section className="flex flex-col gap-3">
            <Filters
              categories={d.categories}
              kind={kind}
              category={category}
              count={shown?.transactions.length}
              onKind={changeFilter(setKind)}
              onCategory={changeFilter(setCategory)}
            />
            {shown ? (
              <div className={list.data ? "" : "opacity-60 transition-opacity"}>
                <TransactionList
                  transactions={shown.transactions}
                  listKey={listKey}
                  filtered={kind !== "" || category !== ""}
                />
                {(shown.hasMore || shown.transactions.length > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {shown.hasMore && (
                      <button
                        type="button"
                        onClick={() => setLimit((n) => n + PAGE_SIZE)}
                        disabled={!list.data}
                        className="btn btn-secondary"
                      >
                        {list.data ? `Load ${PAGE_SIZE} more` : "Loading…"}
                      </button>
                    )}
                    <Note>Deleting a savings movement reverses its balance change.</Note>
                  </div>
                )}
              </div>
            ) : (
              <Skeleton className="h-32 animate-pulse" />
            )}
          </section>
        </div>
      )}
    </Loaded>
  );
}

// ---------------------------------------------------------------------------
// Log form: one form for all four kinds
// ---------------------------------------------------------------------------

const LOG_KINDS = [
  { value: "expense", label: "Expense", icon: "arrow-up-right" },
  { value: "payment", label: "Payment", icon: "receipt" },
  { value: "income", label: "Income", icon: "arrow-down-left" },
  { value: "savings", label: "Savings", icon: "piggy-bank" },
] as const;

type LogKind = (typeof LOG_KINDS)[number]["value"];

const HINTS: Record<LogKind, string> = {
  expense: "Counts as spending on the dashboard.",
  payment: "Bills and fixed costs: counted as spending, kept distinct in the log.",
  income: "Adds to net available until pay day.",
  savings: "Moves money to or from a savings account. Monthly? Set it up under Recurring.",
};

function LogForm({ categories, savings }: { categories: Category[]; savings: SavingsOption[] }) {
  const [kind, setKind] = useState<LogKind>("expense");
  const isSavings = kind === "savings";

  return (
    <Form
      className="card elev-sm gap-3.5 p-4 sm:px-[18px]"
      onSubmit={async (v) => {
        await post(isSavings ? `${KEY}/savings` : KEY, v);
        revalidate();
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3.5">
        <Seg label="Kind" options={LOG_KINDS} value={kind} onChange={setKind} className="flex sm:inline-flex" />
        <span className="text-xs text-n-500">{HINTS[kind]}</span>
      </div>

      <div
        className={`grid grid-cols-2 items-end gap-2.5 ${
          isSavings
            ? "lg:grid-cols-[120px_170px_130px_150px_minmax(0,1fr)_auto]"
            : "lg:grid-cols-[130px_170px_150px_minmax(0,1fr)_auto]"
        }`}
      >
        <Field label="Amount">
          <input name="amount" type="number" step="0.01" min="0.01" required className="input" placeholder="0.00" />
        </Field>

        {isSavings ? (
          <>
            <Field label="Account">
              <select name="savings_account_id" className="input" required>
                <option value="">Choose account</option>
                {savings.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatCurrency(a.balance)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Movement">
              <select name="direction" className="input" defaultValue="deposit">
                <option value="deposit">Deposit</option>
                <option value="withdraw">Withdrawal</option>
              </select>
            </Field>
          </>
        ) : (
          <>
            <input type="hidden" name="transaction_kind" value={kind} />
            <Field label="Category">
              <select name="category_id" className="input">
                <option value="">—</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}

        <Field label="Date">
          <input name="date" type="date" className="input" defaultValue={todayLocal()} />
        </Field>
        <Field label="Description" className="col-span-2 lg:col-span-1">
          <input name="description" type="text" className="input" placeholder="Optional" />
        </Field>
        <SubmitButton icon="plus" className="col-span-2 lg:col-span-1">
          {isSavings ? "Log movement" : "Add"}
        </SubmitButton>
      </div>
    </Form>
  );
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

const KIND_FILTERS = [
  { value: "", label: "All" },
  { value: "expense", label: "Expenses" },
  { value: "payment", label: "Payments" },
  { value: "income", label: "Income" },
  { value: "savings", label: "Savings" },
] as const;

function Filters({
  categories,
  kind,
  category,
  count,
  onKind,
  onCategory,
}: {
  categories: Category[];
  kind: string;
  category: string;
  count: number | undefined;
  onKind: (v: string) => void;
  onCategory: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
      <Seg label="Show type" options={KIND_FILTERS} value={kind} onChange={onKind} className="flex sm:inline-flex" />
      <select
        aria-label="Show category"
        className="input sm:!w-[180px] sm:!min-h-[33px]"
        value={category}
        onChange={(e) => onCategory(e.target.value)}
      >
        <option value="">All categories</option>
        <option value="none">No category</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {count !== undefined && <span className="text-xs text-n-500 sm:ml-auto">Showing {count}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The list, grouped by day
// ---------------------------------------------------------------------------

const kindOf = (t: Transaction): TransactionKind =>
  t.transaction_kind || (t.type === "income" ? "income" : "expense");

const TAG: Record<TransactionKind, string> = {
  income: "tag tag-accent",
  expense: "tag tag-neutral",
  payment: "tag tag-neutral",
  savings: "tag tag-outline",
};

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${formatCurrency(Math.abs(n))}`;
const amountOf = (t: Transaction) => signed(t.type === "income" ? t.amount : -t.amount);
const savingsNote = (t: Transaction) => `${t.type === "income" ? "Withdrawal from" : "Deposit to"} savings`;

interface Group {
  date: string;
  total: number;
  rows: Transaction[];
}

/** The list is newest first, so one day's transactions sit next to each other. */
function groupByDay(transactions: Transaction[]) {
  const groups: Group[] = [];
  for (const t of transactions) {
    let g = groups[groups.length - 1];
    if (g?.date !== t.date) {
      g = { date: t.date, total: 0, rows: [] };
      groups.push(g);
    }
    g.total += t.type === "income" ? t.amount : -t.amount;
    g.rows.push(t);
  }
  return groups;
}

function TransactionList({
  transactions,
  listKey,
  filtered,
}: {
  transactions: Transaction[];
  listKey: string;
  filtered: boolean;
}) {
  // Only one of the two layouts is ever in the DOM.
  const wide = useMediaQuery("(min-width: 640px)");

  async function remove(id: number) {
    const without = (d: TransactionsData) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) });
    setData<TransactionsData>(listKey, without);
    try {
      await del(`${KEY}/${id}`);
    } finally {
      revalidate(); // savings balances and the dashboard move too
    }
  }

  if (transactions.length === 0) {
    return <Empty>{filtered ? "No transactions match these filters." : "No transactions yet."}</Empty>;
  }

  const groups = groupByDay(transactions);

  if (!wide) {
    return (
      <div className="flex flex-col gap-1.5">
        {groups.map((g) => (
          <div key={g.date}>
            <div className="flex justify-between pb-0.5 pt-3 text-xs text-n-500">
              <span>{formatDay(g.date)}</span>
              <span>{signed(g.total)}</span>
            </div>
            {g.rows.map((t) => (
              <TransactionCard key={t.id} t={t} onDelete={remove} />
            ))}
          </div>
        ))}
      </div>
    );
  }

  return (
    <table className="table">
      <thead>
        <tr>
          <th>Description</th>
          <th className="w-[110px]">Type</th>
          <th className="w-40">Category</th>
          <th className="w-[120px] text-right">Amount</th>
          <th className="w-11"></th>
        </tr>
      </thead>
      {groups.map((g) => (
        <tbody key={g.date}>
          <tr>
            <td colSpan={5} className="!pt-[18px] text-xs text-n-500">
              <span className="flex justify-between">
                <span>{formatDay(g.date)}</span>
                <span className="tabular-nums">{signed(g.total)}</span>
              </span>
            </td>
          </tr>
          {g.rows.map((t) => (
            <TransactionRow key={t.id} t={t} onDelete={remove} />
          ))}
        </tbody>
      ))}
    </table>
  );
}

const TransactionCard = memo(function TransactionCard({
  t,
  onDelete,
}: {
  t: Transaction;
  onDelete: (id: number) => void;
}) {
  const kind = kindOf(t);
  return (
    <div className="rule-bottom flex min-h-14 items-center gap-3">
      <Dot color={t.category_color ?? (kind === "savings" ? "var(--color-accent)" : null)} className="!h-2 !w-2" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px]">{t.description || t.category_name || "—"}</span>
        <span className="truncate text-xs text-n-500">
          {t.savings_account_id ? savingsNote(t) : `${kind} · ${t.category_name ?? "no category"}`}
        </span>
      </span>
      <span className={`text-[15px] tabular-nums ${t.type === "income" ? "text-accent-300" : ""}`}>{amountOf(t)}</span>
      <TextButton tone="danger" icon="trash" label="Delete" onClick={() => onDelete(t.id)} />
    </div>
  );
});

const TransactionRow = memo(function TransactionRow({
  t,
  onDelete,
}: {
  t: Transaction;
  onDelete: (id: number) => void;
}) {
  const kind = kindOf(t);
  return (
    <tr>
      <td>
        <div>{t.description || "—"}</div>
        {t.savings_account_id && <div className="text-[11px] text-accent-300">{savingsNote(t)}</div>}
      </td>
      <td>
        <span className={TAG[kind]}>{kind}</span>
      </td>
      <td>
        {t.category_name ? (
          <span className="flex items-center gap-[7px] text-[13px] text-n-300">
            <Dot color={t.category_color} />
            {t.category_name}
          </span>
        ) : (
          <span className="text-n-600">—</span>
        )}
      </td>
      <td className={`text-right tabular-nums ${t.type === "income" ? "text-accent-300" : ""}`}>{amountOf(t)}</td>
      <td className="text-right">
        <TextButton tone="danger" icon="trash" label="Delete" onClick={() => onDelete(t.id)} />
      </td>
    </tr>
  );
});
