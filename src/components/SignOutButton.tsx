"use client";

import { useRouter } from "next/navigation";
import { post } from "@/lib/api";
import { setAuthUser } from "@/lib/auth";
import { Icon } from "./ui";

/** `compact` shows just the icon, for the sidebar footer. */
export default function SignOutButton({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const router = useRouter();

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
    <button
      type="button"
      onClick={logout}
      aria-label={compact ? "Sign out" : undefined}
      title={compact ? "Sign out" : undefined}
      className={`btn btn-ghost !text-n-500 hover:!text-accent ${compact ? "btn-icon !text-[19px]" : ""} ${className}`}
    >
      <Icon name="sign-out" />
      {!compact && "Sign out"}
    </button>
  );
}
