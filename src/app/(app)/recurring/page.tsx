"use client";

import { memo } from "react";
import { del, patch, post } from "@/lib/api";
import { formatCurrency, formatDate, todayLocal } from "@/lib/format";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category, RecurringData, RecurringItem, SavingsOption } from "@/lib/types";
import { Empty, Field, Form, Loaded, Panel, SubmitButton, TextButton } from "@/components/ui";

const KEY = "/api/recurring";
const GRID = "grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-6 lg:gap-2";

export default function RecurringPage() {
  const state = useApi<RecurringData>(KEY);

  return (
    <Loaded state={state}>
      {(d) => (
        <div className="space-y-8">
          <RecurringForm categories={d.categories} />
          {d.savings.length > 0 && <RecurringSavingsForm savings={d.savings} />}
          <RecurringList items={d.items} />
        </div>
      )}
    </Loaded>
  );
}

function Frequency() {
  return (
    <Field label="frequency">
      <select name="frequency" className="input" defaultValue="monthly">
        <option value="weekly">weekly</option>
        <option value="monthly">monthly</option>
        <option value="yearly">yearly</option>
      </select>
    </Field>
  );
}

function NextDue() {
  return (
    <Field label="next due">
      <input name="next_due" type="date" className="input" defaultValue={todayLocal()} />
    </Field>
  );
}

function RecurringForm({ categories }: { categories: Category[] }) {
  return (
    <Panel title="new recurring item — auto-logs as a transaction each time it's due">
      <Form
        className={GRID}
        onSubmit={async (v) => {
          await post(KEY, v);
          revalidate();
        }}
      >
        <Field label="amount">
          <input name="amount" type="number" step="0.01" min="0.01" required className="input" />
        </Field>
        <Field label="type">
          <select name="type" className="input" defaultValue="expense">
            <option value="expense">expense</option>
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
        <Frequency />
        <NextDue />
        <Field label="description">
          <input name="description" type="text" className="input" placeholder="e.g. Rent" />
        </Field>
        <SubmitButton className="col-span-1 sm:col-span-2 lg:col-span-6 mt-1">add</SubmitButton>
      </Form>
    </Panel>
  );
}

function RecurringSavingsForm({ savings }: { savings: SavingsOption[] }) {
  return (
    <Panel title="new recurring savings transfer — auto-moves money in or out of a savings account each time it's due">
      <Form
        className={GRID}
        onSubmit={async (v) => {
          await post(`${KEY}/savings`, v);
          revalidate();
        }}
      >
        <Field label="amount">
          <input name="amount" type="number" step="0.01" min="0.01" required className="input" />
        </Field>
        <Field label="account">
          <select name="savings_account_id" className="input" required>
            {savings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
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
        <Frequency />
        <NextDue />
        <Field label="description">
          <input name="description" type="text" className="input" placeholder="optional" />
        </Field>
        <SubmitButton className="col-span-1 sm:col-span-2 lg:col-span-6 mt-1">add</SubmitButton>
      </Form>
    </Panel>
  );
}

function RecurringList({ items }: { items: RecurringItem[] }) {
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

  if (items.length === 0) return <Empty>no recurring items yet</Empty>;

  return (
    <div className="space-y-2">
      {items.map((r) => (
        <RecurringRow key={r.id} item={r} onDelete={remove} onToggle={toggle} />
      ))}
    </div>
  );
}

const RecurringRow = memo(function RecurringRow({
  item: r,
  onDelete,
  onToggle,
}: {
  item: RecurringItem;
  onDelete: (id: number) => void;
  onToggle: (id: number, active: boolean) => void;
}) {
  return (
    <div className="bg-panel border border-border rounded-lg p-3 flex flex-col items-stretch gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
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
          <span className="text-xs" style={{ color: r.category_color ?? undefined }}>
            {r.category_name}
          </span>
        )}
        <span className="text-muted text-xs">
          {r.frequency} · next {formatDate(r.next_due)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 sm:justify-end">
        <span className={r.type === "income" ? "text-green-400" : "text-accent"}>
          {r.type === "income" ? "+" : "-"}
          {formatCurrency(r.amount)}
        </span>
        <TextButton onClick={() => onToggle(r.id, !r.active)}>{r.active ? "pause" : "resume"}</TextButton>
        <TextButton tone="danger" onClick={() => onDelete(r.id)}>
          delete
        </TextButton>
      </div>
    </div>
  );
});
