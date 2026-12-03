import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Award,
  Building2,
  Database,
  ExternalLink,
  FolderKanban,
  MapPin,
  Trophy,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfigNotice } from "@/components/shared/config-notice";
import { FollowButton } from "@/components/people/follow-button";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { getInitials } from "@/lib/utils";
import { formatDate, formatNumber } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { username: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Profile" };
  const { data } = await supabase
    .from("profiles")
    .select("full_name, username, professional_title")
    .eq("username", params.username)
    .single();
  return data
    ? {
        title: `${data.full_name || data.username}`,
        description: `${data.professional_title ?? "SYNTRIX member"} — SYNTRIX profile.`,
      }
    : { title: "Profile" };
}

export default async function PublicProfilePage({
  params,
}: {
  params: { username: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  if (!supabase) {
    return (
      <Container className="py-12">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", params.username)
    .single();
  const profile = data as Profile | null;
  if (!profile) notFound();

  const [
    followersResult,
    followingResult,
    projectsResult,
    datasetsCountResult,
    certificatesResult,
    submissionsResult,
    datasetsResult,
  ] = await Promise.all([
    supabase
      .from("follows")
      .select("follower_id", { count: "exact", head: true })
      .eq("following_id", profile.id),
    supabase
      .from("follows")
      .select("following_id", { count: "exact", head: true })
      .eq("follower_id", profile.id),
    supabase
      .from("projects")
      .select("id, title, slug, summary, tags")
      .eq("owner_id", profile.id)
      .eq("status", "published")
      .eq("visibility", "public")
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("datasets")
      .select("id", { count: "exact", head: true })
      .eq("uploaded_by", profile.id)
      .eq("status", "approved"),
    supabase
      .from("certificates")
      .select("id, title, code, issued_at")
      .eq("profile_id", profile.id)
      .order("issued_at", { ascending: false })
      .limit(6),
    supabase
      .from("submissions")
      .select(
        "id, score, status, created_at, competitions(title, slug, evaluation_metric)"
      )
      .eq("profile_id", profile.id)
      .eq("status", "scored")
      .order("score", { ascending: true })
      .limit(6),
    supabase
      .from("datasets")
      .select("id, title, slug")
      .eq("uploaded_by", profile.id)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  const isSelf = session?.profile.id === profile.id;
  const location = [profile.city, profile.state, profile.country]
    .filter(Boolean)
    .join(", ");

  const stats = [
    { label: "Points", value: formatNumber(profile.points) },
    { label: "Followers", value: formatNumber(followersResult.count ?? 0) },
    { label: "Following", value: formatNumber(followingResult.count ?? 0) },
    { label: "Datasets", value: formatNumber(datasetsCountResult.count ?? 0) },
    { label: "Member since", value: formatDate(profile.created_at) },
  ];

  return (
    <>
      {/* Identity band */}
      <div className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          aria-hidden="true"
          className="h-40 w-full bg-gradient-to-br from-emerald-500 via-emerald-600 to-emerald-900 sm:h-48"
        />
        <Container className="pb-8">
          <div className="-mt-14 flex flex-col gap-6 sm:-mt-16 md:flex-row md:items-end md:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <Avatar className="h-28 w-28 shrink-0 border-4 border-white shadow-card sm:h-32 sm:w-32">
                <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="text-2xl">
                  {getInitials(profile.full_name || profile.username)}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-balance font-bold text-headline text-slate-900">
                    {profile.full_name || profile.username}
                  </h1>
                  {profile.is_verified ? <Badge variant="info">Verified</Badge> : null}
                </div>
                <p className="mt-1.5 text-sm text-slate-600">
                  {profile.professional_title ?? "SYNTRIX member"} ·{" "}
                  <span className="text-slate-400">@{profile.username}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-500">
                  {profile.institution ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      {profile.institution}
                    </span>
                  ) : null}
                  {location ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {location}
                    </span>
                  ) : null}
                  {profile.website ? (
                    <a
                      href={profile.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-emerald-700 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Website
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex w-full shrink-0 items-center gap-2 md:w-auto">
              {isSelf ? (
                <Button asChild variant="outline" className="w-full md:w-auto">
                  <Link href="/dashboard/profile">Edit profile</Link>
                </Button>
              ) : (
                <FollowButton
                  profileId={profile.id}
                  initialFollowers={followersResult.count ?? 0}
                />
              )}
            </div>
          </div>

          {profile.bio ? (
            <p className="mt-6 max-w-3xl text-lead text-slate-700">{profile.bio}</p>
          ) : null}

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-5">
            {stats.map((stat) => (
              <div key={stat.label} className="bg-white px-4 py-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {stat.label}
                </dt>
                <dd className="mt-1 text-lg font-bold text-slate-900">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </div>

      <Container className="grid gap-8 py-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-10">
        <div className="space-y-8">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
              <FolderKanban className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Portfolio projects
              </h2>
            </div>
            <div className="p-4 sm:p-5">
              {(projectsResult.data ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No published projects yet.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(projectsResult.data ?? []).map((project) => (
                    <Link
                      key={project.id}
                      href={`/projects/${project.slug}`}
                      className="group rounded-lg border border-slate-200 p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                    >
                      <div className="text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                        {project.title}
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        {project.summary}
                      </p>
                      {(project.tags ?? []).length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {(project.tags ?? []).slice(0, 4).map((tag: string) => (
                            <Badge key={tag} variant="muted">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
              <Trophy className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Competition achievements
              </h2>
            </div>
            <div className="p-2 sm:p-3">
              {(submissionsResult.data ?? []).length === 0 ? (
                <p className="px-3 py-6 text-sm text-slate-500">
                  No scored submissions yet.
                </p>
              ) : (
                <ul className="space-y-1">
                  {(submissionsResult.data ?? []).map((submission) => {
                    const comp = submission.competitions as unknown as
                      | { title: string; slug: string; evaluation_metric: string }
                      | null;
                    return (
                      <li key={submission.id}>
                        <Link
                          href={`/competitions/${comp?.slug ?? ""}`}
                          className="flex items-center justify-between gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-900">
                              {comp?.title ?? "Competition"}
                            </div>
                            <div className="text-xs text-slate-500">
                              {comp?.evaluation_metric.toUpperCase()} ·{" "}
                              {formatDate(submission.created_at)}
                            </div>
                          </div>
                          <span className="shrink-0 text-sm font-semibold text-emerald-700">
                            {submission.score !== null
                              ? Number(submission.score).toLocaleString("en-NG", {
                                  maximumFractionDigits: 4,
                                })
                              : "—"}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <h2 className="text-sm font-semibold text-slate-900">Skills</h2>
            </div>
            <div className="flex flex-wrap gap-1.5 p-4 sm:p-5">
              {(profile.skills ?? []).length > 0 ? (
                (profile.skills ?? []).map((skill) => (
                  <Badge key={skill} variant="default">
                    {skill}
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-slate-500">No skills listed yet.</p>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <h2 className="text-sm font-semibold text-slate-900">Interests</h2>
            </div>
            <div className="flex flex-wrap gap-1.5 p-4 sm:p-5">
              {(profile.interests ?? []).length > 0 ? (
                (profile.interests ?? []).map((interest) => (
                  <Badge key={interest} variant="outline">
                    {interest}
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-slate-500">No interests listed yet.</p>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
              <Award className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Verified certificates
              </h2>
            </div>
            <div className="p-3">
              {(certificatesResult.data ?? []).length === 0 ? (
                <p className="px-2 py-4 text-sm text-slate-500">
                  No certificates yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {(certificatesResult.data ?? []).map((certificate) => (
                    <li key={certificate.id}>
                      <Link
                        href={`/certificates/${certificate.code}`}
                        className="block rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm transition-colors hover:border-emerald-300 hover:bg-emerald-100"
                      >
                        <div className="font-medium text-emerald-900">
                          {certificate.title}
                        </div>
                        <div className="mt-0.5 text-xs text-emerald-700">
                          Issued {formatDate(certificate.issued_at)} · Code{" "}
                          {certificate.code}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
              <Database className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">Datasets shared</h2>
            </div>
            <div className="p-4 sm:p-5">
              {(datasetsResult.data ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No approved datasets yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {(datasetsResult.data ?? []).map((dataset) => (
                    <li key={dataset.id}>
                      <Link
                        href={`/datasets/${dataset.slug}`}
                        className="text-sm text-emerald-700 hover:underline"
                      >
                        {dataset.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <p className="px-1 text-xs leading-5 text-slate-400">
            Profile information is provided by the member. Phone numbers and email
            addresses are never shown publicly under SYNTRIX&apos;s privacy rules.
          </p>
        </aside>
      </Container>
    </>
  );
}
