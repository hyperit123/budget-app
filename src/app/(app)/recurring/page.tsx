"use client";

import { memo, useState } from "react";
import { del, patch, post } from "@/lib/api";
import { formatCurrency, formatDate, todayLocal } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category, RecurringData, RecurringItem, SavingsOption } from "@/lib/types";
import { Dot, Empty, Field, Form, Loaded, Note, PageHeader, SectionHead, Seg, SubmitButton, TextButton } from "@/components/ui";

const KEY = "/api/recurring";

export default function RecurringPage() {
  const state = useApi<RecurringData>(KEY);

  return (
    <Loaded state={state}>
      {(d) => (
        <div className="flex flex-col gap-6 sm:gap-7">
          <PageHeader
            title="Recurring"
            subtitle="Each item auto-logs as a transaction on its due date, and catches up if you haven't opened the app."
          />
          <AddForm categories={d.categories} savings={d.savings} />
          <RecurringList items={d.items} />
        </div>
      )}
    </Loaded>
  );
}

const KINDS = [
  { value: "regular", label: "Bill or income", icon: "receipt" },
  { value: "savings", label: "Savings transfer", icon: "piggy-bank" },
] as const;

type Kind = (typeof KINDS)[number]["value"];

const HINTS: Record<Kind, string> = {
  regular: "Posts a transaction each time it is due.",
  savings: "Moves money in or out of a savings account each time it is due.",
};

