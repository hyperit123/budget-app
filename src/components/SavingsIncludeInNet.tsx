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
    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
      <input
        type="checkbox"
        checked={included}
        onChange={async (event) => {
          const nextValue = event.target.checked;
          setIncluded(nextValue);
          await toggleSavingsIncludeInNet(accountId, nextValue);
          router.refresh();
        }}
        className="accent-accent"
      />
      count toward net worth
    </label>
  );
}
