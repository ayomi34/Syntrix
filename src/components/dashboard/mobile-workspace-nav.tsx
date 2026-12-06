"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  Settings,
  Shield,
  User,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Item = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
};

const ITEMS: Item[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/profile", label: "Profile", icon: User },
  { href: "/dashboard/learning", label: "Learning", icon: BookOpen },
  { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, item: Item) {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Phones and tablets get one organised block instead of a fixed bottom bar:
 * a "Workspace" bar that names the section you are in and expands into the
 * full account menu. Nothing floats over the page and nothing is hidden
 * behind a tab that only covers five of the account destinations.
 */
export function MobileWorkspaceNav({
  role,
  unread = 0,
}: {
  role: string;
  unread?: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isAdmin = role === "admin" || role === "super_admin";
  const items = isAdmin
    ? [...ITEMS, { href: "/admin", label: "Administration", icon: Shield }]
    : ITEMS;
  const current = items.find((item) => isActive(pathname, item)) ?? items[0];

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="workspace-section-menu"
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-card transition-colors hover:border-emerald-300"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <current.icon className="h-4 w-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Workspace
            </span>
            <span className="block truncate text-sm font-semibold text-slate-900">
              {current.label}
            </span>
          </span>
          {unread > 0 ? (
            <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-700">
          Menu
          <ChevronDown
            className={cn(
              "h-4 w-4 transition-transform duration-150",
              open ? "rotate-180" : null
            )}
          />
        </span>
      </button>

      {open ? (
        <nav
          id="workspace-section-menu"
          aria-label="Workspace sections"
          className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-card"
        >
          {items.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                <item.icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-emerald-600" : "text-slate-400"
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
