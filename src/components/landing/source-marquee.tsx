import { cn } from "@/lib/utils";
import { sourceWordmark, type SourceWordmark } from "@/lib/source-marks";

/**
 * Scrolling strip of data sources, set as typographic wordmarks.
 *
 * Each publisher is typeset with Poppins rather than dropped in as a raster
 * crest: tight-and-heavy for names with presence, wide-tracked caps for
 * acronyms, and a two-line stacked lockup for the long institutional titles.
 * A hairline sits beneath the whole band so the marks read as a masthead row
 * instead of a list of words, and the palette never leaves green on white.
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
    <section className={cn("border-b border-slate-200 bg-white py-9 sm:py-11", className)}>
      <div className="container">
        <p className="flex items-center justify-center gap-2.5 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          <span className="h-px w-6 bg-slate-200" aria-hidden="true" />
          {label}
          <span className="h-px w-6 bg-slate-200" aria-hidden="true" />
        </p>

        <div className="relative mt-6 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-14 bg-gradient-to-r from-white to-transparent sm:w-20" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 bg-gradient-to-l from-white to-transparent sm:w-20" />
          <ul className="flex w-max animate-marquee items-center motion-reduce:animate-none">
            {row.map((source, index) => (
              <li
                key={`${source}-${index}`}
                className="group flex items-center pr-10 sm:pr-14"
                aria-label={sourceWordmark(source).full}
              >
                <Wordmark mark={sourceWordmark(source)} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Wordmark({ mark }: { mark: SourceWordmark }) {
  const type = "font-display leading-none";

  return (
    /* Every mark occupies the same vertical slot and hangs from the bottom, so
       the anchor rules line up across the row no matter which style is used. */
    <span aria-hidden="true" className="flex h-[54px] flex-col justify-end">
      {mark.style === "bold" ? (
        <span
          className={cn(
            type,
            "text-[19px] font-semibold tracking-[-0.035em] text-slate-800 sm:text-[21px]"
          )}
        >
          {mark.lines[0]}
        </span>
      ) : null}

      {mark.style === "track" ? (
        <span
          className={cn(
            type,
            "text-[14px] font-semibold uppercase tracking-[0.2em] text-slate-700 sm:text-[15px]"
          )}
        >
          {mark.lines[0]}
        </span>
      ) : null}

      {mark.style === "mono" ? (
        <span
          className={cn(
            type,
            "text-[17px] font-bold uppercase tracking-[0.04em] text-slate-800 sm:text-[18px]"
          )}
        >
          {mark.lines[0]}
        </span>
      ) : null}

      {mark.style === "stack" ? (
        <span className={cn(type, "flex flex-col gap-[3px]")}>
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-slate-800 sm:text-[15px]">
            {mark.lines[0]}
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-emerald-700">
            {mark.lines[1]}
          </span>
        </span>
      ) : null}

      {/* The rule is the mark's anchor: it grounds the type like a logotype. */}
      <span className="mt-1.5 h-[2px] w-full rounded-full bg-slate-200 transition-colors group-hover:bg-emerald-500" />

      <span className="mt-1.5 h-[12px] text-[9.5px] font-medium uppercase leading-none tracking-[0.14em] text-slate-400">
        {mark.note ?? ""}
      </span>
    </span>
  );
}
