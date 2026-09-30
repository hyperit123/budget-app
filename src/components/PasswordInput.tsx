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
    <div>
      {label && (
        <label htmlFor={id} className="block text-xs text-muted mb-2">
          {label}
        </label>
      )}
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
          className="absolute right-1 top-1/2 flex h-10 -translate-y-1/2 items-center px-2 text-[10px] uppercase tracking-wide text-muted hover:text-accent"
          aria-label={show ? "hide code" : "show code"}
        >
          {show ? "hide" : "show"}
        </button>
      </div>
    </div>
  );
}
