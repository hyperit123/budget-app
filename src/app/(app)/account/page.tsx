"use client";

import { useRouter } from "next/navigation";
import { del, post } from "@/lib/api";
import { setAuthUser } from "@/lib/auth";
import { revalidate, useApi } from "@/lib/store";
import type { AccountInfo } from "@/lib/types";
import PasswordInput from "@/components/PasswordInput";
import { Form, Loaded, Panel, SubmitButton } from "@/components/ui";

export default function AccountPage() {
  const router = useRouter();
  const state = useApi<AccountInfo>("/api/account");

  return (
    <Loaded state={state}>
      {(info) => (
        <div className="space-y-8 max-w-md">
          <Panel title="account">
            <div className="text-sm">{info.email}</div>
            <div className="text-[10px] text-muted mt-1">created {info.created_at}</div>
          </Panel>

          <Panel title="clear old transactions">
            <p className="text-[11px] text-muted mb-3">
              You have {info.total} transactions, {info.old} of them older than 6 months. Deleting old ones keeps
              the list tidy. Savings deposits/withdrawals are never removed, and account balances are unaffected.
              This cannot be undone.
            </p>
            <Form
              keepValues
              className="flex items-end gap-2"
              onSubmit={async (v) => {
                await post("/api/transactions/prune", v);
                revalidate();
              }}
            >
              <label className="min-w-0 flex-1 text-[11px] text-muted">
                older than
                <select name="months" defaultValue="6" className="input mt-1">
                  <option value="3">3 months</option>
                  <option value="5">5 months</option>
                  <option value="6">6 months</option>
                  <option value="12">12 months</option>
                  <option value="24">24 months</option>
                </select>
              </label>
              <button
                type="submit"
                className="shrink-0 border border-border text-muted rounded px-3 py-2 text-sm hover:border-accent hover:text-accent transition-colors"
              >
                delete
              </button>
            </Form>
          </Panel>

          <section className="bg-panel border border-red-500/40 rounded-lg p-4">
            <h2 className="text-xs font-normal text-red-400 mb-2">danger zone</h2>
            <p className="text-[11px] text-muted mb-3">
              Deleting your account permanently removes your transactions, recurring items, savings accounts, your
              own categories, and settings. Shared categories stay. This cannot be undone.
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
                label="confirm with your access code"
                autoComplete="current-password"
                required
              />
              <SubmitButton variant="danger" busy="deleting…">
                delete my account
              </SubmitButton>
            </Form>
          </section>
        </div>
      )}
    </Loaded>
  );
}
