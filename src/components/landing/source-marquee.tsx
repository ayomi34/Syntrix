import { cn } from "@/lib/utils";
import { sourceMark } from "@/lib/source-marks";

/**
 * Scrolling strip of data sources — the "trusted by" band, built as logo
 * lockups: a monogram tile plus the publisher's short wordmark.
 *
 * Real agency crests are multi-colour and would fight the green/white system
 * (and the low-resolution versions available online look worse than nothing),
 * so each publisher is represented by a mark drawn in the product's own
 * palette. The short wordmark sits beside it so nobody has to decode an
 * acronym on their own.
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
    <section className={cn("border-b border-slate-200 bg-white py-8 sm:py-10", className)}>
      <div className="container">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
          {label}
        </p>
        <div className="relative mt-5 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-white to-transparent sm:w-16" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-white to-transparent sm:w-16" />
          <ul className="flex w-max animate-marquee items-center motion-reduce:animate-none">
            {row.map((source, index) => {
              const mark = sourceMark(source);
              return (
                <li
                  key={`${source}-${index}`}
                  className="flex items-center gap-2.5 pr-8 sm:pr-10"
                  aria-label={mark.full}
                >
                  <span
                    aria-hidden="true"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-emerald-50 text-[10px] font-bold tracking-tight text-emerald-700 sm:h-10 sm:w-10 sm:text-[11px]"
                  >
                    {mark.glyph}
                  </span>
                  <span
                    aria-hidden="true"
                    className="whitespace-nowrap text-sm font-semibold tracking-tight text-slate-500 transition-colors group-hover:text-emerald-700 sm:text-[15px]"
                  >
                    {mark.name}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
