"use client";

import { memo, useState } from "react";
import { del, post } from "@/lib/api";
import { formatCurrency, formatDate, todayLocal } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category, SavingsOption, Transaction, TransactionsData } from "@/lib/types";
import { Chip, Empty, Field, Form, Loaded, Panel, Skeleton, SubmitButton, TextButton } from "@/components/ui";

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
        <div className="space-y-8">
          <TransactionForm categories={d.categories} />
          <SavingsMovementForm savings={d.savings} />

          <section className="space-y-3">
            <Filters
              categories={d.categories}
              kind={kind}
              category={category}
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
                {shown.hasMore && (
                  <button
                    onClick={() => setLimit((n) => n + PAGE_SIZE)}
                    disabled={!list.data}
                    className="mt-3 w-full rounded border border-border py-2 text-sm text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
                  >
                    {list.data ? `load ${PAGE_SIZE} more` : "loading…"}
                  </button>
                )}
                {shown.transactions.length > 0 && (
                  <p className="mt-2 text-center text-[10px] text-muted">
                    showing {shown.transactions.length}
                    {shown.hasMore ? "" : " · that's all of them"}
                  </p>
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

const KIND_FILTERS = [
  ["expense", "expenses"],
  ["payment", "payments"],
  ["income", "income"],
  ["savings", "savings"],
] as const;

function Filters({
  categories,
  kind,
  category,
  onKind,
  onCategory,
}: {
  categories: Category[];
  kind: string;
  category: string;
  onKind: (v: string) => void;
  onCategory: (v: string) => void;
}) {
  const active = kind !== "" || category !== "";

  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="show type" className="w-full sm:w-44">
        <select className="input" value={kind} onChange={(e) => onKind(e.target.value)}>
          <option value="">all types</option>
          {KIND_FILTERS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="show category" className="w-full sm:w-52">
        <select className="input" value={category} onChange={(e) => onCategory(e.target.value)}>
          <option value="">all categories</option>
          <option value="none">no category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {active && (
        <TextButton
          onClick={() => {
            onKind("");
            onCategory("");
          }}
        >
          clear filters
        </TextButton>
      )}
    </div>
  );
}

const GRID = "grid grid-cols-1 gap-3 items-end sm:grid-cols-2";

function TransactionForm({ categories }: { categories: Category[] }) {
  return (
    <Panel title="log a transaction">
      <Form
        className={`${GRID} lg:grid-cols-6 lg:gap-2`}
        onSubmit={async (v) => {
          await post(KEY, v);
          revalidate();
        }}
      >
        <Field label="amount">
          <input name="amount" type="number" step="0.01" min="0.01" required className="input" placeholder="0.00" />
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
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="date">
          <input name="date" type="date" className="input" defaultValue={todayLocal()} />
        </Field>
        <Field label="description" className="sm:col-span-2 lg:col-span-2">
          <input name="description" type="text" className="input" placeholder="optional" />
        </Field>
        <SubmitButton className="sm:col-span-2 lg:col-span-6 mt-1">add</SubmitButton>
      </Form>
    </Panel>
  );
}

function SavingsMovementForm({ savings }: { savings: SavingsOption[] }) {
  return (
    <Panel title="log a savings movement">
      <Form
        className={`${GRID} lg:grid-cols-5 lg:gap-2`}
        onSubmit={async (v) => {
          await post(`${KEY}/savings`, v);
          revalidate();
        }}
      >
        <Field label="account">
          <select name="savings_account_id" className="input" required>
            <option value="">choose account</option>
            {savings.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({formatCurrency(a.balance)})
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
          <input name="date" type="date" className="input" defaultValue={todayLocal()} />
        </Field>
        <Field label="description">
          <input name="description" type="text" className="input" placeholder="optional" />
        </Field>
        <p className="text-[10px] text-muted sm:col-span-2 lg:col-span-5">
          need this every month? set it up on the recurring tab as a savings transfer.
        </p>
        <SubmitButton className="sm:col-span-2 lg:col-span-5 mt-1">log savings movement</SubmitButton>
      </Form>
    </Panel>
  );
}

const kindOf = (t: Transaction) => t.transaction_kind || (t.type === "income" ? "income" : "expense");
const kindColor = (t: Transaction) =>
  kindOf(t) === "income" ? "text-green-400" : kindOf(t) === "payment" ? "text-sky-400" : "text-accent";
const savingsNote = (t: Transaction) => `${t.type === "income" ? "withdrawal from" : "deposit to"} savings`;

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
    return <Empty>{filtered ? "no transactions match these filters" : "no transactions yet"}</Empty>;
  }

  if (!wide) {
    return (
      <div className="space-y-2">
        {transactions.map((t) => (
          <TransactionCard key={t.id} t={t} onDelete={remove} />
        ))}
      </div>
    );
  }

  return (
    <div className="bg-panel border border-border rounded-lg overflow-x-auto">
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
          {transactions.map((t) => (
            <TransactionRow key={t.id} t={t} onDelete={remove} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TransactionCard = memo(function TransactionCard({
  t,
  onDelete,
}: {
  t: Transaction;
  onDelete: (id: number) => void;
}) {
  return (
    <div className="bg-panel border border-border rounded-lg p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate">{t.description || "—"}</div>
          <div className="text-[10px] text-muted mt-0.5">{formatDate(t.date)}</div>
          {t.savings_account_id && <div className="text-[10px] text-green-400">{savingsNote(t)}</div>}
        </div>
        <div className={`shrink-0 text-right ${t.type === "income" ? "text-green-400" : "text-accent"}`}>
          {t.type === "income" ? "+" : "-"}
          {formatCurrency(t.amount)}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 mt-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-xs ${kindColor(t)}`}>{kindOf(t)}</span>
          {t.category_name && <Chip color={t.category_color ?? "#8b93a5"}>{t.category_name}</Chip>}
        </div>
        <TextButton tone="danger" onClick={() => onDelete(t.id)}>
          delete
        </TextButton>
      </div>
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
  return (
    <tr className="border-b border-border/50 last:border-0">
      <td className="p-3 text-muted">{formatDate(t.date)}</td>
      <td className="p-3">
        {t.description || "—"}
        {t.savings_account_id && <div className="text-[10px] text-green-400">{savingsNote(t)}</div>}
      </td>
      <td className="p-3">
        <span className={kindColor(t)}>{kindOf(t)}</span>
      </td>
      <td className="p-3">
        {t.category_name ? <Chip color={t.category_color ?? "#8b93a5"}>{t.category_name}</Chip> : <span className="text-muted">—</span>}
      </td>
      <td className={`p-3 text-right ${t.type === "income" ? "text-green-400" : "text-accent"}`}>
        {t.type === "income" ? "+" : "-"}
        {formatCurrency(t.amount)}
      </td>
      <td className="p-3 text-right">
        <TextButton tone="danger" onClick={() => onDelete(t.id)}>
          delete
        </TextButton>
      </td>
    </tr>
  );
});
