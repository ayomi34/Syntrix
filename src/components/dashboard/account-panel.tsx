import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Titled panel used across dashboard pages, kept clean and compact.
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
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          {icon ? <span className="shrink-0">{icon}</span> : null}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-900">{title}</h2>
            {description ? (
              <p className="truncate text-xs text-slate-500">{description}</p>
            ) : null}
          </div>
        </div>
        {action ? (
          <Link
            href={action.href}
            className="shrink-0 text-xs font-semibold text-emerald-700 transition-colors hover:text-emerald-800"
          >
            {action.label} →
          </Link>
        ) : null}
      </div>
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
