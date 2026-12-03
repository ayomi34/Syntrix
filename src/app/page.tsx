import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CircleCheck,
  Database,
  GraduationCap,
  LineChart,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Hero, type HeroActivityItem } from "@/components/landing/hero";
import { SectionHeading } from "@/components/landing/section-heading";
import { SourceMarquee } from "@/components/landing/source-marquee";
import {
  DatasetShowcase,
  type ShowcaseDataset,
} from "@/components/landing/dataset-showcase";
import { createClient } from "@/lib/supabase/server";
import { DATASET_CATEGORIES, COMPETITION_THEMES, TRUSTED_SOURCES, LEARNING_CATEGORIES } from "@/lib/constants";
import { formatDate, formatNaira, daysUntil } from "@/lib/format";

export const dynamic = "force-dynamic";

const CAPABILITIES = [
  {
    icon: Database,
    title: "Nigerian dataset repository",
    text: "Population, education, agriculture, the economy, health, transport, technology and the environment — every dataset attributed to its source with licence and quality notes.",
    href: "/datasets",
    cta: "Browse datasets",
  },
  {
    icon: Trophy,
    title: "Competitions on real problems",
    text: "Food prices, inflation, flood risk, school performance and more. Automated evaluation, transparent metrics and live leaderboards.",
    href: "/competitions",
    cta: "View competitions",
  },
  {
    icon: GraduationCap,
    title: "Learning centre",
    text: "Python, SQL, Excel, statistics, Power BI, machine learning and research methodology — beginner to advanced, with verifiable certificates.",
    href: "/learning",
    cta: "Start learning",
  },
  {
    icon: MessageSquare,
    title: "Data community",
    text: "Ask technical questions, share projects, discuss research and find collaborators across Nigeria and beyond.",
    href: "/community",
    cta: "Join the discussion",
  },
  {
    icon: LineChart,
    title: "Projects and portfolios",
    text: "Publish analysis projects, build a verifiable portfolio and show employers exactly what you can do.",
    href: "/projects",
    cta: "Explore projects",
  },
  {
    icon: Sparkles,
    title: "Built-in AI assistant",
    text: "Explore a dataset, sketch a model or explain a metric with an assistant that understands Nigerian context.",
    href: "/ai",
    cta: "Open the assistant",
  },
];

const NIGERIA_FIRST = [
  {
    icon: Smartphone,
    title: "Built for Android first",
    text: "Fast on affordable data budgets, responsive from entry-level phones to desktops.",
  },
  {
    icon: Users,
    title: "Nigerian context by default",
    text: "All 36 states and the FCT, +234 phone format, DD/MM/YYYY dates and Africa/Lagos time.",
  },
  {
    icon: BarChart3,
    title: "Naira-denominated",
    text: "Prizes and pricing display in Nigerian Naira (NGN / ₦) with clear terms.",
  },
];

