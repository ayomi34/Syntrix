"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github, Linkedin, Twitter, Youtube } from "lucide-react";
import { Container } from "./container";
import { AccountFooter } from "./account-footer";
import { SlimFooter } from "./slim-footer";
import { Logo } from "./logo";
import { isAccountPath } from "@/lib/routes";

const FOOTER_COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Platform",
    links: [
      { href: "/datasets", label: "Datasets" },
      { href: "/competitions", label: "Competitions" },
      { href: "/learning", label: "Learning centre" },
      { href: "/projects", label: "Projects" },
      { href: "/ai-lab", label: "AI Lab" },
      { href: "/ai", label: "AI assistant" },
    ],
  },
  {
    title: "Community",
    links: [
      { href: "/community", label: "Discussions" },
      { href: "/people", label: "People" },
      { href: "/organisations", label: "Organisations" },
      { href: "/datasets/new", label: "Upload a dataset" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About SYNTRIX" },
      { href: "/pricing", label: "Plans and pricing" },
      { href: "/docs/api", label: "Developer API" },
      { href: "/about#contact", label: "Contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of use" },
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Data licences" },
      { href: "/about#data-attribution", label: "Data attribution" },
    ],
  },
];

const SOCIALS = [
  { href: "https://github.com/ayomi34/Syntrix", label: "GitHub", Icon: Github },
  { href: "https://twitter.com", label: "X (Twitter)", Icon: Twitter },
  { href: "https://www.linkedin.com", label: "LinkedIn", Icon: Linkedin },
  { href: "https://www.youtube.com", label: "YouTube", Icon: Youtube },
];

export function SiteFooter({ signedIn = false }: { signedIn?: boolean }) {
  const pathname = usePathname();

  // The signed-in area has its own compact footer …
  if (isAccountPath(pathname)) return <AccountFooter />;

  // … and the full marketing directory belongs to the landing page only. Every
  // other public page closes with one slim line of legal links, so the footer
  // no longer repeats on every screen.
  if (pathname !== "/") return <SlimFooter />;

  const homeHref = signedIn ? "/dashboard" : "/";

  return (
    <footer className="mt-auto border-t border-emerald-900 bg-emerald-950 bg-green-dots text-white">
      <Container className="py-8 sm:py-12 md:py-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,2.65fr)] lg:gap-12">
          {/* Website identity */}
          <div className="max-w-sm">
            <Logo onDark alwaysShowTagline href={homeHref} />
            <p className="mt-3 hidden text-sm leading-6 text-white/80 sm:mt-4 sm:block">
              Nigeria&apos;s data science, AI and research ecosystem — curated open
              datasets, automated competitions, structured courses and a collaborative
              professional community.
            </p>
            <div className="mt-5 hidden items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-white/90 sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Built for Nigeria · Open to the world
            </div>
          </div>

          {/* Directory */}
          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-4 gap-y-6 border-t border-white/10 pt-6 sm:border-0 sm:pt-0 sm:gap-y-8 sm:grid-cols-4"
          >
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300 sm:text-xs sm:tracking-[0.14em] sm:text-white">
                  {column.title}
                </h4>
                <ul className="mt-2.5 space-y-1.5 sm:mt-4 sm:space-y-2.5">
                  {column.links.map((link) => (
                    <li key={`${column.title}-${link.href}-${link.label}`}>
                      <Link
                        href={link.href}
                        className="text-[13px] leading-5 text-white/80 transition-colors hover:text-white sm:text-sm"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </Container>

      {/* Bottom bar */}
      <div className="border-t border-white/10 bg-emerald-950/60">
        <Container className="flex flex-col items-center gap-3 py-4 text-center sm:flex-row sm:justify-between sm:py-5 sm:text-left">
          <p className="text-[11px] leading-5 text-white/75 sm:text-xs">
            &copy; {new Date().getFullYear()} SYNTRIX
            <span className="hidden sm:inline"> · Where Data Meets Discovery. All rights reserved.</span>
          </p>
          <div className="flex items-center gap-4">
            <span className="hidden text-xs text-white/75 sm:inline">Nigeria · English</span>
            <ul className="flex items-center gap-2.5">
              {SOCIALS.map(({ href, label, Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={label}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:border-emerald-300 hover:bg-white/15"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </div>
    </footer>
  );
}
