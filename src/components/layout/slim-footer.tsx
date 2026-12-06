import Link from "next/link";
import { Container } from "./container";

/**
 * Everything that is not the landing page gets a single-line footer instead of
 * the full marketing directory: the legal links plus the copyright. The full
 * directory belongs to the home page, where it helps people explore.
 *
 * Phones get one centred column with a hairline between the links and the
 * copyright, so the bar never looks scattered across a row.
 */
const LINKS = [
  { href: "/about", label: "About" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/docs/api", label: "API" },
  { href: "/about#contact", label: "Contact" },
];

export function SlimFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <Container className="flex flex-col items-center py-4 text-center sm:flex-row sm:justify-between sm:py-5 sm:text-left">
        <nav aria-label="Footer" className="w-full sm:w-auto">
          <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-[12px] font-medium text-slate-500 transition-colors hover:text-emerald-700"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="mt-3 w-full border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-400 sm:mt-0 sm:w-auto sm:border-0 sm:pt-0 sm:text-xs sm:text-slate-500">
          &copy; {new Date().getFullYear()} SYNTRIX
        </p>
      </Container>
    </footer>
  );
}
