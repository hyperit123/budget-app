"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { put } from "@/lib/api";
import { dailyAllowance, formatCurrency, monthStart } from "@/lib/format";
import { setData, useApi } from "@/lib/store";
import type { Dashboard, RecurringData, RecurringItem } from "@/lib/types";
import { Icon, Loaded, Note, PageHeader, SectionHead } from "@/components/ui";

/**
 * Food budget: what is left after fixed costs, spread over the pay period and split
 * into three meals a day. The figures start from the rest of the app (recurring items
 * and the pay day), and any of them can be overridden here without touching that data.
 * Overrides are saved on the account (/api/food), so they follow you between devices.
 */

type FieldKey = "income" | "rent" | "subs" | "other" | "days";
type Overrides = Partial<Record<FieldKey, string>>;
type FoodData = { overrides: Overrides };

const FOOD_KEY = "/api/food";
/** Where overrides lived before they were saved on the account; moved over once, then removed. */
const LEGACY_STORAGE_KEY = "foodbudget-overrides";
const SAVE_DELAY_MS = 600;

/** What a recurring item comes to per month. */
const perMonth = (r: RecurringItem) =>
  r.frequency === "weekly" ? (r.amount * 52) / 12 : r.frequency === "yearly" ? r.amount / 12 : r.amount;

const isCategory = (r: RecurringItem, name: string) => r.category_name?.trim().toLowerCase() === name;

interface Source {
  value: number;
  items: { label: string; amount: number }[];
}

const source = (items: RecurringItem[]): Source => ({
  value: items.reduce((sum, r) => sum + perMonth(r), 0),
  items: items.map((r) => ({
    label: r.description || r.savings_name || r.category_name || "Untitled",
    amount: perMonth(r),
  })),
});

/** Splits the active recurring items into the calculator's lines. */
function fromRecurring(data: RecurringData) {
  const active = data.items.filter((r) => r.active);
  const income = active.filter((r) => r.type === "income" && !r.savings_direction);
  const expenses = active.filter((r) => r.type === "expense");
  const rent = expenses.filter((r) => isCategory(r, "rent"));
  const subs = expenses.filter((r) => isCategory(r, "subscriptions"));
  const other = expenses.filter((r) => !rent.includes(r) && !subs.includes(r));
  return { income: source(income), rent: source(rent), subs: source(subs), other: source(other) };
}

type SaveStatus = "saving" | "saved" | "error" | null;

/**
 * Edited figures, saved to the account a moment after typing stops. Saves run one at a
 * time in order, and a pending one is sent straight away when the page is left or hidden.
 */
function useOverrides(initial: Overrides) {
  const [overrides, setOverrides] = useState<Overrides>(initial);
  const [status, setStatus] = useState<SaveStatus>(null);
  const pending = useRef<Overrides | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setStatus("saving");
    chain.current = chain.current.then(() =>
      put<FoodData>(FOOD_KEY, { overrides: next }).then(
        () => setStatus(pending.current ? "saving" : "saved"),
        () => setStatus("error"),
      ),
    );
  }, []);

  // Leaving the tab (or closing the app) mid-edit: send what's pending now. keepalive
  // lets the request finish even as the page goes away.
  useEffect(() => {
    const sendNow = () => {
      const next = pending.current;
      if (!next) return;
      pending.current = null;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      try {
        void fetch(FOOD_KEY, {
          method: "PUT",
          credentials: "same-origin",
          keepalive: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ overrides: next }),
        });
      } catch {
        /* nothing more to do while the page closes */
      }
    };
    const onVisibility = () => document.visibilityState === "hidden" && sendNow();
    window.addEventListener("pagehide", sendNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", sendNow);
      document.removeEventListener("visibilitychange", onVisibility);
      flush(); // moving to another tab inside the app
    };
  }, [flush]);

  const update = useCallback(
    (next: Overrides) => {
      setOverrides(next);
      setData<FoodData>(FOOD_KEY, () => ({ overrides: next })); // coming back shows the edit at once
      pending.current = next;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  // Figures saved in this browser before they were kept on the account: move them over once.
  useEffect(() => {
    try {
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy === null) return;
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const saved = JSON.parse(legacy);
      if (Object.keys(initial).length === 0 && saved && typeof saved === "object" && Object.keys(saved).length > 0) {
        update(saved);
      }
    } catch {
      /* private mode or bad data: nothing to move */
    }
  }, []); // once, on first open

  return {
    overrides,
    status,
    set: (key: FieldKey, value: string) => update({ ...overrides, [key]: value }),
    reset: (key: FieldKey) => {
      const { [key]: _, ...rest } = overrides;
      update(rest);
    },
    resetAll: () => update({}),
  };
}

