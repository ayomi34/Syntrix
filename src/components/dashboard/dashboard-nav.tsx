"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  Database,
  FolderKanban,
  LayoutDashboard,
  Settings,
  Shield,
  Trophy,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  badge?: number;
};

const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Account",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/profile", label: "Profile", icon: User },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
  {
    title: "Your work",
    items: [
      { href: "/dashboard/datasets", label: "Datasets", icon: Database },
      { href: "/dashboard/competitions", label: "Competitions", icon: Trophy },
      { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
      { href: "/dashboard/learning", label: "Learning", icon: BookOpen },
    ],
  },
  {
    title: "Community",
    items: [{ href: "/notifications", label: "Notifications", icon: Bell }],
  },
];

/**
 * Account rail. On desktop it is a grouped vertical menu; on phones it
 * collapses into a single scrollable row of chips so the account area never
 * pushes the content below the fold.
 */
export function DashboardNav({
  role,
  unread = 0,
}: {
  role: string;
  unread?: number;
}) {
  const pathname = usePathname();
  const isAdmin = role === "admin" || role === "super_admin";

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const flat = GROUPS.flatMap((group) => group.items);

  return (
    <nav aria-label="Account">
      {/* Phones: one scrollable chip rail. */}
      <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
        {flat.map((item) => {
          const active = isActive(item);
          const badge =
            item.href === "/notifications" ? unread : item.badge ?? 0;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-600"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
                {badge > 0 ? (
                  <span className="rounded-full bg-emerald-500 px-1.5 text-[10px] font-semibold text-white">
                    {badge > 9 ? "9+" : badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
        {isAdmin ? (
          <li className="shrink-0">
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600"
            >
              <Shield className="h-4 w-4" />
              Admin
            </Link>
          </li>
        ) : null}
      </ul>

      {/* Desktop: grouped vertical menu. */}
      <div className="hidden lg:block">
        {GROUPS.map((group) => (
          <div key={group.title} className="mb-5 last:mb-0">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item);
                const badge =
                  item.href === "/notifications" ? unread : item.badge ?? 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "bg-emerald-50 text-emerald-700"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {badge > 0 ? (
                        <span className="rounded-full bg-emerald-500 px-1.5 text-[10px] font-semibold text-white">
                          {badge > 9 ? "9+" : badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {isAdmin ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <Link
              href="/admin"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <Shield className="h-4 w-4 shrink-0" />
              Administration
            </Link>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
