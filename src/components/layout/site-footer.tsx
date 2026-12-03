"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github, Linkedin, Twitter, Youtube } from "lucide-react";
import { Container } from "./container";
import { AccountFooter } from "./account-footer";
import { isAccountPath } from "@/lib/routes";

/**
 * Kaggle-style footer: a wide multi-column link directory with a slim
 * bottom bar carrying the copyright, locale and social links.
 *
 * The platform pitch and the "create a free account" calls to action live
 * on the landing page, where there is room for them. The footer is a
 * directory — it tells you where everything is, and nothing more.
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
    ],
  },
  {
    title: "Contribute",
    links: [
      { href: "/datasets/new", label: "Upload a dataset" },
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
      </Container>

      {/* Bottom bar */}
      <div className="border-t border-slate-200 bg-slate-50">
        <Container className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-slate-400">
            &copy; {new Date().getFullYear()} SYNTRIX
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
