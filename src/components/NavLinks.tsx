"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./ui";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/recurring", label: "Recurring" },
  { href: "/savings", label: "Savings" },
  { href: "/categories", label: "Categories" },
  { href: "/account", label: "Account" },
];

const tabs = [
  { href: "/", label: "Home", icon: "house", match: ["/"] },
  { href: "/transactions", label: "Activity", icon: "list-bullets", match: ["/transactions"] },
  { href: "/recurring", label: "Recurring", icon: "repeat", match: ["/recurring"] },
  { href: "/savings", label: "Savings", icon: "piggy-bank", match: ["/savings"] },
  { href: "/categories", label: "More", icon: "dots-three-outline", match: ["/categories", "/account"] },
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/** The header links, shown from tablet width up. */
export default function NavLinks({ className = "" }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav className={`nav !p-0 ${className}`} aria-label="Main">
      {links.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href) ? "page" : undefined}
          className="whitespace-nowrap"
        >
          {label}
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
      className="rule-top fixed inset-x-0 bottom-0 z-20 flex bg-[color-mix(in_srgb,var(--color-bg)_80%,transparent)] px-1.5 backdrop-blur-md pt-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:hidden"
    >
      {tabs.map(({ href, label, icon, match }) => {
        const active = match.some((m) => isActive(pathname, m));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[50px] flex-1 flex-col items-center justify-center gap-[3px] text-[11px] no-underline ${
              active ? "text-accent" : "text-n-500"
            }`}
          >
            <Icon name={icon} className={`text-[22px] ${active ? "[text-shadow:0_0_12px_var(--color-accent)]" : ""}`} />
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
    <div className="flex gap-1 rounded-lg bg-n-900 p-1 sm:hidden">
      {items.map(({ href, label }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-10 flex-1 items-center justify-center rounded-[5px] text-sm no-underline ${
              active ? "bg-surface text-accent shadow-[var(--shadow-sm)]" : "text-n-400"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
