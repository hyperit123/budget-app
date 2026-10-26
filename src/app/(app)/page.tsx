"use client";

import { useState } from "react";
import { put } from "@/lib/api";
import { dailyAllowance, formatCurrency, monthStart } from "@/lib/format";
import { revalidate, setData, useApi } from "@/lib/store";
import type { Dashboard } from "@/lib/types";
import { DonutChart, MonthlyChart } from "@/components/charts";
import { Form, Loaded, Panel, StatCard } from "@/components/ui";

export default function DashboardPage() {
  // Read once: the key must stay the same for the life of the page.
  const [month] = useState(monthStart);
  const key = `/api/dashboard?month=${month}`;
  const state = useApi<Dashboard>(key);

  return (
    <Loaded state={state}>
      {(d) => {
        const net = d.income - d.expense - d.savingsDeposits + d.savingsWithdrawals + d.netWorth;
        const allowance = dailyAllowance(net, d.payday);
        const tone = (n: number) => (n >= 0 ? "text-green-400" : "text-red-400");

        return (
          <div className="space-y-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <StatCard label="income (mtd)" value={formatCurrency(d.income)} color="text-green-400" />
              <StatCard label="expense (mtd)" value={formatCurrency(d.expense)} color="text-accent" />
              <StatCard label="net available" value={formatCurrency(net)} color={tone(net)} />
            </div>

            <Panel>
              <div className="text-xs text-muted mb-1">daily available from net income</div>
              <div className={`text-2xl ${tone(allowance.amount)}`}>{formatCurrency(allowance.amount)}/day</div>
              <div className="text-xs text-muted mt-1">
                {allowance.days} days until {allowance.dateLabel}
                {allowance.movedFrom && ` (pay day ${allowance.movedFrom} is a weekend)`} · based on {formatCurrency(net)} net
                available
              </div>
              <div className="text-[10px] text-muted mt-2">
                Savings deposits reduce this amount; withdrawals increase it. Savings accounts marked
                &quot;count toward net worth&quot; are also included.
              </div>

              <Form
                keepValues
                className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-border"
                onSubmit={async (v) => {
                  const { payday_of_month } = await put<{ payday_of_month: number }>("/api/settings", v);
                  setData<Dashboard>(key, (cur) => ({ ...cur, payday: payday_of_month }));
                  revalidate();
                }}
              >
                <label htmlFor="payday_of_month" className="text-xs text-muted sm:text-[10px]">
                  pay day (day of month)
                </label>
                <input
                  id="payday_of_month"
                  name="payday_of_month"
                  type="number"
                  min="1"
                  max="28"
                  defaultValue={d.payday}
                  key={d.payday}
                  className="input w-20 text-xs py-1.5 sm:w-16 sm:py-1"
                />
                <button className="text-sm bg-accent text-bg px-3 py-1.5 rounded sm:text-[10px] sm:px-2 sm:py-1 hover:opacity-90 transition-opacity">
                  save
                </button>
              </Form>
            </Panel>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
              <Panel title="spend by category (this month)">
                <DonutChart data={d.byCategory} />
              </Panel>
              <Panel title="last 6 months">
                <MonthlyChart data={d.monthly} />
              </Panel>
            </div>
          </div>
        );
      }}
    </Loaded>
  );
}
