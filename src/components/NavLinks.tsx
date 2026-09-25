"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "dashboard" },
  { href: "/transactions", label: "transactions" },
  { href: "/recurring", label: "recurring" },
  { href: "/savings", label: "savings" },
  { href: "/categories", label: "categories" },
  { href: "/account", label: "account" },
];

export default function NavLinks({ className = "" }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav
      className={`-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 text-sm text-muted [scrollbar-width:none] sm:mx-0 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 ${className}`}
    >
      {links.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap rounded border px-3 py-2 transition-colors hover:text-accent sm:border-0 sm:p-0 ${
              active ? "border-accent/60 bg-accent/10 text-accent sm:bg-transparent" : "border-border"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
