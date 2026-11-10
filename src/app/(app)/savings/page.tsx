"use client";

import { memo, useState } from "react";
import { del, patch, post } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { revalidate, setData, useApi } from "@/lib/store";
import type { SavingsAccount, SavingsType } from "@/lib/types";
import FlagToggle from "@/components/FlagToggle";
import { Empty, Field, Form, Icon, Loaded, PageHeader, SubmitButton, TextButton } from "@/components/ui";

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
  const [adding, setAdding] = useState(false);

  return (
    <Loaded state={state}>
      {({ accounts }) => {
        const balance = accounts.reduce((s, a) => s + a.balance, 0);
        const monthly = accounts.reduce((s, a) => s + a.monthly_contribution, 0);
        const forecast = accounts.reduce((s, a) => s + project(a, 12), 0);
        const netWorth = accounts.reduce((s, a) => s + (a.include_in_net ? a.balance : 0), 0);

        return (
          <div className="flex flex-col gap-6 sm:gap-7">
            <PageHeader title="Savings">
              <button type="button" className="btn btn-primary" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
                <Icon name={adding ? "x" : "plus"} />
                <span className="hidden sm:inline">New account</span>
                <span className="sm:hidden">{adding ? "Close" : "New"}</span>
              </button>
            </PageHeader>

            <div className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
              <Summary label="Saved now" value={balance} />
              <Summary label="Monthly planned" value={monthly} />
              <Summary label="12-month forecast" value={forecast} />
              <Summary label="Net worth" value={netWorth} />
            </div>

            {adding && <NewAccountForm onDone={() => setAdding(false)} />}
            <AccountList accounts={accounts} />
          </div>
        );
      }}
    </Loaded>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-n-500">{label}</div>
      <div className="mt-0.5 text-2xl font-medium tracking-[-0.02em] sm:text-[26px]">{formatCurrency(value)}</div>
    </div>
  );
}

