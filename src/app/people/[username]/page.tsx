import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Database,
  FolderKanban,
  Sparkles,
  Trophy,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ConfigNotice } from "@/components/shared/config-notice";
import { TabNav } from "@/components/shared/tab-nav";
import { ProfileHero } from "@/components/people/profile-hero";
import {
  ProfileActivityEmpty,
  ProfileCompetitionRowItem,
  ProfileDatasetList,
  ProfileProjectCard,
  ProfileStatStrip,
  type ProfileDataset,
  type ProfileProject,
  type ProfileStat,
} from "@/components/people/profile-activity";
import {
  ProfileCertificatesPanel,
  ProfileInterestsPanel,
  ProfilePanel,
  ProfileSkillsPanel,
} from "@/components/people/profile-panels";
import { ReputationPanel } from "@/components/people/reputation-panel";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import type {
  Profile,
  ProfileCompetitionResult,
  ReputationEntry,
  ReputationRule,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "projects", label: "Projects" },
  { key: "competitions", label: "Competitions" },
  { key: "datasets", label: "Datasets" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function resolveTab(value: string | undefined): TabKey {
  const match = TABS.find((tab) => tab.key === value);
  return match ? match.key : "overview";
}

export async function generateMetadata({
  params,
}: {
  params: { username: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Profile" };
  const { data } = await supabase
    .from("profiles")
    .select("full_name, username, professional_title, bio, avatar_url")
    .eq("username", params.username)
    .single();
  if (!data) return { title: "Profile" };

  const name = data.full_name || data.username;
  const description =
    data.bio?.slice(0, 160) ??
    `${data.professional_title ?? "SYNTRIX member"} — profile on SYNTRIX.`;

  return {
    title: `${name} (@${data.username})`,
    description,
    openGraph: {
      title: `${name} (@${data.username})`,
      description,
      type: "profile",
      images: data.avatar_url ? [{ url: data.avatar_url }] : undefined,
    },
  };
}

export default async function PublicProfilePage({
  params,
  searchParams,
}: {
  params: { username: string };
  searchParams: { tab?: string };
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
    projectsCountResult,
    datasetsCountResult,
    certificatesResult,
    datasetsResult,
    resultsResult,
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
      .limit(24),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", profile.id)
      .eq("status", "published")
      .eq("visibility", "public"),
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
      .limit(12),
    supabase
      .from("datasets")
      .select("id, title, slug, category, download_count, created_at")
      .eq("uploaded_by", profile.id)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(24),
    // Public competition record. The `submissions` table is not readable
    // across accounts, so this comes from the security-definer
    // `profile_competition_results` RPC instead.
    supabase.rpc("profile_competition_results", {
      target_profile: profile.id,
    }),
  ]);

  const isSelf = session?.profile.id === profile.id;
  const projects = (projectsResult.data ?? []) as ProfileProject[];
  const datasets = (datasetsResult.data ?? []) as ProfileDataset[];
  const certificates = certificatesResult.data ?? [];
  const competitionResults = (resultsResult.data ??
    []) as unknown as ProfileCompetitionResult[];

  // The published reputation rules are public. The itemised ledger is
  // private to its owner, so it is only requested when the viewer is the
  // member (or an administrator, whose request the database allows).
  const [rulesResult, ledgerResult] = await Promise.all([
    supabase
      .from("reputation_rules")
      .select("key, label, description, points")
      .eq("active", true)
      .order("sort_order"),
    isSelf
      ? supabase.rpc("my_reputation")
      : Promise.resolve({ data: [] as unknown[], error: null }),
  ]);
  const reputationRules = (rulesResult.data ?? []) as ReputationRule[];
  const reputationEntries = (ledgerResult.data ?? []) as unknown as ReputationEntry[];

  const followers = followersResult.count ?? 0;
  const following = followingResult.count ?? 0;
  const projectCount = projectsCountResult.count ?? 0;
  const datasetCount = datasetsCountResult.count ?? 0;

  const stats: ProfileStat[] = [
    { label: "Points", value: formatNumber(profile.points), icon: Sparkles },
    {
      label: "Competitions",
      value: formatNumber(competitionResults.length),
      icon: Trophy,
    },
    { label: "Projects", value: formatNumber(projectCount), icon: FolderKanban },
    { label: "Datasets", value: formatNumber(datasetCount), icon: Database },
    { label: "Followers", value: formatNumber(followers), icon: Users },
    { label: "Following", value: formatNumber(following), icon: UserRoundPlus },
  ];

  const activeTab = resolveTab(searchParams.tab);
  const basePath = `/people/${profile.username}`;
  const hasActivity =
    projects.length > 0 || competitionResults.length > 0 || datasets.length > 0;

  return (
    <>
      <ProfileHero profile={profile} isSelf={isSelf} followerCount={followers} />

      <Container className="pb-12 pt-6 sm:pt-8">
        <ProfileStatStrip stats={stats} />

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
          {/* ── Main column ─────────────────────────────────────────── */}
          <div className="min-w-0">
            <TabNav
              label="Profile sections"
              className="mb-6 -mx-4 px-4 sm:mx-0 sm:px-0"
              items={TABS.map((tab) => ({
                href:
                  tab.key === "overview"
                    ? basePath
                    : `${basePath}?tab=${tab.key}`,
                label: tab.label,
                active: activeTab === tab.key,
              }))}
            />

            {activeTab === "overview" ? (
              hasActivity ? (
                <div className="space-y-6">
                  {projects.length > 0 ? (
                    <ProfilePanel
                      icon={FolderKanban}
                      title="Featured projects"
                      count={projectCount}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        {projects.slice(0, 4).map((project) => (
                          <ProfileProjectCard key={project.id} project={project} />
                        ))}
                      </div>
                      {projectCount > 4 ? (
                        <div className="mt-4 border-t border-slate-100 pt-4">
                          <Link
                            href={`${basePath}?tab=projects`}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 transition-colors hover:text-emerald-800 hover:underline"
                          >
                            View all {formatNumber(projectCount)} projects
                          </Link>
                        </div>
                      ) : null}
                    </ProfilePanel>
                  ) : null}

                  <ProfilePanel
                    icon={Trophy}
                    title="Competition record"
                    count={competitionResults.length}
                  >
                    {competitionResults.length > 0 ? (
                      <ul className="-mx-3 divide-y divide-slate-100">
                        {competitionResults.slice(0, 5).map((result) => (
                          <ProfileCompetitionRowItem
                            key={result.competition_id}
                            result={result}
                          />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm leading-6 text-slate-500">
                        No scored competition results yet. Ranks appear here as
                        soon as this member&apos;s submissions are scored.
                      </p>
                    )}
                    {competitionResults.length > 5 ? (
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <Link
                          href={`${basePath}?tab=competitions`}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 transition-colors hover:text-emerald-800 hover:underline"
                        >
                          View full competition record
                        </Link>
                      </div>
                    ) : null}
                  </ProfilePanel>

                  {datasets.length > 0 ? (
                    <ProfilePanel
                      icon={Database}
                      title="Datasets shared"
                      count={datasetCount}
                    >
                      <ProfileDatasetList datasets={datasets.slice(0, 5)} />
                      {datasetCount > 5 ? (
                        <div className="mt-4 border-t border-slate-100 pt-4">
                          <Link
                            href={`${basePath}?tab=datasets`}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 transition-colors hover:text-emerald-800 hover:underline"
                          >
                            View all {formatNumber(datasetCount)} datasets
                          </Link>
                        </div>
                      ) : null}
                    </ProfilePanel>
                  ) : null}
                </div>
              ) : (
                <ProfileActivityEmpty
                  icon={FolderKanban}
                  title="Nothing published yet"
                  description="This member has not published any projects, datasets or competition results. Their profile fills in as their work goes live."
                />
              )
            ) : null}

            {activeTab === "projects" ? (
              projects.length > 0 ? (
                <ProfilePanel icon={FolderKanban} title="Portfolio projects" count={projectCount}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {projects.map((project) => (
                      <ProfileProjectCard key={project.id} project={project} />
                    ))}
                  </div>
                </ProfilePanel>
              ) : (
                <ProfileActivityEmpty
                  icon={FolderKanban}
                  title="No published projects"
                  description="Projects appear here once their owner publishes them and makes them public."
                />
              )
            ) : null}

            {activeTab === "competitions" ? (
              competitionResults.length > 0 ? (
                <ProfilePanel
                  icon={Trophy}
                  title="Competition record"
                  count={competitionResults.length}
                >
                  <ul className="-mx-3 divide-y divide-slate-100">
                    {competitionResults.map((result) => (
                      <ProfileCompetitionRowItem
                        key={result.competition_id}
                        result={result}
                      />
                    ))}
                  </ul>
                </ProfilePanel>
              ) : (
                <ProfileActivityEmpty
                  icon={Trophy}
                  title="No competition results yet"
                  description="Scored submissions are ranked publicly on each competition leaderboard, and they roll up here automatically."
                  action={
                    <Button asChild>
                      <Link href="/competitions">Browse competitions</Link>
                    </Button>
                  }
                />
              )
            ) : null}

            {activeTab === "datasets" ? (
              datasets.length > 0 ? (
                <ProfilePanel icon={Database} title="Datasets shared" count={datasetCount}>
                  <ProfileDatasetList datasets={datasets} />
                </ProfilePanel>
              ) : (
                <ProfileActivityEmpty
                  icon={Database}
                  title="No approved datasets yet"
                  description="Datasets appear on a member's profile once a moderator approves them for the public catalogue."
                  action={
                    <Button asChild variant="outline">
                      <Link href="/datasets">Browse datasets</Link>
                    </Button>
                  }
                />
              )
            ) : null}
          </div>

          {/* ── Sidebar ─────────────────────────────────────────────── */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
            <ProfileSkillsPanel skills={profile.skills ?? []} />
            <ProfileInterestsPanel interests={profile.interests ?? []} />
            <ProfileCertificatesPanel certificates={certificates} />
            <ReputationPanel
              balance={profile.points ?? 0}
              rules={reputationRules}
              entries={reputationEntries}
              showHistory={isSelf}
            />

            <p className="px-1 text-xs leading-5 text-slate-400">
              Profile details are provided by the member. Phone numbers and
              email addresses are never shown publicly under SYNTRIX&apos;s
              privacy rules.
            </p>
          </aside>
        </div>
      </Container>
    </>
  );
}
