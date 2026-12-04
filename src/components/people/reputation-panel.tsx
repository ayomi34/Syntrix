import { Award, Sparkles } from "lucide-react";
import { formatDate, formatNumber } from "@/lib/format";
import type { ReputationEntry, ReputationRule } from "@/lib/types";

/**
 * The reputation panel.
 *
 * The balance comes from `profiles.points`, which the database maintains as
 * the running total of the member's ledger. The rules are published so the
 * point system is not a mystery, and the itemised history is shown only to
 * the member it belongs to — the ledger is private by row-level security.
 */
export function ReputationPanel({
  balance,
  rules,
  entries,
  showHistory,
}: {
  balance: number;
  rules: ReputationRule[];
  entries: ReputationEntry[];
  showHistory: boolean;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sparkles className="h-4 w-4 text-emerald-600" />
          Reputation
        </h2>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-semibold text-emerald-800">
          {formatNumber(balance)}
        </span>
      </div>

      {showHistory && entries.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Your awards
          </h3>
          <ul className="mt-2 space-y-2">
            {entries.map((entry, index) => (
              <li
                key={`${entry.rule_key}-${entry.created_at}-${index}`}
                className="flex items-start gap-2 text-sm"
              >
                <Award className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <div className="min-w-0">
                  <p className="font-medium text-slate-800">{entry.rule_label}</p>
                  <p className="text-xs text-slate-500">{entry.reason}</p>
                  <time dateTime={entry.created_at} className="text-xs text-slate-400">
                    {formatDate(entry.created_at)}
                  </time>
                </div>
                <span className="ml-auto shrink-0 text-sm font-semibold text-emerald-700">
                  +{formatNumber(entry.rule_points)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-4 border-t border-slate-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          How points are earned
        </h3>
        {rules.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            The reputation rules have not been published yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rules.map((rule) => (
              <li key={rule.key} className="flex items-start gap-2 text-xs">
                <span className="mt-0.5 shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-800">
                  +{rule.points}
                </span>
                <span className="min-w-0">
                  <span className="font-medium text-slate-700">{rule.label}</span>
                  <span className="block text-slate-500">{rule.description}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
