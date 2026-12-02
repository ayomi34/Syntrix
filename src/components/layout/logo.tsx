import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * SYNTRIX brand mark: an ascending data glyph on the brand green.
 * Vector only — the interface uses no emojis anywhere.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("h-8 w-8", className)}
    >
      <rect width="32" height="32" rx="7" fill="#10B981" />
      <rect x="7" y="18" width="4" height="7" rx="1.2" fill="#FFFFFF" opacity="0.85" />
      <rect x="14" y="13" width="4" height="12" rx="1.2" fill="#FFFFFF" />
      <rect x="21" y="8" width="4" height="17" rx="1.2" fill="#FFFFFF" opacity="0.95" />
      <path
        d="M7 12.5L13 8.5L18 11L25 5.5"
        stroke="#064E3B"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.35"
      />
      <circle cx="25" cy="5.5" r="2" fill="#064E3B" opacity="0.5" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="SYNTRIX home"
      className={cn("flex items-center gap-2.5", className)}
    >
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="text-lg font-bold tracking-tight text-slate-900">
          SYNTRIX
        </span>
        <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-700">
          Where Data Meets Discovery
        </span>
      </span>
    </Link>
  );
}
