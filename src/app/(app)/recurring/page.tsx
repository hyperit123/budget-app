"use client";

import { memo, useState } from "react";
import { del, patch, post, put } from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  formatDayMonth,
  formatWeekday,
  nominalDate,
  ordinal,
  payPeriod,
  todayLocal,
  type PayPeriod,
} from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Category, RecurringChange, RecurringData, RecurringItem, RecurringPost, SavingsOption } from "@/lib/types";
import { currentDay, EditDialog, PayDialog, verbFor } from "@/components/RecurringDialogs";
import PayDayEditor from "@/components/PayDayEditor";
import {
  Dot,
  Empty,
  Field,
  Form,
  Icon,
  Loaded,
  PageHeader,
  SectionHead,
  Seg,
  SubmitButton,
  TextButton,
} from "@/components/ui";

const KEY = "/api/recurring";
const DAY = 86_400_000;

export default function RecurringPage() {
  const state = useApi<RecurringData>(KEY);
  const [adding, setAdding] = useState(false);

  return (
    <Loaded state={state}>
      {(d) => (
        <div className="flex flex-col gap-6 sm:gap-7">
          <PageHeader
            title="Recurring"
            subtitle="Each item stays here, flagged overdue once its date passes, until you pay it."
          >
            <button
              type="button"
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
              className={`btn min-h-11 shrink-0 px-4 ${adding ? "btn-secondary" : "btn-primary"}`}
            >
              <Icon name={adding ? "x" : "plus"} className="text-base" />
              {adding ? "Close" : "Add item"}
            </button>
          </PageHeader>
          <RecurringView data={d} adding={adding} onAdded={() => setAdding(false)} />
        </div>
      )}
    </Loaded>
  );
}

// ---------------------------------------------------------------------------
// One row of the lists below, whichever list it belongs to
// ---------------------------------------------------------------------------

type Status = "due" | "paid" | "logged" | "paused";

interface NowRow {
  key: string;
  item: RecurringItem;
  /** ISO date of the occurrence. */
  occurrence: string;
  status: Status;
  post?: RecurringPost;
}

/** What the pay dialog needs: the item and the occurrence being paid. */
type PayTarget = Pick<NowRow, "item" | "occurrence">;

const isoOf = (d: Date) => todayLocal(d);
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const signed = (item: { type: string; amount: number }) =>
  `${item.type === "income" ? "+" : "−"}${formatCurrency(item.amount)}`;
const target = (r: RecurringItem) => r.savings_name ?? r.category_name ?? "—";
const dotColor = (r: RecurringItem) => (r.savings_name ? "var(--color-accent)" : r.category_color);

function schedule(r: RecurringItem) {
  const next = formatDayMonth(dateOf(r.next_due));
  const weekdays = r.avoid_weekends && !r.due_on_payday ? " (weekdays)" : "";
  if (r.frequency === "yearly") return `yearly${weekdays} · next ${next}`;
  if (r.frequency === "weekly") return `weekly · next ${next}`;
  return `monthly ${r.due_on_payday ? "on pay day" : `on the ${ordinal(currentDay(r) ?? 1)}${weekdays}`} · next ${next}`;
}

