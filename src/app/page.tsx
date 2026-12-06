import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap, Trophy } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Hero, type HeroActivityItem } from "@/components/landing/hero";
import { SectionHeading } from "@/components/landing/section-heading";
import { SourceMarquee } from "@/components/landing/source-marquee";
import { LiveEconomy } from "@/components/landing/live-economy";
import { getNigeriaSnapshot } from "@/lib/live-data";
import {
  DatasetShowcase,
  type ShowcaseDataset,
} from "@/components/landing/dataset-showcase";
import { createClient } from "@/lib/supabase/server";
import { DATASET_CATEGORIES, TRUSTED_SOURCES } from "@/lib/constants";
import { formatDate, formatNaira, daysUntil } from "@/lib/format";

export const dynamic = "force-dynamic";

function mapDataset(row: {
  id: string;
  slug: string;
  title: string;
  description: string;
  source_name: string;
  geographic_coverage: string;
  category: string;
  download_count: number;
  created_at: string;
  is_catalogue_entry: boolean;
}): ShowcaseDataset {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    source: row.source_name,
    coverage: row.geographic_coverage,
    category:
      DATASET_CATEGORIES.find((c) => c.key === row.category)?.label ?? row.category,
    downloads: row.download_count,
    updated: formatDate(row.created_at),
    catalogue: row.is_catalogue_entry,
  };
}

