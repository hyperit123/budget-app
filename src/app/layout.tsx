import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSessionUser } from "@/lib/auth";
import { login, signup, logout } from "./auth-actions";
import PasswordInput from "@/components/PasswordInput";
import NavLinks from "@/components/NavLinks";

export const metadata: Metadata = {
  title: "Budget",
  description: "Personal budget tracker",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const authenticated = (await getSessionUser()) !== null;

  return (
    <html lang="en">
      <body className="font-mono min-h-screen">
        {!authenticated ? (
          <main className="min-h-screen flex items-center justify-center px-4">
            <div className="w-full max-w-sm bg-panel border border-border rounded-lg p-6">
              <div className="text-accent text-sm tracking-widest mb-2">$ budget</div>
              <h1 className="text-xl mb-6">sign in</h1>
              <form action={login} className="flex flex-col gap-3">
                <div>
                  <label className="block text-xs text-muted mb-2" htmlFor="email">email</label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    autoFocus
                    className="w-full bg-bg text-gray-100 border border-border rounded px-3 py-2 outline-none focus:border-accent"
                  />
                </div>
                <PasswordInput
                  name="access_code"
                  label="access code"
                  autoComplete="current-password"
                  required
                />
                <button type="submit" className="w-full bg-accent text-bg rounded px-3 py-2 hover:opacity-90">
                  unlock
                </button>
              </form>

              <details className="mt-6 text-sm">
                <summary className="cursor-pointer text-muted hover:text-accent">create an account</summary>
                <form action={signup} className="flex flex-col gap-3 mt-3">
                  <input name="email" type="email" placeholder="email" required
                    className="w-full bg-bg text-gray-100 border border-border rounded px-3 py-2 outline-none focus:border-accent" />
                  <PasswordInput
                    name="access_code"
                    placeholder="choose an access code (min 6 chars)"
                    autoComplete="new-password"
                    required
                    minLength={6}
                  />
                  <PasswordInput name="signup_code" placeholder="invite code" required />
                  <button type="submit" className="w-full border border-accent text-accent rounded px-3 py-2 hover:bg-accent hover:text-bg">
                    create account
                  </button>
                </form>
              </details>
            </div>
          </main>
        ) : (
        <div className="max-w-4xl mx-auto px-4">
          <header className="flex flex-wrap items-center justify-between gap-y-3 py-4 border-b border-border sm:flex-nowrap sm:py-6">
            <span className="text-accent text-sm tracking-widest">$ budget</span>
            <NavLinks className="order-last w-full sm:order-none sm:ml-auto sm:w-auto" />
            <form action={logout} className="sm:ml-5">
              <button className="min-h-[44px] px-2 -mr-2 text-sm text-muted hover:text-accent transition-colors sm:min-h-0 sm:p-0 sm:mr-0">
                sign out
              </button>
            </form>
          </header>
          <main className="py-6 sm:py-8">{children}</main>
        </div>
        )}
      </body>
    </html>
  );
}
