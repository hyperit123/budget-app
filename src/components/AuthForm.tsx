"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { post } from "@/lib/api";
import { setAuthUser, useAuth } from "@/lib/auth";
import type { AuthUser } from "@/lib/types";
import PasswordInput from "./PasswordInput";
import Brand from "./Brand";
import ThemeToggle from "./ThemeToggle";
import { Field, Form, SubmitButton } from "./ui";

function AuthCard({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const auth = useAuth();
  const signup = mode === "signup";

  // Only ever send people back to a page on this site.
  const next = params.get("next");
  const destination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  useEffect(() => {
    if (auth.status === "authed") router.replace(destination);
  }, [auth.status, destination, router]);

  return (
    <main className="ground ground-auth relative grid place-items-center px-5 py-12">
      <ThemeToggle className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))]" />
      <div className="card elev-md w-full max-w-[380px] gap-[18px] px-7 pb-6 pt-7">
        <Brand className="!mr-0 !text-base" />
        <h3 className="m-0 text-[25px]">{signup ? "Create an account" : "Sign in"}</h3>

        <Form
          keepValues
          className="flex flex-col gap-3"
          onSubmit={async (v) => {
            const { user } = await post<{ user: AuthUser }>(signup ? "/api/signup" : "/api/login", v);
            setAuthUser(user);
            router.replace(destination);
          }}
        >
          <Field label="Email">
            <input
              name="email"
              type="email"
              autoComplete="username"
              placeholder="you@example.com"
              required
              autoFocus
              className="input"
            />
          </Field>
          <PasswordInput
            name="access_code"
            label={signup ? "Choose an access code (min 6 chars)" : "Access code"}
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={signup ? 6 : undefined}
          />
          {signup && <PasswordInput name="signup_code" label="Invite code" required />}
          <SubmitButton
            icon={signup ? "user-plus" : "sign-in"}
            busy={signup ? "Creating…" : "Unlocking…"}
            className="btn-block !min-h-[38px]"
          >
            {signup ? "Create account" : "Sign in"}
          </SubmitButton>
        </Form>

        <p className="m-0 text-[13px] text-n-400">
          {signup ? (
            <>
              Have an account? <Link href="/login">Sign in</Link>
            </>
          ) : (
            <>
              New here? <Link href="/signup">Create an account</Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  return (
    <Suspense>
      <AuthCard mode={mode} />
    </Suspense>
  );
}
