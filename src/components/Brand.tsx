/** The "budget" wordmark with its small glowing accent mark. */
export default function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`nav-brand flex items-center gap-2 ${className}`}>
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-sm bg-accent"
        style={{ boxShadow: "0 0 10px var(--color-accent)" }}
      />
      budget
    </span>
  );
}
