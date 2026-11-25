"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { scheduleLiveRefresh, startLiveTimer, stopLiveTimer } from "@/lib/liveNotification";
import Brand from "./Brand";
import SideNav, { TabBar } from "./NavLinks";
import SignOutButton from "./SignOutButton";
import ThemeToggle from "./ThemeToggle";
import { PageSkeleton } from "./ui";

/** Sidebar + page around every signed-in page. Signed-out visitors are sent to /login. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const auth = useAuth(true);
  const name = auth.user?.email.split("@")[0] ?? "";
  const authed = auth.status === "authed";

  // Keep the live notification current: on opening the app, on coming back to it, and on the
  // chosen interval while it is open (the per-day figure changes at midnight and recurring items
  // post on their own). An unchanged notification is left alone.
  useEffect(() => {
    if (!authed) return;
    scheduleLiveRefresh(0);
    startLiveTimer();
    const onVisible = () => document.visibilityState === "visible" && scheduleLiveRefresh(0);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      stopLiveTimer();
    };
  }, [authed]);

  return (
    <div className="ground md:flex">
      {/* Stays put while the page beside it scrolls; phones use the tab bar instead. */}
      <aside className="elev-sm sticky top-3.5 my-3.5 ml-3.5 hidden h-[calc(100dvh-28px)] min-h-[560px] w-[248px] shrink-0 flex-col self-start rounded-2xl bg-surface px-3 pb-3 pt-[22px] md:flex">
        <Brand className="!text-2xl px-2.5" />
        <div className="mx-2.5 mb-2 mt-[30px] text-[11px] font-semibold uppercase tracking-[0.1em] text-n-500">Your budget</div>
        <SideNav signedIn={auth.status === "authed"} />
        <div className="flex-1" />
        <ThemeToggle labelled className="mx-1 mb-3 flex" />
        <div className="rule-top flex items-center gap-3 px-2.5 pt-3.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-800 font-semibold uppercase text-accent-100">
            {name.charAt(0)}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="text-[11.5px] text-n-500">Personal budget</span>
          </span>
          <SignOutButton compact />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-[1600px] px-5 pb-28 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 md:px-11 md:pb-14 md:pt-[34px]">
          {auth.status === "authed" ? children : <PageSkeleton />}
        </main>
      </div>
      <TabBar />
    </div>
  );
}
