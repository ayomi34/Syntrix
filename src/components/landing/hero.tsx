"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type HeroAudienceId = "seekers" | "builders" | "practitioners" | "setters";

export type HeroAudience = {
  id: HeroAudienceId;
  tab: string;
  title: string;
  text: string;
  cta: { href: string; label: string };
};

/** The four audiences the platform is built for. */
export const AUDIENCES: HeroAudience[] = [
  {
    id: "seekers",
    tab: "Data seekers",
    title: "Find the data that moves Nigerian work forward",
    text: "Attributed datasets from the NBS, CBN, NPC, NiMet and the World Bank. Each entry carries its licence, coverage and data-quality notes.",
    cta: { href: "/datasets", label: "Browse datasets" },
  },
  {
    id: "builders",
    tab: "Benchmark builders",
    title: "Build benchmarks the community can trust",
    text: "Turn your evaluation criteria into competitions with private test sets and reproducible leaderboards.",
    cta: { href: "/competitions/new", label: "Host a competition" },
  },
  {
    id: "practitioners",
    tab: "AI practitioners",
    title: "Ship models on real Nigerian problems",
    text: "Train, evaluate and publish work on food prices, inflation, flood risk and school performance.",
    cta: { href: "/learning", label: "Start learning" },
  },
  {
    id: "setters",
    tab: "Competition setters",
    title: "Run challenges that shape the field",
    text: "Publish a challenge, sponsor a prize in naira and recruit from the leaderboard.",
    cta: { href: "/organisations/new", label: "Verify your organisation" },
  },
];

export type HeroIndicator = {
  key: string;
  label: string;
  value: string;
  hint?: string;
  period: string;
};

export type HeroStats = {
  datasets: number;
  competitions: number;
  courses: number;
  members: number;
};

type SearchSuggestion = { label: string; value: string };

const DEFAULT_SUGGESTIONS: SearchSuggestion[] = [
  { label: "GDP and national accounts", value: "GDP" },
  { label: "Inflation and prices", value: "inflation" },
  { label: "Population and demographics", value: "population" },
  { label: "Agriculture and food security", value: "agriculture" },
  { label: "Communications and ICT", value: "telecommunications" },
  { label: "Energy and electricity", value: "electricity" },
];

const POPULAR = ["GDP", "Inflation", "Population", "Agriculture"];

/**
 * Landing hero.
 *
 * Left: who the platform is for, one promise at a time, and the search that
 * gets people into the repository fastest. Right: live intelligence — the
 * real indicators and totals behind the promise, so the page shows its work
 * instead of describing it.
 */
