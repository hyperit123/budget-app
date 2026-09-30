"use client";

import { useState } from "react";
import { patch } from "@/lib/api";
import { revalidate } from "@/lib/store";

/** A checkbox that flips one flag on a savings account, updating at once and rolling back if the save fails. */
export default function FlagToggle({
  accountId,
  flag,
  initial,
  children,
}: {
  accountId: number;
  flag: "affordability_visible" | "include_in_net";
  initial: boolean;
  children: React.ReactNode;
}) {
  const [on, setOn] = useState(initial);

  async function change(next: boolean) {
    setOn(next);
    try {
      await patch(`/api/savings/${accountId}`, { [flag]: next });
    } catch {
      setOn(!next);
    }
    revalidate();
  }

  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-xs text-muted sm:min-h-0 sm:gap-2">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => void change(e.target.checked)}
        className="h-5 w-5 shrink-0 accent-accent sm:h-4 sm:w-4"
      />
      {children}
    </label>
  );
}
