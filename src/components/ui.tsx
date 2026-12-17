"use client";

import { createContext, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { useAction } from "@/lib/hooks";

/** A Phosphor icon (see https://phosphoricons.com), e.g. <Icon name="plus" />. */
export function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <i aria-hidden="true" className={`ph ph-${name} ${className}`} />;
}

/** Page title with an optional line under it and an action (a button) on the right. */
export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="mr-auto min-w-0">
        <h3 className="m-0 text-[28px] sm:text-[30px]">{title}</h3>
        {subtitle && <p className="m-0 mt-1.5 text-sm text-n-400">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Panel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card elev-sm min-w-0 gap-3.5 p-4 sm:px-[18px] ${className}`}>
      {title && <div className="card-title">{title}</div>}
      {children}
    </section>
  );
}

/**
 * A small label over a figure, with an optional icon and a line of detail underneath.
 * `tone` colours the icon chip (money in or out); `accent` fills the whole card with the
 * accent colour, for the one figure the page leads with.
 */
export function StatCard({
  label,
  value,
  meta,
  icon,
  tone,
  accent = false,
  breakdown,
  children,
  className = "",
}: {
  label: string;
  value: string;
  meta?: string;
  icon?: string;
  tone?: "income" | "spend";
  accent?: boolean;
  className?: string;
  /** Rows that add up to the value, shown under it. */
  breakdown?: { label: string; value: string; sub?: boolean }[];
  children?: ReactNode;
}) {
  const chip = accent
    ? "bg-[color-mix(in_srgb,var(--color-on-accent)_16%,transparent)]"
    : tone === "spend"
      ? "bg-spend-800 text-spend-100"
      : tone === "income"
        ? "bg-accent-800 text-accent-100"
        : "bg-sunken text-n-400";

  return (
    <div
      className={`card min-w-0 gap-2.5 p-4 sm:p-5 ${accent ? "bg-accent text-on-accent" : "elev-sm"} ${className}`}
    >
      <div className={`flex items-center gap-2.5 text-[13px] ${accent ? "" : "text-n-500"}`}>
        {icon && (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-lg ${chip}`}>
            <Icon name={icon} />
          </span>
        )}
        <span className="min-w-0 leading-tight">{label}</span>
      </div>
      <div className="whitespace-nowrap font-display text-2xl font-semibold tabular-nums tracking-[-0.02em] sm:text-[32px]">
        {value}
      </div>
      {meta && <div className={`text-[12.5px] ${accent ? "" : "text-n-500"}`}>{meta}</div>}
      {children}
      {breakdown && (
        <dl
          className={`m-0 mt-0.5 flex flex-col gap-1 border-t pt-2.5 text-[12.5px] ${
            accent ? "border-[color-mix(in_srgb,var(--color-on-accent)_22%,transparent)]" : "border-line"
          }`}
        >
          {breakdown.map((row) => (
            <div key={row.label} className={`flex justify-between gap-3 ${row.sub ? "pl-3" : ""}`}>
              <dt className={accent ? "" : row.sub ? "text-n-600" : "text-n-400"}>{row.label}</dt>
              <dd className={`m-0 shrink-0 whitespace-nowrap tabular-nums ${accent ? "" : row.sub ? "text-n-500" : "text-n-300"}`}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field min-w-0 ${className}`}>
      <label>{label}</label>
      {children}
    </div>
  );
}

const PendingContext = createContext(false);

/**
 * A form that hands its values to `onSubmit` as a plain object, disables itself
 * while the request runs, shows the error if it fails, and clears on success.
 */
export function Form({
  onSubmit,
  children,
  className = "",
  keepValues = false,
}: {
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
  children: ReactNode;
  className?: string;
  keepValues?: boolean;
}) {
  const { pending, error, run } = useAction(onSubmit);

  return (
    <form
      className={className}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
        if ((await run(values)) && !keepValues) form.reset();
      }}
    >
      <PendingContext.Provider value={pending}>
        <fieldset disabled={pending} className="contents">
          {children}
        </fieldset>
      </PendingContext.Provider>
      {error && (
        <p role="alert" className="col-span-full m-0 mt-2 flex items-start gap-1.5 text-xs text-danger">
          <Icon name="warning-circle" className="mt-px text-sm" />
          {error}
        </p>
      )}
    </form>
  );
}

const BUTTON = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-secondary",
} as const;

export function SubmitButton({
  children,
  busy = "Saving…",
  variant = "primary",
  icon,
  className = "",
}: {
  children: ReactNode;
  busy?: string;
  variant?: keyof typeof BUTTON;
  icon?: string;
  className?: string;
}) {
  const pending = useContext(PendingContext);
  return (
    <button type="submit" className={`btn ${BUTTON[variant]} min-h-9 px-[18px] ${className}`}>
      {pending ? (
        busy
      ) : (
        <>
          {icon && <Icon name={icon} />}
          {children}
        </>
      )}
    </button>
  );
}

/**
 * A small quiet button (delete, pause, ...) with a comfortable tap target on phones. A "danger" one
 * takes two taps: the first turns it into "Sure?" for a few seconds, the second does it, so one
 * stray tap never deletes anything.
 */
export function TextButton({
  children,
  onClick,
  icon,
  label,
  tone = "default",
}: {
  children?: ReactNode;
  onClick: () => void;
  icon?: string;
  /** Spoken name for an icon-only button. */
  label?: string;
  tone?: "default" | "danger";
}) {
  const [armed, setArmed] = useState(false);
  const danger = tone === "danger";

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(timer);
  }, [armed]);

  return (
    <button
      type="button"
      onClick={() => {
        if (danger && !armed) return setArmed(true);
        setArmed(false);
        onClick();
      }}
      onBlur={() => setArmed(false)}
      aria-label={armed ? `Confirm: ${label ?? "delete"}` : label}
      className={`btn btn-ghost whitespace-nowrap text-[13px] ${
        danger
          ? armed
            ? "!bg-[color-mix(in_srgb,var(--color-danger)_14%,transparent)] !text-danger"
            : "!text-n-600 hover:!text-danger"
          : ""
      }`}
    >
      {icon && <Icon name={armed ? "warning" : icon} className="text-base" />}
      {armed ? "Sure?" : children}
    </button>
  );
}

/** Segmented control on native radio inputs. Works controlled (value/onChange). */
export function Seg<T extends string>({
  options,
  value,
  onChange,
  className = "",
  label,
}: {
  options: readonly { value: T; label: string; icon?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  label: string;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={`seg ${className}`}>
      {options.map((o) => (
        <label key={o.value} className="seg-opt min-w-0 flex-1 justify-center whitespace-nowrap !px-1 text-[12.5px] sm:flex-none sm:!px-3 sm:text-[13px]">
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.icon && <Icon name={o.icon} className="hidden sm:inline" />}
          {o.label}
        </label>
      ))}
    </div>
  );
}

/** A modal over a dimmed page. Click outside or press Escape to close. */
export function Dialog({
  title,
  onClose,
  children,
  className = "",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="dialog-backdrop z-40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`dialog max-h-[calc(100vh-2rem)] overflow-y-auto ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div id={titleId} className="dialog-title">
          {title}
        </div>
        {children}
      </div>
    </div>
  );
}

/** The small coloured dot that stands for a category. */
export function Dot({ color, className = "" }: { color?: string | null; className?: string }) {
  return (
    <i
      aria-hidden="true"
      className={`inline-block h-[7px] w-[7px] shrink-0 rounded-full ${className}`}
      style={{ background: color ?? "var(--color-neutral-600)" }}
    />
  );
}

export function Skeleton({ className = "h-40" }: { className?: string }) {
  return <div className={`card elev-sm ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="loading">
      <Skeleton className="h-20" />
      <Skeleton />
      <Skeleton />
    </div>
  );
}

export function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div role="alert" className="card elev-sm p-4 text-sm">
      <p className="m-0 text-danger">{error}</p>
      <button onClick={retry} className="btn btn-ghost mt-2 text-xs">
        <Icon name="arrow-clockwise" />
        Try again
      </button>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-6 text-sm text-n-500">{children}</div>;
}

/** The one-line explanation that sits under a form or a list. */
export function Note({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`m-0 text-xs text-n-500 [text-wrap:pretty] ${className}`}>{children}</p>;
}

/** A section heading with a small count or hint on the right. */
export function SectionHead({ title, hint }: { title: string; hint?: ReactNode }) {
  return (
    <div className="mb-3.5 flex items-baseline justify-between gap-3">
      <h5 className="m-0 text-[17px] sm:text-lg">{title}</h5>
      {hint && <span className="text-xs text-n-500">{hint}</span>}
    </div>
  );
}

/** Loads one API path and renders the page once it is there. */
export function Loaded<T>({
  state,
  children,
}: {
  state: { data: T | undefined; error: string | null; reload: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (state.data !== undefined) return <>{children(state.data)}</>;
  if (state.error) return <LoadError error={state.error} retry={() => void state.reload()} />;
  return <PageSkeleton />;
}
