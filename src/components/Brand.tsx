/** The "budget" wordmark with the app icon beside it, in whichever theme is showing. */
export default function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`nav-brand flex items-center gap-2.5 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-light.svg" alt="" aria-hidden="true" className="h-7 w-7 [[data-theme=dark]_&]:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-dark.svg" alt="" aria-hidden="true" className="hidden h-7 w-7 [[data-theme=dark]_&]:block" />
      budget
    </span>
  );
}
