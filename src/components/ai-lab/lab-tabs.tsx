"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenText,
  Code2,
  Database,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  MessageSquareCode,
  PieChart,
  Sigma,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/ai-lab", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/ai-lab/datasets", label: "Datasets", icon: Database },
  { href: "/ai-lab/analyst", label: "Data Analyst", icon: Sparkles },
  { href: "/ai-lab/statistics", label: "Statistics", icon: Sigma },
  { href: "/ai-lab/visualisation", label: "Charts", icon: PieChart },
  { href: "/ai-lab/python", label: "Python", icon: Code2 },
  { href: "/ai-lab/sql", label: "SQL", icon: MessageSquareCode },
  { href: "/ai-lab/research", label: "Research", icon: FlaskConical },
  { href: "/ai-lab/reports", label: "Reports", icon: BookOpenText },
  { href: "/ai-lab/library", label: "Library", icon: BarChart3 },
  { href: "/ai-lab/usage", label: "Usage", icon: Gauge },
];

export function LabTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="AI Lab tools" className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-card">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          const Icon = tab.icon;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:text-[13px]",
                  active ? "bg-emerald-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
