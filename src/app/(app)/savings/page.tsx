"use client";

import { memo } from "react";
import { del, post } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { revalidate, setData, useApi } from "@/lib/store";
import type { SavingsAccount, SavingsType } from "@/lib/types";
import FlagToggle from "@/components/FlagToggle";
import { Empty, Field, Form, Loaded, Panel, SubmitButton, TextButton } from "@/components/ui";

const KEY = "/api/savings";
type Data = { accounts: SavingsAccount[] };

const ACCOUNT_TYPES: Record<SavingsType, string> = {
  emergency: "emergency fund",
  holiday: "holiday",
  home: "home deposit",
  retirement: "retirement",
  general: "general savings",
};

/** Balance after `months` months of interest plus the monthly contribution. */
function project(a: SavingsAccount, months: number) {
  const rate = a.interest_rate / 100 / 12;
  let balance = a.balance;
  for (let i = 0; i < months; i++) balance = balance * (1 + rate) + a.monthly_contribution;
  return balance;
}

function monthsToTarget(a: SavingsAccount) {
  if (a.target <= a.balance) return 0;
  const rate = a.interest_rate / 100 / 12;
  let balance = a.balance;
  for (let month = 1; month <= 600; month++) {
    balance = balance * (1 + rate) + a.monthly_contribution;
    if (balance >= a.target) return month;
  }
  return 0;
}

export default function SavingsPage() {
  const state = useApi<Data>(KEY);

  return (
    <Loaded state={state}>
      {({ accounts }) => {
        const balance = accounts.reduce((s, a) => s + a.balance, 0);
        const monthly = accounts.reduce((s, a) => s + a.monthly_contribution, 0);
        const forecast = accounts.reduce((s, a) => s + project(a, 12), 0);
        const netWorth = accounts.reduce((s, a) => s + (a.include_in_net ? a.balance : 0), 0);

        return (
          <div className="space-y-8">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              <Summary label="saved now" value={balance} />
              <Summary label="monthly planned" value={monthly} />
              <Summary label="12-month forecast" value={forecast} />
              <Summary label="net worth" value={netWorth} />
            </div>

            <NewAccountForm />
            <AccountList accounts={accounts} />
          </div>
        );
      }}
    </Loaded>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-panel border border-border rounded-lg p-3 sm:p-4">
      <div className="text-xs text-muted mb-1">{label}</div>
      <div className="text-xl sm:text-2xl text-green-400">{formatCurrency(value)}</div>
    </div>
  );
}

function NewAccountForm() {
  const number = (name: string, label: string) => (
    <Field label={label}>
      <input name={name} type="number" min="0" step="0.01" className="input" defaultValue="0" />
    </Field>
  );

  return (
    <Panel title="new savings account">
      <Form
        className="grid grid-cols-1 gap-3 items-end sm:grid-cols-2 lg:grid-cols-6 lg:gap-2"
        onSubmit={async (v) => {
          await post(KEY, v);
          revalidate();
        }}
      >
        <Field label="name">
          <input name="name" required className="input" placeholder="e.g. rainy day" />
        </Field>
        <Field label="account type">
          <select name="type" className="input" defaultValue="general">
            {Object.entries(ACCOUNT_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {number("balance", "starting balance")}
        {number("target", "target")}
        {number("monthly_contribution", "monthly saving")}
        {number("interest_rate", "annual interest %")}
        <SubmitButton className="col-span-1 sm:col-span-2 lg:col-span-6 mt-1">add account</SubmitButton>
      </Form>
    </Panel>
  );
}

function AccountList({ accounts }: { accounts: SavingsAccount[] }) {
  async function remove(id: number) {
    setData<Data>(KEY, (d) => ({ accounts: d.accounts.filter((a) => a.id !== id) }));
    try {
      await del(`${KEY}/${id}`);
    } finally {
      revalidate();
    }
  }

  if (accounts.length === 0) return <Empty>no savings accounts yet</Empty>;

  return (
    <div className="space-y-3">
      {accounts.map((a) => (
        <AccountCard key={a.id} account={a} onDelete={remove} />
      ))}
    </div>
  );
}

const MARKS = [1000, 5000, 10000, 25000];

const AccountCard = memo(function AccountCard({
  account: a,
  onDelete,
}: {
  account: SavingsAccount;
  onDelete: (id: number) => void;
}) {
  const months = monthsToTarget(a);
  const progress = a.target > 0 ? Math.min(100, (a.balance / a.target) * 100) : 0;

  return (
    <div className="bg-panel border border-border rounded-lg p-4 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-normal">{a.name}</h2>
            <span className="text-[10px] text-muted border border-border rounded px-2 py-0.5">
              {ACCOUNT_TYPES[a.type]}
            </span>
          </div>
          <div className="text-xs text-muted mt-1">
            {formatCurrency(a.monthly_contribution)}/month · {a.interest_rate.toFixed(2)}% annual interest
          </div>
        </div>
        <div className="text-left sm:text-right">
          <div className="text-xl text-green-400">{formatCurrency(a.balance)}</div>
          {a.target > 0 && <div className="text-xs text-muted">target {formatCurrency(a.target)}</div>}
        </div>
      </div>

      {a.target > 0 && (
        <div>
          <div className="h-2 rounded bg-bg overflow-hidden">
            <div className="h-full bg-green-400" style={{ width: `${progress}%` }} />
          </div>
          <div className="flex justify-between gap-2 text-[10px] text-muted mt-1">
            <span>{progress.toFixed(0)}% funded</span>
            <span>{months ? `about ${months} months to target` : "target reached"}</span>
          </div>
        </div>
      )}

      <Affordability account={a} />
      <FlagToggle accountId={a.id} flag="include_in_net" initial={!!a.include_in_net}>
        count toward net worth
      </FlagToggle>

      <div className="flex flex-col gap-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="text-muted">
          12-month forecast: <span className="text-green-400">{formatCurrency(project(a, 12))}</span>
        </div>
        <TextButton tone="danger" onClick={() => onDelete(a.id)}>
          delete account
        </TextButton>
      </div>
    </div>
  );
});

function Affordability({ account: a }: { account: SavingsAccount }) {
  const marks = a.target > 0 && !MARKS.includes(a.target) ? [...MARKS, a.target].sort((x, y) => x - y) : MARKS;
  const next = marks.find((m) => m > a.balance);

  return (
    <div className="border-t border-border pt-3">
      <FlagToggle accountId={a.id} flag="affordability_visible" initial={!!a.affordability_visible}>
        show affordability checks
      </FlagToggle>

      {a.affordability_visible ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {marks.map((mark) => {
            const reached = a.balance >= mark;
            const isNext = mark === next;
            return (
              <div
                key={mark}
                className={`rounded border p-2 ${
                  isNext
                    ? "border-accent bg-accent/10"
                    : reached
                      ? "border-green-400/40 bg-green-400/10"
                      : "border-border bg-bg"
                }`}
              >
                <div className="text-[10px] text-muted">{formatCurrency(mark)}</div>
                <div className={reached ? "text-green-400" : isNext ? "text-accent" : "text-muted"}>
                  {reached ? "reached" : `${formatCurrency(mark - a.balance)} to go`}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
