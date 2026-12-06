import Link from "next/link";
import { Container } from "./container";

/**
 * Everything that is not the landing page gets a single-line footer instead of
 * the full marketing directory: the legal links plus the copyright. The full
 * directory belongs to the home page, where it helps people explore.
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
      <Container className="flex flex-col items-center gap-3 py-5 text-center sm:flex-row sm:justify-between sm:text-left">
        <p className="text-xs leading-5 text-slate-500">
          &copy; {new Date().getFullYear()} SYNTRIX · Where Data Meets Discovery
        </p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-xs font-medium text-slate-500 transition-colors hover:text-emerald-700"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </footer>
  );
}
