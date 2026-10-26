"use client";

import { memo, useState } from "react";
import { useElementWidth } from "@/lib/hooks";
import { formatCurrency, monthLabel } from "@/lib/format";

// Hand-rolled SVG charts: no charting library to download, and every colour is
// ours, so nothing ever falls back to a library's black default text.

const TEXT = "#f3f4f6"; // gray-100
const MUTED = "#8b93a5";
const GRID = "#262b36";

// ---------------------------------------------------------------------------
// Donut
// ---------------------------------------------------------------------------

export interface Slice {
  name: string;
  value: number;
  color: string;
}

/** Hover only means something for a mouse; on touch, pointer-enter/leave fire around every tap. */
const mouse = (fn: () => void) => (e: React.PointerEvent) => {
  if (e.pointerType === "mouse") fn();
};

const R = 70;
const CIRCUMFERENCE = 2 * Math.PI * R;

export const DonutChart = memo(function DonutChart({ data }: { data: Slice[] }) {
  const [active, setActive] = useState<number | null>(null);
  const slices = data.filter((s) => s.value > 0);
  const total = slices.reduce((sum, s) => sum + s.value, 0);

  if (total === 0) {
    return <div className="text-muted text-sm py-10 text-center">No expenses logged yet.</div>;
  }

  const gap = slices.length > 1 ? 3 : 0;
  let offset = 0;
  const arcs = slices.map((s) => {
    const length = (s.value / total) * CIRCUMFERENCE;
    const arc = { ...s, dash: Math.max(0, length - gap), offset };
    offset += length;
    return arc;
  });

  const shown = active === null ? null : slices[active];
  return (
    <div>
      <svg
        viewBox="0 0 200 200"
        className="mx-auto block h-56 w-56 max-w-full"
        role="img"
        aria-label="Spending by category"
        onClick={(e) => e.target === e.currentTarget && setActive(null)}
      >
        <g transform="rotate(-90 100 100)" onPointerLeave={mouse(() => setActive(null))}>
          {arcs.map((a, i) => (
            <circle
              key={a.name}
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth={active === i ? 32 : 28}
              strokeDasharray={`${a.dash} ${CIRCUMFERENCE - a.dash}`}
              strokeDashoffset={-a.offset}
              opacity={active === null || active === i ? 1 : 0.45}
              tabIndex={0}
              aria-label={`${a.name} ${formatCurrency(a.value)}`}
              className="cursor-pointer outline-none transition-[stroke-width,opacity]"
              onPointerEnter={mouse(() => setActive(i))}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          ))}
        </g>
        <text x="100" y={shown ? 92 : 96} textAnchor="middle" fontSize="11" fill={MUTED} pointerEvents="none">
          {shown ? shown.name : "total"}
        </text>
        <text x="100" y={shown ? 110 : 114} textAnchor="middle" fontSize="15" fill={TEXT} pointerEvents="none">
          {formatCurrency(shown ? shown.value : total)}
        </text>
        {shown && (
          <text x="100" y="126" textAnchor="middle" fontSize="11" fill={MUTED} pointerEvents="none">
            {Math.round((shown.value / total) * 100)}%
          </text>
        )}
      </svg>

      <ul className="mt-3 flex flex-wrap justify-center gap-x-1 gap-y-0.5 text-xs">
        {slices.map((s, i) => (
          <li key={s.name}>
            <button
              type="button"
              onClick={() => setActive((cur) => (cur === i ? null : i))}
              className="tap flex items-center gap-1.5 rounded text-gray-100"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              {s.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Grouped bars: income vs expense per month
// ---------------------------------------------------------------------------

export interface MonthPoint {
  month: string;
  income: number;
  expense: number;
}

const HEIGHT = 220;
const M = { top: 8, right: 8, bottom: 24, left: 40 };
const INCOME = "#22c55e";
const EXPENSE = "#f59e0b";

/** A round upper bound and step for the y-axis, e.g. 23 450 -> 25 000 in steps of 5 000. */
function niceScale(max: number) {
  if (max <= 0) return { top: 1, step: 0.25 };
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * pow >= rough) ?? 10) * pow;
  return { top: Math.ceil(max / step) * step, step };
}

const compact = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));

export const MonthlyChart = memo(function MonthlyChart({ data }: { data: MonthPoint[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  if (data.length === 0) {
    return <div className="text-muted text-sm py-10 text-center">Nothing logged yet.</div>;
  }

  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = HEIGHT - M.top - M.bottom;
  const { top, step } = niceScale(Math.max(...data.flatMap((d) => [d.income, d.expense])));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const y = (v: number) => M.top + innerH - (v / top) * innerH;

  const band = innerW / data.length;
  const barW = Math.min(18, band * 0.3);
  const shown = active === null ? null : data[active];

  return (
    <div>
      <div className="mb-2 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {shown ? (
          <>
            <span className="text-gray-100">{monthLabel(shown.month)}</span>
            <span style={{ color: INCOME }}>income {formatCurrency(shown.income)}</span>
            <span style={{ color: EXPENSE }}>expense {formatCurrency(shown.expense)}</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5 text-gray-100">
              <i className="h-2.5 w-2.5 rounded-sm" style={{ background: INCOME }} /> income
            </span>
            <span className="flex items-center gap-1.5 text-gray-100">
              <i className="h-2.5 w-2.5 rounded-sm" style={{ background: EXPENSE }} /> expense
            </span>
          </>
        )}
      </div>

      <div ref={ref}>
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label="Income and expenses, last 6 months"
          className="block"
          onClick={(e) => e.target === e.currentTarget && setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeDasharray="3 3" />
              <text x={M.left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={MUTED}>
                {compact(t)}
              </text>
            </g>
          ))}

          {data.map((d, i) => {
            const cx = M.left + band * i + band / 2;
            return (
              <g key={d.month} onPointerEnter={mouse(() => setActive(i))} onPointerLeave={mouse(() => setActive(null))}>
                <rect
                  x={M.left + band * i}
                  y={M.top}
                  width={band}
                  height={innerH}
                  fill={active === i ? "#ffffff" : "transparent"}
                  opacity={0.05}
                  onClick={() => setActive(i)}
                />
                <rect x={cx - barW - 1} y={y(d.income)} width={barW} height={Math.max(0, M.top + innerH - y(d.income))} rx="3" fill={INCOME} />
                <rect x={cx + 1} y={y(d.expense)} width={barW} height={Math.max(0, M.top + innerH - y(d.expense))} rx="3" fill={EXPENSE} />
                <text x={cx} y={HEIGHT - 6} textAnchor="middle" fontSize="11" fill={MUTED}>
                  {monthLabel(d.month)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});
