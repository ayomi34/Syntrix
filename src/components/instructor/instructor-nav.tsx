"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, PlusCircle, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/instructor", label: "My courses", icon: LayoutDashboard, exact: true },
  { href: "/instructor/courses/new", label: "Create course", icon: PlusCircle },
];

export function InstructorNav({ role }: { role: string }) {
  const pathname = usePathname();
  const isAdmin = role === "admin" || role === "super_admin";

  return (
    <nav aria-label="Instructor studio" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm transition-colors",
              active
                ? "border-emerald-200 bg-emerald-50 font-medium text-emerald-800"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
      {isAdmin ? (
        <Link
          href="/admin/learning"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:border-slate-300 hover:text-slate-900"
        >
          <ShieldCheck className="h-4 w-4" />
          LMS administration
        </Link>
      ) : null}
    </nav>
  );
}