export default async function HomePage() {
  const supabase = createClient();

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      redirect("/dashboard");
    }
  }

  let stats = {
    datasets: 0,
    competitions: 0,
    courses: 0,
    members: 0,
  };
  let live: HeroActivityItem[] = [];
  let trending: ShowcaseDataset[] = [];
  let recent: ShowcaseDataset[] = [];
  let catalogue: ShowcaseDataset[] = [];
  let sources: string[] = [];
  let courses: {
    title: string;
    slug: string;
    category: string;
    level: string;
    duration_hours: number;
    description: string;
  }[] = [];

  if (supabase) {
    const [datasetsCount, compsCount, coursesCount, membersCount, comps, trendingRows, recentRows, catalogueRows, sourceRows, courseRows] =
      await Promise.all([
        supabase
          .from("datasets")
          .select("id", { count: "exact", head: true })
          .eq("status", "approved"),
        supabase
          .from("competitions")
          .select("id", { count: "exact", head: true })
          .in("status", ["open", "upcoming"]),
        supabase
          .from("courses")
          .select("id", { count: "exact", head: true })
          .eq("is_published", true),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase
          .from("competitions")
          .select(
            "id, title, slug, theme, deadline, prize_amount_ngn, prize_description, evaluation_metric, participant_count"
          )
          .eq("status", "open")
          .order("deadline", { ascending: true })
          .limit(8),
        supabase
          .from("datasets")
          .select(
            "id, slug, title, description, source_name, geographic_coverage, category, download_count, created_at, is_catalogue_entry"
          )
          .eq("status", "approved")
          .order("download_count", { ascending: false })
          .limit(6),
        supabase
          .from("datasets")
          .select(
            "id, slug, title, description, source_name, geographic_coverage, category, download_count, created_at, is_catalogue_entry"
          )
          .eq("status", "approved")
          .order("created_at", { ascending: false })
          .limit(6),
        supabase
          .from("datasets")
          .select(
            "id, slug, title, description, source_name, geographic_coverage, category, download_count, created_at, is_catalogue_entry"
          )
          .eq("status", "approved")
          .eq("is_catalogue_entry", true)
          .order("created_at", { ascending: false })
          .limit(6),
        supabase
          .from("datasets")
          .select("source_name")
          .eq("status", "approved")
          .order("source_name"),
        supabase
          .from("courses")
          .select("title, slug, category, level, duration_hours, description")
          .eq("is_published", true)
          .order("created_at", { ascending: true })
          .limit(3),
      ]);

    stats = {
      datasets: datasetsCount.count ?? 0,
      competitions: compsCount.count ?? 0,
      courses: coursesCount.count ?? 0,
      members: membersCount.count ?? 0,
    };

    live = (comps.data ?? []).map((comp) => ({
      id: comp.id,
      title: comp.title,
      href: `/competitions/${comp.slug}`,
      tag: "Competition",
      meta: comp.prize_amount_ngn
        ? `${formatNaira(comp.prize_amount_ngn)} prize · ${comp.participant_count} participants`
        : `${comp.participant_count} participants · ${comp.evaluation_metric.toUpperCase()}`,
      time:
        comp.deadline && daysUntil(comp.deadline) >= 0
          ? `${daysUntil(comp.deadline)}d to go`
          : "Closing soon",
    }));

    trending = (trendingRows.data ?? []).map(mapDataset);
    recent = (recentRows.data ?? []).map(mapDataset);
    catalogue = (catalogueRows.data ?? []).map(mapDataset);
    courses = courseRows.data ?? [];

    const counts = new Map<string, number>();
    for (const row of sourceRows.data ?? []) {
      counts.set(row.source_name, (counts.get(row.source_name) ?? 0) + 1);
    }
    sources = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([name]) => name);
  }

  // The marquee always has something to show: the platforms SYNTRIX trusts
  // for attribution, whether or not the repository has rows yet.
  const marqueeSources =
    sources.length > 0 ? sources : TRUSTED_SOURCES.slice(0, 12);

  // The hero rail shows whatever is happening on the platform right now —
  // open competitions first, then the newest datasets and courses.
  const activity: HeroActivityItem[] = [
    ...live,
    ...recent.slice(0, 4).map((dataset) => ({
      id: dataset.id,
      title: dataset.title,
      href: `/datasets/${dataset.slug}`,
      tag: "Dataset",
      meta: `${dataset.source} · ${dataset.coverage}`,
      time: `Added ${dataset.updated}`,
    })),
    ...courses.slice(0, 3).map((course) => ({
      id: course.slug,
      title: course.title,
      href: `/learning/${course.slug}`,
      tag: "Course",
      meta: `${course.category} · ${course.duration_hours} hours`,
      time: "New course",
    })),
  ];

  // Live macro indicators. Failure here only removes the band — it never
  // blocks the rest of the landing page.
  const snapshot = await getNigeriaSnapshot();

  const statTiles = [
    { value: stats.datasets.toLocaleString("en-NG"), label: "Curated datasets" },
    { value: stats.competitions.toLocaleString("en-NG"), label: "Open competitions" },
    { value: stats.courses.toLocaleString("en-NG"), label: "Learning courses" },
    { value: stats.members.toLocaleString("en-NG"), label: "Registered members" },
  ];

  return (
    <>
      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <Hero activity={activity} />

      {/* ── Sources ────────────────────────────────────────────────────── */}
      <SourceMarquee sources={marqueeSources} label="Data sources" />

      {/* ── Live Nigerian indicators ───────────────────────────────────── */}
      <LiveEconomy metrics={snapshot} />

      <section className="border-b border-slate-200 bg-white">
        <Container>
          <div className="grid grid-cols-2 sm:grid-cols-4">
            {statTiles.map((tile) => (
              <div key={tile.label} className="px-4 py-5 text-center">
                <p className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  {tile.value}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{tile.label}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ── Featured datasets ──────────────────────────────────────────── */}
      <section className="section bg-white">
        <Container>
          <SectionHeading
            eyebrow="Repository"
            title="Discover Nigeria's open data"
            description="Top datasets from the institutions that publish them. Each is attributed, licensed and documented."
            action={{ href: "/datasets", label: "View all datasets" }}
          />
          <div className="mt-8">
            <DatasetShowcase
              trending={trending}
              recent={recent}
              catalogue={catalogue}
              categories={DATASET_CATEGORIES.map((c) => ({
                key: c.key,
                label: c.label,
                letter: c.letter,
                topics: c.subcategories.length,
              }))}
            />
          </div>
        </Container>
      </section>

      {/* ── Competitions ───────────────────────────────────────────────── */}
      <section className="section border-y border-slate-200 bg-slate-50">
        <Container>
          <SectionHeading
            eyebrow="Compete"
            title="Put data to work on real problems"
            description="Compete for naira prizes or host a challenge and put Nigeria's analysts to work."
            action={{ href: "/competitions", label: "Join a competition" }}
          />

          {live.length > 0 ? (
            <ul className="no-scrollbar -mx-4 mt-8 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-3 lg:overflow-visible">
              {live.slice(0, 6).map((item) => (
                <li key={item.id} className="w-[280px] shrink-0 snap-start sm:w-[320px] lg:w-auto">
                  <Link
                    href={item.href}
                    className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-emerald-700">Competition</span>
                      <span className="text-xs text-slate-400">{item.time}</span>
                    </div>
                    <h3 className="mt-2 text-[15px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-emerald-700">
                      {item.title}
                    </h3>
                    <p className="mt-auto pt-3 text-sm leading-6 text-slate-600">{item.meta}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Trophy className="mx-auto h-8 w-8 text-emerald-500" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                No open competitions right now
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                Verified organisations publish challenges with a fixed metric, a
                hidden test set and a stated prize.
              </p>
              <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
                <Button asChild>
                  <Link href="/competitions/new">Host a competition</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/datasets">Explore the repository</Link>
                </Button>
              </div>
            </div>
          )}

        </Container>
      </section>

      {/* ── Host a competition ─────────────────────────────────────────── */}
      <section className="section bg-white">
        <Container>
          <div className="overflow-hidden rounded-xl bg-emerald-900 bg-green-dots px-6 py-10 sm:px-10 lg:flex lg:items-center lg:justify-between lg:gap-12 lg:py-12">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                For organisations
              </p>
              <h2 className="mt-2 text-balance font-semibold text-headline text-white">
                Have data and a problem worth solving?
              </h2>
              <p className="mt-3 max-w-xl text-[15px] leading-7 text-emerald-100">
                Define the metric, lock the test set and sponsor a prize in naira.
                Every submission is scored automatically on a leaderboard of
                Nigerian analysts, students and researchers.
              </p>
            </div>
            <div className="mt-8 flex flex-col gap-3 lg:mt-0 lg:shrink-0 lg:flex-col">
              <Button
                asChild
                size="lg"
                className="bg-white text-emerald-900 hover:bg-emerald-50"
              >
                <Link href="/competitions/new">Host a competition</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-emerald-400 bg-transparent text-white hover:border-emerald-300 hover:bg-emerald-800 hover:text-white"
              >
                <Link href="/organisations/new">Verify your organisation</Link>
              </Button>
            </div>
          </div>
        </Container>
      </section>

      {/* ── Learning ───────────────────────────────────────────────────── */}
      <section className="section border-y border-slate-200 bg-slate-50">
        <Container>
          <SectionHeading
            eyebrow="Learn"
            title="Learn from the expert community"
            description="Practical, structured courses from beginner to advanced, with projects, quizzes and verifiable certificates."
            action={{ href: "/learning", label: "View all courses" }}
          />
          {courses.length > 0 ? (
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((course) => (
                <li key={course.slug}>
                  <Link
                    href={`/learning/${course.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-emerald-700">{course.category}</span>
                      <span className="text-xs text-slate-400">
                        {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
                      </span>
                    </div>
                    <h3 className="mt-2 text-[15px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-emerald-700">
                      {course.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">
                      {course.description}
                    </p>
                    <p className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>{course.duration_hours} hours</span>
                      <span className="font-semibold text-emerald-700">Certificate</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <GraduationCap className="mx-auto h-8 w-8 text-emerald-500" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                No courses published yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                New courses appear here as instructors publish them.
              </p>
              <div className="mt-5">
                <Button asChild>
                  <Link href="/learning">Browse the catalogue</Link>
                </Button>
              </div>
            </div>
          )}
        </Container>
      </section>

    </>
  );
}
