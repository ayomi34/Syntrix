import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * SYNTRIX brand mark: an ascending data glyph on the brand green.
 * Vector only — the interface uses no emojis anywhere.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn("h-9 w-9 shrink-0", className)}
    >
      <rect width="40" height="40" rx="10" fill="#20BE70" />
      <rect x="9" y="22" width="5" height="9" rx="1.6" fill="#FFFFFF" opacity="0.8" />
      <rect x="17.5" y="16" width="5" height="15" rx="1.6" fill="#FFFFFF" opacity="0.9" />
      <rect x="26" y="9" width="5" height="22" rx="1.6" fill="#FFFFFF" />
      <path
        d="M9.5 15.5L16 10.5L22 13.5L30.5 7"
        stroke="#0A5131"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.45"
      />
      <circle cx="30.5" cy="7" r="2.2" fill="#0A5131" opacity="0.6" />
    </svg>
  );
}

/**
 * Wordmark lock-up. The tagline is hidden on small screens so the header
 * never wraps on a 360px-wide phone; `onDark` inverts it for the green
 * brand panels.
 */
export function Logo({
  className,
  tagline = true,
  onDark = false,
}: {
  className?: string;
  tagline?: boolean;
  onDark?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label="SYNTRIX home"
      className={cn("flex shrink-0 items-center gap-2.5", className)}
    >
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-lg font-bold tracking-tight sm:text-xl",
            onDark ? "text-white" : "text-slate-900"
          )}
        >
          SYNTRIX
        </span>
        {tagline ? (
          <span
            className={cn(
              "mt-0.5 hidden text-[10px] font-medium uppercase tracking-[0.16em] xl:block",
              onDark ? "text-emerald-300" : "text-emerald-600"
            )}
          >
            Where Data Meets Discovery
          </span>
        ) : null}
      </span>
    </Link>
  );
}
