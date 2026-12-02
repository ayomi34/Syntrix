"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Kaggle-style hero search: one large field that routes every query to the
 * dataset repository. Full-width on phones, inline on desktop.
 */
export function HeroSearch({
  className,
  placeholder = "Search datasets, competitions, courses…",
  defaultValue = "",
}: {
  className?: string;
  placeholder?: string;
  defaultValue?: string;
}) {
  const router = useRouter();
  const [value, setValue] = React.useState(defaultValue);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const term = value.trim();
        router.push(term ? `/datasets?q=${encodeURIComponent(term)}` : "/datasets");
      }}
      className={cn(
        "flex w-full items-center gap-2 rounded-full border border-slate-200 bg-white p-1.5 shadow-card transition-shadow focus-within:border-emerald-400 focus-within:shadow-card-hover",
        className
      )}
    >
      <Search className="ml-3 h-5 w-5 shrink-0 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label="Search SYNTRIX"
        className="h-10 min-w-0 flex-1 bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none"
      />
      <button
        type="submit"
        className="h-10 shrink-0 rounded-full bg-emerald-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-600"
      >
        Search
      </button>
    </form>
  );
}
