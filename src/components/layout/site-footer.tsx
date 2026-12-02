import Link from "next/link";
import { LogoMark } from "./logo";
import { Container } from "./container";

const FOOTER_LINKS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Platform",
    links: [
      { href: "/datasets", label: "Nigerian datasets" },
      { href: "/competitions", label: "Competitions" },
      { href: "/learning", label: "Learning centre" },
      { href: "/community", label: "Community" },
      { href: "/projects", label: "Projects" },
    ],
  },
  {
    title: "Organisations",
    links: [
      { href: "/organisations", label: "Directory" },
      { href: "/organisations/new", label: "Verify your organisation" },
      { href: "/competitions/new", label: "Host a competition" },
      { href: "/pricing", label: "Plans and pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About SYNTRIX" },
      { href: "/people", label: "People" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms of use" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="h-1 w-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-400" />
      <Container className="py-10 md:py-14">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="sm:col-span-2 lg:col-span-1">
            <div className="flex items-center gap-2.5">
              <LogoMark />
              <div className="leading-tight">
                <div className="text-base font-bold tracking-tight text-slate-900">
                  SYNTRIX
                </div>
                <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-emerald-600">
                  Where Data Meets Discovery
                </div>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-500">
              Nigeria&apos;s data science, AI and research ecosystem: open datasets,
              real competitions, structured learning and a serious professional
              community — built for Android phones, tablets and desktops.
            </p>
            <p className="mt-4 text-xs leading-5 text-slate-400">
              Prices are shown in Nigerian Naira (NGN / &#8358;). Dates use DD/MM/YYYY
              (Africa/Lagos).
            </p>
          </div>

          {FOOTER_LINKS.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-semibold text-slate-900">{group.title}</h4>
              <ul className="mt-3 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.href}>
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
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-slate-100 pt-6 text-xs leading-5 text-slate-400 sm:flex-row sm:items-start sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} SYNTRIX. Independent platform. No
            institutional partnership or endorsement is claimed unless formally
            verified on the organisation&apos;s profile.
          </p>
          <p className="sm:max-w-xs sm:text-right">
            Dataset entries link to their original publishers. Respect every
            publisher&apos;s licence and Nigerian data protection law.
          </p>
        </div>
      </Container>
    </footer>
  );
}
