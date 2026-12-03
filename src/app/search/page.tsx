import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BookOpen,
  Database,
  FolderGit2,
  Search,
  Trophy,
  Users,
  Building2,
  MessagesSquare,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Search",
  description:
    "Search SYNTRIX datasets, courses, competitions, projects, community posts, people and organisations in one place.",
};

export const dynamic = "force-dynamic";

type SearchModule =
  | "datasets"
  | "courses"
  | "competitions"
  | "projects"
  | "community"
  | "people"
  | "organisations";

type SearchRow = {
  module: string;
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
  meta: string | null;
  rank: number;
};

const MODULE_LABELS: Record<string, string> = {
  datasets: "Datasets",
  courses: "Courses",
  competitions: "Competitions",
  projects: "Projects",
  community: "Community",
  people: "People",
  organisations: "Organisations",
};

const MODULE_ICONS: Record<string, typeof Database> = {
  datasets: Database,
  courses: BookOpen,
  competitions: Trophy,
  projects: FolderGit2,
  community: MessagesSquare,
  people: Users,
  organisations: Building2,
};

const MODULE_ORDER: SearchModule[] = [
  "datasets",
  "courses",
  "competitions",
  "projects",
  "community",
  "people",
  "organisations",
];

export default async function SearchPage({
  searchParams,
}: {
  searchParams: { q?: string; module?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();
  const term = (searchParams.q ?? "").trim();
  const moduleFilter = MODULE_ORDER.includes(searchParams.module as SearchModule)
    ? (searchParams.module as string)
    : null;

  let results: SearchRow[] = [];
  let total = 0;

  if (supabase && term.length > 0) {
    const { data, error } = await supabase.rpc("unified_search", {
      search_term: term,
      result_limit: 60,
      module_filter: moduleFilter,
    });
    if (!error) {
      results = (data ?? []) as SearchRow[];
      total = results.length;
    }
  }

  const grouped = MODULE_ORDER.map((module) => ({
    module,
    rows: results.filter((row) => row.module === module),
  })).filter((group) => group.rows.length > 0);

  const searchHref = (module: string | null) => {
    const params = new URLSearchParams();
    params.set("q", term);
    if (module) params.set("module", module);
    return `/search?${params.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Search SYNTRIX"
        description="One search across datasets, courses, competitions, projects, community discussions, people and organisations. It covers published material only: datasets still in moderation, private projects and unverified organisations never appear."
      />

      <Container className="py-6 md:py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <>
            <form action="/search" method="get" role="search" className="max-w-2xl">
              <label htmlFor="site-search" className="sr-only">
                Search SYNTRIX
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="site-search"
                  name="q"
                  type="search"
                  defaultValue={term}
                  placeholder="Try “labour force”, “SQL”, “Lagos”…"
                  className="h-11 pl-10"
                />
              </div>
            </form>

            {term.length === 0 ? (
              <div className="mt-8">
                <EmptyState
                  icon={Search}
                  title="What are you looking for?"
                  description="Search the whole platform at once — Nigerian datasets, SYNTRIX courses, open competitions, member projects, community discussions, people and organisations."
                />
              </div>
            ) : total === 0 ? (
              <div className="mt-8">
                <EmptyState
                  icon={Search}
                  title={`No results for “${term}”`}
                  description="Try a shorter or more general term, or clear the module filter to search everything."
                  action={
                    <Button asChild variant="outline">
                      <Link href="/search">Clear search</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-slate-500">
                    <span className="font-semibold text-slate-900">{total}</span> result
                    {total === 1 ? "" : "s"} for{" "}
                    <span className="font-medium text-slate-900">&ldquo;{term}&rdquo;</span>
                  </span>
                  <Button asChild={!moduleFilter} size="sm" variant={moduleFilter ? "outline" : "secondary"}>
                    <Link href={searchHref(null)}>All modules</Link>
                  </Button>
                  {grouped.map((group) => (
                    <Button
                      key={group.module}
                      asChild
                      size="sm"
                      variant={moduleFilter === group.module ? "secondary" : "outline"}
                    >
                      <Link href={searchHref(group.module)}>
                        {MODULE_LABELS[group.module]} ({group.rows.length})
                      </Link>
                    </Button>
                  ))}
                </div>

                <div className="mt-6 space-y-8">
                  {grouped.map((group) => {
                    const Icon = MODULE_ICONS[group.module] ?? Database;
                    return (
                      <section key={group.module}>
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Icon className="h-4 w-4 text-emerald-600" />
                          {MODULE_LABELS[group.module]}
                          <Badge variant="muted">{group.rows.length}</Badge>
                        </h2>
                        <ul className="mt-3 space-y-2">
                          {group.rows.map((row) => (
                            <li key={`${row.module}-${row.id}`}>
                              <Link
                                href={row.href}
                                className="block rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
                              >
                                <p className="font-medium text-slate-900">{row.title}</p>
                                {row.subtitle ? (
                                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                                    {row.subtitle}
                                  </p>
                                ) : null}
                                {row.meta ? (
                                  <p className="mt-1 text-xs text-slate-500">{row.meta}</p>
                                ) : null}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              </>
            )}

            {session ? null : (
              <p className={cn("mt-8 text-sm text-slate-500")}>
                You are searching as a guest. Search covers published material
                for everyone; your own unpublished work stays in your dashboard.
              </p>
            )}
          </>
        )}
      </Container>
    </>
  );
}
