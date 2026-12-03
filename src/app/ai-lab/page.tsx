import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  Code2,
  Database,
  FlaskConical,
  MessageSquareText,
  PieChart,
  Sparkles,
  Sigma,
} from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { ConfigNotice } from "@/components/shared/config-notice";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";

export const dynamic = "force-dynamic";

function formatWhen(value: string): string {
  return new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

const TOOLS = [
  { href: "/ai-lab/analyst", label: "AI Data Analyst", icon: Sparkles, text: "Ask a question; the engine computes it from your dataset." },
  { href: "/ai-lab/python", label: "Python Assistant", icon: Code2, text: "Generate, explain, debug and run Python in the sandbox." },
  { href: "/ai-lab/sql", label: "SQL Assistant", icon: MessageSquareText, text: "Write and run read-only SQL against your data." },
  { href: "/ai-lab/statistics", label: "Statistical Analysis", icon: Sigma, text: "t-tests, ANOVA, chi-square, regression, intervals." },
  { href: "/ai-lab/visualisation", label: "Visualisation Studio", icon: PieChart, text: "Charts drawn from real values, exported as PNG or SVG." },
  { href: "/ai-lab/research", label: "Research Assistant", icon: FlaskConical, text: "Projects, notes, methodology and literature guidance." },
  { href: "/ai-lab/reports", label: "Report Generator", icon: BookOpenText, text: "Analytical reports grounded in saved analyses." },
  { href: "/ai-lab/datasets", label: "Datasets", icon: Database, text: "Upload CSV, XLSX or XLS, or import from the repository." },
];

export default async function AiLabOverviewPage() {
  await requireSession();
  if (!isSupabaseConfigured()) {
    return (
      <ConfigNotice service="Supabase">
        <p>Connect the Supabase project to use the AI Lab.</p>
      </ConfigNotice>
    );
  }
  const supabase = createClient();
  if (!supabase) {
    return (
      <ConfigNotice service="Supabase">
        <p>Connect the Supabase project to use the AI Lab.</p>
      </ConfigNotice>
    );
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const profileId = user?.id ?? "";

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [
    datasets,
    conversations,
    analyses,
    charts,
    reports,
    projects,
    usageToday,
    recentAnalyses,
    recentCharts,
    recentReports,
  ] = await Promise.all([
    supabase.from("ai_datasets").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
    supabase.from("ai_conversations").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
    supabase.from("ai_analyses").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
    supabase.from("ai_charts").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
    supabase.from("ai_reports").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
    supabase.from("research_projects").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
    supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("profile_id", profileId).gte("created_at", startOfDay.toISOString()),
    supabase
      .from("ai_analyses")
      .select("id, question, tool, summary, created_at, dataset_id, ai_datasets(name)")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(4),
    supabase
      .from("ai_charts")
      .select("id, title, chart_type, created_at")
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("ai_reports")
      .select("id, title, status, version, updated_at")
      .eq("profile_id", profileId)
      .order("updated_at", { ascending: false })
      .limit(3),
  ]);

  const stats = [
    { label: "Datasets", value: datasets.count ?? 0, href: "/ai-lab/datasets" },
    { label: "Conversations", value: conversations.count ?? 0, href: "/ai-lab/python" },
    { label: "Analyses", value: analyses.count ?? 0, href: "/ai-lab/analyst" },
    { label: "Charts", value: charts.count ?? 0, href: "/ai-lab/visualisation" },
    { label: "Reports", value: reports.count ?? 0, href: "/ai-lab/reports" },
    { label: "Research projects", value: projects.count ?? 0, href: "/ai-lab/research" },
    { label: "AI requests today", value: `${usageToday.count ?? 0}/${AI_DAILY_REQUEST_LIMIT}`, href: "/ai-lab/usage" },
  ];

  const isEmpty =
    (datasets.count ?? 0) === 0 &&
    (analyses.count ?? 0) === 0 &&
    (reports.count ?? 0) === 0 &&
    (conversations.count ?? 0) === 0;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
          >
            <p className="text-[11px] uppercase tracking-wide text-slate-500">{stat.label}</p>
            <p className="mt-0.5 text-lg font-semibold text-slate-900">{stat.value}</p>
          </Link>
        ))}
      </section>

      {isEmpty ? (
        <section className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-6 text-center">
          <h2 className="text-base font-semibold text-slate-900">Start with a dataset</h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">
            Upload a CSV, XLSX or XLS file, or import a dataset you can access in the SYNTRIX repository. From there the analyst,
            statistics, charts, Python, SQL and reports all work on the same data.
          </p>
          <Link
            href="/ai-lab/datasets"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Add a dataset <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      ) : null}

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Tools</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="group rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-emerald-300"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Icon className="h-4 w-4 text-emerald-600" />
                  {tool.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{tool.text}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent analyses</h2>
          {(recentAnalyses.data ?? []).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No analyses yet. Ask a question in the Data Analyst.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {(recentAnalyses.data ?? []).map((analysis) => (
                <li key={analysis.id} className="border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                  <p className="line-clamp-2 text-xs font-medium text-slate-800">{analysis.question ?? analysis.tool}</p>
                  <p className="text-[11px] text-slate-500">
                    {(analysis.ai_datasets as unknown as { name: string } | null)?.name ?? "dataset"} · {formatWhen(analysis.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Saved charts</h2>
          {(recentCharts.data ?? []).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No charts yet. Build one in the Visualisation Studio.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {(recentCharts.data ?? []).map((chart) => (
                <li key={chart.id} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-slate-800">{chart.title}</span>
                    <span className="text-[11px] text-slate-500">{chart.chart_type} · {formatWhen(chart.created_at)}</span>
                  </span>
                  <Link href="/ai-lab/visualisation" className="text-[11px] font-medium text-emerald-700 hover:underline">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Reports</h2>
          {(recentReports.data ?? []).length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No reports yet. Generate one from saved analyses.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {(recentReports.data ?? []).map((report) => (
                <li key={report.id} className="border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                  <p className="truncate text-xs font-medium text-slate-800">{report.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {report.status} · v{report.version} · {formatWhen(report.updated_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