function NewAccountForm({ onDone }: { onDone: () => void }) {
  const number = (name: string, label: string) => (
    <Field label={label}>
      <input name={name} type="number" min="0" step="0.01" className="input" defaultValue="0" />
    </Field>
  );

  return (
    <Form
      className="card elev-md gap-3 p-4 sm:px-[18px]"
      onSubmit={async (v) => {
        await post(KEY, v);
        revalidate();
        onDone();
      }}
    >
      <div className="card-title">New savings account</div>
      <div className="grid grid-cols-2 items-end gap-2.5 lg:grid-cols-6">
        <Field label="Name" className="col-span-2 lg:col-span-1">
          <input name="name" required className="input" placeholder="e.g. rainy day" />
        </Field>
        <Field label="Account type" className="col-span-2 lg:col-span-1">
          <select name="type" className="input" defaultValue="general">
            {Object.entries(ACCOUNT_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {number("balance", "Starting balance")}
        {number("target", "Target")}
        {number("monthly_contribution", "Monthly saving")}
        {number("interest_rate", "Annual interest %")}
      </div>
      <div className="flex gap-2">
        <SubmitButton>Add account</SubmitButton>
        <button type="button" className="btn btn-secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
    </Form>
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

  if (accounts.length === 0) return <Empty>No savings accounts yet.</Empty>;

  return (
    <div className="flex flex-col gap-3">
      {accounts.map((a) => (
        <AccountCard key={a.id} account={a} onDelete={remove} />
      ))}
    </div>
  );
}

const MARKS = [1000, 5000, 10000, 25000];

/** 5 000 -> "5k". */
const short = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));

const AccountCard = memo(function AccountCard({
  account: a,
  onDelete,
}: {
  account: SavingsAccount;
  onDelete: (id: number) => void;
}) {
  const [afford, setAfford] = useState(!!a.affordability_visible);
  const [addToNet, setAddToNet] = useState(!!a.add_to_net);
  const months = monthsToTarget(a);
  const progress = a.target > 0 ? Math.min(100, (a.balance / a.target) * 100) : 0;

  return (
    <div className="card elev-sm gap-4 p-4 sm:px-5 sm:py-[18px]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 sm:mr-auto">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="card-title">{a.name}</span>
            <span className="tag tag-neutral">{ACCOUNT_TYPES[a.type]}</span>
          </div>
          <div className="card-meta mt-1">
            {formatCurrency(a.monthly_contribution)}/month · {a.interest_rate.toFixed(2)}% annual interest
          </div>
        </div>
        <div className="sm:text-right">
          <div className="text-2xl font-medium leading-[1.1] tracking-[-0.02em] sm:text-[26px]">
            {formatCurrency(a.balance)}
          </div>
          {a.target > 0 && <div className="card-meta sm:justify-end">of {formatCurrency(a.target)}</div>}
        </div>
      </div>

      {(a.target > 0 || afford) && (
        <div>
          <ProgressLine account={a} progress={progress} marks={afford} />
          <div className="mt-2 flex justify-between gap-2 text-xs text-n-500">
            {a.target > 0 ? (
              <>
                <span>{progress.toFixed(0)}% funded</span>
                <span>
                  {months
                    ? `about ${months} months to target`
                    : a.balance >= a.target
                      ? "target reached"
                      : "add a monthly saving to estimate"}
                </span>
              </>
            ) : (
              <span>No target set. Add one to see how far along you are.</span>
            )}
          </div>
        </div>
      )}

      <div className="rule-top flex flex-col gap-1 pt-3 text-[13px] text-n-400 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-3">
        <FlagToggle accountId={a.id} flag="affordability_visible" initial={afford} onChange={setAfford}>
          Show affordability checks
        </FlagToggle>
        <FlagToggle accountId={a.id} flag="include_in_net" initial={!!a.include_in_net}>
          Count toward net worth
        </FlagToggle>
        <FlagToggle accountId={a.id} flag="add_to_net" initial={addToNet} onChange={setAddToNet}>
          Add to net available
        </FlagToggle>
        {addToNet && <NetAmount account={a} />}
        <span className="sm:ml-auto">
          12-month forecast <span className="text-accent-300">{formatCurrency(project(a, 12))}</span>
        </span>
        <TextButton tone="danger" icon="trash" onClick={() => onDelete(a.id)}>
          Delete
        </TextButton>
      </div>
    </div>
  );
});

/**
 * How much of the balance counts toward net available (and so the daily amount): all of it, or
 * everything above the amount the user wants left in savings.
 */
function NetAmount({ account: a }: { account: SavingsAccount }) {
  const [all, setAll] = useState(!!a.add_to_net_all);
  const [keep, setKeep] = useState(a.add_to_net_keep ? String(a.add_to_net_keep) : "");
  const adds = all ? a.balance : Math.max(0, a.balance - (Number(keep) || 0));

  async function save(value: string) {
    const n = Math.max(0, Number(value) || 0);
    setKeep(value === "" ? "" : String(n));
    try {
      await patch(`${KEY}/${a.id}`, { add_to_net_keep: n });
    } finally {
      revalidate();
    }
  }

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-7 sm:pl-0">
      <FlagToggle accountId={a.id} flag="add_to_net_all" initial={all} onChange={setAll}>
        All
      </FlagToggle>
      {!all && (
        <span className="flex items-center gap-1.5">
          <span className="text-xs text-n-500">Leave</span>
          <input
            className="input !min-h-[30px] w-24 !px-2 !py-[3px] !text-[13px]"
            type="number"
            min="0"
            value={keep}
            placeholder="0"
            aria-label={`Amount to leave in ${a.name}`}
            onChange={(e) => setKeep(e.target.value)}
            onBlur={(e) => void save(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        </span>
      )}
      <span className="text-xs text-n-500">adds {formatCurrency(adds)}</span>
    </span>
  );
}

/**
 * The progress line. With affordability checks on it is split into steps at the marks (1k, 5k, ...):
 * each step fills in turn and the glow sits at the leading edge. Off, it is one plain bar.
 */
function ProgressLine({ account: a, progress, marks }: { account: SavingsAccount; progress: number; marks: boolean }) {
  // Without a target the steps run up to the highest mark.
  const top = a.target > 0 ? a.target : MARKS[MARKS.length - 1];
  const list = (!MARKS.includes(top) ? [...MARKS, top].sort((x, y) => x - y) : MARKS).filter((m) => m <= top);
  const next = list.find((m) => m > a.balance);
  const steps = list.map((end, i) => {
    const start = i === 0 ? 0 : list[i - 1];
    return { start, end, fill: Math.min(1, Math.max(0, (a.balance - start) / (end - start))) };
  });
  // The step the glow sits on: the one being filled, or the last once the target is reached.
  const leading = steps.findIndex((st) => st.fill < 1);
  const glowAt = leading === -1 ? steps.length - 1 : leading;

  return (
    <>
      <div
        role="progressbar"
        aria-label={`${a.name} funded`}
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={marks ? "relative flex gap-[3px]" : "relative h-1 rounded-sm bg-n-900"}
      >
        {marks ? (
          steps.map((st, i) => (
            <div
              key={st.end}
              className="relative h-[5px] min-w-0 rounded-sm bg-n-800"
              style={{ flex: `${st.end - st.start} 1 0` }}
            >
              {st.fill > 0 && (
                <div
                  className="absolute inset-y-0 left-0 rounded-sm bg-accent"
                  style={{
                    width: `${st.fill * 100}%`,
                    boxShadow: i === glowAt ? "0 0 12px var(--color-accent)" : undefined,
                  }}
                />
              )}
            </div>
          ))
        ) : (
          <div className="absolute inset-y-0 left-0 rounded-sm bg-accent" style={{ width: `${progress}%` }} />
        )}
        {marks &&
          list.map((m) => (
            <div
              key={m}
              className="pointer-events-none absolute -top-[5px] h-3.5 w-0.5 -translate-x-1/2 rounded-[1px]"
              style={{ left: `${(m / top) * 100}%`, background: markColor(a, m, next) }}
            />
          ))}
      </div>
      {marks && (
        <div className="relative mt-2 h-[30px]">
          {list.map((m) => {
            const at = (m / top) * 100;
            // Labels near either end lean inwards so they stay inside the card.
            const shift = at > 90 ? "-100%" : at < 6 ? "0" : "-50%";
            return (
              <div
                key={m}
                className="absolute whitespace-nowrap text-[11px] leading-[1.3]"
                style={{
                  left: `${at}%`,
                  transform: `translateX(${shift})`,
                  textAlign: at > 90 ? "right" : at < 6 ? "left" : "center",
                  color: markColor(a, m, next),
                }}
              >
                <div>{short(m)}</div>
                {a.balance >= m && (
                  <div>
                    {/* The word is dropped on phones, where neighbouring labels would collide. */}
                    <span className="hidden sm:inline">reached</span>
                  </div>
                )}
                {m === next && <div>{formatCurrency(m - a.balance)} to go</div>}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function markColor(a: SavingsAccount, mark: number, next: number | undefined) {
  if (a.balance >= mark) return "var(--color-neutral-200)";
  return mark === next ? "var(--color-accent-400)" : "var(--color-neutral-500)";
}
