"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useAction } from "@/lib/hooks";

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
    <section className={`min-w-0 bg-panel border border-border rounded-lg p-4 ${className}`}>
      {title && <h2 className="text-xs font-normal text-muted mb-3">{title}</h2>}
      {children}
    </section>
  );
}

export function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-panel border border-border rounded-lg p-3 sm:p-4">
      <div className="text-xs text-muted mb-1">{label}</div>
      <div className={`text-xl sm:text-2xl ${color}`}>{value}</div>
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
    <label className={`block min-w-0 ${className}`}>
      <span className="block text-[10px] text-muted mb-1">{label}</span>
      {children}
    </label>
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
        <p role="alert" className="col-span-full text-xs text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}

const BUTTON = {
  primary: "bg-accent text-bg hover:opacity-90",
  outline: "border border-accent text-accent hover:bg-accent hover:text-bg",
  danger: "border border-red-500 text-red-400 hover:bg-red-500 hover:text-bg",
} as const;

export function SubmitButton({
  children,
  busy = "saving…",
  variant = "primary",
  className = "",
}: {
  children: ReactNode;
  busy?: string;
  variant?: keyof typeof BUTTON;
  className?: string;
}) {
  const pending = useContext(PendingContext);
  return (
    <button
      type="submit"
      className={`w-full rounded px-3 py-2 text-sm transition-opacity disabled:opacity-60 ${BUTTON[variant]} ${className}`}
    >
      {pending ? busy : children}
    </button>
  );
}

/** A small text button (delete, pause, ...) with a comfortable tap target on phones. */
export function TextButton({
  children,
  onClick,
  tone = "default",
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tap text-xs text-muted ${tone === "danger" ? "hover:text-red-400" : "hover:text-accent"}`}
    >
      {children}
    </button>
  );
}

export function Skeleton({ className = "h-40" }: { className?: string }) {
  return <div className={`bg-panel border border-border rounded-lg ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="loading">
      <Skeleton className="h-20" />
      <Skeleton />
      <Skeleton />
    </div>
  );
}

export function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div role="alert" className="bg-panel border border-red-500/40 rounded-lg p-4 text-sm">
      <p className="text-red-400">{error}</p>
      <button onClick={retry} className="tap mt-2 text-xs text-muted hover:text-accent">
        try again
      </button>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-center text-muted py-6 text-sm">{children}</div>;
}

export function Chip({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="px-2 py-0.5 rounded text-xs" style={{ background: `${color}22`, color }}>
      {children}
    </span>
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
