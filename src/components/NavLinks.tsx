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
      className={`flex flex-wrap gap-2 text-sm text-muted sm:gap-5 ${className}`}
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