const ABOUT_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Transparent methodologies",
    text: "Every competition states its metric, its data and its scoring rule before the first submission.",
  },
  {
    icon: Database,
    title: "Attributed, never fabricated",
    text: "Catalogue entries link to the original publisher. We never invent a statistic or a source.",
  },
  {
    icon: Building2,
    title: "Verified organisations only",
    text: "Universities, agencies, institutes and businesses publish here after verification — no assumed affiliation.",
  },
];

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
      <SourceMarquee sources={marqueeSources} label="Data trusted from" />

      {/* ── Featured datasets ──────────────────────────────────────────── */}
      <section className="section bg-white">
        <Container>
          <SectionHeading
            eyebrow="The repository"
            title="Discover Nigeria's open data"
            description="Top datasets from the institutions that publish them — each one attributed, licensed and documented."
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
                    className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                  >
                    <div className="relative h-28 bg-gradient-to-br from-emerald-500 to-emerald-800">
                      <div className="absolute inset-x-0 bottom-0 p-4">
                        <span className="inline-flex rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Competition
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <span className="text-xs font-medium text-emerald-700">{item.time}</span>
                      <h3 className="mt-1.5 text-base font-semibold leading-snug text-slate-900 transition-colors group-hover:text-emerald-700">
                        {item.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 flex-1 text-sm leading-6 text-slate-600">
                        {item.meta}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Trophy className="mx-auto h-8 w-8 text-emerald-500" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                Competition submissions open soon
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                Verified organisations can publish competitions at any time, and
                every challenge lists its metric, its data and its prize before the
                first submission is accepted.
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

          <div className="mt-6 flex flex-wrap gap-2">
            {COMPETITION_THEMES.slice(0, 6).map((theme) => (
              <Badge key={theme} variant="outline">
                {theme}
              </Badge>
            ))}
          </div>
        </Container>
      </section>

      {/* ── Host a competition ─────────────────────────────────────────── */}
      <section className="section bg-white">
        <Container>
          <div className="overflow-hidden rounded-2xl bg-emerald-900 px-6 py-10 sm:px-10 lg:flex lg:items-center lg:justify-between lg:gap-12 lg:py-12">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300">
                For organisations
              </p>
              <h2 className="mt-2 text-balance font-bold text-headline text-white">
                Have a dataset and a problem worth solving?
              </h2>
              <p className="mt-3 text-lead text-emerald-100">
                Publish a competition on SYNTRIX: define the metric, lock the test
                set, sponsor a prize in naira and recruit from a leaderboard of
                Nigerian analysts, students, researchers and AI developers.
              </p>
              <ul className="mt-6 grid gap-2 text-sm text-emerald-100 sm:grid-cols-2">
                {[
                  "Automatic evaluation and scoring",
                  "Live, reproducible leaderboards",
                  "Private test sets you control",
                  "Certificates for top performers",
                ].map((point) => (
                  <li key={point} className="flex items-center gap-2">
                    <CircleCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    {point}
                  </li>
                ))}
              </ul>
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

      {/* ── Everything you need ────────────────────────────────────────── */}
      <section className="section bg-white">
        <Container>
          <SectionHeading
            eyebrow="One platform"
            title="Everything you need to build a data career"
            description="Data, challenges, learning and a professional community — in one place, built for the way Nigeria works."
            align="center"
          />

          <dl className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-4 lg:grid-cols-4">
            {statTiles.map((tile) => (
              <div
                key={tile.label}
                className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-card"
              >
                <dt className="order-2 mt-1 text-sm text-slate-500">{tile.label}</dt>
                <dd className="order-1 text-3xl font-bold tracking-tight text-emerald-600">
                  {tile.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((item) => (
              <div
                key={item.title}
                className="group flex flex-col rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50">
                  <item.icon className="h-5 w-5 text-emerald-600" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{item.text}</p>
                <Link
                  href={item.href}
                  className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 transition-colors hover:text-emerald-800"
                >
                  {item.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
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
                    className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                  >
                    <div className="flex h-24 items-end bg-gradient-to-br from-emerald-600 to-emerald-900 p-4">
                      <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        {course.category}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="text-base font-semibold leading-snug text-slate-900 transition-colors group-hover:text-emerald-700">
                        {course.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 flex-1 text-sm leading-6 text-slate-600">
                        {course.description}
                      </p>
                      <p className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span>
                          {course.level.charAt(0).toUpperCase() + course.level.slice(1)}
                        </span>
                        <span className="font-semibold text-emerald-700">
                          {course.duration_hours}h · certificate
                        </span>
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <GraduationCap className="mx-auto h-8 w-8 text-emerald-500" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                Courses are being published now
              </h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
                The learning catalogue covers these tracks. Every course is written
                against real Nigerian datasets and finishes with a verifiable
                certificate.
              </p>
              <ul className="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
                {LEARNING_CATEGORIES.map((category) => (
                  <li key={category}>
                    <span className="inline-flex rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-600">
                      {category}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                <Button asChild>
                  <Link href="/learning">Browse the catalogue</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/community">Ask the community</Link>
                </Button>
              </div>
            </div>
          )}
        </Container>
      </section>

      {/* ── About ──────────────────────────────────────────────────────── */}
      <section className="section bg-white">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600">
                About SYNTRIX
              </p>
              <h2 className="mt-2 text-balance font-bold text-headline text-slate-900">
                Nigeria&apos;s data science, AI and research ecosystem
              </h2>
              <p className="mt-4 text-lead text-slate-600">
                SYNTRIX brings Nigerian analysts, data scientists, AI developers,
                students, researchers, lecturers, startups and institutions onto one
                platform — with real datasets, serious competitions, structured
                learning and a professional community. Core access is free, and the
                platform is built for the phones and data budgets people actually
                use.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg">
                  <Link href="/datasets">Explore the repository</Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/about">Learn more about SYNTRIX</Link>
                </Button>
              </div>
            </div>

            <div className="space-y-5">
              {ABOUT_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                    <pillar.icon className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      {pillar.title}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{pillar.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 grid gap-6 rounded-2xl bg-emerald-900 px-6 py-9 sm:px-10 md:grid-cols-3 md:gap-10">
            {NIGERIA_FIRST.map((item) => (
              <div key={item.title}>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-800">
                  <item.icon className="h-5 w-5 text-emerald-200" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-white">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-emerald-100">{item.text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
