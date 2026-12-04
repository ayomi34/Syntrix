import Link from "next/link";
import { Github, Linkedin, Twitter, Youtube } from "lucide-react";
import { Container } from "./container";
import { Logo } from "./logo";

const LEGAL_LINKS = [
  { href: "/datasets", label: "Datasets" },
  { href: "/competitions", label: "Competitions" },
  { href: "/learning", label: "Learning" },
  { href: "/terms", label: "Terms of use" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/about#data-attribution", label: "Data attribution" },
];

const SOCIALS = [
  { href: "https://github.com/ayomi34/Syntrix", label: "GitHub", Icon: Github },
  { href: "https://twitter.com", label: "X (Twitter)", Icon: Twitter },
  { href: "https://www.linkedin.com", label: "LinkedIn", Icon: Linkedin },
  { href: "https://www.youtube.com", label: "YouTube", Icon: Youtube },
];

/**
 * Footer for the signed-in account area: dark green with dotted texture,
 * white text and SYNTRIX website identity, without public marketing CTAs.
 */
export function AccountFooter() {
  return (
    <footer className="mt-auto border-t border-emerald-900 bg-emerald-950 bg-green-dots text-white">
      <Container className="py-8 sm:py-9">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2.5">
            <Logo onDark alwaysShowTagline href="/dashboard" />
            <p className="max-w-md text-xs leading-5 text-white/75">
              Nigeria&apos;s data science, AI and research ecosystem · &copy;{" "}
              {new Date().getFullYear()} SYNTRIX
            </p>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between lg:gap-8">
            <nav aria-label="Account footer">
              <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {LEGAL_LINKS.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-xs font-medium text-white/80 transition-colors hover:text-white"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="flex items-center gap-4">
              <span className="text-xs text-white/70">Nigeria · English</span>
              <ul className="flex items-center gap-2">
                {SOCIALS.map(({ href, label, Icon }) => (
                  <li key={label}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer noopener"
                      aria-label={label}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:border-emerald-300 hover:bg-white/15"
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </Container>
    </footer>
  );
}
