import { cn } from "@/lib/utils";

/**
 * Scrolling strip of data sources — the Kaggle "trusted by" logo band,
 * rendered as text wordmarks so the interface stays free of third-party
 * brand assets.
 */
export function SourceMarquee({
  sources,
  label = "Data published by",
  className,
}: {
  sources: string[];
  label?: string;
  className?: string;
}) {
  if (sources.length === 0) return null;
  const row = [...sources, ...sources];

  return (
    <section className={cn("border-b border-slate-200 bg-white py-10", className)}>
      <div className="container">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
          {label}
        </p>
        <div className="relative mt-6 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent" />
          <ul className="flex w-max animate-marquee items-center motion-reduce:animate-none">
            {row.map((source, index) => (
              <li
                key={`${source}-${index}`}
                className="whitespace-nowrap pr-10 text-lg font-semibold tracking-tight text-slate-400 transition-colors hover:text-emerald-700"
              >
                {source}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