export function Hero({
  indicators,
  stats,
  suggestions = DEFAULT_SUGGESTIONS,
}: {
  indicators: HeroIndicator[];
  stats: HeroStats;
  suggestions?: SearchSuggestion[];
}) {
  const [active, setActive] = React.useState(0);
  const [query, setQuery] = React.useState("");
  const [focused, setFocused] = React.useState(false);
  const audience = AUDIENCES[active];

  const matches = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return suggestions.slice(0, 4);
    return suggestions
      .filter((item) => item.label.toLowerCase().includes(needle))
      .slice(0, 5);
  }, [query, suggestions]);

  const submit = (value: string) => {
    const trimmed = value.trim();
    window.location.href = trimmed
      ? `/datasets?q=${encodeURIComponent(trimmed)}`
      : "/datasets";
  };

  const panel = indicators.slice(0, 4);

  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-white">
      {/* Backdrop: a single soft green bloom, no gradients behind body text. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -right-40 -top-56 h-[620px] w-[620px] rounded-full bg-[radial-gradient(closest-side,rgba(32,190,112,0.18),transparent)]" />
        <div className="absolute -left-56 top-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,rgba(32,190,112,0.09),transparent)]" />
        <div className="bg-green-dots-subtle absolute inset-x-0 top-0 h-[420px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      </div>

      <div className="container relative pb-12 pt-10 sm:pt-14 lg:pb-20 lg:pt-16">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-14">
          {/* ── Left: promise and search ─────────────────────────────── */}
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
                SYNTRIX is for
              </p>
            </div>

            <div
              className="no-scrollbar mt-4 flex snap-x gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible"
              role="tablist"
              aria-label="Choose your audience"
            >
              {AUDIENCES.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={index === active}
                  onClick={() => setActive(index)}
                  className={cn(
                    "snap-start whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                    index === active
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                      : "border-slate-200 bg-white/70 text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                  )}
                >
                  {item.tab}
                </button>
              ))}
            </div>

            <h1
              key={audience.id}
              className="mt-7 animate-fade-in text-balance font-display font-semibold text-display text-slate-900"
            >
              {audience.title}
            </h1>
            <p className="mt-4 max-w-xl text-pretty text-[15px] leading-7 text-slate-600 sm:text-base">
              {audience.text}
            </p>

            {/* Search with suggestions — the primary way in. */}
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                submit(query);
              }}
              className="relative z-20 mt-7"
            >
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pl-4 shadow-card transition-shadow focus-within:border-emerald-400 focus-within:shadow-card-hover">
                <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <input
                  name="q"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => window.setTimeout(() => setFocused(false), 120)}
                  placeholder="Search datasets, competitions, courses…"
                  aria-label="Search SYNTRIX"
                  autoComplete="off"
                  className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                <button
                  type="submit"
                  className="h-10 shrink-0 rounded-lg bg-emerald-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-600"
                >
                  Search
                </button>
              </div>

              {focused && matches.length > 0 ? (
                <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-menu">
                  {matches.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => submit(item.value)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      <span className="truncate">{item.label}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                    </button>
                  ))}
                </div>
              ) : null}
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-slate-500">
              <span className="text-slate-400">Popular</span>
              {POPULAR.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => submit(term)}
                  className="rounded-full border border-slate-200 px-2.5 py-1 font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
                >
                  {term}
                </button>
              ))}
            </div>

            <div className="mt-8 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
              <Link
                href={audience.cta.href}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-600"
              >
                {audience.cta.label}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-200 px-5 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:text-emerald-700 sm:border-transparent sm:px-3"
              >
                Create a free account
              </Link>
            </div>
          </div>

          {/* ── Right: live intelligence ──────────────────────────────── */}
          <div className="relative min-w-0">
            <div className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-card backdrop-blur-sm sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  </span>
                  Nigeria, now
                </h2>
                <Link
                  href="/datasets?category=economy"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Explore <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>

              {panel.length > 0 ? (
                <dl className="mt-3 grid grid-cols-2 gap-2">
                  {panel.map((item) => (
                    <div
                      key={item.key}
                      className="rounded-xl border border-slate-100 bg-white px-3 py-2.5"
                    >
                      <dt className="truncate text-[10px] font-medium uppercase tracking-[0.08em] text-slate-400">
                        {item.label}
                      </dt>
                      <dd className="mt-0.5 truncate font-display text-[17px] font-semibold tracking-tight text-slate-900">
                        {item.value}
                        {item.hint ? (
                          <span className="ml-1 text-[10px] font-normal text-slate-400">
                            {item.hint}
                          </span>
                        ) : null}
                      </dd>
                      <dd className="truncate text-[10.5px] text-slate-400">{item.period}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-white px-3 py-6 text-center text-xs text-slate-500">
                  Live indicators are temporarily unavailable.
                </p>
              )}

              <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-slate-100 sm:grid-cols-4">
                <HeroTotal value={stats.datasets} label="Datasets" />
                <HeroTotal value={stats.competitions} label="Competitions" />
                <HeroTotal value={stats.courses} label="Courses" />
                <HeroTotal value={stats.members} label="Members" />
              </div>

              <p className="mt-3 text-[10.5px] leading-4 text-slate-400">
                Annual figures from the World Bank; the naira rate is a daily
                reference, not a live quote.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroTotal({ value, label }: { value: number; label: string }) {
  return (
    <div className="bg-white px-2 py-2 text-center">
      <p className="font-display text-sm font-semibold tracking-tight text-slate-900">
        {value.toLocaleString("en-NG")}
      </p>
      <p className="text-[10px] uppercase tracking-[0.08em] text-slate-400">{label}</p>
    </div>
  );
}
