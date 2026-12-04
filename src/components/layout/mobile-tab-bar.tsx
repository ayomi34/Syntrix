"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Database,
  GraduationCap,
  Home,
  LayoutDashboard,
  MessageSquare,
  Trophy,
} from "lucide-react";
import { AccountTabBar } from "./account-tab-bar";
import { isAccountPath } from "@/lib/routes";
import { cn } from "@/lib/utils";

const PUBLIC_ITEMS = [
  { href: "/", label: "Home", icon: Home, exact: true },
  { href: "/datasets", label: "Data", icon: Database },
  { href: "/competitions", label: "Compete", icon: Trophy },
  { href: "/learning", label: "Learn", icon: GraduationCap },
  { href: "/community", label: "Community", icon: MessageSquare },
];

const SIGNED_IN_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: false },
  { href: "/datasets", label: "Data", icon: Database },
  { href: "/competitions", label: "Compete", icon: Trophy },
  { href: "/learning", label: "Learn", icon: GraduationCap },
  { href: "/community", label: "Community", icon: MessageSquare },
];

/**
 * Bottom navigation for phones — the fastest way to reach core destinations.
 * Signed-in members never see a public landing-page "Home" link; their home
 * base is always the Dashboard.
 */
export function MobileTabBar({ signedIn = false }: { signedIn?: boolean }) {
  const pathname = usePathname();

  if (isAccountPath(pathname)) return <AccountTabBar />;

  const items = signedIn ? SIGNED_IN_ITEMS : PUBLIC_ITEMS;

  return (
    <nav
      aria-label="Primary mobile"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-between px-1">
        {items.map((item) => {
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
