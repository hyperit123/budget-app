"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { post } from "@/lib/api";
import { setAuthUser, useAuth } from "@/lib/auth";
import type { AuthUser } from "@/lib/types";
import PasswordInput from "./PasswordInput";
import { Form, SubmitButton } from "./ui";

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
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-panel border border-border rounded-lg p-6">
        <div className="text-accent text-sm tracking-widest mb-2">$ budget</div>
        <h1 className="text-xl mb-6">{signup ? "create an account" : "sign in"}</h1>

        <Form
          keepValues
          className="flex flex-col gap-3"
          onSubmit={async (v) => {
            const { user } = await post<{ user: AuthUser }>(signup ? "/api/signup" : "/api/login", v);
            setAuthUser(user);
            router.replace(destination);
          }}
        >
          <div>
            <label className="block text-xs text-muted mb-2" htmlFor="email">
              email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              autoFocus
              className="input px-3 py-2"
            />
          </div>
          <PasswordInput
            name="access_code"
            label={signup ? "choose an access code (min 6 chars)" : "access code"}
            autoComplete={signup ? "new-password" : "current-password"}
            required
            minLength={signup ? 6 : undefined}
          />
          {signup && <PasswordInput name="signup_code" label="invite code" required />}
          <SubmitButton busy={signup ? "creating…" : "unlocking…"}>{signup ? "create account" : "unlock"}</SubmitButton>
        </Form>

        <p className="mt-6 text-sm text-muted">
          {signup ? (
            <>
              have an account?{" "}
              <Link href="/login" className="text-accent hover:underline">
                sign in
              </Link>
            </>
          ) : (
            <>
              new here?{" "}
              <Link href="/signup" className="text-accent hover:underline">
                create an account
              </Link>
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
