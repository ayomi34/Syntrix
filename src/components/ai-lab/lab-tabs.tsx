"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenText,
  ChevronDown,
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

type Tool = { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean };

/**
 * The eleven tools, grouped so the menu reads as a list instead of a strip:
 * "Model & compute" covers working with data, "Outputs" covers what you
 * produce, and the Library/Usage pair is the account view.
 */
const GROUPS: { title: string; items: Tool[] }[] = [
  {
    title: "Model & compute",
    items: [
      { href: "/ai-lab", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/ai-lab/datasets", label: "Datasets", icon: Database },
      { href: "/ai-lab/analyst", label: "Data Analyst", icon: Sparkles },
      { href: "/ai-lab/statistics", label: "Statistics", icon: Sigma },
      { href: "/ai-lab/visualisation", label: "Charts", icon: PieChart },
    ],
  },
  {
    title: "Code & research",
    items: [
      { href: "/ai-lab/python", label: "Python", icon: Code2 },
      { href: "/ai-lab/sql", label: "SQL", icon: MessageSquareCode },
      { href: "/ai-lab/research", label: "Research", icon: FlaskConical },
      { href: "/ai-lab/reports", label: "Reports", icon: BookOpenText },
    ],
  },
  {
    title: "Your account",
    items: [
      { href: "/ai-lab/library", label: "Library", icon: BarChart3 },
      { href: "/ai-lab/usage", label: "Usage", icon: Gauge },
    ],
  },
];

const ALL_TOOLS = GROUPS.flatMap((group) => group.items);

function activeTool(pathname: string): Tool {
  return (
    ALL_TOOLS.find((tool) =>
      tool.exact ? pathname === tool.href : pathname === tool.href || pathname.startsWith(`${tool.href}/`)
    ) ?? ALL_TOOLS[0]
  );
}

/**
 * AI Lab navigation as a menu, never a scroll strip.
 *
 * Desktop: a sticky vertical rail, always open, grouped.
 * Phones/tablets: a single "current tool" button that folds the same list down
 * underneath it — so nothing is off-screen and nothing scrolls sideways.
 */
export function LabTabs() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const current = activeTool(pathname);
  const CurrentIcon = current.icon;

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const list = (
    <div className="space-y-3">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((tool) => {
              const active = tool.href === current.href;
              const Icon = tool.icon;
              return (
                <li key={tool.href}>
                  <Link
                    href={tool.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] transition-colors",
                      active
                        ? "bg-emerald-600 font-semibold text-white shadow-sm"
                        : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    <Icon
                      className={cn("h-4 w-4 shrink-0", active ? "text-white" : "text-slate-400")}
                    />
                    <span className="truncate">{tool.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <nav aria-label="AI Lab tools">
      {/* Desktop rail */}
      <div className="hidden rounded-xl border border-slate-200 bg-white p-2.5 shadow-card lg:block">
        <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
          AI Lab tools
        </p>
        {list}
      </div>

      {/* Phones and tablets: collapsible menu */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-card lg:hidden">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="ai-lab-tool-menu"
          className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <CurrentIcon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              AI Lab tool
            </span>
            <span className="block truncate text-sm font-semibold text-slate-900">
              {current.label}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-700">
            {open ? "Close" : "Switch"}
            <ChevronDown
              className={cn("h-4 w-4 transition-transform", open ? "rotate-180" : null)}
            />
          </span>
        </button>

        {open ? (
          <div id="ai-lab-tool-menu" className="border-t border-slate-100 p-2.5">
            {list}
          </div>
        ) : null}
      </div>
    </nav>
  );
}
