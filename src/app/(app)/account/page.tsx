"use client";

import { useRouter } from "next/navigation";
import { del, post } from "@/lib/api";
import { setAuthUser } from "@/lib/auth";
import { revalidate, useApi } from "@/lib/store";
import type { AccountInfo } from "@/lib/types";
import LiveNotificationSettings from "@/components/LiveNotificationSettings";
import { MoreTabs } from "@/components/NavLinks";
import PasswordInput from "@/components/PasswordInput";
import SignOutButton from "@/components/SignOutButton";
import ThemeToggle from "@/components/ThemeToggle";
import { Field, Form, Loaded, PageHeader, SubmitButton } from "@/components/ui";

/** "2026-09-04 08:12:00" -> "4 Sep 2026". */
function since(createdAt: string) {
  const [year, month, day] = createdAt.slice(0, 10).split("-").map(Number);
  if (!year) return createdAt;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function AccountPage() {
  const router = useRouter();
  const state = useApi<AccountInfo>("/api/account");

  return (
    <div className="flex max-w-[560px] flex-col gap-6 sm:gap-7">
      <MoreTabs />
      <PageHeader title="Account" />
      <Loaded state={state}>
        {(info) => (
          <>
            <div className="flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-800 text-[17px] uppercase text-accent-100 sm:h-10 sm:w-10 sm:text-base"
              >
                {info.email.charAt(0)}
              </span>
              <div className="min-w-0">
                <div className="truncate text-base">{info.email}</div>
                <div className="text-xs text-n-500">Member since {since(info.created_at)}</div>
              </div>
              <ThemeToggle className="ml-auto md:hidden" />
              <SignOutButton className="md:hidden" />
            </div>

            <LiveNotificationSettings />

            <div className="card elev-sm gap-3 px-4 py-[18px] sm:px-5">
              <div className="card-title">Clear old transactions</div>
              <p className="card-body [text-wrap:pretty]">
                You have {info.total} transactions, {info.old} of them older than 6 months. Savings deposits and
                withdrawals are never removed, and account balances are unaffected. This can&apos;t be undone.
              </p>
              <Form
                keepValues
                className="flex items-end gap-2.5"
                onSubmit={async (v) => {
                  await post("/api/transactions/prune", v);
                  revalidate();
                }}
              >
                <Field label="Older than" className="flex-1">
                  <select name="months" defaultValue="6" className="input">
                    <option value="3">3 months</option>
                    <option value="5">5 months</option>
                    <option value="6">6 months</option>
                    <option value="12">12 months</option>
                    <option value="24">24 months</option>
                  </select>
                </Field>
                <SubmitButton variant="secondary" icon="broom" busy="Deleting…">
                  Delete
                </SubmitButton>
              </Form>
            </div>

            <section
              className="card gap-3 bg-transparent px-4 py-[18px] sm:px-5"
              style={{ boxShadow: "inset 0 0 0 1px var(--color-neutral-700)" }}
            >
              <div className="card-kicker !text-n-400">Danger zone</div>
              <div className="card-title">Delete account</div>
              <p className="card-body [text-wrap:pretty]">
                Permanently removes your transactions, recurring items, savings accounts, your own categories and
                settings. Shared categories stay.
              </p>
              <Form
                keepValues
                className="flex flex-col gap-3"
                onSubmit={async (v) => {
                  await del("/api/account", v);
                  setAuthUser(null);
                  router.replace("/login");
                }}
              >
                <PasswordInput
                  name="access_code"
                  label="Confirm with your password"
                  autoComplete="current-password"
                  required
                />
                <SubmitButton variant="danger" icon="warning" busy="Deleting…" className="self-start">
                  Delete my account
                </SubmitButton>
              </Form>
            </section>
          </>
        )}
      </Loaded>
    </div>
  );
}
