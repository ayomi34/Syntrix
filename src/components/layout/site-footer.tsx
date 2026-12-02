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
    <footer className="border-t border-slate-200 bg-white">
      <Container className="py-10">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <LogoMark />
              <div className="leading-tight">
                <div className="text-base font-bold text-slate-900">SYNTRIX</div>
                <div className="text-xs font-medium uppercase tracking-wider text-emerald-700">
                  Where Data Meets Discovery
                </div>
              </div>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-6 text-slate-500">
              Nigeria&apos;s data science, AI and research ecosystem: open datasets,
              real competitions, structured learning and a serious professional
              community — built for Android phones, tablets and desktops.
            </p>
            <p className="mt-4 text-xs text-slate-400">
              Prices are shown in Nigerian Naira (NGN / &#8358;). Dates use DD/MM/YYYY
              (Africa/Lagos).
            </p>
          </div>
          {FOOTER_LINKS.map((group) => (
            <div key={group.title}>
              <h4 className="text-sm font-semibold text-slate-900">{group.title}</h4>
              <ul className="mt-3 space-y-2">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-slate-500 hover:text-emerald-700"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-slate-100 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} SYNTRIX. Independent platform. No
            institutional partnership or endorsement is claimed unless formally verified
            on the organisation&apos;s profile.
          </p>
          <p>
            Dataset entries link to their original publishers. Respect every
            publisher&apos;s licence and Nigerian data protection law.
          </p>
        </div>
      </Container>
    </footer>
  );
}
