"use client";

import * as React from "react";
import Link from "next/link";
import { Download, FileText, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

export type ShowcaseDataset = {
  id: string;
  slug: string;
  title: string;
  description: string;
  source: string;
  coverage: string;
  category: string;
  downloads: number;
  updated: string;
  catalogue: boolean;
};

const TABS = [
  { id: "trending", label: "Most downloaded" },
  { id: "recent", label: "Recently added" },
  { id: "catalogue", label: "Catalogue entries" },
];

/**
 * Kaggle-style featured grid: a tabbed switcher over three curated lists
 * of datasets, with the count of each list shown in the tab.
 */
export function DatasetShowcase({
  trending,
  recent,
  catalogue,
  categories,
}: {
  trending: ShowcaseDataset[];
  recent: ShowcaseDataset[];
  catalogue: ShowcaseDataset[];
  categories: { key: string; label: string; letter: string; topics: number }[];
}) {
  const [tab, setTab] = React.useState("trending");
  const lists: Record<string, ShowcaseDataset[]> = { trending, recent, catalogue };
  const items = lists[tab] ?? [];

  return (
    <div>
      <div className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            aria-selected={tab === item.id}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors",
              tab === item.id
                ? "border-emerald-500 text-emerald-700"
                : "border-transparent text-slate-500 hover:text-slate-900"
            )}
          >
            {item.label}
            <span className="ml-2 text-xs text-slate-400">
              {(lists[item.id] ?? []).length}
            </span>
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="mt-8">
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            Nothing published in this view yet. Browse the repository by topic
            while the catalogue grows.
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((category) => (
              <li key={category.key}>
                <Link
                  href={`/datasets?category=${category.key}`}
                  className="group flex h-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-semibold text-emerald-700">
                    {category.letter}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-emerald-700">
                      {category.label}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {category.topics} topics
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((dataset) => (
            <li key={dataset.id}>
              <Link
                href={`/datasets/${dataset.slug}`}
                className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                  <FileText className="h-3.5 w-3.5" />
                  {dataset.category}
                </div>
                <h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-emerald-700">
                  {dataset.title}
                </h3>
                <p className="mt-2 line-clamp-2 flex-1 text-sm leading-6 text-slate-600">
                  {dataset.description}
                </p>
                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <p className="truncate">{dataset.source}</p>
                  <p className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {dataset.coverage}
                  </p>
                  <p className="flex items-center justify-between gap-2">
                    <span className="truncate">Updated {dataset.updated}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-600">
                      <Download className="h-3.5 w-3.5 text-slate-400" />
                      {dataset.downloads.toLocaleString("en-NG")}
                    </span>
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
