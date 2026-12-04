"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DATASET_CATEGORIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Dataset filters — Kaggle style: a persistent filter rail on desktop and a
 * slide-over sheet on phones, both driven by the same query string so the
 * URL stays shareable.
 */
export function DatasetFilters({
  sources,
  tags = [],
}: {
  sources: string[];
  tags?: { tag: string; count: number }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = React.useState(searchParams.get("q") ?? "");
  const [open, setOpen] = React.useState(false);

  const activeCategory = searchParams.get("category") ?? "";
  const activeSource = searchParams.get("source") ?? "";
  const activeTag = searchParams.get("tag") ?? "";
  const activeSort = searchParams.get("sort") ?? "recent";

  const activeCount = [
    activeCategory,
    activeSource,
    activeTag,
    activeSort !== "recent" ? activeSort : "",
  ].filter(Boolean).length;

  function apply(next: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    params.delete("page");
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
    setOpen(false);
  }

  function categoryHref(category: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (category) params.set("category", category);
    else params.delete("category");
    params.delete("page");
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  function tagHref(tag: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (tag) params.set("tag", tag);
    else params.delete("tag");
    params.delete("page");
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  const panel = (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply({ q });
        }}
        role="search"
      >
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Search
        </p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            aria-label="Search datasets"
            placeholder="Keywords, sources, topics…"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </form>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Category
        </h3>
        <ul className="space-y-0.5">
          <li>
            <Link
              href={categoryHref("")}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                !activeCategory
                  ? "bg-emerald-50 font-semibold text-emerald-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  !activeCategory ? "bg-emerald-500" : "bg-slate-300"
                )}
              />
              All categories
            </Link>
          </li>
          {DATASET_CATEGORIES.map((category) => {
            const active = activeCategory === category.key;
            return (
              <li key={category.key}>
                <Link
                  href={categoryHref(category.key)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                    active
                      ? "bg-emerald-50 font-semibold text-emerald-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      active ? "bg-emerald-500" : "bg-slate-300"
                    )}
                  />
                  <span className="truncate">
                    {category.letter} · {category.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Source
        </h3>
        <Select
          aria-label="Filter by source"
          placeholder="All sources"
          value={activeSource}
          onChange={(e) => apply({ source: e.target.value })}
        >
          {sources.map((source) => (
            <option key={source} value={source}>
              {source}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Sort by
        </h3>
        <Select
          aria-label="Sort datasets"
          value={activeSort}
          onChange={(e) => apply({ sort: e.target.value })}
        >
          <option value="recent">Recently added</option>
          <option value="downloads">Most downloaded</option>
        </Select>
      </div>

      {tags.length > 0 ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tags
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {tags.map(({ tag, count }) => {
              const active = activeTag === tag;
              return (
                <li key={tag}>
                  <Link
                    href={tagHref(active ? "" : tag)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                      active
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                    )}
                  >
                    {tag}
                    <span className={active ? "text-emerald-100" : "text-slate-400"}>
                      {count}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="flex gap-2">
        <Button type="button" className="flex-1" onClick={() => apply({ q })}>
          Apply filters
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setQ("");
            router.push(pathname);
            setOpen(false);
          }}
        >
          Clear
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile trigger + sheet */}
      <div className="mb-4 flex items-center gap-2 lg:hidden">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {activeCount > 0 ? (
            <span className="ml-1 rounded-full bg-emerald-500 px-1.5 text-[11px] font-semibold text-white">
              {activeCount}
            </span>
          ) : null}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Filter datasets</DialogTitle>
            <DialogDescription>
              Narrow the repository by keyword, category, source or recency.
            </DialogDescription>
          </DialogHeader>
          {panel}
        </DialogContent>
      </Dialog>

      {/* Desktop rail */}
      <aside className="hidden lg:block">
        <div className="sticky top-[4.5rem] rounded-xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="mb-5 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-slate-900">Filters</h2>
          </div>
          {panel}
        </div>
      </aside>
    </>
  );
}