function RecurringView({
  data: d,
  adding,
  onAdded,
}: {
  data: RecurringData;
  /** Whether the add form is open (it is also open while the list is empty, so a first item is easy). */
  adding: boolean;
  onAdded: () => void;
}) {
  const wide = useMediaQuery("(min-width: 1100px)");
  const period = payPeriod(d.payday);
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [editing, setEditing] = useState<number | null>(null);

  const start = isoOf(period.start);
  const end = isoOf(period.end);
  const byId = new Map(d.items.map((r) => [r.id, r]));
  const pendingOf = (id: number) => d.changes.find((c) => c.recurring_id === id && c.applied_at === null);

  // This pay period: everything due before the next pay day, plus what already became a transaction in it.
  const now: NowRow[] = [];
  const later: RecurringItem[] = [];
  for (const r of d.items) {
    if (r.next_due < end) {
      now.push({ key: `due-${r.id}`, item: r, occurrence: r.next_due, status: r.active ? "due" : "paused" });
    } else later.push(r);
  }
  for (const p of d.posts) {
    const item = byId.get(p.recurring_id);
    if (!item || p.occurrence < start || p.occurrence >= end) continue;
    now.push({ key: `post-${p.id}`, item, occurrence: p.occurrence, status: p.kind === "early" ? "paid" : "logged", post: p });
  }
  now.sort((a, b) => a.occurrence.localeCompare(b.occurrence));
  later.sort((a, b) => a.next_due.localeCompare(b.next_due));

  // Occurrences paid ahead of a later pay period, kept so they can still be undone.
  const paidAhead = d.posts
    .filter((p) => p.kind === "early" && p.occurrence >= end && byId.has(p.recurring_id))
    .sort((a, b) => a.occurrence.localeCompare(b.occurrence));

  let committed = 0;
  let settled = 0;
  let elsewhere = 0;
  for (const row of now) {
    if (row.status === "paused") continue;
    const amount = row.post?.amount ?? row.item.amount;
    if ((row.post?.type ?? row.item.type) === "income") continue;
    committed += amount;
    if (row.status !== "due") settled += amount;
    if (row.post && row.post.kind === "early" && row.post.charged_to !== 0) elsewhere += amount;
  }

  const editingItem = editing === null ? null : byId.get(editing);
  const changesFor = (id: number) => d.changes.filter((c) => c.recurring_id === id);

  async function remove(id: number) {
    setData<RecurringData>(KEY, (cur) => ({ ...cur, items: cur.items.filter((r) => r.id !== id) }));
    try {
      await del(`${KEY}/${id}`);
    } finally {
      revalidate();
    }
  }

  async function toggle(id: number, active: boolean) {
    setData<RecurringData>(KEY, (cur) => ({
      ...cur,
      items: cur.items.map((r) => (r.id === id ? { ...r, active: active ? 1 : 0 } : r)),
    }));
    try {
      await patch(`${KEY}/${id}`, { active });
    } finally {
      revalidate();
    }
  }

  async function undo(postId: number) {
    try {
      await del(`${KEY}/pay`, { post_id: postId });
    } finally {
      revalidate();
    }
  }

  const listProps = {
    period,
    payday: d.payday,
    wide,
    pendingOf,
    onPay: setPaying,
    onEdit: (r: RecurringItem) => setEditing(r.id),
    onToggle: toggle,
  };

  return (
    <>
      <PeriodCard period={period} payday={d.payday} committed={committed} settled={settled} elsewhere={elsewhere} />
      {(adding || (d.items.length === 0 && now.length === 0)) && (
        <AddForm categories={d.categories} savings={d.savings} onAdded={onAdded} />
      )}

      {d.items.length === 0 && now.length === 0 ? (
        <Empty>No recurring items yet.</Empty>
      ) : (
        <>
          <section>
            <SectionHead title="Due this pay period" hint={`${now.length} ${now.length === 1 ? "item" : "items"}`} />
            {now.length === 0 ? (
              <Empty>Nothing else is due before pay day.</Empty>
            ) : wide ? (
              <table className="table">
                <thead>
                  <tr>
                    <th className="min-w-[140px]">Description</th>
                    <th className="w-[140px]">Category / account</th>
                    <th className="w-[120px]">Due</th>
                    <th className="w-[120px] text-right">Amount</th>
                    <th className="w-[250px] text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {now.map((row) => (
                    <NowTableRow key={row.key} row={row} {...listProps} onUndo={undo} />
                  ))}
                </tbody>
              </table>
            ) : (
              <div>
                {now.map((row) => (
                  <NowCard key={row.key} row={row} {...listProps} onUndo={undo} />
                ))}
              </div>
            )}
            <p className="m-0 mt-2.5 text-xs text-n-500 [text-wrap:pretty]">
              Paying logs the transaction today, charged to the pay you pick, and moves the item on to its next
              date. Unpaid items stay put, marked overdue, after their date. The period runs from one pay day to the next; a pay day on a weekend moves to the Friday before.
            </p>
          </section>

          {later.length > 0 && (
            <section>
              <SectionHead title="Next period or later" hint={`${later.length} ${later.length === 1 ? "item" : "items"}`} />
              {wide ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th className="min-w-[140px]">Description</th>
                      <th className="w-[140px]">Category / account</th>
                      <th className="w-[160px]">Schedule</th>
                      <th className="w-[120px] text-right">Amount</th>
                      <th className="w-[250px]"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {later.map((r) => (
                      <LaterTableRow key={r.id} item={r} pending={pendingOf(r.id)} onPay={setPaying} onEdit={listProps.onEdit} onToggle={toggle} onDelete={remove} />
                    ))}
                  </tbody>
                </table>
              ) : (
                <div>
                  {later.map((r) => (
                    <LaterCard key={r.id} item={r} pending={pendingOf(r.id)} onPay={setPaying} onEdit={listProps.onEdit} onToggle={toggle} onDelete={remove} />
                  ))}
                </div>
              )}
              <p className="m-0 mt-2.5 text-xs text-n-500 [text-wrap:pretty]">
                Pay now works for these too: it logs today's transaction and moves the item on to its following due date.
              </p>
            </section>
          )}

          {paidAhead.length > 0 && (
            <section>
              <SectionHead title="Paid ahead" hint={`${paidAhead.length} ${paidAhead.length === 1 ? "item" : "items"}`} />
              {paidAhead.map((p) => (
                <PaidAheadRow key={p.id} post={p} item={byId.get(p.recurring_id)!} period={period} payday={d.payday} onUndo={undo} />
              ))}
            </section>
          )}
        </>
      )}

      {paying && (
        <PayDialog
          item={paying.item}
          dueLabel={formatWeekday(dateOf(paying.occurrence))}
          period={period}
          payday={d.payday}
          onClose={() => setPaying(null)}
        />
      )}
      {editingItem && (
        <EditDialog
          key={editingItem.id}
          item={editingItem}
          changes={changesFor(editingItem.id)}
          period={period}
          payday={d.payday}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// The period card: where we are between two pay days, and what is committed
// ---------------------------------------------------------------------------

function PeriodCard({
  period,
  payday,
  committed,
  settled,
  elsewhere,
}: {
  period: PayPeriod;
  payday: number;
  committed: number;
  settled: number;
  elsewhere: number;
}) {
  const today = new Date();
  const length = Math.max(1, Math.round((period.end.getTime() - period.start.getTime()) / DAY));
  const dayNumber = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - period.start.getTime()) / DAY) + 1;
  const daysLeft = Math.max(1, Math.ceil((period.end.getTime() - today.getTime()) / DAY));
  const percent = ((dayNumber - 1) / length) * 100;

  const movedStart = nominalDate(period.start, payday);
  const movedEnd = nominalDate(period.end, payday);
  const moves = [
    movedStart && `Pay day ${formatWeekday(movedStart)} falls on a weekend, so this period started ${formatWeekday(period.start)}`,
    movedEnd && `Pay day ${formatWeekday(movedEnd)} falls on a weekend, so it ends ${formatWeekday(period.end)}`,
  ].filter(Boolean);

  const summary = [
    { label: "Bills & transfers this period", value: committed, tone: "" },
    { label: "Paid or logged", value: settled, tone: "text-accent-300" },
    { label: "Still due before pay day", value: committed - settled, tone: "" },
    { label: "Charged to another pay", value: elsewhere, tone: "text-n-400" },
  ];

  return (
    <div className="card elev-sm gap-4 px-4 py-[18px] sm:px-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <div className="sm:mr-auto">
          <div className="card-kicker">This pay period</div>
          <div className="mt-1 text-2xl font-medium tracking-[-0.02em]">
            {formatWeekday(period.start)} – {formatWeekday(period.end)}
          </div>
          <div className="mt-1 text-[13px] text-n-400">
            Day {dayNumber} of {length} · next pay day in {daysLeft} {daysLeft === 1 ? "day" : "days"}
          </div>
          {moves.length > 0 && (
            <div className="mt-1.5 flex items-start gap-1.5 text-xs text-accent-300">
              <Icon name="calendar-x" className="mt-0.5" />
              {moves.join(" · ")}
            </div>
          )}
        </div>
        <PayDayEditor
          payday={payday}
          className="sm:w-60"
          onSave={async (day) => {
            const saved = await put<{ payday_of_month: number }>("/api/settings", { payday_of_month: day });
            setData<RecurringData>(KEY, (cur) => ({ ...cur, payday: saved.payday_of_month }));
            revalidate();
          }}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="relative h-0.5 bg-gradient-to-r from-n-800 from-80% to-transparent">
          <div className="absolute left-0 top-0 h-0.5 bg-accent" style={{ width: `${percent}%` }} />
          <div
            className="absolute -top-1 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-accent"
            style={{ left: `${percent}%`, boxShadow: "0 0 12px var(--color-accent)" }}
          />
        </div>
        <div className="flex justify-between text-xs text-n-500">
          <span>{formatWeekday(period.start)}</span>
          <span>{formatWeekday(period.end)}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="min-w-0">
            <div className="text-xs text-n-500">{s.label}</div>
            <div className={`mt-0.5 text-2xl font-medium tracking-[-0.02em] ${s.tone}`}>{formatCurrency(s.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Add form
// ---------------------------------------------------------------------------

const KINDS = [
  { value: "regular", label: "Bill or income", icon: "receipt" },
  { value: "savings", label: "Savings transfer", icon: "piggy-bank" },
] as const;

type Kind = (typeof KINDS)[number]["value"];

const HINTS: Record<Kind, string> = {
  regular: "Stays on the list until you pay it, even after its due date.",
  savings: "Stays on the list until you transfer it, even after its due date.",
};

function AddForm({
  categories,
  savings,
  onAdded,
}: {
  categories: Category[];
  savings: SavingsOption[];
  onAdded: () => void;
}) {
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
        onAdded();
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3.5">
        <Seg label="Kind" options={options} value={kind} onChange={setKind} className="flex sm:inline-flex" />
        <span className="text-xs text-n-500">{HINTS[kind]}</span>
      </div>

      <div className="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-3 2xl:grid-cols-[120px_130px_160px_120px_150px_minmax(0,1fr)_auto]">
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
        <Field label="Description" className="col-span-2 sm:col-span-1">
          <input name="description" type="text" className="input" placeholder={isSavings ? "Optional" : "e.g. Rent"} />
        </Field>
        <SubmitButton icon="plus" className="col-span-2 sm:col-span-1 sm:col-start-3 2xl:col-start-auto">
          Add
        </SubmitButton>
      </div>

      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-n-400 sm:min-h-8">
        <input type="checkbox" name="avoid_weekends" className="check h-5 w-5 shrink-0 sm:h-[15px] sm:w-[15px]" />
        Avoid weekends: if it lands on a Saturday or Sunday, it&apos;s due the Friday before, like pay day (monthly and
        yearly)
      </label>
    </Form>
  );
}

// ---------------------------------------------------------------------------
// Due this pay period
// ---------------------------------------------------------------------------

interface ListProps {
  period: PayPeriod;
  payday: number;
  wide: boolean;
  pendingOf: (id: number) => RecurringChange | undefined;
  onPay: (row: NowRow) => void;
  onEdit: (item: RecurringItem) => void;
  onToggle: (id: number, active: boolean) => void;
  onUndo: (postId: number) => void;
}

/** "Paid 27 Oct · this pay" / "Paid 27 Oct · November pay". */
function paidLabel(post: RecurringPost, period: PayPeriod, payday: number) {
  const paid = formatDate(post.created_at);
  if (post.charged_to === 0) return `Paid ${paid} · this pay`;
  const month = new Date(period.y, period.m - 1 + post.charged_to, 1).toLocaleDateString("en-GB", { month: "long" });
  return `Paid ${paid} · ${month} pay`;
}

/** An unpaid occurrence whose date has passed. It stays listed until it is paid. */
const isOverdue = (row: NowRow) => row.status === "due" && row.occurrence < todayLocal();

function OverdueTag() {
  return (
    <span className="tag tag-danger">
      <Icon name="warning" className="mr-1" />
      Overdue
    </span>
  );
}

function PendingTag({ change }: { change: RecurringChange }) {
  return (
    <span className="tag tag-outline">
      <Icon name="clock-clockwise" className="mr-1" />
      {formatCurrency(change.amount)} from {formatDate(change.effective_from)}
    </span>
  );
}

/** Takes a logged transaction back out. It is not re-posted: the occurrence is simply skipped. */
function undoLogged(post: RecurringPost, onUndo: (postId: number) => void) {
  if (window.confirm("Remove this logged transaction? It won't be logged again for this due date.")) onUndo(post.id);
}

/** Pay / Paid + Undo / Logged + Undo / Paused + Resume, then pause and edit. */
function RowStatus({ row, period, payday, onPay, onEdit, onToggle, onUndo }: ListProps & { row: NowRow; pending?: RecurringChange }) {
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
      {row.status === "due" && (
        <button type="button" className="btn btn-primary !px-2.5 !py-1 text-[13px]" onClick={() => onPay(row)}>
          <Icon name="check" />
          {verbFor(row.item) === "Pay" ? "Pay now" : "Transfer now"}
        </button>
      )}
      {row.status === "paid" && row.post && (
        <>
          <span className="tag tag-accent">
            <Icon name="check" className="mr-1" />
            {paidLabel(row.post, period, payday)}
          </span>
          <button type="button" className="btn btn-ghost !text-xs !text-n-500" onClick={() => onUndo(row.post!.id)}>
            Undo
          </button>
        </>
      )}
      {row.status === "logged" && row.post && (
        <>
          <span className="tag tag-neutral">Logged {formatDayMonth(dateOf(row.occurrence))}</span>
          <button type="button" className="btn btn-ghost !text-xs !text-n-500" onClick={() => undoLogged(row.post!, onUndo)}>
            Undo
          </button>
        </>
      )}
      {row.status === "paused" && <span className="tag tag-neutral">paused</span>}
      {(row.status === "due" || row.status === "paused") && (
        <TextButton icon={row.status === "paused" ? "play" : "pause"} onClick={() => onToggle(row.item.id, row.status === "paused")}>
          {row.status === "paused" ? "Resume" : "Pause"}
        </TextButton>
      )}
      <TextButton icon="pencil-simple" label="Edit" onClick={() => onEdit(row.item)} />
    </span>
  );
}

const NowTableRow = memo(function NowTableRow(props: ListProps & { row: NowRow }) {
  const { row, pendingOf } = props;
  const r = row.item;
  const pending = row.status === "due" ? pendingOf(r.id) : undefined;
  const shown = row.post ?? r;
  return (
    <tr className={row.status === "paused" ? "opacity-50" : ""}>
      <td>
        <span className="flex flex-wrap items-center gap-2.5">
          {shown.description || "—"}
          {pending && <PendingTag change={pending} />}
        </span>
      </td>
      <td>
        <span className="flex items-center gap-[7px] text-[13px] text-n-300">
          <Dot color={dotColor(r)} />
          {target(r)}
        </span>
      </td>
      <td className="text-[13px] text-n-400">
        <span className="flex flex-wrap items-center gap-1.5">
          {formatWeekday(dateOf(row.occurrence))}
          {isOverdue(row) && <OverdueTag />}
        </span>
      </td>
      <td className={`text-right tabular-nums ${shown.type === "income" ? "text-accent-300" : ""}`}>{signed(shown)}</td>
      <td className="text-right">
        <RowStatus {...props} pending={pending} />
      </td>
    </tr>
  );
});

const NowCard = memo(function NowCard(props: ListProps & { row: NowRow }) {
  const { row, pendingOf, onEdit } = props;
  const r = row.item;
  const pending = row.status === "due" ? pendingOf(r.id) : undefined;
  const shown = row.post ?? r;
  return (
    <div className={`rule-bottom py-2 ${row.status === "paused" ? "opacity-50" : ""}`}>
      <div className="flex min-h-12 items-center gap-3">
        <button type="button" onClick={() => onEdit(r)} className="flex min-w-0 flex-1 items-center gap-3 border-0 bg-transparent p-0 text-left text-inherit">
          <Dot color={dotColor(r)} className="!h-2 !w-2" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px]">{shown.description || target(r)}</span>
            <span className="truncate text-xs text-n-500">
              {formatWeekday(dateOf(row.occurrence))} · {target(r)}
            </span>
          </span>
        </button>
        <span className={`text-[15px] tabular-nums ${shown.type === "income" ? "text-accent-300" : ""}`}>{signed(shown)}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-5">
        {pending && <PendingTag change={pending} />}
        {isOverdue(row) && <OverdueTag />}
        {row.status === "due" && (
          <button type="button" className="btn btn-primary !py-1 text-[13px]" onClick={() => props.onPay(row)}>
            <Icon name="check" />
            {verbFor(r) === "Pay" ? "Pay now" : "Transfer now"}
          </button>
        )}
        {row.status === "paid" && row.post && (
          <>
            <span className="tag tag-accent">
              <Icon name="check" className="mr-1" />
              {paidLabel(row.post, props.period, props.payday)}
            </span>
            <button type="button" className="btn btn-ghost !text-xs !text-n-500" onClick={() => props.onUndo(row.post!.id)}>
              Undo
            </button>
          </>
        )}
        {row.status === "logged" && row.post && (
          <>
            <span className="tag tag-neutral">Logged {formatDayMonth(dateOf(row.occurrence))}</span>
            <button type="button" className="btn btn-ghost !text-xs !text-n-500" onClick={() => undoLogged(row.post!, props.onUndo)}>
              Undo
            </button>
          </>
        )}
        {row.status === "paused" && <span className="tag tag-neutral">paused</span>}
        {(row.status === "due" || row.status === "paused") && (
          <TextButton icon={row.status === "paused" ? "play" : "pause"} onClick={() => props.onToggle(r.id, row.status === "paused")}>
            {row.status === "paused" ? "Resume" : "Pause"}
          </TextButton>
        )}
      </div>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Next period or later
// ---------------------------------------------------------------------------

interface LaterProps {
  item: RecurringItem;
  pending?: RecurringChange;
  onPay: (target: PayTarget) => void;
  onEdit: (item: RecurringItem) => void;
  onToggle: (id: number, active: boolean) => void;
  onDelete: (id: number) => void;
}

const LaterTableRow = memo(function LaterTableRow({ item: r, pending, onPay, onEdit, onToggle, onDelete }: LaterProps) {
  return (
    <tr className={r.active ? "" : "opacity-50"}>
      <td>
        <span className="flex flex-wrap items-center gap-2.5">
          {r.description || "—"}
          {!r.active && <span className="tag tag-neutral">paused</span>}
          {pending && <PendingTag change={pending} />}
        </span>
      </td>
      <td>
        <span className="flex items-center gap-[7px] text-[13px] text-n-300">
          <Dot color={dotColor(r)} />
          {target(r)}
        </span>
      </td>
      <td className="text-[13px] text-n-400">{schedule(r)}</td>
      <td className={`text-right tabular-nums ${r.type === "income" ? "text-accent-300" : ""}`}>{signed(r)}</td>
      <td className="text-right">
        <span className="inline-flex items-center gap-0.5">
          {r.active && (
            <button
              type="button"
              className="btn btn-primary mr-1.5 !px-2.5 !py-1 text-[13px]"
              onClick={() => onPay({ item: r, occurrence: r.next_due })}
            >
              <Icon name="check" />
              {verbFor(r) === "Pay" ? "Pay now" : "Transfer now"}
            </button>
          )}
          <TextButton icon={r.active ? "pause" : "play"} onClick={() => onToggle(r.id, !r.active)}>
            {r.active ? "Pause" : "Resume"}
          </TextButton>
          <TextButton icon="pencil-simple" label="Edit" onClick={() => onEdit(r)} />
          <TextButton tone="danger" icon="trash" label="Delete" onClick={() => onDelete(r.id)} />
        </span>
      </td>
    </tr>
  );
});

const LaterCard = memo(function LaterCard({ item: r, pending, onPay, onEdit, onToggle, onDelete }: LaterProps) {
  return (
    <div className={`rule-bottom flex min-h-14 items-center gap-3 py-1.5 ${r.active ? "" : "opacity-50"}`}>
      <button type="button" onClick={() => onEdit(r)} className="flex min-w-0 flex-1 items-center gap-3 border-0 bg-transparent p-0 text-left text-inherit">
        <Dot color={dotColor(r)} className="!h-2 !w-2" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px]">
            {r.description || target(r)}
            {pending && <span className="ml-2 text-xs text-accent-300">→ {formatCurrency(pending.amount)}</span>}
          </span>
          <span className="truncate text-xs text-n-500">
            {r.active ? "" : "Paused · "}next {formatDayMonth(dateOf(r.next_due))} · {target(r)}
          </span>
        </span>
      </button>
      <span className={`text-[15px] tabular-nums ${r.type === "income" ? "text-accent-300" : ""}`}>{signed(r)}</span>
      {r.active && (
        <TextButton
          icon="check"
          label={verbFor(r) === "Pay" ? "Pay now" : "Transfer now"}
          onClick={() => onPay({ item: r, occurrence: r.next_due })}
        />
      )}
      <TextButton icon={r.active ? "pause" : "play"} label={r.active ? "Pause" : "Resume"} onClick={() => onToggle(r.id, !r.active)} />
      <TextButton tone="danger" icon="trash" label="Delete" onClick={() => onDelete(r.id)} />
    </div>
  );
});

// ---------------------------------------------------------------------------
// Paid ahead
// ---------------------------------------------------------------------------

/** An occurrence paid before its pay period, with the way to take it back. */
const PaidAheadRow = memo(function PaidAheadRow({
  post,
  item,
  period,
  payday,
  onUndo,
}: {
  post: RecurringPost;
  item: RecurringItem;
  period: PayPeriod;
  payday: number;
  onUndo: (postId: number) => void;
}) {
  return (
    <div className="rule-bottom flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <Dot color={dotColor(item)} className="!h-2 !w-2" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px]">{post.description || target(item)}</span>
        <span className="truncate text-xs text-n-500">
          due {formatWeekday(dateOf(post.occurrence))} · {target(item)}
        </span>
      </span>
      <span className={`text-[15px] tabular-nums ${post.type === "income" ? "text-accent-300" : ""}`}>{signed(post)}</span>
      <span className="tag tag-accent">
        <Icon name="check" className="mr-1" />
        {paidLabel(post, period, payday)}
      </span>
      <button type="button" className="btn btn-ghost !text-xs !text-n-500" onClick={() => onUndo(post.id)}>
        Undo
      </button>
    </div>
  );
});
