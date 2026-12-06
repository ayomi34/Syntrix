import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Compact KPI tile for the account workspace.
 *
 * Everything sits in fixed columns so a tile never grows taller than its
 * neighbours: label (one line, truncates), value, hint (one line, truncates).
 * No wrapping means a long hint can't push the card to two or three lines and
 * make the row ragged.
 */
export function AccountStat({
  label,
  value,
  hint,
  icon: Icon,
  href,
  className,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  href?: string;
  className?: string;
}) {
  const body = (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0 flex-1">
        <span className="block truncate text-[10px] font-semibold uppercase leading-4 tracking-[0.08em] text-slate-400 sm:text-[11px] sm:tracking-[0.1em]">
          {label}
        </span>
        <span className="mt-0.5 block truncate text-xl font-semibold leading-7 tracking-tight text-slate-900 sm:text-2xl">
          {value}
        </span>
        {hint ? (
          <span className="block truncate text-[11px] leading-4 text-slate-500">
            {hint}
          </span>
        ) : null}
      </div>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 sm:h-8 sm:w-8">
        <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </span>
    </div>
  );

  const shell = cn(
    "block rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-card transition-all duration-150 sm:px-3.5 sm:py-3",
    href && "hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover",
    className
  );

  if (!href) return <div className={shell}>{body}</div>;

  return (
    <Link href={href} className={shell}>
      {body}
    </Link>
  );
}