function AddForm({ categories, savings }: { categories: Category[]; savings: SavingsOption[] }) {
  const [kind, setKind] = useState<Kind>("regular");
  const isSavings = kind === "savings";
  // Without a savings account there is nothing to transfer to.
  const options = savings.length > 0 ? KINDS : KINDS.slice(0, 1);

  return (
    <Form
      className="card elev-sm gap-3.5 p-4 sm:px-[18px]"
      onSubmit={async (v) => {
        await post(isSavings ? `${KEY}/savings` : KEY, v);
        revalidate();
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3.5">
        <Seg label="Kind" options={options} value={kind} onChange={setKind} className="flex sm:inline-flex" />
        <span className="text-xs text-n-500">{HINTS[kind]}</span>
      </div>

      <div className="grid grid-cols-2 items-end gap-2.5 lg:grid-cols-[120px_130px_160px_120px_150px_minmax(0,1fr)_auto]">
        <Field label="Amount">
          <input name="amount" type="number" step="0.01" min="0.01" required className="input" placeholder="0.00" />
        </Field>

        {isSavings ? (
          <>
            <Field label="Movement">
              <select name="direction" className="input" defaultValue="deposit">
                <option value="deposit">Deposit</option>
                <option value="withdraw">Withdrawal</option>
              </select>
            </Field>
            <Field label="Account">
              <select name="savings_account_id" className="input" required>
                {savings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field label="Type">
              <select name="type" className="input" defaultValue="expense">
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </Field>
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

        <Field label="Frequency">
          <select name="frequency" className="input" defaultValue="monthly">
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>
        </Field>
        <Field label="Next due">
          <input name="next_due" type="date" className="input" defaultValue={todayLocal()} />
        </Field>
        <Field label="Description" className="col-span-2 lg:col-span-1">
          <input name="description" type="text" className="input" placeholder={isSavings ? "Optional" : "e.g. Rent"} />
        </Field>
        <SubmitButton icon="plus" className="col-span-2 lg:col-span-1">
          Add
        </SubmitButton>
      </div>
    </Form>
  );
}

const signed = (r: RecurringItem) => `${r.type === "income" ? "+" : "−"}${formatCurrency(r.amount)}`;
const target = (r: RecurringItem) =>
  r.savings_name ? `${r.savings_direction === "withdraw" ? "From" : "To"} ${r.savings_name}` : (r.category_name ?? "—");
const schedule = (r: RecurringItem) => `${r.frequency} · next ${formatDate(r.next_due)}`;

function RecurringList({ items }: { items: RecurringItem[] }) {
  // Only one of the two layouts is ever in the DOM.
  const wide = useMediaQuery("(min-width: 640px)");

  async function remove(id: number) {
    setData<RecurringData>(KEY, (d) => ({ ...d, items: d.items.filter((r) => r.id !== id) }));
    try {
      await del(`${KEY}/${id}`);
    } finally {
      revalidate();
    }
  }

  async function toggle(id: number, active: boolean) {
    setData<RecurringData>(KEY, (d) => ({
      ...d,
      items: d.items.map((r) => (r.id === id ? { ...r, active: active ? 1 : 0 } : r)),
    }));
    try {
      await patch(`${KEY}/${id}`, { active });
    } finally {
      revalidate();
    }
  }

  if (items.length === 0) return <Empty>No recurring items yet.</Empty>;

  return (
    <section>
      <SectionHead title="Scheduled" hint={`${items.length} ${items.length === 1 ? "item" : "items"}`} />
      {wide ? (
        <table className="table">
          <thead>
            <tr>
              <th>Description</th>
              <th className="w-[170px]">Category / account</th>
              <th className="w-[200px]">Schedule</th>
              <th className="w-[120px] text-right">Amount</th>
              <th className="w-[170px]"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <RecurringRow key={r.id} item={r} onDelete={remove} onToggle={toggle} />
            ))}
          </tbody>
        </table>
      ) : (
        <div>
          {items.map((r) => (
            <RecurringCard key={r.id} item={r} onDelete={remove} onToggle={toggle} />
          ))}
        </div>
      )}
      <Note className="mt-3">Pausing keeps an item but stops it from posting. Resume it to pick up from its next due date.</Note>
    </section>
  );
}

interface RowProps {
  item: RecurringItem;
  onDelete: (id: number) => void;
  onToggle: (id: number, active: boolean) => void;
}

const RecurringRow = memo(function RecurringRow({ item: r, onDelete, onToggle }: RowProps) {
  return (
    <tr className={r.active ? "" : "opacity-60"}>
      <td>
        <span className="flex flex-wrap items-center gap-2.5">
          {r.description || "—"}
          {!r.active && <span className="tag tag-neutral">paused</span>}
        </span>
      </td>
      <td>
        <span className="flex items-center gap-[7px] text-[13px] text-n-300">
          <Dot color={r.savings_name ? "var(--color-accent)" : r.category_color} />
          {target(r)}
        </span>
      </td>
      <td className="text-[13px] capitalize text-n-400">{schedule(r)}</td>
      <td className={`text-right tabular-nums ${r.type === "income" ? "text-accent-300" : ""}`}>{signed(r)}</td>
      <td className="text-right">
        <span className="inline-flex gap-0.5">
          <TextButton icon={r.active ? "pause" : "play"} onClick={() => onToggle(r.id, !r.active)}>
            {r.active ? "Pause" : "Resume"}
          </TextButton>
          <TextButton tone="danger" icon="trash" label="Delete" onClick={() => onDelete(r.id)} />
        </span>
      </td>
    </tr>
  );
});

const RecurringCard = memo(function RecurringCard({ item: r, onDelete, onToggle }: RowProps) {
  return (
    <div className={`rule-bottom flex min-h-14 items-center gap-3 py-1.5 ${r.active ? "" : "opacity-60"}`}>
      <Dot color={r.savings_name ? "var(--color-accent)" : r.category_color} className="!h-2 !w-2" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px]">
          {r.description || target(r)}
          {!r.active && <span className="tag tag-neutral ml-2">paused</span>}
        </span>
        <span className="truncate text-xs capitalize text-n-500">
          {schedule(r)} · {target(r)}
        </span>
      </span>
      <span className={`text-[15px] tabular-nums ${r.type === "income" ? "text-accent-300" : ""}`}>{signed(r)}</span>
      <TextButton
        icon={r.active ? "pause" : "play"}
        label={r.active ? "Pause" : "Resume"}
        onClick={() => onToggle(r.id, !r.active)}
      />
      <TextButton tone="danger" icon="trash" label="Delete" onClick={() => onDelete(r.id)} />
    </div>
  );
});
