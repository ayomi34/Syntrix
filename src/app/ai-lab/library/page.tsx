import type { Metadata } from "next";
import Link from "next/link";
import { Code2, Database, FileText, PieChart } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Library" };
export const dynamic = "force-dynamic";

function when(value: string): string {
  return new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function LibraryPage() {
  const session = await requireSession();
  const supabase = createClient();
  if (!supabase) return null;

  const [code, executions, charts, reports] = await Promise.all([
    supabase
      .from("ai_saved_code")
      .select("id, title, language, code, created_at")
      .eq("profile_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("ai_executions")
      .select("id, language, status, duration_ms, code, created_at")
      .eq("profile_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("ai_charts")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", session.user.id),
    supabase
      .from("ai_reports")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", session.user.id),
  ]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-500">
            <Code2 className="h-3.5 w-3.5" /> Saved snippets
          </p>
          <p className="mt-0.5 text-lg font-semibold text-slate-900">{(code.data ?? []).length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-500">
            <Database className="h-3.5 w-3.5" /> Executions
          </p>
          <p className="mt-0.5 text-lg font-semibold text-slate-900">{(executions.data ?? []).length}</p>
        </div>
        <Link href="/ai-lab/visualisation" className="rounded-xl border border-slate-200 bg-white p-3 hover:border-emerald-300">
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-500">
            <PieChart className="h-3.5 w-3.5" /> Charts
          </p>
          <p className="mt-0.5 text-lg font-semibold text-slate-900">{charts.count ?? 0}</p>
        </Link>
        <Link href="/ai-lab/reports" className="rounded-xl border border-slate-200 bg-white p-3 hover:border-emerald-300">
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-500">
            <FileText className="h-3.5 w-3.5" /> Reports
          </p>
          <p className="mt-0.5 text-lg font-semibold text-slate-900">{reports.count ?? 0}</p>
        </Link>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Saved code</h2>
        {(code.data ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
            Save snippets from the Python or SQL workbench to reuse them later.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {(code.data ?? []).map((snippet) => (
              <article key={snippet.id} className="rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
                  <div>
                    <h3 className="text-sm font-medium text-slate-900">{snippet.title}</h3>
                    <p className="text-[11px] text-slate-500">
                      {snippet.language} · {when(snippet.created_at)}
                    </p>
                  </div>
                  <Link
                    href={snippet.language === "sql" ? "/ai-lab/sql" : "/ai-lab/python"}
                    className="text-[11px] font-medium text-emerald-700 hover:underline"
                  >
                    Open workbench
                  </Link>
                </div>
                <pre className="max-h-48 overflow-auto bg-slate-950 p-3 font-mono text-[11px] leading-5 text-emerald-50">
                  {snippet.code}
                </pre>
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Recent executions</h2>
        {(executions.data ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
            No executions recorded yet. Run code in the Python or SQL workbench.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">Language</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Duration</th>
                  <th className="px-3 py-2 font-medium">Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(executions.data ?? []).map((execution) => (
                  <tr key={execution.id}>
                    <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{when(execution.created_at)}</td>
                    <td className="px-3 py-1.5 text-slate-600">{execution.language}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          execution.status === "succeeded"
                            ? "bg-emerald-50 text-emerald-700"
                            : execution.status === "unavailable"
                              ? "bg-slate-100 text-slate-600"
                              : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {execution.status}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-slate-600">{execution.duration_ms ?? "None"} ms</td>
                    <td className="max-w-[280px] truncate px-3 py-1.5 font-mono text-[11px] text-slate-500">
                      {execution.code.split("\n")[0]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
