import Link from "next/link";
import { Github, Linkedin, Twitter, Youtube } from "lucide-react";
import { Container } from "./container";

const LEGAL_LINKS = [
  { href: "/terms", label: "Terms of use" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Data licences" },
  { href: "/about#data-attribution", label: "Data attribution" },
];

const SOCIALS = [
  { href: "https://github.com/ayomi34/Syntrix", label: "GitHub", Icon: Github },
  { href: "https://twitter.com", label: "X (Twitter)", Icon: Twitter },
  { href: "https://www.linkedin.com", label: "LinkedIn", Icon: Linkedin },
  { href: "https://www.youtube.com", label: "YouTube", Icon: Youtube },
];

/**
 * Footer for the signed-in account area.
 *
 * Deliberately different from the marketing footer: a member who already has
 * an account should not be asked to create one, nor read the platform pitch.
 * This is a slim utility bar — legal links, locale and socials — that keeps
 * the account pages feeling like one product rather than a public site with
 * a logged-in header stuck on top.
 */
export function AccountFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <Container className="py-6 sm:py-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <p className="text-xs leading-5 text-slate-400">
              &copy; {new Date().getFullYear()} SYNTRIX
            </p>
            <nav aria-label="Legal">
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {LEGAL_LINKS.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-xs text-slate-500 transition-colors hover:text-emerald-700"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="flex items-center gap-4 sm:gap-5">
            <span className="text-xs text-slate-400">Nigeria · English</span>
            <ul className="flex items-center gap-2">
              {SOCIALS.map(({ href, label, Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={label}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-emerald-300 hover:text-emerald-700"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </footer>
  );
}
