"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileUp, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { validateSubmissionFile } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";
import { formatFileSize } from "@/lib/format";

type ScoreResult = {
  ok: boolean;
  status: string;
  score?: number;
  message: string;
};

export function SubmissionForm({
  competitionId,
  competitionSlug,
  submissionFormat,
}: {
  competitionId: string;
  competitionSlug: string;
  submissionFormat: string;
}) {
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ScoreResult | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);

    if (!file) {
      setError("Choose your prediction CSV file first.");
      return;
    }
    const fileError = validateSubmissionFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Your session has expired. Sign in again.");
        return;
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/${competitionId}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("submissions")
        .upload(path, file, { contentType: "text/csv", upsert: false });
      if (uploadError) {
        setError(`Upload failed: ${uploadError.message}`);
        return;
      }

      // The entry is written by the database: it decides which team the
      // member belongs to, checks the competition, and records the entry.
      const { data: submissionId, error: insertError } = await supabase.rpc(
        "create_submission",
        {
          comp_id: competitionId,
          sub_file_path: path,
          sub_file_name: file.name,
          sub_file_size: file.size,
        }
      );
      if (insertError || !submissionId) {
        setError(`Could not register the submission: ${insertError?.message ?? "unknown error"}`);
        return;
      }

      // Trigger automated evaluation.
      const response = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ competitionId, submissionId }),
      });
      const payload = await response.json();
      setResult({
        ok: Boolean(payload.ok),
        status: payload.status ?? "queued",
        score: payload.score,
        message: payload.message ?? "Submission received.",
      });
      router.refresh();
    } catch {
      setError("Submission failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    const scored = result.status === "scored";
    return (
      <div
        className={`rounded-lg border p-8 text-center ${
          scored ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"
        }`}
      >
        {scored ? (
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        ) : result.status === "failed" ? (
          <XCircle className="mx-auto h-10 w-10 text-emerald-600" />
        ) : (
          <Loader2 className="mx-auto h-10 w-10 text-slate-400" />
        )}
        <h2 className="mt-3 text-lg font-semibold text-slate-900">
          {scored
            ? "Solution scored"
            : result.status === "failed"
              ? "Submission needs attention"
              : "Submission stored"}
        </h2>
        {typeof result.score === "number" ? (
          <div className="mt-4">
            <div className="text-3xl font-semibold text-emerald-700">
              {result.score.toLocaleString("en-NG", { maximumFractionDigits: 6 })}
            </div>
            <div className="mt-1 text-xs uppercase tracking-wide text-slate-500">
              Your score
            </div>
          </div>
        ) : null}
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
          {result.message}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild>
            <Link href={`/competitions/${competitionSlug}/leaderboard`}>
              View leaderboard
            </Link>
          </Button>
          <Button variant="outline" onClick={() => setResult(null)}>
            Submit another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Upload your predictions</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">
          Required format: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{submissionFormat}</code>.
          Files are validated server side (structure, row coverage, numeric values)
          before scoring against the hidden reference data.
        </p>
      </div>

      <label
        htmlFor="submission-file"
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center transition-colors hover:border-emerald-400 hover:bg-emerald-50"
      >
        <FileUp className="h-8 w-8 text-emerald-600" />
        <span className="mt-3 text-sm font-medium text-slate-700">
          {file ? file.name : "Tap to choose your CSV file"}
        </span>
        <span className="mt-1 text-xs text-slate-500">
          {file ? formatFileSize(file.size) : "CSV only, maximum 10 MB"}
        </span>
        <input
          id="submission-file"
          type="file"
          accept=".csv"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>

      {error ? (
        <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading and scoring...
            </>
          ) : (
            "Submit solution"
          )}
        </Button>
        <Button asChild type="button" variant="outline">
          <Link href={`/competitions/${competitionSlug}`}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
