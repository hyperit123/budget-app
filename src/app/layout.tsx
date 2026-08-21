import type { Metadata, Viewport } from "next";
import "./globals.css";
import Link from "next/link";
import { isAuthenticated } from "@/lib/auth";
import { login } from "./auth-actions";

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
  const authenticated = await isAuthenticated();

  return (
    <html lang="en">
      <body className="font-mono min-h-screen">
        {!authenticated ? (
          <main className="min-h-screen flex items-center justify-center px-4">
            <form action={login} className="w-full max-w-sm bg-panel border border-border rounded-lg p-6">
              <div className="text-accent text-sm tracking-widest mb-2">$ budget</div>     
              <h1 className="text-xl mb-6">enter password</h1>
              <label className="block text-xs text-muted mb-2" htmlFor="password">
                password
              </label>
              <input
                id="password"  
                name="password" 
                type="password" 
                autoComplete="current-password"
                required
                autoFocus
                className="w-full bg-background border border-border rounded px-3 py-2 mb-4 outline-none focus:border-accent"
              />
              <button type="submit" className="w-full bg-accent text-background rounded px-3 py-2 hover:opacity-90">
                unlock
              </button>
            </form>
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
            </nav>
          </header>
          <main className="py-8">{children}</main>
        </div>
        )}
      </body>
    </html>
  );
}
