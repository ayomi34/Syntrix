import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Underline tab navigation — the Kaggle pattern for switching between
 * views (status, level, category). Scrolls horizontally on phones.
 */
export function TabNav({
  items,
  label,
  className,
}: {
  items: { href: string; label: string; active: boolean }[];
  label: string;
  className?: string;
}) {
  return (
    <nav className={cn("tab-row", className)} aria-label={label}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn("tab-link", item.active && "tab-link-active")}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
