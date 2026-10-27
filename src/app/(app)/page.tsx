"use client";

import { useState } from "react";
import { put } from "@/lib/api";
import { dailyAllowance, formatCurrency, monthStart } from "@/lib/format";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Dashboard } from "@/lib/types";
import { CategoryBars, MonthlyBars } from "@/components/charts";
import { Form, Loaded, SectionHead, StatCard, SubmitButton } from "@/components/ui";

const signed = (n: number) => (n < 0 ? `−${formatCurrency(-n)}` : `+${formatCurrency(n)}`);

export default function DashboardPage() {
  // Read once: the key must stay the same for the life of the page.
  const [month] = useState(monthStart);
  const key = `/api/dashboard?month=${month}`;
  const state = useApi<Dashboard>(key);

  return (
    <Loaded state={state}>
      {(d) => {
        // Net available = what's left of this month's income + what savings contribute.
        const fromIncome = d.income - d.expense;
        const fromSavingsTotal = d.netWorth + d.fromSavings + d.savingsWithdrawals - d.savingsDeposits;
        const net = fromIncome + fromSavingsTotal;
        const allowance = dailyAllowance(net, d.payday);
        const { cycle } = allowance;
        const spentShare = d.income > 0 ? `${Math.round((d.expense / d.income) * 100)}% of income` : "no income yet";
        const monthName = new Date().toLocaleDateString("en-GB", { month: "long" });

        return (
          <div className="flex flex-col gap-8 sm:gap-8">
            <div className="grid grid-cols-1 items-end gap-6 md:grid-cols-[minmax(0,1fr)_300px] md:gap-10">
              <div>
                <div className="text-[11px] uppercase tracking-[0.1em] text-accent">Available per day</div>
                <div className="mt-1 flex items-baseline gap-2 sm:mt-1.5 sm:gap-2.5">
                  <span
                    className={`text-[56px] font-medium leading-none tracking-[-0.03em] sm:text-[76px] ${
                      allowance.amount < 0 ? "text-accent-300" : ""
                    }`}
                  >
                    {formatCurrency(allowance.amount)}
                  </span>
                  <span className="text-base text-n-500 sm:text-xl">/ day</span>
                </div>
                <p className="m-0 mt-2.5 max-w-[520px] text-[13px] text-n-400 [text-wrap:pretty] sm:mt-3 sm:text-sm">
                  {allowance.days} {allowance.days === 1 ? "day" : "days"} until {allowance.dateLabel}
                  {allowance.movedFrom && ` (pay day ${allowance.movedFrom} is a weekend)`}, based on{" "}
                  {formatCurrency(net)} net available
                  {d.fromSavings > 0 && ` (incl. ${formatCurrency(d.fromSavings)} from savings)`}. Savings deposits
                  reduce this; withdrawals add to it.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 sm:gap-2">
                <div className="relative h-0.5 bg-gradient-to-r from-n-800 from-80% to-transparent">
                  <div className="absolute left-0 top-0 h-0.5 bg-accent" style={{ width: `${cycle.percent}%` }} />
                  <div
                    className="absolute -top-1 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-accent"
                    style={{ left: `${cycle.percent}%`, boxShadow: "0 0 12px var(--color-accent)" }}
                  />
                </div>
                <div className="flex justify-between text-xs text-n-500">
                  <span>{cycle.startLabel}</span>
                  <span>{cycle.dayLabel}</span>
                  <span>{cycle.endLabel}</span>
                </div>

                <Form
                  keepValues
                  className="mt-2.5 flex items-center gap-2"
                  onSubmit={async (v) => {
                    const { payday_of_month } = await put<{ payday_of_month: number }>("/api/settings", v);
                    setData<Dashboard>(key, (cur) => ({ ...cur, payday: payday_of_month }));
                    revalidate();
                  }}
                >
                  <label htmlFor="payday_of_month" className="mr-auto text-xs text-n-500">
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
                    className="input !min-h-8 w-16 !px-2 !py-1"
                  />
                  <SubmitButton variant="secondary" className="!min-h-8 !px-3">
                    Save
                  </SubmitButton>
                </Form>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatCard icon="arrow-down-left" label="Income this month" value={formatCurrency(d.income)} />
              <StatCard icon="arrow-up-right" label="Spent this month" value={formatCurrency(d.expense)} meta={spentShare} />
              <StatCard
                icon="wallet"
                label="Net available"
                value={formatCurrency(net)}
                breakdown={[
                  { label: "From income", value: signed(fromIncome) },
                  { label: "Income this month", value: signed(d.income), sub: true },
                  { label: "Spent this month", value: signed(-d.expense), sub: true },
                  { label: "From savings", value: signed(fromSavingsTotal) },
                  { label: "Marked to add to net available", value: signed(d.fromSavings), sub: true },
                  { label: "Balances counted toward net worth", value: signed(d.netWorth), sub: true },
                  { label: "Withdrawn from savings", value: signed(d.savingsWithdrawals), sub: true },
                  { label: "Moved into savings", value: signed(-d.savingsDeposits), sub: true },
                ]}
                accent
              />
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
              <section className="min-w-0">
                <SectionHead title="Spend by category" hint={monthName} />
                <CategoryBars data={d.byCategory} />
              </section>
              <section className="min-w-0">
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
