"use client";

import { useState } from "react";
import Link from "next/link";
import { put } from "@/lib/api";
import { dailyAllowance, formatCurrency, monthStart } from "@/lib/format";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Dashboard } from "@/lib/types";
import { CategoryBars, MonthlyBars } from "@/components/charts";
import { Form, Icon, Loaded, PageHeader, SectionHead, StatCard, SubmitButton } from "@/components/ui";

const signed = (n: number) => (n < 0 ? `−${formatCurrency(-n)}` : `+${formatCurrency(n)}`);

/** One block per day of the pay period: past days faded, today raised, the rest empty. */
function CycleDays({ length, today }: { length: number; today: number }) {
  return (
    <div
      role="img"
      aria-label={`Day ${today} of ${length} in this pay period`}
      className="flex h-3.5 items-center gap-[3px]"
    >
      {Array.from({ length }, (_, i) => {
        const day = i + 1;
        return (
          <span
            key={day}
            className={`min-w-0 flex-1 rounded-sm ${
              day === today ? "h-3.5 bg-accent" : day < today ? "h-2 bg-accent opacity-40" : "h-2 bg-n-800"
            }`}
          />
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  // Read once: the key must stay the same for the life of the page.
  const [month] = useState(monthStart);
  const key = `/api/dashboard?month=${month}`;
  const state = useApi<Dashboard>(key);

  return (
    <Loaded state={state}>
      {(d) => {
        // Money not sitting in a savings account: this month's income less spending and savings moves.
        const looseCash = d.income - d.expense - d.savingsDeposits + d.savingsWithdrawals;
        const net = looseCash + d.fromSavings;
        const allowance = dailyAllowance(net, d.payday);
        const { cycle } = allowance;
        const spentPercent = d.income > 0 ? Math.round((d.expense / d.income) * 100) : null;
        const monthName = new Date().toLocaleDateString("en-GB", { month: "long" });

        return (
          <div className="flex flex-col gap-6">
            <PageHeader title="Dashboard" subtitle={`Pay period ${cycle.startLabel} – ${cycle.endLabel}`}>
              <Link href="/transactions" className="btn btn-primary min-h-11 px-4">
                <Icon name="plus" className="text-base" />
                <span className="sm:hidden">Log</span>
                <span className="hidden sm:inline">Log transaction</span>
              </Link>
            </PageHeader>

            <section
              aria-label="Available per day"
              className="card elev-sm flex-row flex-wrap gap-5 p-5 sm:gap-7 sm:p-7"
            >
              <div className="flex min-w-0 flex-[999_1_340px] flex-col justify-center">
                <div className="text-xs font-semibold uppercase tracking-[0.1em] text-accent-300">Available per day</div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span
                    className={`font-display text-[52px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[76px] ${
                      allowance.amount < 0 ? "text-spend-300" : ""
                    }`}
                  >
                    {formatCurrency(allowance.amount)}
                  </span>
                  <span className="text-base text-n-500 sm:text-xl">/ day</span>
                </div>
                <p className="m-0 mt-3 max-w-[520px] text-[13px] text-n-500 [text-wrap:pretty] sm:text-sm">
                  {allowance.days} {allowance.days === 1 ? "day" : "days"} until {allowance.dateLabel}
                  {allowance.movedFrom && ` (pay day ${allowance.movedFrom} is a weekend)`}, based on{" "}
                  {formatCurrency(net)} net available
                  {d.fromSavings > 0 && ` (incl. ${formatCurrency(d.fromSavings)} from savings)`}. Savings deposits
                  reduce this; withdrawals add to it.
                </p>
              </div>

              <div className="flex min-w-0 flex-[1_1_330px] flex-col gap-3.5 rounded-[14px] bg-sunken p-4 sm:p-5">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="font-semibold">Pay cycle</span>
                  <span className="text-n-500">{cycle.dayLabel}</span>
                </div>
                <CycleDays length={cycle.length} today={cycle.dayNumber} />
                <div className="flex justify-between text-xs text-n-500">
                  <span>{cycle.startLabel}</span>
                  <span className="font-medium text-ink">Today</span>
                  <span>{cycle.endLabel}</span>
                </div>

                <Form
                  keepValues
                  className="flex items-center gap-2 border-t border-line pt-3.5"
                  onSubmit={async (v) => {
                    const { payday_of_month } = await put<{ payday_of_month: number }>("/api/settings", v);
                    setData<Dashboard>(key, (cur) => ({ ...cur, payday: payday_of_month }));
                    revalidate();
                  }}
                >
                  <label htmlFor="payday_of_month" className="mr-auto min-w-0 text-[13px] text-n-500">
                    Pay day of month
                  </label>
                  <input
                    id="payday_of_month"
                    name="payday_of_month"
                    type="number"
                    min="1"
                    max="28"
                    defaultValue={d.payday}
                    key={d.payday}
                    className="input !min-h-9 w-16 !px-2.5"
                  />
                  <SubmitButton variant="secondary" className="!min-h-9 shrink-0 whitespace-nowrap !px-3.5">
                    Save
                  </SubmitButton>
                </Form>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <StatCard icon="arrow-down-left" tone="income" label="Income this month" value={formatCurrency(d.income)} />
              <StatCard
                icon="arrow-up-right"
                tone="spend"
                label="Spent this month"
                value={formatCurrency(d.expense)}
                meta={spentPercent === null ? "No income yet" : undefined}
              >
                {spentPercent !== null && (
                  <div className="flex items-center gap-2 text-[12.5px] text-n-500">
                    <span className="h-1 flex-1 overflow-hidden rounded-sm bg-n-800">
                      <span className="block h-full bg-spend" style={{ width: `${Math.min(100, spentPercent)}%` }} />
                    </span>
                    {spentPercent}% of income
                  </div>
                )}
              </StatCard>
              <StatCard
                icon="wallet"
                label="Net available"
                value={formatCurrency(net)}
                breakdown={[
                  { label: "From savings accounts", value: formatCurrency(d.fromSavings) },
                  { label: "Not in savings (loose cash)", value: signed(looseCash) },
                ]}
                accent
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="card elev-sm min-w-0 p-5 sm:px-6">
                <SectionHead title="Spend by category" hint={monthName} />
                <CategoryBars data={d.byCategory} />
              </section>
              <section className="card elev-sm min-w-0 p-5 sm:px-6">
                <SectionHead title="Last 6 months" />
                <MonthlyBars data={d.monthly} />
              </section>
            </div>
          </div>
        );
      }}
    </Loaded>
  );
}
