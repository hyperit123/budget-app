"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { put } from "@/lib/api";
import { dailyAllowance, formatCurrency, formatDayMonth, formatWeekday, monthStart, todayLocal } from "@/lib/format";
import { setData, useApi } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import type { Dashboard, RecurringData, RecurringItem } from "@/lib/types";
import { Icon, Loaded, Note, PageHeader, SectionHead } from "@/components/ui";

/**
 * Food budget: what is left after fixed costs, spread over the pay period and split
 * into three meals a day. The figures start from the rest of the app (recurring items
 * and the pay day), and any of them can be overridden here without touching that data.
 * Overrides are saved on the account (/api/food), so they follow you between devices.
 */

type FieldKey = "income" | "rent" | "subs" | "other" | "days";
type ListKey = Exclude<FieldKey, "days">;
type Overrides = Partial<Record<FieldKey, string>>;
/** An item added to a line on this page only. */
type AddedItem = { id: string; label: string; amount: number };
/** Changes to a line's list: recurring items taken out (by id) and items added. */
type LineEdit = { removed: number[]; added: AddedItem[] };
type Lists = Partial<Record<ListKey, LineEdit>>;
type Meal = "breakfast" | "lunch" | "dinner";
/** A meal on a day: "YYYY-MM-DD:dinner". */
type Slot = string;
/** Meals pooled into one amount to spend together, e.g. a big shop for three dinners. */
type Pot = { id: string; name: string; slots: Slot[] };
/** Money moved to cover a minus: from a meal ("YYYY-MM-DD:lunch") or a day ("YYYY-MM-DD") to a meal or a day. */
type Move = { id: string; from: string; to: string; amount: number; batch?: string };
/** spent: what was actually used, in kr: on a whole day ("YYYY-MM-DD") or on one meal ("YYYY-MM-DD:lunch"). */
type Plan = { meals: Record<Slot, string>; pots: Pot[]; spent?: Record<string, number>; moves?: Move[] };
/** What "Days to cover" counts: the days of the calendar month shown, the pay period, or dates picked by hand. */
type DaysFrom = "month" | "payday" | "custom";
/** Picked dates, both counted: "YYYY-MM-DD". */
type Range = { from: string; to: string };
type FoodData = { overrides: Overrides; lists?: Lists; plan?: Plan; daysFrom?: DaysFrom; range?: Range };

const EMPTY_PLAN: Plan = { meals: {}, pots: [] };
const newId = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const FOOD_KEY = "/api/food";
/** Where overrides lived before they were saved on the account; moved over once, then removed. */
const LEGACY_STORAGE_KEY = "foodbudget-overrides";
const SAVE_DELAY_MS = 600;

/** What a recurring item comes to per month. */
const perMonth = (r: RecurringItem) =>
  r.frequency === "weekly" ? (r.amount * 52) / 12 : r.frequency === "yearly" ? r.amount / 12 : r.amount;

/**
 * A typed amount as a number, or NaN. Takes "12 732", "12 732,50", "1,234.5" and "12.5":
 * spaces (also non-breaking ones) are thousands, and a lone comma is the decimal point.
 */
