import type { Metadata, Viewport } from "next";
import "./globals.css";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { login, signup, logout } from "./auth-actions";
import PasswordInput from "@/components/PasswordInput";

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
          <header className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:py-6 border-b border-border">
            <span className="text-accent text-sm tracking-widest">$ budget</span>
            <nav className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted sm:gap-5 sm:text-sm">
              <Link href="/" className="hover:text-accent transition-colors">
                dashboard
              </Link>
              <Link href="/transactions" className="hover:text-accent transition-colors">
                transactions
              </Link>
              <Link href="/recurring" className="hover:text-accent transition-colors">
                recurring
              </Link>
              <Link href="/savings" className="hover:text-accent transition-colors">
                savings
              </Link>
              <Link href="/categories" className="hover:text-accent transition-colors">
                categories
              </Link>
              <Link href="/account" className="hover:text-accent transition-colors">
                account
              </Link>
              <form action={logout}>
                <button className="hover:text-accent transition-colors">sign out</button>
              </form>
            </nav>
          </header>
          <main className="py-8">{children}</main>
        </div>
        )}
      </body>
    </html>
  );
}
