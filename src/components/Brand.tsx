/** The "budget" wordmark: a small bar-chart mark beside the name. */
export default function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`nav-brand inline-flex items-center gap-2.5 tracking-[-0.02em] ${className}`}>
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" className="shrink-0">
        <rect width="28" height="28" rx="8" fill="var(--color-accent)" />
        <rect x="8" y="14" width="3" height="7" rx="1.5" fill="var(--color-on-accent)" />
        <rect x="12.5" y="10" width="3" height="11" rx="1.5" fill="var(--color-on-accent)" />
        <rect x="17" y="7" width="3" height="14" rx="1.5" fill="var(--color-on-accent)" />
      </svg>
      budget
    </span>
  );
}