function parseAmount(text: string) {
  let t = text.replace(/[\s  ']/g, "");
  t = t.includes(",") && t.includes(".") ? t.replace(/,/g, "") : t.replace(",", ".");
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

const isCategory = (r: RecurringItem, name: string) => r.category_name?.trim().toLowerCase() === name;

interface SourceItem {
  /** "r<id>" for a recurring item, the added item's own id otherwise. */
  key: string;
  label: string;
  amount: number;
  recurringId?: number;
}

interface Source {
  value: number;
  /** What counts towards the line. */
  items: SourceItem[];
  /** Recurring items taken out of the line on this page. */
  removed: SourceItem[];
}

const recurringItem = (r: RecurringItem): SourceItem => ({
  key: `r${r.id}`,
  label: r.description || r.savings_name || r.category_name || "Untitled",
  amount: perMonth(r),
  recurringId: r.id,
});

const source = (items: RecurringItem[], edit?: LineEdit): Source => {
  const removed = new Set(edit?.removed ?? []);
  const kept = items.filter((r) => !removed.has(r.id)).map(recurringItem);
  const added = (edit?.added ?? []).map((a) => ({
    key: a.id,
    label: a.label,
    amount: a.amount,
  }));
  const all = [...kept, ...added];
  return {
    value: all.reduce((sum, it) => sum + it.amount, 0),
    items: all,
    removed: items.filter((r) => removed.has(r.id)).map(recurringItem),
  };
};

/** Splits the active recurring items into the calculator's lines, with this page's list edits. */
function fromRecurring(data: RecurringData, lists: Lists) {
  const active = data.items.filter((r) => r.active);
  const income = active.filter((r) => r.type === "income" && !r.savings_direction);
  const expenses = active.filter((r) => r.type === "expense");
  const rent = expenses.filter((r) => isCategory(r, "rent"));
  const subs = expenses.filter((r) => isCategory(r, "subscriptions"));
  const other = expenses.filter((r) => !rent.includes(r) && !subs.includes(r));
  return {
    income: source(income, lists.income),
    rent: source(rent, lists.rent),
    subs: source(subs, lists.subs),
    other: source(other, lists.other),
  };
}

type SaveStatus = "saving" | "saved" | "error" | null;

/**
 * Edited figures, saved to the account a moment after typing stops. Saves run one at a
 * time in order, and a pending one is sent straight away when the page is left or hidden.
 */
const normalize = (f: FoodData): FoodData => ({
  overrides: f.overrides ?? {},
  lists: f.lists ?? {},
  plan: f.plan ?? EMPTY_PLAN,
  daysFrom: f.daysFrom ?? "custom",
  ...(f.range ? { range: f.range } : {}),
});

function useFoodEdits(saved: FoodData) {
  const initial = normalize(saved);
  const [data, setLocal] = useState<FoodData>(initial);
  const { overrides } = data;
  const lists = data.lists ?? {};
  const plan = data.plan ?? EMPTY_PLAN;
  const [status, setStatus] = useState<SaveStatus>(null);
  const pending = useRef<FoodData | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  /** Saves sent and not yet answered. */
  const saving = useRef(0);

  // Newer data from the server (an edit on another device): show it, unless an edit made
  // here is still waiting to be saved; that one wins and is sent shortly.
  useEffect(() => {
    if (pending.current || saving.current) return;
    setLocal(normalize(saved));
  }, [saved]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setStatus("saving");
    saving.current++;
    chain.current = chain.current.then(() =>
      put<FoodData>(FOOD_KEY, next)
        .then(
          () => setStatus(pending.current ? "saving" : "saved"),
          () => setStatus("error"),
        )
        .finally(() => saving.current--),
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
          body: JSON.stringify(next),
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
    (next: FoodData) => {
      setLocal(next);
      setData<FoodData>(FOOD_KEY, () => next); // coming back shows the edit at once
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
      if (
        Object.keys(initial.overrides).length === 0 &&
        saved &&
        typeof saved === "object" &&
        Object.keys(saved).length > 0
      ) {
        update({ ...initial, overrides: saved });
      }
    } catch {
      /* private mode or bad data: nothing to move */
    }
  }, []); // once, on first open

  const editList = (key: ListKey, change: (edit: LineEdit) => LineEdit) => {
    const next = change(lists[key] ?? { removed: [], added: [] });
    const { [key]: _, ...rest } = lists;
    update({
      ...data,
      lists: next.removed.length || next.added.length ? { ...rest, [key]: next } : rest,
    });
  };

  return {
    overrides,
    lists,
    plan,
    daysFrom: data.daysFrom ?? "custom",
    status,
    set: (key: FieldKey, value: string) => update({ ...data, overrides: { ...overrides, [key]: value } }),
    reset: (key: FieldKey) => {
      const { [key]: _, ...rest } = overrides;
      update({ ...data, overrides: rest });
    },
    /** Back to the budget's figures and lists; the meal plan is kept. */
    resetAll: () => update({ ...data, overrides: {}, lists: {} }),
    setPlan: (next: Plan) => update({ ...data, plan: next }),
    range: data.range,
    // Built on what is pending, so a change made in the same moment is not lost.
    setDaysFrom: (daysFrom: DaysFrom, range?: Range) =>
      update({ ...(pending.current ?? data), daysFrom, ...(range ? { range } : {}) }),
    setRange: (range: Range) => update({ ...(pending.current ?? data), daysFrom: "custom", range }),
    removeItem: (key: ListKey, item: SourceItem) =>
      editList(key, (e) =>
        item.recurringId !== undefined
          ? { ...e, removed: [...e.removed, item.recurringId] }
          : { ...e, added: e.added.filter((a) => a.id !== item.key) },
      ),
    restoreItem: (key: ListKey, recurringId: number) =>
      editList(key, (e) => ({
        ...e,
        removed: e.removed.filter((id) => id !== recurringId),
      })),
    addItem: (key: ListKey, label: string, amount: number) =>
      editList(key, (e) => ({
        ...e,
        added: [...e.added, { id: newId(), label, amount }],
      })),
  };
}

export default function FoodPage() {
  const today = useToday();
  const month = monthStart(slotDate(today));
  const recurring = useApi<RecurringData>("/api/recurring");
  const dashboard = useApi<Dashboard>(`/api/dashboard?month=${month}`);
  const food = useApi<FoodData>(FOOD_KEY);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Food budget" subtitle="What's left for food after fixed costs, per day and per meal" />
      <Loaded state={recurring}>
        {(r) => (
          <Loaded state={food}>{(f) => <Calculator recurring={r} dashboard={dashboard.data} saved={f} />}</Loaded>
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
  saved: FoodData;
}) {
  const {
    overrides,
    lists,
    plan,
    daysFrom,
    range,
    status,
    set,
    reset,
    resetAll,
    setPlan,
    setDaysFrom,
    setRange,
    removeItem,
    restoreItem,
    addItem,
  } = useFoodEdits(saved);
  const today = useToday();
  const now = slotDate(today);
  /** The day the meal plan is showing; its month is the one "Days to cover" counts. */
  const [anchor, setAnchor] = useState(() => new Date());
  // A new day: if the plan was showing the day before, move it along with today, so the
  // month (and week) on screen roll over at midnight on the 1st too.
  const shownDay = useRef(today);
  useEffect(() => {
    if (shownDay.current === today) return;
    if (dateKey(anchor) === shownDay.current) setAnchor(slotDate(today));
    shownDay.current = today;
  }, [today, anchor]);
  const monthDays = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const monthLabel = anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const lines = useMemo(() => fromRecurring(recurring, lists), [recurring, lists]);
  const { cycle, period: pay } = dailyAllowance(0, recurring.payday, now);
  /** The last day before the next pay day. */
  const payEnd = addDays(pay.end, -1);
  const monthEndOf = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
  /** The default picked dates: from today until the day before pay day. */
  const defaultRange: Range = { from: today, to: dateKey(payEnd) };
  const picked = range ?? defaultRange;
  // A time span is the default. With no dates saved yet, save today until pay day once, so the span
  // stays put instead of starting a day later each morning.
  useEffect(() => {
    if (daysFrom === "custom" && !range) setRange(defaultRange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daysFrom, range]);

  /** The days the money has to cover, first and last both counted. */
  let span =
    daysFrom === "month"
      ? {
          start: new Date(anchor.getFullYear(), anchor.getMonth(), 1),
          end: monthEndOf(anchor),
        }
      : daysFrom === "payday"
        ? { start: pay.start, end: payEnd }
        : (() => {
            const [a, b] = [picked.from, picked.to].sort();
            return { start: slotDate(a), end: slotDate(b) };
          })();
  // Days typed over the count: that many days from the span's start, or from today once it
  // has started, so "Where you are" covers the same days as Food per day.
  const appSpanDays = daysBetween(span.start, span.end) + 1;
  const typedDays = overrides.days !== undefined ? Math.max(1, Math.floor(parseAmount(overrides.days)) || 1) : null;
  if (typedDays !== null) {
    const start = slotDate(today) > span.start ? slotDate(today) : span.start;
    span = { start, end: addDays(start, typedDays - 1) };
  }
  const spanDays = daysBetween(span.start, span.end) + 1;
  const spanLabel = `${formatDayMonth(span.start)} – ${formatDayMonth(span.end)}`;

  // With no recurring income set up, fall back to what has come in this month.
  const incomeFromMonth =
    lines.income.items.length === 0 && lines.income.removed.length === 0 && (dashboard?.income ?? 0) > 0;
  const appValues: Record<FieldKey, number> = {
    income: incomeFromMonth ? dashboard!.income : lines.income.value,
    rent: lines.rent.value,
    subs: lines.subs.value,
    other: lines.other.value,
    days: daysFrom === "month" ? monthDays : daysFrom === "payday" ? cycle.length : appSpanDays,
  };

  const value = (key: FieldKey) => {
    const o = overrides[key];
    if (o === undefined) return appValues[key];
    const n = parseAmount(o);
    return Number.isFinite(n) ? n : 0;
  };

  const fixed = value("rent") + value("subs") + value("other");
  const left = value("income") - fixed;
  const days = Math.max(1, Math.floor(value("days")) || 1);
  const perDay = left / days;
  const perMeal = perDay / 3;
  const negative = left < 0;
  const anyOverride = Object.keys(overrides).length > 0 || Object.keys(lists).length > 0;

  // Where today is in those days: what was used before today, and what is left for today on.
  const potSlots = useMemo(() => new Set(plan.pots.flatMap((p) => p.slots)), [plan.pots]);
  const money: Money = { plan, perDay, perMeal, inPot: (s) => potSlots.has(s), span };
  const usedOn = (d: Date) => dayUsed(money, d);
  const todayDate = slotDate(today);
  const notStarted = todayDate < span.start;
  const ended = todayDate > span.end;
  let usedBefore = 0;
  for (let d = span.start; d < todayDate && d <= span.end; d = addDays(d, 1)) usedBefore += usedOn(d);
  const daysLeft = notStarted ? spanDays : ended ? 0 : daysBetween(todayDate, span.end) + 1;
  const leftNow = left - usedBefore;
  const perDayLeft = daysLeft > 0 ? leftNow / daysLeft : 0;
  const dayOf = notStarted || ended ? null : daysBetween(span.start, todayDate) + 1;
  /** When the figures start over by themselves (they follow the date, no reload needed). */
  const startsOver =
    typedDays !== null
      ? null
      : daysFrom === "payday"
        ? `New estimate on pay day, ${formatWeekday(pay.end)}.`
        : daysFrom === "month"
          ? ended
            ? null
            : `New estimate on ${formatWeekday(addDays(span.end, 1))}, when the month turns.`
          : ended
            ? "This time span has ended. Pick new dates for a new estimate."
            : `Your time span runs until ${formatWeekday(span.end)}.`;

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
      listEdit={
        detail && key !== "days"
          ? {
              onRemove: (item) => removeItem(key, item),
              onRestore: (id) => restoreItem(key, id),
              onAdd: (label, amount) => addItem(key, label, amount),
            }
          : undefined
      }
    />
  );

  return (
    <>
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
          <div className="flex min-w-0 flex-col gap-1.5">
            {field(
              "days",
              "Days to cover",
              "d",
              daysFrom === "month"
                ? `${monthLabel}, from the meal plan's calendar`
                : daysFrom === "payday"
                  ? `Pay period ${spanLabel}, pay day ${cycle.endLabel}`
                  : `Time span ${spanLabel}`,
            )}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Count days from">
              <span className="text-xs text-n-500">Count days from:</span>
              {(
                [
                  { key: "custom", label: "Time span" },
                  { key: "month", label: "Calendar month" },
                  { key: "payday", label: "Pay period" },
                ] as const
              ).map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={daysFrom === o.key}
                  onClick={() => setDaysFrom(o.key, o.key === "custom" && !range ? defaultRange : undefined)}
                  className={`btn !min-h-0 rounded-full px-2.5 py-1 text-xs ${daysFrom === o.key ? "btn-primary" : "bg-sunken"}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {daysFrom === "custom" && (
              <div className="flex flex-col gap-2 rounded-lg bg-sunken p-2.5">
                <RangeCalendar range={picked} today={today} onChange={setRange} />
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Fill in the dates">
                  <span className="text-xs text-n-500">From today until:</span>
                  {[
                    { label: `Pay day (${cycle.endLabel})`, to: payEnd },
                    { label: "End of month", to: monthEndOf(now) },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      onClick={() => setRange({ from: today, to: dateKey(o.to) })}
                      className="btn !min-h-0 rounded-full bg-surface px-2.5 py-1 text-xs"
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <Note>
            Figures come from your <Link href="/recurring">recurring items</Link> and pay day. Changes you make here are
            saved to your account and don&apos;t touch your budget.
          </Note>
          {status && (
            <p
              role={status === "error" ? "alert" : "status"}
              className={`m-0 text-xs ${status === "error" ? "text-danger" : "text-n-500"}`}
            >
              {status === "saving"
                ? "Saving…"
                : status === "saved"
                  ? "Saved"
                  : "Couldn't save. Your changes will retry on the next edit."}
            </p>
          )}
        </section>

        {/* The right-hand side: a bubble for what each meal used today above the figures. On a phone the
            bubble comes first on the page, ahead of the form. */}
        <div className="contents md:flex md:min-w-0 md:flex-col md:gap-6">
        {/* What each meal used today: the same amounts as the meal plan's day boxes, so typing here or there updates both. */}
        <section
          role="group"
          aria-label="Used per meal today"
          className="card elev-sm min-w-0 gap-2 p-4 max-md:order-first sm:p-5"
        >
          <SectionHead title="Used per meal" hint={`Today · ${formatWeekday(todayDate)}`} />
          <div className="-mt-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.08em] text-n-500" aria-hidden="true">
            <span className="w-[1.125rem] shrink-0" />
            <span className="min-w-0 flex-1 px-1.5">Used</span>
            <span className="w-16 shrink-0 text-right">Left</span>
          </div>
          {MEALS.map((m) => {
            const slot = slotOf(todayDate, m.key);
            const planned = !!plan.meals[slot]?.trim() || potSlots.has(slot);
            const mealLeft = leftOfMeal(money, slot);
            return (
              <label key={m.key} className="flex items-center gap-2 text-sm text-n-500" title={m.label}>
                <Icon name={m.icon} className="text-lg" />
                <AmountInput
                  label={`Used on ${m.label.toLowerCase()} today`}
                  value={plan.spent?.[slot]}
                  placeholder={planned ? String(Math.round(perMeal)) : "0"}
                  onChange={(text) => setPlan(withMealSpent(plan, slot, text))}
                  className="min-w-0 flex-1 !py-1.5"
                />
                <span
                  title={`Left of ${m.label.toLowerCase()}'s ${formatCurrency(moneyOfMeal(money, slot))} today`}
                  className={`w-16 shrink-0 text-right text-xs tabular-nums ${mealLeft < 0 ? "text-danger" : "text-n-500"}`}
                >
                  {formatCurrency(mealLeft)}
                </span>
              </label>
            );
          })}
          <div className="mt-0.5 flex items-center gap-2 border-t border-line pt-2.5 text-sm text-n-500">
            <span className="min-w-0 flex-1">Day total</span>
            <b className="font-semibold tabular-nums text-ink">{formatCurrency(usedOn(todayDate))}</b>
            <span
              title={`Left of today's ${formatCurrency(moneyOfDay(money, today))}`}
              className={`w-16 shrink-0 text-right text-xs tabular-nums ${leftOfDay(money, todayDate) < 0 ? "text-danger" : "text-n-500"}`}
            >
              {formatCurrency(leftOfDay(money, todayDate))}
            </span>
          </div>
          <DayCover money={money} day={todayDate} onChange={setPlan} />
        </section>

        <section className="card elev-sm min-w-0 gap-1 p-4 sm:p-5">
          <div className="flex justify-between py-1.5 text-sm text-n-500">
            <span>Total fixed costs</span>
            <b className="font-semibold tabular-nums text-ink">{formatCurrency(fixed)}</b>
          </div>
          <div className="flex justify-between py-1.5 text-sm text-n-500">
            <span>Left for the period</span>
            <b className={`font-semibold tabular-nums ${negative ? "text-danger" : "text-ink"}`}>
              {formatCurrency(left)}
            </b>
          </div>

          <div className="py-4 text-center">
            <div className="text-xs font-semibold uppercase tracking-[0.1em] text-accent-300">Food per day</div>
            <div
              className={`mt-1.5 font-display text-[48px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[60px] ${
                negative ? "text-danger" : ""
              }`}
            >
              {formatCurrency(perDay)}
            </div>
            <div className="mt-1.5 text-[13px] text-n-500">
              over {days} {days === 1 ? "day" : "days"}
            </div>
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
                    negative ? "text-danger" : ""
                  }`}
                >
                  {formatCurrency(perMeal)}
                </div>
                <div className="text-xs text-n-500">{m.label}</div>
              </div>
            ))}
          </div>

          {negative && (
            <p role="alert" className="m-0 mt-3 text-center text-[13px] text-danger">
              Fixed costs are higher than income.
            </p>
          )}

          <div className="mt-4 rounded-xl bg-sunken p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span className="text-xs font-semibold uppercase tracking-[0.1em] text-n-500">Where you are</span>
              <span className="text-xs text-n-500">
                {spanLabel}
                {dayOf !== null && ` · day ${dayOf} of ${spanDays}`}
                {notStarted && " · not started yet"}
                {ended && " · ended"}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between py-1 text-sm text-n-500">
              <span>Used before today</span>
              <b className="font-semibold tabular-nums text-ink">{formatCurrency(usedBefore)}</b>
            </div>
            <div className="flex justify-between py-1 text-sm text-n-500">
              <span>Left now</span>
              <b className={`font-semibold tabular-nums ${leftNow < 0 ? "text-danger" : "text-ink"}`}>
                {formatCurrency(leftNow)}
              </b>
            </div>
            <div className="flex justify-between py-1 text-sm text-n-500">
              <span>{notStarted ? "Days to cover" : "Days left, today included"}</span>
              <b className="font-semibold tabular-nums text-ink">{daysLeft}</b>
            </div>
            {daysLeft > 0 && (
              <div className="mt-1 flex items-baseline justify-between border-t border-line pt-2">
                <span className="text-sm text-n-500">{notStarted ? "Per day" : "Per day from today"}</span>
                <b
                  className={`font-display text-2xl font-semibold tabular-nums ${perDayLeft < 0 ? "text-danger" : ""}`}
                >
                  {formatCurrency(perDayLeft)}
                </b>
              </div>
            )}
            {startsOver && (
              <p className="m-0 mt-2 flex items-center gap-1.5 text-xs font-semibold text-accent-500">
                <Icon name="calendar-dots" />
                {startsOver}
              </p>
            )}
            <p className="m-0 mt-1 text-[11px] text-n-500">
              Days before today count what you typed as spent (for the day or per meal), or their planned meals. The figures move on with the
              date by themselves.
            </p>
          </div>
        </section>
        </div>
      </div>
      <MealPlan
        plan={plan}
        perDay={perDay}
        perMeal={perMeal}
        span={span}
        onChange={setPlan}
        anchor={anchor}
        setAnchor={setAnchor}
      />
    </>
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
  listEdit,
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
  listEdit?: {
    onRemove: (item: SourceItem) => void;
    onRestore: (recurringId: number) => void;
    onAdd: (label: string, amount: number) => void;
  };
}) {
  const [open, setOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const amountValue = parseAmount(newAmount);
  const canAdd = newLabel.trim() !== "" && Number.isFinite(amountValue);
  const submitNew = () => {
    if (!canAdd || !listEdit) return;
    listEdit.onAdd(newLabel.trim(), amountValue);
    setNewLabel("");
    setNewAmount("");
  };
  const overridden = override !== undefined;
  const shown = overridden ? override : String(Math.round(appValue));
  const appLabel = unit === "kr" ? formatCurrency(appValue) : `${appValue} days`;

  return (
    <div className="field min-w-0">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={unit === "d" ? "numeric" : "decimal"}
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
        {detail && (detail.items.length > 0 || detail.removed.length > 0 || listEdit) && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="btn btn-ghost ml-auto !min-h-0 !p-0 text-xs"
          >
            {detail.items.length === 0 && listEdit
              ? "Add items"
              : `${detail.items.length} ${detail.items.length === 1 ? "item" : "items"}`}
            <Icon name={open ? "caret-up" : "caret-down"} />
          </button>
        )}
      </div>
      {open && detail && (
        <ul className="m-0 mt-2 list-none rounded-lg bg-sunken p-0 px-3 py-1.5 text-[13px]">
          {detail.items.map((it) => (
            <li key={it.key} className="flex items-center justify-between gap-3 py-1">
              <span className="min-w-0 flex-1 truncate text-n-400">
                {it.label}
                {it.recurringId === undefined && <span className="ml-1.5 text-xs text-n-500">(added)</span>}
              </span>
              <span className="tabular-nums text-n-300">{formatCurrency(it.amount)}</span>
              {listEdit && (
                <button
                  type="button"
                  onClick={() => listEdit.onRemove(it)}
                  aria-label={`Remove ${it.label}`}
                  title="Remove"
                  className="btn btn-ghost !min-h-0 !p-0.5 text-n-500"
                >
                  <Icon name="x" />
                </button>
              )}
            </li>
          ))}
          {detail.removed.map((it) => (
            <li key={it.key} className="flex items-center justify-between gap-3 py-1 opacity-60">
              <span className="min-w-0 flex-1 truncate text-n-500 line-through">{it.label}</span>
              <span className="tabular-nums text-n-500 line-through">{formatCurrency(it.amount)}</span>
              {listEdit && it.recurringId !== undefined && (
                <button
                  type="button"
                  onClick={() => listEdit.onRestore(it.recurringId!)}
                  aria-label={`Put back ${it.label}`}
                  title="Put back"
                  className="btn btn-ghost !min-h-0 !p-0.5 text-n-500"
                >
                  <Icon name="arrow-counter-clockwise" />
                </button>
              )}
            </li>
          ))}
          {listEdit && (
            <li className="py-1.5">
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  submitNew();
                }}
              >
                <input
                  aria-label={`New ${label.toLowerCase()} item name`}
                  placeholder="Name"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  maxLength={60}
                  className="input !min-h-0 min-w-0 flex-1 !py-1 text-[13px]"
                />
                <input
                  aria-label={`New ${label.toLowerCase()} item amount per month`}
                  placeholder="kr/mo"
                  type="text"
                  inputMode="decimal"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  className="input !min-h-0 w-24 !py-1 text-[13px] tabular-nums"
                />
                <button type="submit" disabled={!canAdd} className="btn btn-ghost !min-h-0 !p-1 text-xs">
                  <Icon name="plus" />
                  Add
                </button>
              </form>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- meal plan */

const MEALS: { key: Meal; label: string; plural: string; icon: string }[] = [
  { key: "breakfast", label: "Breakfast", plural: "Breakfasts", icon: "coffee" },
  { key: "lunch", label: "Lunch", plural: "Lunches", icon: "bowl-food" },
  { key: "dinner", label: "Dinner", plural: "Dinners", icon: "fork-knife" },
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const dateKey = (d: Date) => todayLocal(d);
const slotOf = (d: Date, meal: Meal): Slot => `${dateKey(d)}:${meal}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Whole days from a to b (local dates; rounding absorbs daylight-saving shifts). */
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);
/** Monday of the week d is in. */
const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const slotDate = (slot: Slot) => {
  const [y, m, d] = slot.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const shortDay = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

/** What one meal used: the amount typed for it, or else one meal's money if it is planned. */
const mealUsed = (plan: Plan, inPot: (slot: Slot) => boolean, slot: Slot, perMeal: number) =>
  plan.spent?.[slot] ?? (plan.meals[slot]?.trim() || inPot(slot) ? perMeal : 0);
/** What a day's meals come to, each counted as above. */
const mealsUsed = (plan: Plan, inPot: (slot: Slot) => boolean, d: Date, perMeal: number) =>
  MEALS.reduce((sum, m) => sum + mealUsed(plan, inPot, slotOf(d, m.key), perMeal), 0);

/** The plan with one meal's used amount typed in (or cleared). The day's own total is let go, so the meals add up to it instead. */
function withMealSpent(plan: Plan, slot: Slot, text: string): Plan {
  const spent = { ...(plan.spent ?? {}) };
  delete spent[slot.slice(0, 10)];
  const n = parseAmount(text);
  if (Number.isFinite(n)) spent[slot] = n;
  else delete spent[slot];
  return { ...plan, spent };
}

/* ----------------------------------------------------- covering a minus */

/** What the money figures need: the plan, one day's and one meal's money, and the days the money covers. */
type Money = {
  plan: Plan;
  perDay: number;
  perMeal: number;
  inPot: (slot: Slot) => boolean;
  span: { start: Date; end: Date };
};

/** A kr amount with up to two decimals (formatCurrency rounds to whole kr), for a share that may not be whole. */
const exactKr = (n: number) => `${new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 2 }).format(n)} kr`;

/** Tiny leftovers from adding and subtracting amounts count as nothing. */
const rest = (n: number) => (Math.abs(n) < 0.005 ? 0 : n);
const movedTo = (plan: Plan, match: (to: string) => boolean) =>
  (plan.moves ?? []).reduce((sum, mv) => (match(mv.to) ? sum + mv.amount : sum), 0);
const movedFrom = (plan: Plan, match: (from: string) => boolean) =>
  (plan.moves ?? []).reduce((sum, mv) => (match(mv.from) ? sum + mv.amount : sum), 0);

/** One meal's money: its share, plus what was moved to it and minus what was moved away. */
const moneyOfMeal = (m: Money, slot: Slot) =>
  m.perMeal + movedTo(m.plan, (k) => k === slot) - movedFrom(m.plan, (k) => k === slot);
/** One day's money: its share, plus what was moved to the day (or one of its meals) from elsewhere, minus what went elsewhere. */
const moneyOfDay = (m: Money, day: string) =>
  m.perDay + movedTo(m.plan, (k) => k.slice(0, 10) === day) - movedFrom(m.plan, (k) => k.slice(0, 10) === day);
/** What a day used: the amount typed in, or else what its planned meals come to. */
const dayUsed = (m: Money, d: Date) => m.plan.spent?.[dateKey(d)] ?? mealsUsed(m.plan, m.inPot, d, m.perMeal);
const leftOfMeal = (m: Money, slot: Slot) => rest(moneyOfMeal(m, slot) - mealUsed(m.plan, m.inPot, slot, m.perMeal));
const leftOfDay = (m: Money, d: Date) => rest(moneyOfDay(m, dateKey(d)) - dayUsed(m, d));

/** Somewhere money can be taken from, and how much of it is there. */
type CoverFrom = { from: string; label: string; available: number };
/** A meal (or a whole day) that used more than its money, and where that could be covered from. */
type Deficit = { to: string; label: string; amount: number; meals: CoverFrom[]; days: CoverFrom[] };

/** The minuses on a day: each meal over its money, or else the day over its money (a whole-day amount typed in). */
function deficitsOn(m: Money, d: Date): Deficit[] {
  const key = dateKey(d);
  const meals = MEALS.map((x) => {
    const slot = slotOf(d, x.key);
    return { slot, label: x.label, left: leftOfMeal(m, slot) };
  });
  const dayLeft = leftOfDay(m, d);
  if (!meals.some((x) => x.left < 0) && dayLeft >= 0) return [];

  // Other days of the time span that have money left (capped, so a huge span stays quick).
  const days: CoverFrom[] = [];
  let x = m.span.start;
  for (let i = 0; i < 400 && x <= m.span.end; i++, x = addDays(x, 1)) {
    if (dateKey(x) === key) continue;
    const left = leftOfDay(m, x);
    if (left > 0) days.push({ from: dateKey(x), label: shortDay(x), available: left });
  }
  const out: Deficit[] = meals
    .filter((x) => x.left < 0)
    .map((x) => ({
      to: x.slot,
      label: x.label,
      amount: -x.left,
      meals: meals.filter((y) => y.slot !== x.slot && y.left > 0).map((y) => ({ from: y.slot, label: y.label, available: y.left })),
      days,
    }));
  if (!out.length) out.push({ to: key, label: "The day", amount: -dayLeft, meals: [], days });
  return out;
}

const keyLabel = (k: string) => (k.length > 10 ? MEALS.find((x) => x.key === k.slice(11))!.label : shortDay(slotDate(k)));
/** One move, as it reads on a day it touches. */
function moveText(mv: Move, day: string) {
  const amount = formatCurrency(mv.amount);
  const toDay = mv.to.slice(0, 10);
  const fromDay = mv.from.slice(0, 10);
  if (toDay === fromDay) return `${keyLabel(mv.to)} took ${amount} from ${keyLabel(mv.from)}`;
  if (toDay === day) return `${mv.to.length > 10 ? `${keyLabel(mv.to)} took` : "Took"} ${amount} from ${keyLabel(mv.from)}`;
  return `Gave ${amount} to ${shortDay(slotDate(toDay))}${mv.to.length > 10 ? ` (${keyLabel(mv.to)})` : ""}`;
}

/**
 * Splits an amount between sources as evenly as their money allows: each gives an equal share, and a
 * source with less than its share gives all it has, the others making up the rest. Returns what each gives.
 */
function splitAcross(amount: number, available: number[]): number[] {
  const order = available.map((a, i) => i).sort((a, b) => available[a] - available[b]);
  const out = available.map(() => 0);
  let remaining = amount;
  order.forEach((i, n) => {
    const take = Math.min(available[i], remaining / (order.length - n));
    out[i] = take;
    remaining -= take;
  });
  return out;
}

/** Moves made together (one split over several days) read as one line on the day that took the money. */
function groupText(group: Move[]) {
  const first = group[0];
  const total = formatCurrency(group.reduce((sum, mv) => sum + mv.amount, 0));
  const days = group.map((mv) => keyLabel(mv.from));
  const who = first.to.length > 10 ? `${keyLabel(first.to)} took` : "Took";
  return `${who} ${total} from ${days.length <= 2 ? days.join(" and ") : `${days.length} days`}`;
}

/**
 * When a meal (or the day) is over its money: a Cover button that lists where the money can come
 * from (another meal that day, or another day of the time span with money left), and the moves
 * already made on the day, each with Undo. A move takes at most what its source has left.
 */
function DayCover({
  money,
  day,
  onChange,
  compact,
}: {
  money: Money;
  day: Date;
  onChange: (plan: Plan) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  /** The days ticked in the open picker, to take money from together. */
  const [picked, setPicked] = useState<string[]>([]);
  const key = dateKey(day);
  const deficits = deficitsOn(money, day);
  const moves = (money.plan.moves ?? []).filter((mv) => mv.from.slice(0, 10) === key || mv.to.slice(0, 10) === key);
  if (!deficits.length && !moves.length) return null;

  /** Takes the money from one or more places: a meal, or the ticked days (split as evenly as their money allows). */
  const cover = (d: Deficit, from: CoverFrom[]) => {
    const amounts = splitAcross(d.amount, from.map((f) => f.available));
    const batch = newId();
    const made: Move[] = from
      .map((f, i) => ({ id: newId(), from: f.from, to: d.to, amount: amounts[i], batch }))
      .filter((mv) => mv.amount > 0.005);
    if (!made.length) return;
    onChange({ ...money.plan, moves: [...(money.plan.moves ?? []), ...made] });
    setOpen(null);
    setPicked([]);
  };
  const undo = (ids: string[]) =>
    onChange({ ...money.plan, moves: (money.plan.moves ?? []).filter((mv) => !ids.includes(mv.id)) });

  // What the day shows of its moves: money that came in from several days together is one line.
  const lines: Move[][] = [];
  const together = new Map<string, Move[]>();
  for (const mv of moves) {
    const incoming = mv.to.slice(0, 10) === key && mv.from.slice(0, 10) !== key;
    const group = incoming && mv.batch ? together.get(mv.batch + mv.to) : undefined;
    if (group) {
      group.push(mv);
      continue;
    }
    const line = [mv];
    lines.push(line);
    if (incoming && mv.batch) together.set(mv.batch + mv.to, line);
  }
  const lineText = (line: Move[]) => (line.length > 1 ? groupText(line) : moveText(line[0], key));
  const size = compact ? "text-[11px]" : "text-xs";

  return (
    <div className={`mt-2 flex flex-col gap-1.5 border-t border-line pt-2 ${size}`} role="group" aria-label={`Minus ${shortDay(day)}`}>
      {deficits.map((d) => (
        <div key={d.to} className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-danger">
              {d.label} is {formatCurrency(d.amount)} over
            </span>
            <button
              type="button"
              aria-expanded={open === d.to}
              aria-label={`Cover ${d.label.toLowerCase()} ${shortDay(day)}`}
              onClick={() => {
                setOpen(open === d.to ? null : d.to);
                setPicked([]);
              }}
              className="btn !min-h-0 shrink-0 rounded-full border border-line px-2 py-0.5"
            >
              Cover
            </button>
          </div>
          {open === d.to && (
            <div className="flex flex-col gap-1.5 rounded-lg border border-line p-2 text-n-500">
              {d.meals.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="w-full">From another meal that day</span>
                  {d.meals.map((s) => (
                    <button
                      key={s.from}
                      type="button"
                      onClick={() => cover(d, [s])}
                      className="btn !min-h-0 rounded-full border border-line px-2 py-0.5 text-ink"
                    >
                      {s.label} · {formatCurrency(s.available)}
                    </button>
                  ))}
                </div>
              )}
              {d.days.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-1">
                    <span>From other days: tick one or more</span>
                    <button
                      type="button"
                      onClick={() => setPicked(picked.length === d.days.length ? [] : d.days.map((x) => x.from))}
                      className="btn btn-ghost !min-h-0 shrink-0 !p-0 text-[11px]"
                    >
                      {picked.length === d.days.length ? "None" : "All"}
                    </button>
                  </div>
                  <div
                    role="group"
                    aria-label={`Days to take from for ${d.label.toLowerCase()} ${shortDay(day)}`}
                    className="flex max-h-36 flex-col gap-0.5 overflow-y-auto rounded-md border border-line p-1"
                  >
                    {d.days.map((s) => (
                      <label key={s.from} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 hover:bg-sunken">
                        <input
                          type="checkbox"
                          checked={picked.includes(s.from)}
                          onChange={(e) => setPicked(e.target.checked ? [...picked, s.from] : picked.filter((x) => x !== s.from))}
                          aria-label={`${s.label}, ${formatCurrency(s.available)} left`}
                          className="h-3.5 w-3.5 shrink-0 accent-accent-500"
                        />
                        <span className="min-w-0 flex-1 truncate text-ink">{s.label}</span>
                        <span className="shrink-0 tabular-nums">{formatCurrency(s.available)}</span>
                      </label>
                    ))}
                  </div>
                  {(() => {
                    const chosen = d.days.filter((x) => picked.includes(x.from));
                    const take = Math.min(
                      d.amount,
                      chosen.reduce((sum, x) => sum + x.available, 0),
                    );
                    return (
                      <button
                        type="button"
                        disabled={!chosen.length}
                        onClick={() => cover(d, chosen)}
                        className="btn btn-primary !min-h-0 self-start rounded-full px-2.5 py-1 text-[11px]"
                      >
                        {chosen.length
                          ? `Take ${formatCurrency(take)} from ${chosen.length} ${chosen.length === 1 ? "day" : "days"}`
                          : "Take from the ticked days"}
                      </button>
                    );
                  })()}
                </div>
              )}
              {!d.meals.length && !d.days.length && <span>No money left to move.</span>}
            </div>
          )}
        </div>
      ))}
      {lines.map((line) => (
        <div key={line[0].id} className="flex items-center justify-between gap-1.5 text-n-500">
          <span className="min-w-0">{lineText(line)}</span>
          <button
            type="button"
            onClick={() => undo(line.map((mv) => mv.id))}
            aria-label={`Undo: ${lineText(line)}`}
            title="Undo"
            className="btn btn-ghost !min-h-0 shrink-0 !p-0.5"
          >
            <Icon name="arrow-counter-clockwise" />
          </button>
        </div>
      ))}
    </div>
  );
}

/** "Wed 4 – Fri 6 Dec · 6 meals" */
function describeSlots(slots: Slot[]) {
  const days = [...new Set(slots.map((s) => s.slice(0, 10)))].sort();
  const first = slotDate(days[0]);
  const last = slotDate(days[days.length - 1]);
  const range = days.length === 1 ? shortDay(first) : `${shortDay(first)} – ${shortDay(last)}`;
  return `${range} · ${slots.length} ${slots.length === 1 ? "meal" : "meals"}`;
}

/**
 * Plan meals by week or by month, and pool several meals' money into one pot to spend
 * together (a bigger shop for three dinners, say). Pots grow and shrink with the per-meal figure.
 */
function MealPlan({
  plan,
  perDay,
  perMeal,
  span,
  onChange,
  anchor,
  setAnchor,
}: {
  plan: Plan;
  perDay: number;
  perMeal: number;
  /** The days the money covers: where a minus can take money from. */
  span: { start: Date; end: Date };
  onChange: (plan: Plan) => void;
  anchor: Date;
  setAnchor: (d: Date) => void;
}) {
  const [view, setView] = useState<"week" | "month">("week");
  const [selected, setSelected] = useState<Set<Slot>>(new Set());
  const [potName, setPotName] = useState("");
  /** The meal to write on every picked meal, and the cost to share between them. */
  const [mealName, setMealName] = useState("");
  const [costText, setCostText] = useState("");
  /** Which meals tapping a day (or "Every day") picks. */
  const [sections, setSections] = useState<Set<Meal>>(() => new Set(MEALS.map((m) => m.key)));
  const sectionMeals = MEALS.filter((m) => sections.has(m.key));
  const toggleSection = (meal: Meal) => {
    const next = new Set(sections);
    if (next.has(meal)) {
      if (next.size === 1) return; // keep at least one
      next.delete(meal);
    } else next.add(meal);
    setSections(next);
  };
  const today = useToday();
  /** The day the Month view's day panel shows (today until stepped away), and whether
   *  its box should take the cursor (after Enter moves it on to the next day). */
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [focusDay, setFocusDay] = useState(false);
  const panelKey = dayKey ?? today;
  const panelDate = slotDate(panelKey);
  const moveDay = (n: number, focus = false) => {
    const d = addDays(panelDate, n);
    setDayKey(dateKey(d) === today ? null : dateKey(d));
    setFocusDay(focus);
    if (d.getMonth() !== anchor.getMonth() || d.getFullYear() !== anchor.getFullYear()) setAnchor(d);
  };

  const potOf = useMemo(() => {
    const map = new Map<Slot, Pot>();
    for (const p of plan.pots) for (const s of p.slots) map.set(s, p);
    return map;
  }, [plan.pots]);

  const money: Money = { plan, perDay, perMeal, inPot: (s) => potOf.has(s), span };

  const toggle = (slots: Slot[]) => {
    const free = slots.filter((s) => !potOf.has(s));
    if (!free.length) return;
    const next = new Set(selected);
    const allOn = free.every((s) => next.has(s));
    for (const s of free)
      if (allOn) next.delete(s);
      else next.add(s);
    setSelected(next);
  };

  const setMeal = (slot: Slot, text: string) => {
    const meals = { ...plan.meals };
    if (text) meals[slot] = text;
    else delete meals[slot];
    onChange({ ...plan, meals });
  };

  const setSpent = (day: string, text: string) => {
    const spent = { ...(plan.spent ?? {}) };
    const n = parseAmount(text);
    if (Number.isFinite(n)) spent[day] = n;
    else delete spent[day];
    onChange({ ...plan, spent });
  };

  const setMealSpent = (slot: Slot, text: string) => onChange(withMealSpent(plan, slot, text));

  /** What a day's meals come to: amounts typed per meal, else planned meals at one meal's money each. */
  const plannedFor = (d: Date) => mealsUsed(plan, (s) => potOf.has(s), d, perMeal);

  const combine = () => {
    if (!selected.size) return;
    const slots = [...selected].sort();
    onChange({
      ...plan,
      pots: [...plan.pots, { id: newId(), name: potName.trim(), slots }],
    });
    setSelected(new Set());
    setPotName("");
  };

  /** The cost typed for the picked meals: null when empty, NaN when it is not a number. */
  const cost = costText.trim() ? parseAmount(costText) : NaN;
  const costTyped = costText.trim() !== "";
  const costValid = !costTyped || (Number.isFinite(cost) && cost >= 0);
  const canSet = (!!mealName.trim() || costTyped) && costValid;

  /**
   * Writes a meal name and/or a cost on every picked meal, then lets go of the picks. The cost is a total:
   * it is shared evenly (to 0.01, the first meals taking any spare cent) and counts as what each meal used.
   */
  const setSelectedMeals = () => {
    const slots = [...selected].sort();
    const meals = { ...plan.meals };
    const spent = { ...(plan.spent ?? {}) };
    const name = mealName.trim();
    const cents = costTyped ? Math.round(cost * 100) : 0;
    const base = Math.floor(cents / slots.length);
    const extra = cents - base * slots.length;
    slots.forEach((slot, i) => {
      if (name) meals[slot] = name;
      if (costTyped) {
        delete spent[slot.slice(0, 10)]; // the day's own total is let go, so the meals add up to it instead
        spent[slot] = (base + (i < extra ? 1 : 0)) / 100;
      }
    });
    onChange({ ...plan, meals, spent });
    setSelected(new Set());
    setMealName("");
    setCostText("");
  };

  /** Takes the names, or the typed costs, off the picked meals. */
  const clearSelected = (what: "meals" | "costs") => {
    const meals = { ...plan.meals };
    const spent = { ...(plan.spent ?? {}) };
    for (const slot of selected) {
      if (what === "meals") delete meals[slot];
      else delete spent[slot];
    }
    onChange({ ...plan, meals, spent });
    setSelected(new Set());
  };

  const removePot = (id: string) => onChange({ ...plan, pots: plan.pots.filter((p) => p.id !== id) });

  // What is shown: one week from its Monday, or the weeks covering a month.
  const days = useMemo(() => {
    if (view === "week") {
      const start = weekStart(anchor);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    const start = weekStart(first);
    const count = Math.ceil(((last.getTime() - start.getTime()) / 86400000 + 1) / 7) * 7;
    return Array.from({ length: count }, (_, i) => addDays(start, i));
  }, [view, anchor]);

  const step = (dir: 1 | -1) =>
    setAnchor(view === "week" ? addDays(anchor, dir * 7) : new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1));

  const title =
    view === "week"
      ? `${shortDay(days[0])} – ${shortDay(days[6])}`
      : anchor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  // Quick picks cover the days shown (this month only, in Month), from today on.
  const pickable = days.filter((d) => dateKey(d) >= today && (view === "week" || d.getMonth() === anchor.getMonth()));
  const quickPicks: { label: string; slots: Slot[] }[] = [
    ...MEALS.map((m) => ({ label: m.plural, slots: pickable.map((d) => slotOf(d, m.key)) })),
    {
      label: sections.size === MEALS.length ? "Everything" : "Every day",
      slots: pickable.flatMap((d) => sectionMeals.map((m) => slotOf(d, m.key))),
    },
  ];
  const isOn = (slots: Slot[]) => {
    const free = slots.filter((s) => !potOf.has(s));
    return free.length > 0 && free.every((s) => selected.has(s));
  };

  const pickedDays = new Set([...selected].map((x) => x.slice(0, 10))).size;
  const pots = [...plan.pots].sort((a, b) => a.slots[0].localeCompare(b.slots[0]));

  return (
    <section className="card elev-sm min-w-0 gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h5 className="m-0 text-[17px] sm:text-lg">Meal plan</h5>
        <div className="flex items-center gap-1 rounded-lg bg-sunken p-0.5 text-xs" role="group" aria-label="View">
          {(["week", "month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`btn !min-h-0 rounded-md px-3 py-1 text-xs ${view === v ? "bg-surface text-ink elev-sm" : "btn-ghost"}`}
            >
              {v === "week" ? "Week" : "Month"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label={`Previous ${view}`}
          className="btn btn-ghost !min-h-0 !p-1"
        >
          <Icon name="caret-left" />
        </button>
        <div className="flex items-center gap-2 text-sm font-semibold">
          {title}
          <button
            type="button"
            onClick={() => setAnchor(new Date())}
            className="btn btn-ghost !min-h-0 !p-0 text-xs font-normal"
          >
            Today
          </button>
        </div>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label={`Next ${view}`}
          className="btn btn-ghost !min-h-0 !p-1"
        >
          <Icon name="caret-right" />
        </button>
      </div>

      <p className="m-0 text-xs text-n-500">
        {view === "week"
          ? "Write what you plan to eat. Tap a meal's amount (or a day's name) to pick it, then put the picked meals together into one pot."
          : "Tap days to pick their meals, then give them a meal or put them together into one pot."}{" "}
        Each meal is worth {formatCurrency(perMeal)}.
      </p>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Meals a day picks">
        <span className="text-xs text-n-500">Tapping a day picks:</span>
        {MEALS.map((m) => {
          const on = sections.has(m.key);
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggleSection(m.key)}
              className={`btn !min-h-0 gap-1 rounded-full px-2.5 py-1 text-xs ${on ? "btn-primary" : "bg-sunken"}`}
            >
              <Icon name={on ? "check" : m.icon} />
              {m.label}
            </button>
          );
        })}
      </div>

      {pickable.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick pick">
          <span className="text-xs text-n-500">Pick all:</span>
          {quickPicks.map((q) => {
            const on = isOn(q.slots);
            const free = q.slots.filter((s) => !potOf.has(s)).length;
            return (
              <button
                key={q.label}
                type="button"
                aria-pressed={on}
                disabled={free === 0}
                onClick={() => toggle(q.slots)}
                className={`btn !min-h-0 gap-1.5 rounded-full px-2.5 py-1 text-xs ${on ? "btn-primary" : "bg-sunken"}`}
              >
                {q.label}
                <span className="tabular-nums opacity-70">{formatCurrency(free * perMeal)}</span>
              </button>
            );
          })}
        </div>
      )}

      {view === "week" ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
          {days.map((d) => {
            const key = dateKey(d);
            const daySlots = sectionMeals.map((m) => slotOf(d, m.key));
            return (
              <div
                key={key}
                className={`min-w-0 rounded-xl bg-sunken p-2 ${key === today ? "ring-1 ring-accent-300" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => toggle(daySlots)}
                  className="btn btn-ghost !min-h-0 w-full justify-start !p-0.5 text-xs font-semibold"
                >
                  {shortDay(d)}
                </button>
                <div className="mt-1 flex flex-col gap-1.5">
                  {MEALS.map((m) => {
                    const slot = slotOf(d, m.key);
                    const pot = potOf.get(slot);
                    const picked = selected.has(slot);
                    return (
                      <div key={m.key} className="min-w-0">
                        <div className="flex items-center justify-between gap-1 text-[11px] text-n-500">
                          <span className="flex min-w-0 items-center gap-1" title={m.label}>
                            <Icon name={m.icon} />
                            <span className="truncate lg:sr-only">{m.label}</span>
                          </span>
                          {pot ? (
                            <span
                              className="truncate rounded bg-accent-800 px-1 text-accent-100"
                              title={pot.name || "Pot"}
                            >
                              {pot.name || "Pot"}
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-pressed={picked}
                              aria-label={`Pick ${m.label} ${shortDay(d)}`}
                              onClick={() => toggle([slot])}
                              className={`shrink-0 whitespace-nowrap rounded px-1 tabular-nums ${picked ? "bg-accent text-on-accent" : "hover:text-ink"}`}
                            >
                              {formatCurrency(perMeal)}
                            </button>
                          )}
                        </div>
                        <input
                          aria-label={`${m.label} ${shortDay(d)}`}
                          placeholder="—"
                          value={plan.meals[slot] ?? ""}
                          maxLength={60}
                          onChange={(e) => setMeal(slot, e.target.value)}
                          className="input !min-h-0 mt-0.5 w-full !px-1.5 !py-1 text-[13px]"
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2" role="group" aria-label={`Used per meal ${shortDay(d)}`}>
                  <span className="text-[11px] text-n-500">Used per meal</span>
                  {MEALS.map((m) => {
                    const slot = slotOf(d, m.key);
                    const left = leftOfMeal(money, slot);
                    return (
                      // In one line (icon, amount, what is left) while the box is wide; in the narrow seven-day
                      // layout the amount gets a line of its own under the icon and what is left, so it never gets squeezed.
                      <label
                        key={m.key}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1 gap-y-0.5 text-[11px] text-n-500 lg:grid-cols-[auto_minmax(0,1fr)]"
                        title={m.label}
                      >
                        <Icon name={m.icon} className="lg:row-start-1" />
                        <AmountInput
                          label={`Used on ${m.label.toLowerCase()} ${shortDay(d)}`}
                          value={plan.spent?.[slot]}
                          placeholder={
                            plan.meals[slot]?.trim() || potOf.has(slot) ? String(Math.round(perMeal)) : "0"
                          }
                          onChange={(text) => setMealSpent(slot, text)}
                          className="min-w-0 !py-0.5 text-[12px] lg:col-span-2 lg:row-start-2"
                        />
                        <span
                          title={`Left of ${m.label.toLowerCase()}'s ${formatCurrency(moneyOfMeal(money, slot))}`}
                          className={`shrink-0 text-[10px] tabular-nums lg:col-start-2 lg:row-start-1 lg:text-right ${left < 0 ? "text-danger" : "text-n-400"}`}
                        >
                          {formatCurrency(left)}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <DaySpent
                  day={shortDay(d)}
                  perDay={moneyOfDay(money, key)}
                  spent={plan.spent?.[key]}
                  planned={plannedFor(d)}
                  onChange={(text) => setSpent(key, text)}
                />
                <DayCover money={money} day={d} onChange={onChange} compact />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start">
        <aside
          aria-label="Day"
          className={`rounded-xl bg-sunken p-2.5 lg:sticky lg:top-4 lg:order-2 ${panelKey === today ? "ring-1 ring-accent-300" : ""}`}
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => moveDay(-1)}
              aria-label="Previous day"
              className="btn btn-ghost !min-h-0 !p-1"
            >
              <Icon name="caret-left" />
            </button>
            <div className="flex flex-col items-center text-center">
              <span className="text-sm font-semibold">{shortDay(panelDate)}</span>
              {panelKey === today ? (
                <span className="text-[11px] text-accent-500">Today</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDayKey(null);
                    setFocusDay(false);
                    setAnchor(new Date());
                  }}
                  className="btn btn-ghost !min-h-0 !p-0 text-[11px] font-normal"
                >
                  Back to today
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => moveDay(1)}
              aria-label="Next day"
              className="btn btn-ghost !min-h-0 !p-1"
            >
              <Icon name="caret-right" />
            </button>
          </div>
          <div className="mt-2 flex justify-end gap-2 text-[10px] uppercase tracking-[0.08em] text-n-500">
            <span className="w-16 text-right">Used</span>
            <span className="w-14 text-right">Left</span>
          </div>
          <div className="mt-1 flex flex-col gap-1.5" role="group" aria-label="Used per meal">
            {MEALS.map((m, i) => {
              const slot = slotOf(panelDate, m.key);
              const planned = !!plan.meals[slot]?.trim() || potOf.has(slot);
              const left = leftOfMeal(money, slot);
              return (
                <label key={m.key} className="flex items-center gap-2 text-[12px] text-n-500">
                  <Icon name={m.icon} />
                  <span className="min-w-0 flex-1 truncate">{m.label}</span>
                  <AmountInput
                    key={slot}
                    label={`${m.label} ${shortDay(panelDate)}`}
                    value={plan.spent?.[slot]}
                    placeholder={planned ? String(Math.round(perMeal)) : "0"}
                    autoFocus={focusDay && i === 0}
                    onChange={(text) => setMealSpent(slot, text)}
                    className="w-16 text-right"
                  />
                  <span
                    title={`Left of ${m.label.toLowerCase()}'s ${formatCurrency(moneyOfMeal(money, slot))}`}
                    className={`w-14 shrink-0 text-right text-[11px] tabular-nums ${left < 0 ? "text-danger" : "text-n-400"}`}
                  >
                    {formatCurrency(left)}
                  </span>
                </label>
              );
            })}
          </div>
          <DaySpent
            key={panelKey}
            day={shortDay(panelDate)}
            perDay={moneyOfDay(money, panelKey)}
            spent={plan.spent?.[panelKey]}
            planned={plannedFor(panelDate)}
            onChange={(text) => setSpent(panelKey, text)}
            onEnter={() => moveDay(1, true)}
          />
          <DayCover money={money} day={panelDate} onChange={onChange} />
          <p className="m-0 mt-1.5 text-[11px] text-n-500">
            Type per meal, or the whole day in Spent. Press Enter in Spent to go on to the next day.
          </p>
        </aside>
        <div className="min-w-0 lg:order-1">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-n-500">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {days.map((d) => {
              const key = dateKey(d);
              const daySlots = MEALS.map((m) => slotOf(d, m.key));
              const tapSlots = sectionMeals.map((m) => slotOf(d, m.key));
              const inMonth = d.getMonth() === anchor.getMonth();
              const pickedCount = daySlots.filter((s) => selected.has(s)).length;
              const dayPots = [...new Set(daySlots.map((s) => potOf.get(s)).filter(Boolean))] as Pot[];
              const dinner = plan.meals[slotOf(d, "dinner")];
              const left = leftOfDay(money, d);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={pickedCount > 0}
                  aria-label={`Pick ${shortDay(d)}`}
                  onClick={() => toggle(tapSlots)}
                  className={`flex min-h-[64px] min-w-0 flex-col items-start gap-0.5 rounded-lg p-1.5 text-left text-[11px] sm:min-h-[80px] ${
                    pickedCount ? "bg-accent-800 ring-2 ring-accent-500" : "bg-sunken"
                  } ${inMonth ? "" : "opacity-40"} ${key === today ? "outline outline-1 outline-accent-300" : ""}`}
                >
                  <span className="flex w-full items-baseline justify-between gap-1">
                    <span className="text-xs font-semibold">{d.getDate()}</span>
                    {pickedCount > 0 && (
                      <span className="truncate text-[10px] font-semibold tabular-nums text-accent-500">
                        +{formatCurrency(pickedCount * perMeal)}
                      </span>
                    )}
                  </span>
                  {dinner && <span className="w-full truncate text-n-400">{dinner}</span>}
                  {dayPots.map((p) => (
                    <span key={p.id} className="w-full truncate rounded bg-accent-800 px-1 text-accent-100">
                      {p.name || "Pot"}
                    </span>
                  ))}
                  {inMonth && (
                    <span
                      title="Left for the day"
                      className={`mt-auto w-full truncate text-[10px] tabular-nums ${left < 0 ? "text-danger" : "text-n-400"}`}
                    >
                      {formatCurrency(left)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        </div>
      )}

      {selected.size > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-sunken p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <b className="font-display text-xl font-semibold leading-tight tabular-nums">
                {formatCurrency(selected.size * perMeal)}
              </b>
              <span className="text-xs text-n-500">
                {selected.size} {selected.size === 1 ? "meal" : "meals"} over {pickedDays}{" "}
                {pickedDays === 1 ? "day" : "days"}
              </span>
            </div>
            <button type="button" onClick={() => setSelected(new Set())} className="btn btn-ghost !min-h-0 !p-1 text-xs">
              Clear picks
            </button>
          </div>
          <form
            className="flex flex-col gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (canSet) setSelectedMeals();
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Meal for the picked meals"
                placeholder="Meal for all of them, e.g. Pasta"
                value={mealName}
                maxLength={60}
                onChange={(e) => setMealName(e.target.value)}
                className="input !min-h-0 min-w-0 flex-[2_1_10rem] !py-1 text-[13px]"
              />
              <input
                aria-label="Total cost of the picked meals"
                placeholder="Cost in all, kr"
                type="text"
                inputMode="decimal"
                value={costText}
                onChange={(e) => setCostText(e.target.value)}
                aria-invalid={!costValid}
                className={`input !min-h-0 min-w-0 flex-[1_1_7rem] !py-1 text-[13px] tabular-nums ${costValid ? "" : "!border-danger"}`}
              />
              <button type="submit" disabled={!canSet} className="btn btn-primary !min-h-0 !py-1 text-xs">
                <Icon name="check" />
                Set
              </button>
            </div>
            {costTyped && costValid && (
              <span className="text-[11px] text-n-500">
                {exactKr(cost / selected.size)} each over {selected.size} {selected.size === 1 ? "meal" : "meals"},
                counted as used.
              </span>
            )}
            {costTyped && !costValid && (
              <span role="alert" className="text-[11px] text-danger">
                Type the cost as a number.
              </span>
            )}
            {([...selected].some((slot) => plan.meals[slot]) || [...selected].some((slot) => plan.spent?.[slot] !== undefined)) && (
              <div className="flex flex-wrap items-center gap-2">
                {[...selected].some((slot) => plan.meals[slot]) && (
                  <button type="button" onClick={() => clearSelected("meals")} className="btn btn-ghost !min-h-0 !p-1 text-xs">
                    Clear meals
                  </button>
                )}
                {[...selected].some((slot) => plan.spent?.[slot] !== undefined) && (
                  <button type="button" onClick={() => clearSelected("costs")} className="btn btn-ghost !min-h-0 !p-1 text-xs">
                    Clear costs
                  </button>
                )}
              </div>
            )}
          </form>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              combine();
            }}
          >
            <input
              aria-label="Pot name"
              placeholder="Pot name, e.g. Taco week"
              value={potName}
              maxLength={60}
              onChange={(e) => setPotName(e.target.value)}
              className="input !min-h-0 min-w-0 flex-1 !py-1 text-[13px]"
            />
            <button type="submit" className="btn btn-primary !min-h-0 !py-1 text-xs">
              <Icon name="plus" />
              Put together
            </button>
          </form>
        </div>
      )}

      {pots.length > 0 && (
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-n-500">Pots</div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {pots.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-lg bg-sunken px-3 py-2 text-[13px]">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{p.name || "Pot"}</div>
                  <div className="truncate text-xs text-n-500">{describeSlots(p.slots)}</div>
                </div>
                <b className="font-display text-base tabular-nums">{formatCurrency(p.slots.length * perMeal)}</b>
                <button
                  type="button"
                  onClick={() => removePot(p.id)}
                  aria-label={`Split up ${p.name || "pot"}`}
                  title="Split up"
                  className="btn btn-ghost !min-h-0 !p-0.5 text-n-500"
                >
                  <Icon name="x" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * A month calendar for picking a time span: tap the first day, then the last. Tapping a
 * day before the first one starts the span there instead.
 */
function RangeCalendar({
  range,
  today,
  onChange,
}: {
  range: Range;
  today: string;
  onChange: (range: Range) => void;
}) {
  const [from, to] = [range.from, range.to].sort();
  /** The first day is tapped and the last one is still to come. */
  const [picking, setPicking] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [month, setMonth] = useState(() => {
    const d = slotDate(from);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const days = useMemo(() => {
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const start = weekStart(month);
    const count = Math.ceil((daysBetween(start, last) + 1) / 7) * 7;
    return Array.from({ length: count }, (_, i) => addDays(start, i));
  }, [month]);

  const tap = (key: string) => {
    if (picking && key >= from) {
      onChange({ from, to: key });
      setPicking(false);
    } else {
      onChange({ from: key, to: key });
      setPicking(true);
    }
  };

  // While picking, the span follows the pointer so you can see what you'd get.
  const end = picking && hover && hover >= from ? hover : to;
  const count = daysBetween(slotDate(from), slotDate(end)) + 1;
  const label = (k: string) => slotDate(k).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <div className="rounded-lg bg-surface p-2" onMouseLeave={() => setHover(null)}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          aria-label="Previous month"
          className="btn btn-ghost !min-h-0 !p-1"
        >
          <Icon name="caret-left" />
        </button>
        <span className="text-sm font-semibold">
          {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
        </span>
        <button
          type="button"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          aria-label="Next month"
          className="btn btn-ghost !min-h-0 !p-1"
        >
          <Icon name="caret-right" />
        </button>
      </div>
      <div className="mt-1 grid grid-cols-7 text-center text-[11px] text-n-500">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w.slice(0, 2)}</div>
        ))}
      </div>
      <div className="mt-0.5 grid grid-cols-7 gap-y-0.5" role="grid" aria-label="Pick a time span">
        {days.map((d) => {
          const key = dateKey(d);
          const inMonth = d.getMonth() === month.getMonth();
          const isStart = key === from;
          const isEnd = key === end;
          const inside = key > from && key < end;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isStart || isEnd || inside}
              aria-label={shortDay(d)}
              onClick={() => tap(key)}
              onMouseEnter={() => setHover(key)}
              className={`h-8 text-xs tabular-nums ${inMonth ? "" : "opacity-40"} ${
                isStart || isEnd
                  ? "bg-accent font-semibold text-on-accent"
                  : inside
                    ? "bg-accent-800 text-ink"
                    : "hover:bg-sunken"
              } ${isStart ? "rounded-l-md" : ""} ${isEnd ? "rounded-r-md" : ""} ${
                !isStart && !isEnd && !inside ? "rounded-md" : ""
              } ${key === today && !isStart && !isEnd ? "font-semibold text-accent-500" : ""}`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <p className="m-0 mt-1.5 text-xs text-n-500" aria-live="polite">
        {picking ? "Now tap the last day. " : "Tap the first day, then the last. "}
        <b className="font-semibold text-ink">
          {from === end ? label(from) : `${label(from)} – ${label(end)}`} · {count} {count === 1 ? "day" : "days"}
        </b>
      </p>
    </div>
  );
}

/** A kr amount box that keeps what is being typed (like "12,") until it loses focus. */
function AmountInput({
  label,
  value,
  placeholder,
  autoFocus,
  onChange,
  className = "",
}: {
  label: string;
  value: number | undefined;
  placeholder: string;
  autoFocus?: boolean;
  onChange: (text: string) => void;
  className?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const shown = value !== undefined ? String(value) : "";
  return (
    <input
      aria-label={label}
      type="text"
      inputMode="decimal"
      placeholder={placeholder}
      value={focused ? text : shown}
      autoFocus={autoFocus}
      onFocus={() => {
        setText(shown);
        setFocused(true);
      }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value);
      }}
      className={`input !min-h-0 !px-1.5 !py-1 text-[13px] tabular-nums ${className}`}
    />
  );
}

/**
 * What was used on a day, and what is left of that day's food money. Until an amount is
 * typed in, the day's planned meals count as used.
 */
function DaySpent({
  day,
  perDay,
  spent,
  planned,
  onChange,
  autoFocus,
  onEnter,
}: {
  day: string;
  perDay: number;
  spent: number | undefined;
  planned: number;
  onChange: (text: string) => void;
  autoFocus?: boolean;
  /** Called when Enter is pressed in the box. */
  onEnter?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState("");
  const typed = spent !== undefined;
  const fromPlan = planned > 0 ? String(Math.round(planned)) : "";
  const shown = typed ? String(spent) : fromPlan;

  const left = perDay - (typed ? spent : planned);
  return (
    <div className="mt-2 border-t border-line pt-2">
      <label className="flex flex-col gap-0.5 text-[11px] text-n-500">
        <span>Spent (kr)</span>
        <input
          aria-label={`Spent on food ${day}`}
          type="text"
          inputMode="decimal"
          placeholder="0"
          value={focused ? text : shown}
          autoFocus={autoFocus}
          enterKeyHint={onEnter ? "next" : undefined}
          onKeyDown={(e) => {
            if (onEnter && e.key === "Enter") {
              e.preventDefault();
              onEnter();
            }
          }}
          onFocus={() => {
            setText(shown);
            setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setText(e.target.value);
            onChange(e.target.value);
          }}
          className="input !min-h-0 w-full !px-1.5 !py-1 text-[13px] tabular-nums"
        />
      </label>
      {typed && planned > 0 && Math.round(spent) !== Math.round(planned) ? (
        <button
          type="button"
          onClick={() => onChange("")}
          title={`Use what the meals come to (${formatCurrency(planned)})`}
          className="btn btn-ghost !min-h-0 mt-0.5 !p-0 text-[11px]"
        >
          <Icon name="arrow-counter-clockwise" />
          Meals
        </button>
      ) : (
        !typed &&
        planned > 0 && <div className="mt-0.5 text-[11px] text-n-500">From meals</div>
      )}
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-1 text-[11px] text-n-500">
        <span>Left for the day</span>
        <b className={`whitespace-nowrap text-sm font-semibold tabular-nums ${left < 0 ? "text-danger" : "text-ink"}`}>
          {formatCurrency(left)}
        </b>
      </div>
    </div>
  );
}
