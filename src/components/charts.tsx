"use client";

import { memo, useState } from "react";
import { formatCurrency, monthLabel } from "@/lib/format";

// Plain divs, no charting library: every colour is one of the Jade Pebble tokens.

export interface Slice {
  name: string;
  value: number;
  color: string;
}

/** Hover only means something for a mouse; on touch, pointer-enter/leave fire around every tap. */
const mouse = (fn: () => void) => (e: React.PointerEvent) => {
  if (e.pointerType === "mouse") fn();
};

// ---------------------------------------------------------------------------
// Spend by category: a name, a thin bar and the amount per row
// ---------------------------------------------------------------------------

export const CategoryBars = memo(function CategoryBars({ data }: { data: Slice[] }) {
  const rows = data.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  const max = rows[0]?.value ?? 0;

  if (max === 0) return <div className="py-6 text-sm text-n-500">No expenses logged yet.</div>;

  return (
    <ul className="m-0 flex list-none flex-col gap-[11px] p-0">
      {rows.map((s) => (
        <li
          key={s.name}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[13px] sm:grid-cols-[110px_minmax(0,1fr)_78px]"
        >
          <span className="flex min-w-0 items-center gap-2 text-n-300 sm:col-start-1">
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="truncate">{s.name}</span>
          </span>
          <span className="text-right font-medium tabular-nums sm:col-start-3 sm:row-start-1">{formatCurrency(s.value)}</span>
          <div className="col-span-2 h-2 rounded bg-sunken sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <div className="h-2 rounded" style={{ width: `${(s.value / max) * 100}%`, background: s.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
});

// ---------------------------------------------------------------------------
// Income vs spending per month
// ---------------------------------------------------------------------------

export interface MonthPoint {
  month: string;
  income: number;
  expense: number;
}

export const MonthlyBars = memo(function MonthlyBars({ data }: { data: MonthPoint[] }) {
  const [active, setActive] = useState<number | null>(null);

  if (data.length === 0) return <div className="py-6 text-sm text-n-500">Nothing logged yet.</div>;

  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const shown = active === null ? null : data[active];

  return (
    <div>
      <div className="mb-3 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-n-400">
        {shown ? (
          <>
            <span className="text-ink">{monthLabel(shown.month)}</span>
            <span className="text-accent-300">Income {formatCurrency(shown.income)}</span>
            <span>Spent {formatCurrency(shown.expense)}</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[3px] bg-accent" /> Income
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[3px] bg-spend" /> Spent
            </span>
          </>
        )}
      </div>

      <div
        role="img"
        aria-label="Income and spending, last 6 months"
        className="flex h-[180px] items-stretch gap-2.5 pb-1"
        style={{
          background:
            "linear-gradient(to right, transparent, var(--color-divider) 48px, var(--color-divider) calc(100% - 48px), transparent) no-repeat bottom / 100% 1px",
        }}
        onPointerLeave={mouse(() => setActive(null))}
      >
        {data.map((d, i) => (
          <button
            key={d.month}
            type="button"
            aria-label={`${monthLabel(d.month)}: income ${formatCurrency(d.income)}, spent ${formatCurrency(d.expense)}`}
            onPointerEnter={mouse(() => setActive(i))}
            onClick={() => setActive((cur) => (cur === i ? null : i))}
            className={`flex min-w-0 flex-1 items-end justify-center gap-1 rounded-t-lg border-0 bg-transparent p-0 transition-colors ${
              active === i ? "!bg-[color-mix(in_srgb,var(--color-text)_5%,transparent)]" : ""
            }`}
          >
            <div
              className="w-3.5 max-w-[40%] rounded-t-[4px] bg-accent"
              style={{ height: `${(d.income / max) * 100}%` }}
            />
            <div
              className="w-3.5 max-w-[40%] rounded-t-[4px] bg-spend"
              style={{ height: `${(d.expense / max) * 100}%` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2.5">
        {data.map((d) => (
          <span key={d.month} className="flex-1 text-center text-xs text-n-500">
            {monthLabel(d.month)}
          </span>
        ))}
      </div>
    </div>
  );
});
