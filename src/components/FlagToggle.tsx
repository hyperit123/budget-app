"use client";

import { useState } from "react";
import { patch } from "@/lib/api";
import { revalidate } from "@/lib/store";

/** A checkbox that flips one flag on a savings account, updating at once and rolling back if the save fails. */
export default function FlagToggle({
  accountId,
  flag,
  initial,
  onChange,
  children,
}: {
  accountId: number;
  flag: "affordability_visible" | "include_in_net" | "add_to_net" | "add_to_net_all";
  initial: boolean;
  /** Told the new value straight away, so the card can show or hide what depends on it. */
  onChange?: (on: boolean) => void;
  children: React.ReactNode;
}) {
  const [on, setOn] = useState(initial);

  async function change(next: boolean) {
    setOn(next);
    onChange?.(next);
    try {
      await patch(`/api/savings/${accountId}`, { [flag]: next });
    } catch {
      setOn(!next);
      onChange?.(!next);
    }
    revalidate();
  }

  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-n-400 sm:min-h-0 sm:gap-2">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => void change(e.target.checked)}
        className="check h-5 w-5 shrink-0 sm:h-[15px] sm:w-[15px]"
      />
      {children}
    </label>
  );
}
