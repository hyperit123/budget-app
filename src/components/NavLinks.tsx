"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { payPeriod, todayLocal } from "@/lib/format";
import { useApi } from "@/lib/store";
import type { RecurringData } from "@/lib/types";
import { Icon } from "./ui";

const links = [
  { href: "/", label: "Dashboard", icon: "squares-four" },
  { href: "/transactions", label: "Transactions", icon: "list-bullets" },
  { href: "/recurring", label: "Recurring", icon: "repeat" },
  { href: "/savings", label: "Savings", icon: "piggy-bank" },
  { href: "/food", label: "Food", icon: "fork-knife" },
  { href: "/categories", label: "Categories", icon: "tag" },
  { href: "/account", label: "Account", icon: "user" },
];

const tabs = [
  { href: "/", label: "Home", icon: "house", match: ["/"] },
  { href: "/transactions", label: "Activity", icon: "list-bullets", match: ["/transactions"] },
  { href: "/recurring", label: "Recurring", icon: "repeat", match: ["/recurring"] },
  { href: "/savings", label: "Savings", icon: "piggy-bank", match: ["/savings"] },
  { href: "/food", label: "Food", icon: "fork-knife", match: ["/food"] },
  { href: "/categories", label: "More", icon: "dots-three-outline", match: ["/categories", "/account"] },
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/**
 * How many recurring items are still due before the next pay day. It reads the
 * same cached list as the Recurring page, so paying or pausing updates it at once.
 */
function DueBadge() {
  const { data } = useApi<RecurringData>("/api/recurring");
  if (!data) return null;
  const end = todayLocal(payPeriod(data.payday).end);
  const due = data.items.filter((r) => r.active && r.next_due < end).length;
  if (due === 0) return null;
  return <span className="ml-auto rounded-full bg-spend-800 px-2 py-px text-[11.5px] font-semibold text-spend-100">{due} due</span>;
}

/** The sidebar links, shown from tablet width up. `signedIn` gates the request behind the due badge. */
export default function SideNav({ className = "", signedIn = false }: { className?: string; signedIn?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className={`flex flex-col gap-0.5 ${className}`} aria-label="Main">
      {links.map(({ href, label, icon }) => (
        <Link key={href} href={href} aria-current={isActive(pathname, href) ? "page" : undefined} className="side-link">
          <Icon name={icon} />
          {label}
          {signedIn && href === "/recurring" && <DueBadge />}
        </Link>
      ))}
    </nav>
  );
}

/** The phone tab bar, pinned to the bottom of the screen. */
export function TabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface px-1.5 pt-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {tabs.map(({ href, label, icon, match }) => {
        const active = match.some((m) => isActive(pathname, m));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[50px] flex-1 flex-col items-center justify-center gap-[3px] text-[11px] no-underline ${
              active ? "font-semibold text-accent-300" : "text-n-500"
            }`}
          >
            <Icon name={icon} className="text-[22px]" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Categories / Account switch shown on phones, where both live under "More". */
export function MoreTabs() {
  const pathname = usePathname();
  const items = [
    { href: "/categories", label: "Categories" },
    { href: "/account", label: "Account" },
  ];

  return (
    <div className="seg flex md:hidden">
      {items.map(({ href, label }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`seg-opt min-h-10 flex-1 !text-sm no-underline ${active ? "" : "text-n-400"}`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
