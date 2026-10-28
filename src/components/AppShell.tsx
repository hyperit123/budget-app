"use client";

import { useAuth } from "@/lib/auth";
import Brand from "./Brand";
import NavLinks, { TabBar } from "./NavLinks";
import SignOutButton from "./SignOutButton";
import ThemeToggle from "./ThemeToggle";
import { PageSkeleton } from "./ui";

/** Header + navigation around every signed-in page. Signed-out visitors are sent to /login. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const auth = useAuth(true);

  return (
    <div className="ground">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <header className="hidden items-center gap-6 py-[18px] sm:flex">
          <Brand className="mr-auto" />
          <NavLinks className="flex gap-6" />
          <ThemeToggle />
          <SignOutButton className="-mr-2" />
        </header>
        <main className="pb-28 pt-[max(1rem,env(safe-area-inset-top))] sm:pb-12 sm:pt-7">
          {auth.status === "authed" ? children : <PageSkeleton />}
        </main>
      </div>
      <TabBar />
    </div>
  );
}
