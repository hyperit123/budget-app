"use client";

import { useState } from "react";

type SavingsAffordabilityProps = {
  balance: number;
  target: number;
};

const defaultMarks = [1000, 5000, 10000, 25000];

export default function SavingsAffordability({ balance, target }: SavingsAffordabilityProps) {
  const [enabled, setEnabled] = useState(false);
  const marks = target > 0 && !defaultMarks.includes(target)
    ? [...defaultMarks, target].sort((a, b) => a - b)
    : defaultMarks;
  const nextMark = marks.find((mark) => mark > balance);

  return (
    <div className="border-t border-border pt-3">
      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          className="accent-accent"
        />
        show affordability checks
      </label>

      {enabled && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {marks.map((mark) => {
            const affordable = balance >= mark;
            const remaining = Math.max(0, mark - balance);
            const isNext = mark === nextMark;
            return (
              <div
                key={mark}
                className={`rounded border p-2 ${isNext
                  ? "border-accent bg-accent/10"
                  : affordable
                    ? "border-green-400/40 bg-green-400/10"
                    : "border-border bg-bg"
                }`}
              >
                <div className="text-[10px] text-muted">{mark.toLocaleString()} kr</div>
                <div className={affordable ? "text-green-400" : isNext ? "text-accent" : "text-muted"}>
                  {affordable ? "reached" : `${remaining.toFixed(2)} kr to go`}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
