import { cn } from "@/lib/utils";
import { SOURCE_LOGOS } from "@/lib/source-marks";

/**
 * Scrolling band of the real agency logos.
 *
 * The marks are displayed on their own — no wordmarks, no captions — so the
 * band has to stay quiet around them: a shared height, generous spacing, and
 * edge fades that let the row run off the screen. Each image carries the full
 * publisher name for screen readers, since nothing is printed beside it.
 */
export function SourceMarquee({
  label = "Data published by",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const row = [...SOURCE_LOGOS, ...SOURCE_LOGOS];

  return (
    <section className={cn("border-b border-slate-200 bg-white py-8 sm:py-10", className)}>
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
            {row.map((logo, index) => (
              <li
                key={`${logo.key}-${index}`}
                className="flex h-12 shrink-0 items-center pr-12 sm:h-14 sm:pr-16"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/sources/${logo.key}.png`}
                  alt={logo.alt}
                  className="h-9 w-auto object-contain opacity-90 transition-opacity hover:opacity-100 sm:h-11"
                  loading="lazy"
                  decoding="async"
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
