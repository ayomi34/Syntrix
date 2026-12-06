import Link from "next/link";
import { ArrowUpRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LiveMetric } from "@/lib/live-data";

/**
 * "Nigeria right now" — a compact band of live macro indicators above the
 * platform's own totals. Each tile names its period and source, and the trend
 * arrow only appears when there is a previous reading to compare with.
 */
export function LiveEconomy({ metrics }: { metrics: LiveMetric[] }) {
  if (metrics.length === 0) {
    return (
      <section className="border-b border-slate-200 bg-white">
        <div className="container flex flex-wrap items-center justify-between gap-2 py-4">
          <p className="inline-flex items-center gap-2 text-xs text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Nigeria indicators are temporarily unavailable.
          </p>
          <Link
            href="/datasets?category=economy"
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Browse economic datasets →
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="container py-4 sm:py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
            </span>
            Nigeria right now
          </h2>
          <p className="text-[11px] text-slate-400">
            World Bank and ExchangeRate-API · refreshed hourly
          </p>
        </div>

        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
          {metrics.map((metric) => {
            const up = metric.changePct !== null && metric.changePct > 0;
            const flat = metric.changePct === null || Math.abs(metric.changePct) < 0.05;
            const good = flat ? null : up === metric.higherIsBetter;
            const TrendIcon = flat ? Minus : up ? TrendingUp : TrendingDown;

            return (
              <li
                key={metric.key}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition-colors hover:border-emerald-300"
              >
                <p className="truncate text-[10.5px] font-medium uppercase tracking-[0.08em] text-slate-400">
                  {metric.label}
                </p>
                <p className="mt-0.5 truncate text-lg font-semibold tracking-tight text-slate-900">
                  {metric.value}
                  {metric.hint ? (
                    <span className="ml-1 text-[10px] font-normal text-slate-400">
                      {metric.hint}
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                  <TrendIcon
                    className={cn(
                      "h-3 w-3 shrink-0",
                      good === null
                        ? "text-slate-400"
                        : good
                          ? "text-emerald-600"
                          : "text-slate-700"
                    )}
                    aria-hidden="true"
                  />
                  {metric.changePct === null ? (
                    <span className="truncate">{metric.period}</span>
                  ) : (
                    <span className="truncate">
                      {Math.abs(metric.changePct).toFixed(1)}% · {metric.period}
                    </span>
                  )}
                </p>
              </li>
            );
          })}
        </ul>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Annual figures from the World Bank; the naira rate is a daily reference,
            not a live market quote.
          </span>
          <Link
            href="/datasets"
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
          >
            Download the underlying data <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </section>
  );
}
