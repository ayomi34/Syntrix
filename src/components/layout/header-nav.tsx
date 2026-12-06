"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  Compass,
  Database,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  Shield,
  Trophy,
  Upload,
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

type NavItem = { href: string; label: string };

/** Four primary destinations, each holding its related pages. */
const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Explore",
    items: [
      { href: "/datasets", label: "Datasets" },
      { href: "/playground", label: "Playground" },
      { href: "/projects", label: "Projects" },
    ],
  },
  {
    label: "Compete",
    items: [
      { href: "/competitions", label: "Competitions" },
      { href: "/competitions/new", label: "Host a competition" },
      { href: "/organisations", label: "Organisations" },
    ],
  },
  {
    label: "Learn",
    items: [
      { href: "/learning", label: "Learning centre" },
      { href: "/ai-lab", label: "AI Lab" },
      { href: "/ai", label: "AI assistant" },
    ],
  },
  {
    label: "Community",
    items: [
      { href: "/community", label: "Discussions" },
      { href: "/people", label: "People" },
    ],
  },
];

type HeaderProfile = Pick<
  Profile,
  "id" | "username" | "full_name" | "avatar_url" | "role" | "points"
> | null;

/** Three-line menu glyph, used only for the signed-out mobile drawer. */
function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      className="h-5 w-5"
    >
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  );
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Site header: compact white bar, wordmark, four grouped navigation menus and
 * the account cluster. Search and the account menu carry the secondary actions
 * so the bar never fills up with buttons.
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
  const [exploreOpen, setExploreOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setExploreOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileOpen && !searchOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, searchOpen]);

  const isAdmin = profile?.role === "admin" || profile?.role === "super_admin";

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const term = query.trim();
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
    setSearchOpen(false);
    setMobileOpen(false);
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="container flex h-14 items-center gap-4 sm:gap-6">
        <Logo href={signedIn ? "/dashboard" : "/"} />

        {signedIn ? (
          <Link
            href="/dashboard"
            className={cn(
              "hidden items-center gap-1 rounded-lg px-2.5 py-2 text-sm transition-colors lg:inline-flex",
              pathname === "/dashboard" || pathname.startsWith("/dashboard/")
                ? "font-medium text-emerald-700"
                : "font-normal text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            Dashboard
          </Link>
        ) : null}

        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary">
          {NAV_GROUPS.map((group) => (
            <DesktopNavGroup key={group.label} group={group} pathname={pathname} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={() => setSearchOpen((open) => !open)}
            aria-label={searchOpen ? "Close search" : "Search"}
            aria-expanded={searchOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            {searchOpen ? <X className="h-[18px] w-[18px]" /> : <Search className="h-[18px] w-[18px]" />}
          </button>

          {signedIn && profile ? (
            <>
              <Link
                href="/notifications"
                aria-label={
                  notificationCount > 0 ? `Notifications, ${notificationCount} unread` : "Notifications"
                }
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <Bell className="h-[18px] w-[18px]" />
                {notificationCount > 0 ? (
                  <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-emerald-500" />
                ) : null}
              </Link>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="ml-0.5 flex items-center gap-1 rounded-full p-0.5 pr-1 transition-colors hover:bg-slate-100"
                    aria-label="Account menu"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                      <AvatarFallback>{getInitials(profile.full_name || profile.username)}</AvatarFallback>
                    </Avatar>
                    <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel>
                    <span className="flex items-center gap-2.5">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                        <AvatarFallback>
                          {getInitials(profile.full_name || profile.username)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {profile.full_name || profile.username}
                        </span>
                        <span className="truncate text-xs font-normal text-slate-500">
                          @{profile.username}
                        </span>
                      </span>
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />

                  {/* Your workspace */}
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">
                      <LayoutDashboard className="h-4 w-4" /> Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/notifications">
                      <Bell className="h-4 w-4" /> Notifications
                      {notificationCount > 0 ? (
                        <span className="ml-auto rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                          {notificationCount > 9 ? "9+" : notificationCount}
                        </span>
                      ) : null}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard/datasets">
                      <Database className="h-4 w-4" /> My datasets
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
                    <Link href="/dashboard/learning">
                      <GraduationCap className="h-4 w-4" /> My learning
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard/settings">
                      <Settings className="h-4 w-4" /> Settings
                    </Link>
                  </DropdownMenuItem>

                  {/* Browse the platform — one entry that opens in place,
                      instead of a long list of every section. */}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={(event) => {
                      event.preventDefault();
                      setExploreOpen((open) => !open);
                    }}
                    aria-expanded={exploreOpen}
                  >
                    <Compass className="h-4 w-4" /> Explore
                    <ChevronDown
                      className={cn(
                        "ml-auto h-3.5 w-3.5 text-slate-400 transition-transform duration-150",
                        exploreOpen ? "rotate-180" : null
                      )}
                    />
                  </DropdownMenuItem>
                  {exploreOpen ? (
                    <div className="mb-1 ml-3 border-l border-slate-200 pl-1.5">
                      {NAV_GROUPS.flatMap((group) => group.items).map((item) => (
                        <DropdownMenuItem key={item.href} asChild>
                          <Link href={item.href}>{item.label}</Link>
                        </DropdownMenuItem>
                      ))}
                    </div>
                  ) : null}

                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/datasets/new">
                      <Upload className="h-4 w-4" /> Upload dataset
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/people/${profile.username}`}>
                      <User className="h-4 w-4" /> Public profile
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin ? (
                    <DropdownMenuItem asChild>
                      <Link href="/admin">
                        <Shield className="h-4 w-4" /> Administration
                      </Link>
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={signOut}>
                    <LogOut className="h-4 w-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <div className="ml-1 flex items-center gap-1.5">
              <Link
                href="/login"
                className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 sm:inline-flex"
              >
                Sign in
              </Link>
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="/signup">Register</Link>
              </Button>
            </div>
          )}

          {/* Visitors who are not signed in have no account menu, so they keep a
              menu button. Members use the avatar menu instead — one drawer, not
              two competing ones. */}
          {!signedIn ? (
            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              className="ml-0.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <MenuIcon />}
            </button>
          ) : null}
        </div>
      </div>

      {searchOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-3">
          <form onSubmit={submitSearch} role="search" className="mx-auto max-w-2xl">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search datasets, courses, competitions"
                aria-label="Search SYNTRIX"
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
            </div>
          </form>
        </div>
      ) : null}

      {mobileOpen && !signedIn ? (
        <nav
          className="max-h-[calc(100vh-3.5rem)] animate-slide-down overflow-y-auto border-t border-slate-200 bg-white px-4 pb-6 pt-3 lg:hidden"
          aria-label="Mobile"
        >
          <div className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {group.label}
                </p>
                <ul className="mt-1.5">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "block rounded-lg px-2 py-2.5 text-[15px] transition-colors",
                            active
                              ? "bg-emerald-50 font-medium text-emerald-800"
                              : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                          )}
                        >
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4">
            {signedIn ? (
              <>
                <Button asChild className="w-full">
                  <Link href="/dashboard">Go to dashboard</Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link href="/datasets/new">
                    <Upload className="h-4 w-4" /> Upload dataset
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button asChild className="w-full">
                  <Link href="/signup">Create account</Link>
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

/** Desktop dropdown: opens on hover and on click, closes on leave or escape. */
function DesktopNavGroup({
  group,
  pathname,
}: {
  group: { label: string; items: NavItem[] };
  pathname: string;
}) {
  const [open, setOpen] = React.useState(false);
  const timer = React.useRef<number | undefined>(undefined);
  const active = group.items.some((item) => isActive(pathname, item.href));

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  function keepOpen() {
    window.clearTimeout(timer.current);
    setOpen(true);
  }

  function closeSoon() {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(false), 140);
  }

  return (
    <div onPointerEnter={keepOpen} onPointerLeave={closeSoon}>
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm transition-colors",
              active
                ? "font-medium text-emerald-700"
                : "font-normal text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            {group.label}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-150",
                active ? "text-emerald-600" : "text-slate-400",
                open ? "rotate-180" : null
              )}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={6}
          onPointerEnter={keepOpen}
          onPointerLeave={closeSoon}
          className="w-52"
        >
          {group.items.map((item) => (
            <DropdownMenuItem key={item.href} asChild>
              <Link
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={cn(
                  "w-full",
                  isActive(pathname, item.href) ? "font-medium text-emerald-700" : null
                )}
              >
                {item.label}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
