"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  Sparkles,
  Database,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  Settings,
  Presentation,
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
      { href: "/dashboard/collections", label: "Collections", icon: FolderOpen },
      { href: "/dashboard/competitions", label: "Competitions", icon: Trophy },
      { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
      { href: "/dashboard/learning", label: "Learning", icon: BookOpen },
      { href: "/ai-lab", label: "AI Lab", icon: Sparkles },
    ],
  },
  {
    title: "Community",
    items: [{ href: "/notifications", label: "Notifications", icon: Bell }],
  },
];

/**
 * Account rail. From `lg` up it is a grouped vertical menu beside the page
 * content. On phones it is replaced by the fixed account tab bar, so the
 * account area never stacks a second navigation above the content.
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
  const canTeach = role === "instructor" || isAdmin;
  const groups = canTeach
    ? GROUPS.map((group) =>
        group.title === "Your work"
          ? {
              ...group,
              items: [
                ...group.items,
                { href: "/instructor", label: "Instructor studio", icon: Presentation },
              ],
            }
          : group
      )
    : GROUPS;

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  return (
    <nav aria-label="Account" className="hidden lg:block">
      {groups.map((group) => (
        <div key={group.title} className="mb-5 last:mb-0">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(item);
              const badge = item.href === "/notifications" ? unread : 0;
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
    </nav>
  );
}
