"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Database, LayoutDashboard, Trophy, User } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/datasets", label: "Data", icon: Database },
  { href: "/dashboard/competitions", label: "Compete", icon: Trophy },
  { href: "/dashboard/learning", label: "Learn", icon: BookOpen },
  { href: "/dashboard/profile", label: "Profile", icon: User },
];

/**
 * Bottom navigation for the account area on phones.
 *
 * The public tab bar points at Home / Data / Compete / Learn / Community.
 * Inside the signed-in area those destinations belong to a different job, so
 * the bar switches to the member's own work: overview, datasets,
 * competitions, learning and profile. Everything else — notifications,
 * projects, settings — stays one tap away in the header account menu.
 */
export function AccountTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Account"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-between px-1">
        {ITEMS.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[58px] flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition-colors",
                  active ? "text-emerald-700" : "text-slate-500 hover:text-slate-800"
                )}
              >
                <item.icon
                  className={cn(
                    "h-[22px] w-[22px]",
                    active ? "stroke-[2.25]" : "stroke-[1.75]"
                  )}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
