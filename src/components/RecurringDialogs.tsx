"use client";

import { useState } from "react";
import { patch, post, put } from "@/lib/api";
import { formatCurrency, formatDate, formatDayMonth, formatWeekday, ordinal, periodAt, todayLocal, type PayPeriod } from "@/lib/format";
import { useAction } from "@/lib/hooks";
import { revalidate } from "@/lib/store";
import type { RecurringChange, RecurringItem } from "@/lib/types";
import { Dialog, Field, Icon } from "./ui";

const RECURRING = "/api/recurring";

/** Shown on a savings transfer instead of "pay". */
export const verbFor = (item: RecurringItem) => (item.savings_name ? "Transfer" : "Pay");

// ---------------------------------------------------------------------------
// Pay now: which pay should this come out of?
// ---------------------------------------------------------------------------

export function PayDialog({
  item,
  dueLabel,
  period,
  payday,
  onClose,
}: {
  item: RecurringItem;
  dueLabel: string;
  period: PayPeriod;
  payday: number;
  onClose: () => void;
}) {
  const [from, setFrom] = useState<-1 | 0 | 1>(0);
  const options = ([-1, 0, 1] as const).map((k) => periodAt(period, payday, k));
  const chosen = options.find((o) => o.k === from)!;
  const verb = verbFor(item);

  const { pending, error, run } = useAction(async () => {
    await post(`${RECURRING}/pay`, { id: item.id, charged_to: from });
    revalidate();
    onClose();
  });

  return (
    <Dialog title={`${verb} ${item.description || "item"} now`} onClose={onClose}>
      <div className="dialog-body">
        {formatCurrency(item.amount)} · due {dueLabel}. Which pay should this come out of?
      </div>
      <div role="radiogroup" aria-label="Which pay" className="flex flex-col gap-1.5">
        {options.map((o) => (
          <label
            key={o.k}
            className="radio items-start rounded-lg px-3 py-2.5"
            style={{
              boxShadow:
                from === o.k ? "inset 0 0 0 1px var(--color-accent)" : "inset 0 0 0 1px var(--color-divider)",
            }}
          >
            <input type="radio" name="pay-from" checked={from === o.k} onChange={() => setFrom(o.k)} />
            <span className="dot mt-0.5" />
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2">
                {o.month} pay
                <span className="tag tag-neutral">
                  {o.k === 0 ? "this period" : o.k === -1 ? "last period" : "next period"}
                </span>
              </span>
              <span className="text-xs text-n-500">
                {formatDayMonth(o.start)} – {formatDayMonth(o.end)}
                {o.k === -1 && " · uses what was left over"}
                {o.k === 1 && " · reduces next period's daily amount"}
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="m-0 text-xs text-accent-300">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void run()}>
          <Icon name="check" />
          {pending ? "Saving…" : `${verb} ${formatCurrency(item.amount)} from ${chosen.month} pay`}
        </button>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Edit an item, now or from the next pay period
// ---------------------------------------------------------------------------

const dayName = (day: number) => (day === 0 ? "on pay day" : `the ${ordinal(day)}`);

/** What an applied edit changed, as one line for the history. */
export function describeChange(c: RecurringChange) {
  const out: string[] = [];
  if (c.old_description !== null && (c.description ?? "") !== c.old_description) {
    out.push(`Renamed “${c.old_description}” → “${c.description ?? ""}”`);
  }
  if (c.old_amount !== null && c.amount !== c.old_amount) {
    out.push(`Amount ${formatCurrency(c.old_amount)} → ${formatCurrency(c.amount)}`);
  }
  if (c.due_day !== null && c.old_due_day !== null && c.due_day !== c.old_due_day) {
    out.push(`Due ${dayName(c.old_due_day)} → ${dayName(c.due_day)}`);
  }
  return out.join(" · ") || "Edited";
}

/** The day of month an item is due on: 0 for pay day. Null when it is not monthly. */
export const currentDay = (item: RecurringItem) =>
  item.frequency !== "monthly"
    ? null
    : item.due_on_payday
      ? 0
      : (item.avoid_weekends && item.due_day) || Number(item.next_due.slice(8, 10));

export function EditDialog({
  item,
  changes,
  period,
  payday,
  onClose,
}: {
  item: RecurringItem;
  changes: RecurringChange[];
  period: PayPeriod;
  payday: number;
  onClose: () => void;
}) {
  const monthly = item.frequency === "monthly";
  const pending = changes.find((c) => c.applied_at === null);
  const history = changes.filter((c) => c.applied_at !== null);
  const nextPeriod = periodAt(period, payday, 1);
  const day = currentDay(item);

  // A scheduled edit shows its values, so changing it again starts from there.
  const [description, setDescription] = useState(pending ? (pending.description ?? "") : (item.description ?? ""));
  const [amount, setAmount] = useState(String(pending ? pending.amount : item.amount));
  const [dueDay, setDueDay] = useState(String(pending?.due_day ?? day ?? 1));
  const [fromNext, setFromNext] = useState(!!pending);
  const [avoidWeekends, setAvoidWeekends] = useState(!!item.avoid_weekends);
  const canAvoid = item.frequency !== "weekly" && !(monthly && dueDay === "0");

  const days = [0, ...Array.from({ length: 28 }, (_, i) => i + 1)];
  if (day !== null && !days.includes(day)) days.push(day);

  const { pending: saving, error, run } = useAction(async () => {
    const value = Number(amount);
    if (!(value > 0)) throw new Error("Enter an amount above zero");
    await put(`${RECURRING}/${item.id}`, {
      description,
      amount: value,
      due_day: monthly ? Number(dueDay) : undefined,
      avoid_weekends: item.frequency === "weekly" ? undefined : avoidWeekends,
      effective_from: fromNext ? todayLocal(nextPeriod.start) : undefined,
    });
    revalidate();
    onClose();
  });

  const cancelPending = useAction(async () => {
    await patch(`${RECURRING}/${item.id}`, { cancel_pending: true });
    revalidate();
    onClose();
  });

  return (
    <Dialog title={`Edit ${item.description || "item"}`} onClose={onClose} className="!w-[min(480px,100%)]">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_130px] gap-2.5">
          <Field label="Description">
            <input className="input" type="text" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Amount">
            <input
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        </div>

        {monthly && (
          <Field label="Due on">
            <select className="input" value={dueDay} onChange={(e) => setDueDay(e.target.value)}>
              {days.map((d) => (
                <option key={d} value={d}>
                  {d === 0 ? "Pay day (moves to Friday on weekends)" : `Every month on the ${ordinal(d)}`}
                </option>
              ))}
            </select>
          </Field>
        )}

        {canAvoid && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-n-400 sm:min-h-8">
            <input
              type="checkbox"
              checked={avoidWeekends}
              onChange={(e) => setAvoidWeekends(e.target.checked)}
              className="check h-5 w-5 shrink-0 sm:h-[15px] sm:w-[15px]"
            />
            Avoid weekends: due the Friday before, like pay day
            {avoidWeekends !== !!item.avoid_weekends && <span className="text-n-500">· applies now</span>}
          </label>
        )}

        <Field label="Change applies from">
          <div role="radiogroup" aria-label="Change applies from" className="seg flex">
            {[
              { next: false, label: "This pay period", meta: `from ${formatWeekday(period.start)} · updates what's still due` },
              { next: true, label: "Next pay period", meta: `from ${formatWeekday(nextPeriod.start)} · this period stays as is` },
            ].map((o) => (
              <label key={o.label} className="seg-opt flex-1 flex-col !items-start gap-0">
                <input type="radio" name="edit-from" checked={fromNext === o.next} onChange={() => setFromNext(o.next)} />
                <span>{o.label}</span>
                <span className="text-[11px] text-n-500">{o.meta}</span>
              </label>
            ))}
          </div>
        </Field>

        {pending && (
          <div className="flex items-center gap-2 text-[13px] text-accent-300">
            <Icon name="clock-clockwise" />
            <span className="flex-1">
              Scheduled: {formatCurrency(pending.amount)}
              {monthly && pending.due_day !== null && `, ${dayName(pending.due_day)}`}, from{" "}
              {formatWeekday(new Date(`${pending.effective_from}T00:00:00`))}
            </span>
            <button
              type="button"
              className="btn btn-ghost !text-xs"
              disabled={cancelPending.pending}
              onClick={() => void cancelPending.run()}
            >
              Cancel change
            </button>
          </div>
        )}

        {history.length > 0 && (
          <div className="rule-top flex flex-col gap-1 pt-2.5">
            <div className="text-[11px] uppercase tracking-[0.08em] text-n-500">History</div>
            {history.map((c) => (
              <div key={c.id} className="flex gap-3 text-[13px]">
                <span className="w-[90px] shrink-0 text-n-500">{formatDate(c.applied_at!)}</span>
                <span className="text-n-300">{describeChange(c)}</span>
              </div>
            ))}
          </div>
        )}

        {(error || cancelPending.error) && (
          <p role="alert" className="m-0 text-xs text-accent-300">
            {error || cancelPending.error}
          </p>
        )}

        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Icon name="check" />
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
