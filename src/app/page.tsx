import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Database,
  GraduationCap,
  LineChart,
  MessageSquare,
  Smartphone,
  Trophy,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { DATASET_CATEGORIES, COMPETITION_THEMES } from "@/lib/constants";
import { formatDate, formatNaira } from "@/lib/format";

export const dynamic = "force-dynamic";

const CAPABILITIES = [
  {
    icon: Database,
    title: "Nigerian dataset repository",
    text: "Find data on population, education, agriculture, the economy, health, transport, technology and the environment — every dataset attributed to its source with licence and quality notes.",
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
    text: "Python, SQL, Excel, statistics, Power BI, machine learning, research methodology and more — beginner to advanced, with verifiable certificates.",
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
    icon: Building2,
    title: "Verified organisations",
    text: "Universities, polytechnics, research institutes, startups, agencies and businesses — publish competitions, share datasets and recruit talent.",
    href: "/organisations",
    cta: "See organisations",
  },
];

const NIGERIA_FIRST = [
  { icon: Smartphone, title: "Built for Android first", text: "Fast on affordable data budgets, responsive from entry-level phones to desktops." },
  { icon: Users, title: "Nigerian context by default", text: "All 36 states and the FCT, +234 phone format, DD/MM/YYYY dates and Africa/Lagos time." },
  { icon: BarChart3, title: "Naira-denominated", text: "Prizes and pricing display in Nigerian Naira (NGN / ₦) with clear terms." },
];

