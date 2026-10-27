"use client";

import { useRouter } from "next/navigation";
import { post } from "@/lib/api";
import { setAuthUser } from "@/lib/auth";
import { Icon } from "./ui";

export default function SignOutButton({ className = "" }: { className?: string }) {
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
    <button type="button" onClick={logout} className={`btn btn-ghost !text-n-500 hover:!text-accent ${className}`}>
      <Icon name="sign-out" />
      Sign out
    </button>
  );
}