export default function FoodPage() {
  const [month] = useState(monthStart);
  const recurring = useApi<RecurringData>("/api/recurring");
  const dashboard = useApi<Dashboard>(`/api/dashboard?month=${month}`);
  const food = useApi<FoodData>(FOOD_KEY);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Food budget" subtitle="What's left for food after fixed costs, per day and per meal" />
      <Loaded state={recurring}>
        {(r) => (
          <Loaded state={food}>
            {(f) => <Calculator recurring={r} dashboard={dashboard.data} saved={f.overrides ?? {}} />}
          </Loaded>
        )}
      </Loaded>
    </div>
  );
}

function Calculator({
  recurring,
  dashboard,
  saved,
}: {
  recurring: RecurringData;
  dashboard?: Dashboard;
  saved: Overrides;
}) {
  const { overrides, status, set, reset, resetAll } = useOverrides(saved);
  const lines = useMemo(() => fromRecurring(recurring), [recurring]);
  const { cycle } = dailyAllowance(0, recurring.payday);

  // With no recurring income set up, fall back to what has come in this month.
  const incomeFromMonth = lines.income.value === 0 && (dashboard?.income ?? 0) > 0;
  const appValues: Record<FieldKey, number> = {
    income: incomeFromMonth ? dashboard!.income : lines.income.value,
    rent: lines.rent.value,
    subs: lines.subs.value,
    other: lines.other.value,
    days: cycle.length,
  };

  const value = (key: FieldKey) => {
    const o = overrides[key];
    if (o === undefined) return appValues[key];
    const n = parseFloat(o);
    return Number.isFinite(n) ? n : 0;
  };

  const fixed = value("rent") + value("subs") + value("other");
  const left = value("income") - fixed;
  const days = Math.max(1, Math.floor(value("days")) || 1);
  const perDay = left / days;
  const perMeal = perDay / 3;
  const negative = left < 0;
  const anyOverride = Object.keys(overrides).length > 0;

  const field = (key: FieldKey, label: string, unit: string, hint: string, detail?: Source) => (
    <InputRow
      key={key}
      id={`food-${key}`}
      label={label}
      unit={unit}
      hint={hint}
      appValue={appValues[key]}
      override={overrides[key]}
      onChange={(v) => set(key, v)}
      onReset={() => reset(key)}
      detail={detail}
    />
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-6">
      <section className="card elev-sm min-w-0 gap-4 p-4 sm:p-5">
        <SectionHead
          title="Your month"
          hint={
            anyOverride ? (
              <button type="button" onClick={resetAll} className="btn btn-ghost !min-h-0 !p-0 text-xs">
                <Icon name="arrow-counter-clockwise" />
                Use app values
              </button>
            ) : (
              "From your budget"
            )
          }
        />
        {field(
          "income",
          "Money coming in",
          "kr",
          incomeFromMonth ? "Income logged this month" : "Recurring income per month",
          incomeFromMonth ? undefined : lines.income,
        )}
        {field("rent", "Rent", "kr", "Recurring items in Rent", lines.rent)}
        {field("subs", "Subscriptions", "kr", "Recurring items in Subscriptions", lines.subs)}
        {field("other", "Other fixed", "kr", "All other recurring costs and savings deposits", lines.other)}
        {field("days", "Days to cover", "d", `Pay period ${cycle.startLabel} – ${cycle.endLabel}`)}
        <Note>
          Figures come from your <Link href="/recurring">recurring items</Link> and pay day. Changes you make here are
          saved to your account and don&apos;t touch your budget.
        </Note>
        {status && (
          <p
            role={status === "error" ? "alert" : "status"}
            className={`m-0 text-xs ${status === "error" ? "text-spend-300" : "text-n-500"}`}
          >
            {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Couldn't save. Your changes will retry on the next edit."}
          </p>
        )}
      </section>

      <section className="card elev-sm min-w-0 gap-1 p-4 sm:p-5">
        <div className="flex justify-between py-1.5 text-sm text-n-500">
          <span>Total fixed costs</span>
          <b className="font-semibold tabular-nums text-ink">{formatCurrency(fixed)}</b>
        </div>
        <div className="flex justify-between py-1.5 text-sm text-n-500">
          <span>Left for the period</span>
          <b className={`font-semibold tabular-nums ${negative ? "text-spend-300" : "text-ink"}`}>
            {formatCurrency(left)}
          </b>
        </div>

        <div className="py-4 text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.1em] text-accent-300">Food per day</div>
          <div
            className={`mt-1.5 font-display text-[48px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[60px] ${
              negative ? "text-spend-300" : ""
            }`}
          >
            {formatCurrency(perDay)}
          </div>
          <div className="mt-1.5 text-[13px] text-n-500">over {days} {days === 1 ? "day" : "days"}</div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: "Breakfast", icon: "coffee" },
            { label: "Lunch", icon: "bowl-food" },
            { label: "Dinner", icon: "fork-knife" },
          ].map((m) => (
            <div key={m.label} className="rounded-xl bg-sunken px-1.5 py-3 text-center">
              <Icon name={m.icon} className="text-lg text-n-500" />
              <div
                className={`mt-1 font-display text-lg font-semibold tabular-nums sm:text-xl ${
                  negative ? "text-spend-300" : ""
                }`}
              >
                {formatCurrency(perMeal)}
              </div>
              <div className="text-xs text-n-500">{m.label}</div>
            </div>
          ))}
        </div>

        {negative && (
          <p role="alert" className="m-0 mt-3 text-center text-[13px] text-spend-300">
            Fixed costs are higher than income.
          </p>
        )}
      </section>
    </div>
  );
}

