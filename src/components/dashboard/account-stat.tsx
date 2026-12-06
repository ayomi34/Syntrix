import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Compact KPI tile for the account workspace.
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
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span className="block text-[11px] font-semibold uppercase leading-tight tracking-[0.08em] text-slate-400 sm:tracking-[0.12em]">
          {label}
        </span>
        <div className="mt-1 text-xl font-semibold tracking-tight text-slate-900 sm:mt-1.5 sm:text-2xl">
          {value}
        </div>
        {hint ? (
          <p className="mt-0.5 truncate text-xs text-slate-500">{hint}</p>
        ) : null}
      </div>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
        <Icon className="h-4 w-4" />
      </span>
    </div>
  );

  const shell = cn(
    "block rounded-xl border border-slate-200 bg-white p-3.5 shadow-card transition-all duration-150 sm:p-4",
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
