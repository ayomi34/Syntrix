import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * A titled panel — the workhorse of the account area. Every list, table and
 * form on a dashboard page sits inside one of these so the whole area shares
 * a single card treatment.
 */
export function AccountPanel({
  title,
  description,
  action,
  icon,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card",
        className
      )}
    >
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {description ? (
              <p className="mt-0.5 text-sm leading-6 text-slate-500">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {action ? (
          <Link
            href={action.href}
            className="shrink-0 text-sm font-medium text-emerald-700 transition-colors hover:text-emerald-800"
          >
            {action.label} →
          </Link>
        ) : null}
      </div>
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
