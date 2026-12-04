"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  Bot,
  Database,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  Presentation,
  Settings,
  Shield,
  Sparkles,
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
    title: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/datasets", label: "Datasets", icon: Database },
      { href: "/dashboard/competitions", label: "Competitions", icon: Trophy },
      { href: "/dashboard/learning", label: "Learning", icon: BookOpen },
      { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
      { href: "/dashboard/collections", label: "Collections", icon: FolderOpen },
      { href: "/ai-lab", label: "AI Lab", icon: Sparkles },
      { href: "/ai", label: "AI Assistant", icon: Bot },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/dashboard/profile", label: "Profile", icon: User },
      { href: "/dashboard/settings", label: "Settings", icon: Settings },
    ],
  },
];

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
        group.title === "Workspace"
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
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <nav
      aria-label="Account"
      className="hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-card lg:block"
    >
      {groups.map((group, groupIndex) => (
        <div
          key={group.title}
          className={cn(groupIndex > 0 && "mt-3 border-t border-slate-100 pt-3")}
        >
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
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
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-emerald-50 font-semibold text-emerald-800"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    )}
                  >
                    <item.icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-emerald-600" : "text-slate-400"
                      )}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {badge > 0 ? (
                      <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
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
        <div className="mt-3 border-t border-slate-100 pt-2.5">
          <Link
            href="/admin"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <Shield className="h-4 w-4 shrink-0 text-slate-400" />
            Administration
          </Link>
        </div>
      ) : null}
    </nav>
  );
}
