"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toggleSavingsIncludeInNet } from "@/app/actions";

type SavingsIncludeInNetProps = {
  accountId: number;
  initiallyIncluded: boolean;
};

export default function SavingsIncludeInNet({
  accountId,
  initiallyIncluded,
}: SavingsIncludeInNetProps) {
  const router = useRouter();
  const [included, setIncluded] = useState(initiallyIncluded);

  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-xs text-muted sm:min-h-0 sm:gap-2">
      <input
        type="checkbox"
        checked={included}
        onChange={async (event) => {
          const nextValue = event.target.checked;
          setIncluded(nextValue);
          await toggleSavingsIncludeInNet(accountId, nextValue);
          router.refresh();
        }}
        className="h-5 w-5 shrink-0 accent-accent sm:h-4 sm:w-4"
      />
      count toward net worth
    </label>
  );
}
