import { cn } from 'cn';

/** A squared exercise-book page with a tick on it. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#2747e6" />
      <path d="M8 0v32M16 0v32M24 0v32M0 8h32M0 16h32M0 24h32" stroke="#fff" strokeOpacity=".18" />
      <path d="M8.5 16.8l5 5L23.5 10.5" fill="none" stroke="#ffc83d" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
