"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  Trophy,
  User,
  X,
} from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, getInitials } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

const NAV_LINKS = [
  { href: "/datasets", label: "Datasets" },
  { href: "/playground", label: "Playground" },
  { href: "/competitions", label: "Competitions" },
  { href: "/learning", label: "Learning" },
  { href: "/community", label: "Community" },
  { href: "/projects", label: "Projects" },
  { href: "/organisations", label: "Organisations" },
];

type HeaderProfile = Pick<
  Profile,
  "id" | "username" | "full_name" | "avatar_url" | "role" | "points"
> | null;

/**
 * Global header — Kaggle-inspired: a slim white bar with the wordmark, a
 * text navigation row with a green active underline, an inline search field
 * and the account cluster on the right. Below `lg` the navigation collapses
 * into a slide-down panel so the bar stays usable one-handed on phones.
 */
export function HeaderNav({
  profile,
  signedIn,
  notificationCount,
}: {
  profile: HeaderProfile;
  signedIn: boolean;
  notificationCount: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const term = query.trim();
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
    setSearchOpen(false);
  }

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="container flex h-14 items-center gap-2 sm:h-16 sm:gap-4">
        <Logo />

        {/* Primary navigation — desktop */}
        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "border-emerald-500 text-emerald-700"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Inline search — tablet and up */}
        <form
          onSubmit={submitSearch}
          role="search"
          className="ml-auto hidden w-72 xl:block"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search everything on SYNTRIX…"
              aria-label="Search SYNTRIX"
              className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
        </form>

        {/* Account cluster */}
        <div className="ml-auto flex items-center gap-1.5 xl:ml-0">
          {/* Mobile search toggle */}
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label={searchOpen ? "Close search" : "Search"}
            aria-expanded={searchOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 xl:hidden"
          >
            {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>

          {signedIn && profile ? (
            <>
              <Button asChild variant="outline" size="sm" className="hidden h-9 sm:inline-flex">
                <Link href="/datasets/new">
                  <Plus className="h-3.5 w-3.5" />
                  Upload
                </Link>
              </Button>
              <Button asChild variant="ghost" size="icon" aria-label="Notifications">
                <Link href="/notifications" className="relative">
                  <Bell className="h-5 w-5" />
                  {notificationCount > 0 ? (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold text-white">
                      {notificationCount > 9 ? "9+" : notificationCount}
                    </span>
                  ) : null}
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="flex items-center gap-1 rounded-full p-0.5 pr-1.5 transition-colors hover:bg-slate-100"
                    aria-label="Account menu"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                      <AvatarFallback>{getInitials(profile.full_name || profile.username)}</AvatarFallback>
                    </Avatar>
                    <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {profile.full_name || profile.username}
                      </span>
                      <span className="truncate text-xs text-slate-500">
                        @{profile.username}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">
                      <LayoutDashboard className="h-4 w-4" /> Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/people/${profile.username}`}>
                      <User className="h-4 w-4" /> Public profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard/competitions">
                      <Trophy className="h-4 w-4" /> My competitions
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard/projects">
                      <FolderKanban className="h-4 w-4" /> My projects
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard/settings">
                      <Settings className="h-4 w-4" /> Settings
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem asChild>
                        <Link href="/admin">
                          <Shield className="h-4 w-4" /> Administration
                        </Link>
                      </DropdownMenuItem>
                    </>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={signOut}>
                    <LogOut className="h-4 w-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              {/* On phones the auth actions live in the menu panel so the
                  header never overflows a 360px screen. */}
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden h-9 px-3 sm:inline-flex"
              >
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm" className="hidden h-9 px-4 sm:inline-flex">
                <Link href="/signup">Register</Link>
              </Button>
            </>
          )}

          {/* Mobile navigation toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile search sheet */}
      {searchOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-3 xl:hidden">
          <form onSubmit={submitSearch} role="search">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search everything on SYNTRIX…"
                aria-label="Search SYNTRIX"
                className="h-11 w-full rounded-full border border-slate-200 bg-slate-50 pl-10 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </form>
        </div>
      ) : null}

      {/* Mobile navigation panel */}
      {mobileOpen ? (
        <nav
          className="max-h-[calc(100vh-3.5rem)] animate-slide-down overflow-y-auto border-t border-slate-200 bg-white px-4 pb-6 pt-2 lg:hidden"
          aria-label="Mobile"
        >
          <div className="flex flex-col">
            {NAV_LINKS.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between border-b border-slate-100 py-3.5 text-[15px] font-medium transition-colors",
                    active ? "text-emerald-700" : "text-slate-700 hover:text-emerald-700"
                  )}
                >
                  {link.label}
                  {active ? <span className="h-2 w-2 rounded-full bg-emerald-500" /> : null}
                </Link>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {signedIn ? (
              <>
                <Button asChild className="w-full">
                  <Link href="/dashboard">Go to dashboard</Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link href="/datasets/new">
                    <Plus className="h-4 w-4" />
                    Upload a dataset
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button asChild className="w-full">
                  <Link href="/signup">Create your free account</Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link href="/login">Sign in</Link>
                </Button>
              </>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
