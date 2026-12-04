import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Stat tile for the account area: a large number, a label, an icon and a
 * quiet supporting line. The whole tile is a link when `href` is given.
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
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase leading-4 tracking-[0.12em] text-slate-400">
          {label}
        </span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 sm:h-8 sm:w-8">
          <Icon className="h-4 w-4 text-emerald-600" />
        </span>
      </div>
      <div className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 sm:mt-3 sm:text-3xl">
        {value}
      </div>
      {hint ? (
        <p className="mt-1 text-xs leading-5 text-slate-500">{hint}</p>
      ) : null}
    </>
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
