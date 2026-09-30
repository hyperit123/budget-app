"use client";

import { useRouter } from "next/navigation";
import { post } from "@/lib/api";
import { setAuthUser, useAuth } from "@/lib/auth";
import NavLinks from "./NavLinks";
import { PageSkeleton } from "./ui";

/** Header + navigation around every signed-in page. Signed-out visitors are sent to /login. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const auth = useAuth(true);

  async function logout() {
    try {
      await post("/api/logout");
    } catch {
      /* the cookie may already be gone; drop the session locally either way */
    }
    setAuthUser(null);
    router.replace("/login");
  }

  return (
    <div className="max-w-4xl mx-auto px-4">
      <header className="flex flex-wrap items-center justify-between gap-y-3 py-4 border-b border-border sm:flex-nowrap sm:py-6">
        <span className="text-accent text-sm tracking-widest">$ budget</span>
        <NavLinks className="order-last w-full sm:order-none sm:ml-auto sm:w-auto" />
        <button
          onClick={logout}
          className="min-h-[44px] px-2 -mr-2 text-sm text-muted hover:text-accent transition-colors sm:ml-5 sm:min-h-0 sm:p-0 sm:mr-0"
        >
          sign out
        </button>
      </header>
      <main className="py-6 sm:py-8">{auth.status === "authed" ? children : <PageSkeleton />}</main>
    </div>
  );
}