function InputRow({
  id,
  label,
  unit,
  hint,
  appValue,
  override,
  onChange,
  onReset,
  detail,
}: {
  id: string;
  label: string;
  unit: string;
  hint: string;
  appValue: number;
  override: string | undefined;
  onChange: (value: string) => void;
  onReset: () => void;
  detail?: Source;
}) {
  const [open, setOpen] = useState(false);
  const overridden = override !== undefined;
  const shown = overridden ? override : String(Math.round(appValue));
  const appLabel = unit === "kr" ? formatCurrency(appValue) : `${appValue} days`;

  return (
    <div className="field min-w-0">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          type="number"
          inputMode={unit === "d" ? "numeric" : "decimal"}
          min={unit === "d" ? 1 : undefined}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          className="input w-full !pr-11 tabular-nums"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-n-500">{unit}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-n-500">
        {overridden ? (
          <button type="button" onClick={onReset} className="btn btn-ghost !min-h-0 !p-0 text-xs">
            <Icon name="arrow-counter-clockwise" />
            Use app value ({appLabel})
          </button>
        ) : (
          <span>{hint}</span>
        )}
        {detail && detail.items.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="btn btn-ghost ml-auto !min-h-0 !p-0 text-xs"
          >
            {detail.items.length} {detail.items.length === 1 ? "item" : "items"}
            <Icon name={open ? "caret-up" : "caret-down"} />
          </button>
        )}
      </div>
      {open && detail && (
        <ul className="m-0 mt-2 list-none rounded-lg bg-sunken p-0 px-3 py-1.5 text-[13px]">
          {detail.items.map((it, i) => (
            <li key={i} className="flex justify-between gap-3 py-1">
              <span className="min-w-0 truncate text-n-400">{it.label}</span>
              <span className="tabular-nums text-n-300">{formatCurrency(it.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
