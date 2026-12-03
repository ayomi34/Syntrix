"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github, Linkedin, Twitter, Youtube } from "lucide-react";
import { LogoMark } from "./logo";
import { Container } from "./container";
import { AccountFooter } from "./account-footer";
import { isAccountPath } from "@/lib/routes";

/**
 * Kaggle-style footer: a wide multi-column link directory with a brand
 * column on the left, and a slim bottom bar carrying the copyright, locale
 * and social links.
 */
const FOOTER_COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Platform",
    links: [
      { href: "/datasets", label: "Datasets" },
      { href: "/competitions", label: "Competitions" },
      { href: "/learning", label: "Learning centre" },
      { href: "/projects", label: "Projects" },
      { href: "/ai", label: "AI assistant" },
    ],
  },
  {
    title: "Community",
    links: [
      { href: "/community", label: "Discussions" },
      { href: "/people", label: "People directory" },
      { href: "/organisations", label: "Organisations" },
      { href: "/community/new", label: "Start a discussion" },
      { href: "/signup", label: "Join SYNTRIX" },
    ],
  },
  {
    title: "Contribute",
    links: [
      { href: "/datasets/new", label: "Upload a dataset" },
      { href: "/competitions/new", label: "Host a competition" },
      { href: "/organisations/new", label: "Verify your organisation" },
      { href: "/projects/new", label: "Share a project" },
      { href: "/pricing", label: "Plans and pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About SYNTRIX" },
      { href: "/pricing", label: "Pricing" },
      { href: "/people", label: "Our people" },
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

export function SiteFooter() {
  const pathname = usePathname();

  // Signed-in pages get the slim account footer: no platform pitch, no
  // "create a free account" call to action.
  if (isAccountPath(pathname)) return <AccountFooter />;

  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <Container className="py-12 md:py-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2.7fr)] lg:gap-16">
          {/* Brand column */}
          <div>
            <div className="flex items-center gap-2.5">
              <LogoMark />
              <div className="leading-tight">
                <div className="text-lg font-bold tracking-tight text-slate-900">
                  SYNTRIX
                </div>
                <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-600">
                  Where Data Meets Discovery
                </div>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-500">
              Nigeria&apos;s data science, AI and research ecosystem — open datasets,
              real competitions, structured learning and a serious professional
              community, built for the phones and data budgets people actually use.
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-500 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-600"
              >
                Create a free account
              </Link>
              <Link
                href="/competitions/new"
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900"
              >
                Host a competition
              </Link>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-400">
              Core access to datasets, competitions and courses is free.
            </p>
          </div>

          {/* Link directory */}
          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:grid-cols-5"
          >
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h4 className="text-sm font-semibold text-slate-900">{column.title}</h4>
                <ul className="mt-3.5 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={`${column.title}-${link.href}-${link.label}`}>
                      <Link
                        href={link.href}
                        className="text-sm text-slate-500 transition-colors hover:text-emerald-700"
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
      <div className="border-t border-slate-200 bg-slate-50">
        <Container className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-slate-400">
            &copy; {new Date().getFullYear()} SYNTRIX. Where Data Meets Discovery.
          </p>
          <div className="flex items-center gap-5">
            <span className="text-xs text-slate-400">Nigeria · English</span>
            <ul className="flex items-center gap-3">
              {SOCIALS.map(({ href, label, Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={label}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-emerald-300 hover:text-emerald-700"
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
