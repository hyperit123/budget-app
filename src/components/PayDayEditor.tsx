"use client";

import { useState } from "react";
import { ordinal } from "@/lib/format";
import { Form, Icon, SubmitButton } from "@/components/ui";

/**
 * The pay day as one quiet line ("Pay day the 12th · Change") that opens into a small form,
 * instead of an input and a Save button that are always on show.
 */
export default function PayDayEditor({
  payday,
  onSave,
  className = "",
}: {
  payday: number;
  onSave: (day: number) => Promise<unknown>;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <div className={`flex items-center justify-between gap-2 text-[13px] ${className}`}>
        <span className="text-n-500">
          Pay day <b className="font-semibold text-ink">the {ordinal(payday)}</b>
        </span>
        <button type="button" onClick={() => setEditing(true)} className="btn btn-ghost !min-h-0 !px-2 !py-1 text-xs">
          <Icon name="pencil-simple" />
          Change
        </button>
      </div>
    );
  }

  return (
    <Form
      keepValues
      className={`flex items-center gap-2 ${className}`}
      onSubmit={async (v) => {
        await onSave(Number(v.payday_of_month));
        setEditing(false);
      }}
    >
      <label htmlFor="payday_of_month" className="mr-auto min-w-0 text-[13px] text-n-500">
        Pay day of month
      </label>
      <input
        id="payday_of_month"
        name="payday_of_month"
        type="number"
        min="1"
        max="28"
        defaultValue={payday}
        autoFocus
        className="input !min-h-9 w-16 !px-2.5"
      />
      <SubmitButton variant="secondary" className="!min-h-9 shrink-0 whitespace-nowrap !px-3.5">
        Save
      </SubmitButton>
      <button
        type="button"
        onClick={() => setEditing(false)}
        aria-label="Cancel"
        title="Cancel"
        className="btn btn-ghost !min-h-9 shrink-0 !px-2"
      >
        <Icon name="x" />
      </button>
    </Form>
  );
}
