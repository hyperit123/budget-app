"use client";

import { createContext, useContext, useEffect, useId, type ReactNode } from "react";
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
        <h3 className="m-0 text-[25px]">{title}</h3>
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

/** A small label over a figure, with an optional icon and a line of detail underneath. */
export function StatCard({
  label,
  value,
  meta,
  icon,
  accent = false,
  breakdown,
}: {
  label: string;
  value: string;
  meta?: string;
  icon?: string;
  accent?: boolean;
  /** Rows that add up to the value, shown under it. */
  breakdown?: { label: string; value: string; sub?: boolean }[];
}) {
  return (
    <div className="card elev-sm min-w-0 px-4 py-3.5 sm:px-[18px] sm:py-4">
      <div className="card-meta">
        {icon && <Icon name={icon} />}
        {label}
      </div>
      <div className={`text-[26px] font-medium tracking-[-0.02em] sm:text-[28px] ${accent ? "text-accent-300" : ""}`}>
        {value}
      </div>
      {meta && <div className="card-meta">{meta}</div>}
      {breakdown && (
        <dl className="m-0 mt-2.5 flex flex-col gap-1 border-t border-n-800 pt-2.5 text-xs">
          {breakdown.map((row) => (
            <div key={row.label} className={`flex justify-between gap-3 ${row.sub ? "pl-3" : ""}`}>
              <dt className={row.sub ? "text-n-600" : "text-n-400"}>{row.label}</dt>
              <dd className={`m-0 tabular-nums ${row.sub ? "text-n-500" : "text-n-300"}`}>{row.value}</dd>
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
        <p role="alert" className="col-span-full m-0 mt-2 text-xs text-accent-300">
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

/** A small quiet button (delete, pause, ...) with a comfortable tap target on phones. */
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
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`btn btn-ghost text-[13px] ${tone === "danger" ? "!text-n-600 hover:!text-accent-300" : ""}`}
    >
      {icon && <Icon name={icon} className="text-base" />}
      {children}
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
      <p className="m-0 text-accent-300">{error}</p>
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
      <h5 className="m-0">{title}</h5>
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