export default async function HomePage() {
  const supabase = createClient();

  let stats: { datasets: number; competitions: number; courses: number; members: number } | null = null;
  let openCompetitions: {
    title: string;
    slug: string;
    theme: string | null;
    deadline: string | null;
    prize_amount_ngn: number | null;
    prize_description: string | null;
    evaluation_metric: string;
  }[] = [];
  let courses: { title: string; slug: string; category: string; level: string; duration_hours: number }[] = [];

  if (supabase) {
    const [datasetsCount, compsCount, coursesCount, membersCount, comps, courseRows] =
      await Promise.all([
        supabase.from("datasets").select("id", { count: "exact", head: true }).eq("status", "approved"),
        supabase
          .from("competitions")
          .select("id", { count: "exact", head: true })
          .in("status", ["open", "upcoming"]),
        supabase.from("courses").select("id", { count: "exact", head: true }).eq("is_published", true),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase
          .from("competitions")
          .select("title, slug, theme, deadline, prize_amount_ngn, prize_description, evaluation_metric")
          .eq("status", "open")
          .order("deadline", { ascending: true })
          .limit(3),
        supabase
          .from("courses")
          .select("title, slug, category, level, duration_hours")
          .eq("is_published", true)
          .order("created_at", { ascending: true })
          .limit(4),
      ]);

    stats = {
      datasets: datasetsCount.count ?? 0,
      competitions: compsCount.count ?? 0,
      courses: coursesCount.count ?? 0,
      members: membersCount.count ?? 0,
    };
    openCompetitions = comps.data ?? [];
    courses = courseRows.data ?? [];
  }

  return (
    <>
      {/* Hero */}
      <section className="border-b border-slate-200 bg-white">
        <Container className="py-14 md:py-20">
          <div className="max-w-3xl">
            <Badge className="mb-5">Nigeria&apos;s data science, AI and research ecosystem</Badge>
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 md:text-5xl">
              Where Data Meets <span className="text-emerald-600">Discovery</span>.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">
              SYNTRIX brings Nigerian analysts, data scientists, AI developers,
              students, researchers, lecturers, startups and institutions onto one
              platform — with real datasets, serious competitions, structured
              learning and a professional community.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/signup">
                  Get started free
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/datasets">Explore Nigerian datasets</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              Core platform is free. No credit card. Works on Android phones, tablets
              and computers.
            </p>
          </div>

          {stats ? (
            <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 border-t border-slate-100 pt-8 sm:grid-cols-4">
              {[
                { label: "Catalogued datasets", value: stats.datasets },
                { label: "Active competitions", value: stats.competitions },
                { label: "Learning courses", value: stats.courses },
                { label: "Registered members", value: stats.members },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-sm text-slate-500">{item.label}</dt>
                  <dd className="mt-1 text-2xl font-semibold text-slate-900">
                    {item.value.toLocaleString("en-NG")}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </Container>
      </section>

      {/* Capabilities */}
      <section className="section">
        <Container>
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
              Everything a data career needs, in one place
            </h2>
            <p className="mt-3 text-slate-600">
              Inspired by the world&apos;s best data platforms, designed for the way
              Nigeria works.
            </p>
          </div>
          <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((item) => (
              <div key={item.title}>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100">
                  <item.icon className="h-5 w-5 text-emerald-700" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p>
                <Link
                  href={item.href}
                  className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:text-emerald-800"
                >
                  {item.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Dataset categories */}
      <section className="section bg-white">
        <Container>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                A dataset repository built around Nigeria
              </h2>
              <p className="mt-3 text-slate-600">
                Eight curated categories, from demographics to the environment.
                Every entry carries source attribution, licence and data quality
                information — we never invent statistics.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/datasets">Browse the repository</Link>
            </Button>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {DATASET_CATEGORIES.map((category) => (
              <Link
                key={category.key}
                href={`/datasets?category=${category.key}`}
                className="group rounded-lg border border-slate-200 bg-slate-50 p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Category {category.letter}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900">
                  {category.label}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {category.subcategories.slice(0, 3).join(", ")} and more
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Competitions */}
      <section className="section">
        <Container>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                Compete on problems that matter
              </h2>
              <p className="mt-3 text-slate-600">
                Nigerian problem statements, transparent evaluation metrics and
                secure, automated scoring. Compete as an individual or a team.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/competitions">All competitions</Link>
            </Button>
          </div>

          {openCompetitions.length > 0 ? (
            <div className="mt-8 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
              {openCompetitions.map((comp) => (
                <Link
                  key={comp.slug}
                  href={`/competitions/${comp.slug}`}
                  className="flex flex-col gap-2 p-5 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="solid">Open</Badge>
                      <Badge variant="muted">{comp.evaluation_metric.toUpperCase()}</Badge>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-slate-900">{comp.title}</h3>
                    {comp.theme ? (
                      <p className="mt-1 text-sm text-slate-500">{comp.theme}</p>
                    ) : null}
                  </div>
                  <div className="text-sm text-slate-600">
                    <div>Deadline: {formatDate(comp.deadline)}</div>
                    {comp.prize_amount_ngn ? (
                      <div className="mt-1 font-medium text-emerald-700">
                        {formatNaira(comp.prize_amount_ngn)}
                      </div>
                    ) : comp.prize_description ? (
                      <div className="mt-1 text-slate-500">Prizes available</div>
                    ) : null}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
              <Trophy className="mx-auto h-8 w-8 text-emerald-600" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                Competition submissions open soon
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                Verified organisations can publish competitions at any time. Create a
                free account to be notified when the first challenges go live.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button asChild>
                  <Link href="/signup">Create account</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/competitions/new">Host a competition</Link>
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

      {/* Learning */}
      <section className="section bg-white">
        <Container>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                Learn the skills employers ask for
              </h2>
              <p className="mt-3 text-slate-600">
                Structured courses from beginner to advanced, with practical
                projects, quizzes and verifiable certificates.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/learning">Open learning centre</Link>
            </Button>
          </div>
          {courses.length > 0 ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {courses.map((course) => (
                <Link
                  key={course.slug}
                  href={`/learning/${course.slug}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-5 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                >
                  <Badge variant="muted">{course.category}</Badge>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    {course.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-500">
                    {course.level.charAt(0).toUpperCase() + course.level.slice(1)} ·{" "}
                    {course.duration_hours}h of learning
                  </p>
                </Link>
              ))}
            </div>
          ) : null}
        </Container>
      </section>

      {/* Nigeria-first */}
      <section className="section">
        <Container>
          <div className="rounded-lg bg-emerald-900 px-6 py-10 md:px-10">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-white md:text-3xl">
                Designed in Nigeria for the world
              </h2>
              <p className="mt-3 text-emerald-100">
                Localisation is not an afterthought. SYNTRIX defaults to Nigerian
                conventions and welcomes international members with their own
                country, currency conventions and institutions.
              </p>
            </div>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              {NIGERIA_FIRST.map((item) => (
                <div key={item.title}>
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-800">
                    <item.icon className="h-4.5 w-4.5 text-emerald-200" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-emerald-100">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Final CTA */}
      <section className="section bg-white">
        <Container className="text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            Your data journey starts here
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-slate-600">
            Join SYNTRIX free today. Access data, enter competitions, complete
            courses and build a portfolio that speaks for itself.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/signup">Create your free account</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/organisations/new">Verify your organisation</Link>
            </Button>
          </div>
        </Container>
      </section>
    </>
  );
}
