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
import { Separator } from "@/components/ui/misc";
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
    datasetsResult,
    certificatesResult,
    submissionsResult,
  ] = await Promise.all([
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", profile.id),
    supabase.from("follows").select("following_id", { count: "exact", head: true }).eq("follower_id", profile.id),
    supabase.from("projects").select("id, title, slug, summary, tags").eq("owner_id", profile.id).eq("status", "published").eq("visibility", "public").order("created_at", { ascending: false }).limit(6),
    supabase.from("datasets").select("id, title, slug").eq("uploaded_by", profile.id).eq("status", "approved").order("created_at", { ascending: false }).limit(6),
    supabase.from("certificates").select("id, title, code, issued_at").eq("profile_id", profile.id).order("issued_at", { ascending: false }).limit(6),
    supabase.from("submissions").select("id, score, status, created_at, competitions(title, slug, evaluation_metric)").eq("profile_id", profile.id).eq("status", "scored").order("score", { ascending: true }).limit(6),
  ]);

  const isSelf = session?.profile.id === profile.id;

  return (
    <>
      <div className="page-header">
        <Container className="py-10">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-5">
              <Avatar className="h-20 w-20">
                <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="text-xl">
                  {getInitials(profile.full_name || profile.username)}
                </AvatarFallback>
              </Avatar>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {profile.full_name || profile.username}
                  </h1>
                  {profile.is_verified ? <Badge variant="info">Verified</Badge> : null}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {profile.professional_title ?? "SYNTRIX member"} ·{" "}
                  <span className="text-slate-400">@{profile.username}</span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-500">
                  {profile.institution ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      {profile.institution}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    {[profile.city, profile.state, profile.country].filter(Boolean).join(", ")}
                  </span>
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
                {profile.bio ? (
                  <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-700">
                    {profile.bio}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {isSelf ? (
                <Link
                  href="/dashboard/profile"
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Edit profile
                </Link>
              ) : (
                <FollowButton
                  profileId={profile.id}
                  initialFollowers={followersResult.count ?? 0}
                />
              )}
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-4 border-t border-slate-100 pt-6 sm:grid-cols-5">
            <div>
              <dt className="text-xs text-slate-400">Points</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatNumber(profile.points)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Followers</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatNumber(followersResult.count ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Following</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatNumber(followingResult.count ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Datasets</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatNumber(datasetsResult.count ?? 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Member since</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">
                {formatDate(profile.created_at)}
              </dd>
            </div>
          </dl>
        </Container>
      </div>

      <Container className="grid gap-10 py-10 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-10">
          <section>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <FolderKanban className="h-5 w-5 text-emerald-600" />
              Portfolio projects
            </h2>
            {(projectsResult.data ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No published projects yet.</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {(projectsResult.data ?? []).map((project) => (
                  <Link
                    key={project.id}
                    href={`/projects/${project.slug}`}
                    className="rounded-xl border border-slate-200 bg-white shadow-card p-4 hover:border-emerald-300"
                  >
                    <div className="text-sm font-semibold text-slate-900">{project.title}</div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">{project.summary}</p>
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
          </section>

          <section>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Trophy className="h-5 w-5 text-emerald-600" />
              Competition achievements
            </h2>
            {(submissionsResult.data ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No scored submissions yet.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {(submissionsResult.data ?? []).map((submission) => {
                  const comp = submission.competitions as unknown as
                    | { title: string; slug: string; evaluation_metric: string }
                    | null;
                  return (
                    <li
                      key={submission.id}
                      className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3"
                    >
                      <div>
                        <Link
                          href={`/competitions/${comp?.slug ?? ""}`}
                          className="text-sm font-medium text-slate-900 hover:text-emerald-700"
                        >
                          {comp?.title ?? "Competition"}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {comp?.evaluation_metric.toUpperCase()} ·{" "}
                          {formatDate(submission.created_at)}
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-emerald-700">
                        {submission.score !== null
                          ? Number(submission.score).toLocaleString("en-NG", {
                              maximumFractionDigits: 4,
                            })
                          : "—"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-8">
          <section>
            <h2 className="text-sm font-semibold text-slate-900">Skills</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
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

          <section>
            <h2 className="text-sm font-semibold text-slate-900">Interests</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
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

          <section>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Award className="h-4 w-4 text-emerald-600" />
              Verified certificates
            </h2>
            {(certificatesResult.data ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No certificates yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {(certificatesResult.data ?? []).map((certificate) => (
                  <li key={certificate.id}>
                    <Link
                      href={`/certificates/${certificate.code}`}
                      className="block rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm hover:border-emerald-300"
                    >
                      <div className="font-medium text-emerald-900">{certificate.title}</div>
                      <div className="mt-0.5 text-xs text-emerald-700">
                        Issued {formatDate(certificate.issued_at)} · Code {certificate.code}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Database className="h-4 w-4 text-emerald-600" />
              Datasets shared
            </h2>
            {(datasetsResult.data ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No approved datasets yet.</p>
            ) : (
              <ul className="mt-3 space-y-1.5">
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
          </section>
          <Separator />
          <p className="text-xs leading-5 text-slate-400">
            Profile information is provided by the member. Phone numbers and email
            addresses are never shown publicly under SYNTRIX&apos;s privacy rules.
          </p>
        </aside>
      </Container>
    </>
  );
}
