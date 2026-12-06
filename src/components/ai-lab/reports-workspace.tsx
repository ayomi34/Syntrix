"use client";

import * as React from "react";
import {
  BookOpenText,
  Check,
  Download,
  FileText,
  Loader2,
  Lock,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatasetPicker } from "./dataset-picker";
import { ErrorNote, formatWhen, postJson, useDatasets } from "./use-lab";
import type { AiReport, AiReportSection } from "@/lib/types";

type ReportSummary = { id: string; title: string; status: string; version: number; is_public: boolean; share_token: string | null; updated_at: string };
type AnalysisOption = { id: string; question: string | null; tool: string; created_at: string };

export function ReportsWorkspace({ models }: { models: { id: string; label: string; isDefault: boolean }[] }) {
  const { datasets } = useDatasets();
  const [reports, setReports] = React.useState<ReportSummary[]>([]);
  const [datasetId, setDatasetId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [focus, setFocus] = React.useState("");
  const [model, setModel] = React.useState(models.find((option) => option.isDefault)?.id ?? models[0]?.id ?? "");
  const [analyses, setAnalyses] = React.useState<AnalysisOption[]>([]);
  const [selectedAnalyses, setSelectedAnalyses] = React.useState<string[]>([]);
  const [generating, setGenerating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [openReport, setOpenReport] = React.useState<AiReport | null>(null);
  const [draft, setDraft] = React.useState<AiReportSection[]>([]);
  const [reportTitle, setReportTitle] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [versions, setVersions] = React.useState<{ id: string; version: number; created_at: string }[]>([]);

  const loadReports = React.useCallback(async () => {
    const response = await fetch("/api/ai/lab/reports", { cache: "no-store" });
    const payload = await response.json();
    if (payload.ok) setReports(payload.reports as ReportSummary[]);
  }, []);

  React.useEffect(() => {
    void loadReports();
  }, [loadReports]);

  React.useEffect(() => {
    if (!datasetId && datasets.length > 0) setDatasetId(datasets[0].id);
  }, [datasets, datasetId]);

  const loadAnalyses = React.useCallback(async () => {
    if (!datasetId) {
      setAnalyses([]);
      return;
    }
    const response = await fetch(`/api/ai/lab/analyses?datasetId=${datasetId}`, { cache: "no-store" });
    const payload = await response.json();
    if (payload.ok) setAnalyses(payload.analyses as AnalysisOption[]);
  }, [datasetId]);

  React.useEffect(() => {
    setSelectedAnalyses([]);
    void loadAnalyses();
  }, [loadAnalyses]);

  async function open(id: string) {
    setError(null);
    const response = await fetch(`/api/ai/lab/reports/${id}`, { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      setError(payload.message ?? "The report could not be opened.");
      return;
    }
    setOpenReport(payload.report as AiReport);
    setDraft((payload.report as AiReport).sections);
    setReportTitle((payload.report as AiReport).title);
    setVersions(payload.versions ?? []);
  }

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (!datasetId) {
      setError("Choose a dataset first.");
      return;
    }
    if (title.trim().length < 3) {
      setError("Give the report a title.");
      return;
    }
    setGenerating(true);
    setError(null);
    setNotice(null);
    const { ok, data } = await postJson<{ report: AiReport }>("/api/ai/lab/reports", {
      datasetId,
      analysisIds: selectedAnalyses,
      title: title.trim(),
      focus: focus.trim() || null,
      model,
    });
    setGenerating(false);
    if (!ok || !data.report) {
      setError(data.message ?? "The report could not be generated.");
      return;
    }
    setNotice("Report generated and saved as version 1.");
    setTitle("");
    setFocus("");
    await loadReports();
    await open(data.report.id);
  }

  async function save(status?: "draft" | "final") {
    if (!openReport) return;
    setSaving(true);
    setError(null);
    const response = await fetch(`/api/ai/lab/reports/${openReport.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: reportTitle, sections: draft, ...(status ? { status } : {}) }),
    });
    const payload = await response.json();
    setSaving(false);
    if (!response.ok || !payload.ok) {
      setError(payload.message ?? "The report could not be saved.");
      return;
    }
    setOpenReport(payload.report as AiReport);
    setNotice(`Saved as version ${(payload.report as AiReport).version}.`);
    await loadReports();
  }

  async function toggleShare() {
    if (!openReport) return;
    const share = !openReport.is_public;
    const response = await fetch(`/api/ai/lab/reports/${openReport.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ share }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      setError(payload.message ?? "Sharing could not be changed.");
      return;
    }
    setOpenReport(payload.report as AiReport);
    await loadReports();
    if (share && payload.report.share_token) {
      const link = `${window.location.origin}/reports/${payload.report.share_token}`;
      await navigator.clipboard.writeText(link).catch(() => undefined);
      setNotice(`Public link copied: ${link}`);
    } else {
      setNotice("Public sharing turned off.");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this report and its version history?")) return;
    await fetch(`/api/ai/lab/reports/${id}`, { method: "DELETE" });
    setOpenReport(null);
    await loadReports();
  }

  async function exportPdf() {
    if (!openReport) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const margin = 56;
    const width = doc.internal.pageSize.getWidth() - margin * 2;
    let cursor = 64;
    const line = (text: string, size: number, style: "normal" | "bold" = "normal") => {
      doc.setFont("helvetica", style);
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, width) as string[];
      for (const entry of lines) {
        if (cursor > doc.internal.pageSize.getHeight() - 64) {
          doc.addPage();
          cursor = 64;
        }
        doc.text(entry, margin, cursor);
        cursor += size * 1.35;
      }
    };
    line(openReport.title, 20, "bold");
    cursor += 4;
    line(`Generated ${new Date(openReport.updated_at).toUTCString()} · SYNTRIX AI Lab`, 9);
    cursor += 10;
    if (openReport.summary) {
      line("Executive summary", 14, "bold");
      line(openReport.summary, 11);
      cursor += 10;
    }
    for (const section of openReport.sections) {
      line(section.heading, 14, "bold");
      line(section.body, 11);
      cursor += 10;
    }
    doc.save(`${openReport.title.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}.pdf`);
  }

  return (
    <div className="space-y-4">
      <ErrorNote message={error} />
      {notice ? <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-3">
          <form onSubmit={generate} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-emerald-600" /> Generate a report
            </h3>
            <DatasetPicker datasets={datasets} value={datasetId} onChange={setDatasetId} />
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Report title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              value={focus}
              onChange={(event) => setFocus(event.target.value)}
              placeholder="Focus or questions the report should answer (optional)"
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div>
              <p className="text-xs font-medium text-slate-600">Analyses to include</p>
              {analyses.length === 0 ? (
                <p className="mt-1 text-[11px] text-slate-500">
                  No saved analyses for this dataset yet. Run some in the Data Analyst or Statistics tab to ground the report.
                </p>
              ) : (
                <ul className="mt-1 max-h-40 space-y-1 overflow-auto">
                  {analyses.map((analysis) => (
                    <li key={analysis.id}>
                      <label className="flex items-start gap-2 rounded px-1 py-0.5 text-[11px] text-slate-600">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={selectedAnalyses.includes(analysis.id)}
                          onChange={() =>
                            setSelectedAnalyses((current) =>
                              current.includes(analysis.id)
                                ? current.filter((entry) => entry !== analysis.id)
                                : [...current, analysis.id].slice(-8)
                            )
                          }
                        />
                        <span className="line-clamp-2">{analysis.question ?? analysis.tool}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <label className="block text-xs font-medium text-slate-600">
              Model
              <select
                value={model}
                onChange={(event) => setModel(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {models.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" disabled={generating || !datasetId} className="w-full gap-2">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              {generating ? "Writing from computed results…" : "Generate report"}
            </Button>
          </form>

          <section className="rounded-xl border border-slate-200 bg-white p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your reports</h3>
            {reports.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No reports yet.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {reports.map((report) => (
                  <li key={report.id}>
                    <button
                      type="button"
                      onClick={() => void open(report.id)}
                      className={`block w-full rounded-md px-2 py-1.5 text-left text-xs ${
                        openReport?.id === report.id ? "bg-emerald-50 text-emerald-900" : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="block truncate font-medium">{report.title}</span>
                      <span className="text-[11px] text-slate-500">
                        {report.status} · v{report.version} · {formatWhen(report.updated_at)}
                        {report.is_public ? " · public" : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section className="space-y-3">
          {openReport ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                <input
                  value={reportTitle}
                  onChange={(event) => setReportTitle(event.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-transparent px-2 py-1 text-base font-semibold text-slate-900 hover:border-slate-200 focus:border-emerald-400 focus:outline-none"
                  aria-label="Report title"
                />
                <div className="flex flex-wrap items-center gap-1">
                  <Button variant="outline" size="sm" onClick={() => void save()} disabled={saving} className="gap-1">
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Save
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void save("final")} className="gap-1">
                    <Lock className="h-3.5 w-3.5" /> Mark final
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void toggleShare()} className="gap-1">
                    <Share2 className="h-3.5 w-3.5" /> {openReport.is_public ? "Unshare" : "Share link"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void exportPdf()} className="gap-1">
                    <Download className="h-3.5 w-3.5" /> PDF
                  </Button>
                  <a
                    href={`/api/ai/lab/reports/${openReport.id}/export?format=docx`}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" /> DOCX
                  </a>
                  <a
                    href={`/api/ai/lab/reports/${openReport.id}/export?format=md`}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" /> Markdown
                  </a>
                  <Button variant="ghost" size="sm" onClick={() => void remove(openReport.id)} title="Delete report">
                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  </Button>
                </div>
              </div>

              {openReport.summary ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Summary</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{openReport.summary}</p>
                </div>
              ) : null}

              <div className="space-y-3">
                {draft.map((section, index) => (
                  <div key={`${section.heading}-${index}`} className="rounded-xl border border-slate-200 bg-white p-4">
                    <input
                      value={section.heading}
                      onChange={(event) =>
                        setDraft((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, heading: event.target.value } : entry)))
                      }
                      className="w-full rounded border border-transparent text-sm font-semibold text-slate-900 hover:border-slate-200 focus:border-emerald-400 focus:outline-none"
                      aria-label={`Section ${index + 1} heading`}
                    />
                    <textarea
                      value={section.body}
                      onChange={(event) =>
                        setDraft((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, body: event.target.value } : entry)))
                      }
                      rows={Math.min(18, Math.max(4, Math.ceil(section.body.length / 110)))}
                      className="mt-2 w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm leading-6 text-slate-700 focus:border-emerald-400 focus:outline-none"
                      aria-label={`Section ${index + 1} body`}
                    />
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Version history</h3>
                <ul className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-600">
                  {versions.map((version) => (
                    <li key={version.id} className="rounded-full border border-slate-200 px-2 py-0.5">
                      v{version.version} · {formatWhen(version.created_at)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-16 text-center text-sm text-slate-500">
              <BookOpenText className="h-5 w-5" />
              Generate a report from your dataset profile and saved analyses, or open an existing one.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
