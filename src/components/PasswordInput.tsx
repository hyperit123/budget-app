"use client";

import { useId, useState } from "react";

export default function PasswordInput({
  name,
  placeholder,
  label,
  autoComplete,
  required,
  minLength,
}: {
  name: string;
  placeholder?: string;
  label?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
}) {
  const [show, setShow] = useState(false);
  const id = useId();

  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}</label>}
      <div className="relative">
        <input
          id={id}
          name={name}
          type={show ? "text" : "password"}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          className="input pr-16"
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="btn btn-ghost absolute right-1 top-1/2 -translate-y-1/2 !text-xs"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
