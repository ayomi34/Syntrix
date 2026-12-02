import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { getInitials, truncate } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import { PeopleFilters } from "./people-filters";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = {
  title: "People",
  description:
    "Discover Nigerian and African data analysts, scientists, researchers and AI developers on SYNTRIX.",
};

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: { q?: string; country?: string; state?: string; skill?: string; page?: string };
}) {
  const supabase = createClient();
  const page = Math.max(1, Number(searchParams.page ?? 1) || 1);

  let profiles: Profile[] = [];
  let total = 0;

  if (supabase) {
    let query = supabase.from("profiles").select("*", { count: "exact" });
    if (searchParams.q) {
      const term = searchParams.q.replace(/[%,()]/g, "").trim();
      if (term) {
        query = query.or(
          `full_name.ilike.%${term}%,username.ilike.%${term}%,institution.ilike.%${term}%`
        );
      }
    }
    if (searchParams.country) query = query.eq("country", searchParams.country);
    if (searchParams.state) query = query.eq("state", searchParams.state);
    if (searchParams.skill) query = query.contains("skills", [searchParams.skill]);

    const { data, count } = await query
      .order("points", { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    profiles = (data ?? []) as Profile[];
    total = count ?? 0;
  }

  return (
    <>
      <PageHeader
        title="People on SYNTRIX"
        description="Follow researchers, developers and analysts. Profiles show real platform activity: datasets, competition results, projects and verified certificates."
      />
      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <>
            <PeopleFilters />
            {profiles.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No members match your filters"
                description="Try a different search, or invite colleagues to join the ecosystem."
              />
            ) : (
              <>
                <p className="mb-4 text-sm text-slate-500">
                  {total.toLocaleString("en-NG")} member{total === 1 ? "" : "s"}
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {profiles.map((profile) => (
                    <Link
                      key={profile.id}
                      href={`/people/${profile.username}`}
                      className="rounded-xl border border-slate-200 bg-white shadow-card p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                    >
                      <div className="flex items-start gap-3">
                        <Avatar className="h-11 w-11">
                          <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                          <AvatarFallback>
                            {getInitials(profile.full_name || profile.username)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {profile.full_name || profile.username}
                            </span>
                            {profile.is_verified ? (
                              <Badge variant="info">Verified</Badge>
                            ) : null}
                          </div>
                          <div className="truncate text-xs text-slate-500">
                            {profile.professional_title ?? "SYNTRIX member"}
                          </div>
                        </div>
                      </div>
                      {profile.bio ? (
                        <p className="mt-3 text-xs leading-5 text-slate-600">
                          {truncate(profile.bio, 110)}
                        </p>
                      ) : null}
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                        <span className="truncate">
                          {[profile.institution, profile.state ?? profile.country]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <span className="shrink-0 font-medium text-emerald-700">
                          {formatNumber(profile.points)} pts
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </Container>
    </>
  );
}
