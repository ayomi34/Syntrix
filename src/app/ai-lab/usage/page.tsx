import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";
import { isAiConfigured, modelsForClient } from "@/lib/ai/openrouter";
import { sandboxConfigured } from "@/lib/ai/sandbox";

export const metadata: Metadata = { title: "Usage" };
export const dynamic = "force-dynamic";

function when(value: string): string {
  return new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function UsagePage() {
  const session = await requireSession();
  const supabase = createClient();
  if (!supabase) return null;

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [{ data: recent }, { data: today }, { count: executions }, { count: datasets }] = await Promise.all([
    supabase
      .from("ai_usage")
      .select("id, tool, model, status, prompt_tokens, completion_tokens, cost_usd, latency_ms, created_at")
      .eq("profile_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("ai_usage")
      .select("tool, prompt_tokens, completion_tokens, cost_usd")
      .eq("profile_id", session.user.id)
      .gte("created_at", startOfDay.toISOString()),
    supabase.from("ai_executions").select("id", { count: "exact", head: true }).eq("profile_id", session.user.id),
    supabase.from("ai_datasets").select("id", { count: "exact", head: true }).eq("profile_id", session.user.id),
  ]);

  const rows = today ?? [];
  const byTool = new Map<string, number>();
  for (const row of rows) byTool.set(row.tool, (byTool.get(row.tool) ?? 0) + 1);
  const used = rows.length;
  const costKnown = rows.some((row) => typeof row.cost_usd === "number");
  const cost = rows.reduce((total, row) => total + (Number(row.cost_usd) || 0), 0);
  const promptTokens = rows.reduce((total, row) => total + (row.prompt_tokens ?? 0), 0);
  const completionTokens = rows.reduce((total, row) => total + (row.completion_tokens ?? 0), 0);
  const percent = Math.min(100, Math.round((used / AI_DAILY_REQUEST_LIMIT) * 100));

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Daily AI quota</h2>
            <p className="text-xs text-slate-500">Resets at midnight (Africa/Lagos). Every model call is counted.</p>
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {used} / {AI_DAILY_REQUEST_LIMIT}
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 px-2 py-1.5">
            <dt className="text-slate-500">Prompt tokens</dt>
            <dd className="font-semibold text-slate-900">{promptTokens.toLocaleString()}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5">
            <dt className="text-slate-500">Completion tokens</dt>
            <dd className="font-semibold text-slate-900">{completionTokens.toLocaleString()}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5">
            <dt className="text-slate-500">Reported cost</dt>
            <dd className="font-semibold text-slate-900">{costKnown ? `$${cost.toFixed(4)}` : "not reported"}</dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5">
            <dt className="text-slate-500">Executions · datasets</dt>
            <dd className="font-semibold text-slate-900">
              {executions ?? 0} · {datasets ?? 0}
            </dd>
          </div>
        </dl>
        {byTool.size > 0 ? (
          <p className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
            {[...byTool.entries()].map(([tool, count]) => (
              <span key={tool} className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">
                {tool}: {count}
              </span>
            ))}
          </p>
        ) : null}
        {!costKnown && used > 0 ? (
          <p className="mt-2 text-[11px] text-slate-500">
            The provider did not return a cost for these requests, so none is displayed. Costs are never estimated.
          </p>
        ) : null}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className={`rounded-xl border p-4 ${isAiConfigured() ? "border-emerald-200 bg-emerald-50/50" : "border-amber-200 bg-amber-50"}`}>
          <h2 className="text-sm font-semibold text-slate-900">AI provider</h2>
          <p className="mt-1 text-xs text-slate-600">
            {isAiConfigured()
              ? "OpenRouter is configured on the server. Model availability depends on the account's credit."
              : "OPENROUTER_API_KEY is not set, so AI features report that they are unconfigured. Statistical computation and charts still work."}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            Models selectable: {modelsForClient().map((model) => model.label).join(", ")}
          </p>
        </div>
        <div className={`rounded-xl border p-4 ${sandboxConfigured() ? "border-emerald-200 bg-emerald-50/50" : "border-amber-200 bg-amber-50"}`}>
          <h2 className="text-sm font-semibold text-slate-900">Execution sandbox</h2>
          <p className="mt-1 text-xs text-slate-600">
            {sandboxConfigured()
              ? "PYTHON_EXECUTION_URL is configured. Python runs in the isolated service and SQL runs in its read only SQLite sandbox."
              : "The Python sandbox is not deployed, so code execution is disabled and reported as unavailable. Analysis, statistics and charts do not depend on it."}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">Deployment steps: python/README.md</p>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Recent requests</h2>
        {(recent ?? []).length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
            No AI requests yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">Tool</th>
                  <th className="px-3 py-2 font-medium">Model</th>
                  <th className="px-3 py-2 font-medium">Tokens</th>
                  <th className="px-3 py-2 font-medium">Latency</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(recent ?? []).map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{when(entry.created_at)}</td>
                    <td className="px-3 py-1.5 text-slate-600">{entry.tool}</td>
                    <td className="max-w-[200px] truncate px-3 py-1.5 text-slate-600">{entry.model}</td>
                    <td className="px-3 py-1.5 text-slate-600">
                      {((entry.prompt_tokens ?? 0) + (entry.completion_tokens ?? 0)).toLocaleString()}
                    </td>
                    <td className="px-3 py-1.5 text-slate-600">{entry.latency_ms ? `${entry.latency_ms} ms` : "None"}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          entry.status === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {entry.status}
                      </span>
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
