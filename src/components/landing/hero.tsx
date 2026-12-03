"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type HeroActivityItem = {
  id: string;
  title: string;
  href: string;
  tag: string;
  meta: string;
  time: string;
};

const AUDIENCES = [
  {
    id: "seekers",
    tab: "Data seekers",
    title: "Find the data that moves Nigerian work forward",
    text: "Search attributed datasets from the NBS, CBN, NPC, NiMet and the World Bank — every entry carrying licence, coverage and data-quality notes.",
    cta: { href: "/datasets", label: "Browse datasets" },
  },
  {
    id: "builders",
    tab: "Benchmark builders",
    title: "Build benchmarks the community can trust",
    text: "Turn your evaluation criteria into competitions and tasks with private test sets, transparent metrics and reproducible leaderboards.",
    cta: { href: "/competitions/new", label: "Host a competition" },
  },
  {
    id: "practitioners",
    tab: "AI practitioners",
    title: "Ship models on real Nigerian problems",
    text: "Food prices, inflation, flood risk, school performance — train, evaluate and publish work on problems that actually bite.",
    cta: { href: "/learning", label: "Start learning" },
  },
  {
    id: "setters",
    tab: "Competition setters",
    title: "Run challenges that shape the field",
    text: "Universities, agencies, startups and businesses publish challenges, sponsor prizes in naira and recruit from the leaderboard.",
    cta: { href: "/organisations/new", label: "Verify your organisation" },
  },
];

/**
 * Kaggle-style hero: an audience switcher, one sharp headline, a large
 * search field and a horizontally scrolling rail of platform activity.
 */
export function Hero({ activity }: { activity: HeroActivityItem[] }) {
  const [active, setActive] = React.useState(0);
  const audience = AUDIENCES[active];

  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-white">
      {/* Backdrop: layered green ridges, drawn rather than imported. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(70%_60%_at_50%_0%,rgba(32,190,112,0.16),transparent_70%)]" />
        <svg
          className="absolute inset-x-0 bottom-0 h-[320px] w-full"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          fill="none"
        >
          <path
            d="M0 214 C 210 150 320 236 520 196 C 720 156 840 244 1040 204 C 1240 164 1340 226 1440 198 L1440 320 L0 320 Z"
            fill="#F4FAF6"
          />
          <path
            d="M0 246 C 190 200 330 268 520 236 C 710 204 860 274 1060 240 C 1260 206 1350 258 1440 238 L1440 320 L0 320 Z"
            fill="#E9F4EE"
          />
          <path
            d="M0 278 C 200 246 340 296 540 270 C 740 244 880 300 1080 274 C 1280 248 1360 288 1440 276 L1440 320 L0 320 Z"
            fill="#D7E9DF"
          />
        </svg>
      </div>

      <div className="container relative pb-10 pt-10 sm:pt-14 lg:pb-16 lg:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold text-emerald-700">SYNTRIX is for</p>
          <div
            className="no-scrollbar mt-3 flex snap-x gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center sm:overflow-visible"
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
                  "snap-start whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  index === active
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                )}
              >
                {item.tab}
              </button>
            ))}
          </div>

          <h1 className="mt-7 text-balance font-bold text-display text-slate-900">
            {audience.title}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-balance text-lead text-slate-600">
            {audience.text}
          </p>

          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const value = String(new FormData(form).get("q") ?? "").trim();
              window.location.href = value
                ? `/datasets?q=${encodeURIComponent(value)}`
                : "/datasets";
            }}
            className="mx-auto mt-8 flex w-full max-w-2xl items-center gap-2 rounded-full border border-slate-200 bg-white p-1.5 pl-5 shadow-card transition-shadow focus-within:border-emerald-400 focus-within:shadow-card-hover"
          >
            <Search className="h-5 w-5 shrink-0 text-slate-400" />
            <input
              name="q"
              type="search"
              placeholder="Search datasets, competitions, courses…"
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

          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link
              href={audience.cta.href}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-emerald-600"
            >
              {audience.cta.label}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 text-base font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900"
            >
              Create a free account
            </Link>
          </div>
        </div>

        {/* Activity rail — mirrors the Kaggle hero's scrolling activity row. */}
        {activity.length > 0 ? (
          <div className="mt-12 lg:mt-16">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-emerald-700">
                Happening on SYNTRIX
              </h2>
              <Link
                href="/datasets"
                className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
              >
                Browse the repository →
              </Link>
            </div>
            <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
              {activity.map((item) => (
                <li key={`${item.tag}-${item.id}`} className="w-[260px] shrink-0 snap-start sm:w-[300px]">
                  <Link
                    href={item.href}
                    className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        {item.tag}
                      </span>
                      <span className="text-[11px] text-slate-400">{item.time}</span>
                    </div>
                    <span className="mt-2 text-sm font-semibold leading-snug text-slate-900">
                      {item.title}
                    </span>
                    <span className="mt-auto pt-3 text-xs text-slate-500">{item.meta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
