"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import {
  COMPETITION_THEMES,
  EVALUATION_METRICS,
  PARTICIPATION_TYPES,
} from "@/lib/constants";
import { competitionSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils";
import type { Dataset } from "@/lib/types";

export function CompetitionForm({
  datasets,
}: {
  datasets: Pick<Dataset, "id" | "title" | "source_name">[];
}) {
  const router = useRouter();
  const [form, setForm] = React.useState({
    title: "",
    theme: "",
    problemStatement: "",
    background: "",
    objectives: "",
    rules: "",
    evaluationMetric: "rmse",
    submissionFormat: "CSV with columns: id, prediction",
    startsAt: "",
    deadline: "",
    prizeDescription: "",
    prizeAmountNgn: "",
    participationType: "individual",
    maxTeamSize: "1",
    datasetId: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = competitionSchema.safeParse({
      ...form,
      prizeAmountNgn: form.prizeAmountNgn === "" ? null : Number(form.prizeAmountNgn),
      maxTeamSize: Number(form.maxTeamSize),
    });
    if (!parsed.success) {
      setError(parsed.error.errors[0].message);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Your session has expired. Sign in again.");
        return;
      }

      // The database decides the address, the state and the prize table of a
      // competition. The browser states what it wants and the database says
      // whether it may be done.
      const prizeAmount = parsed.data.prizeAmountNgn ?? null;
      const prizes =
        prizeAmount && prizeAmount > 0
          ? [{ position: 1, label: "First place", amount_ngn: prizeAmount }]
          : null;

      const { data: competitionId, error: createError } = await supabase.rpc(
        "create_competition",
        {
          comp_title: parsed.data.title,
          comp_slug: slugify(parsed.data.title),
          comp_problem_statement: parsed.data.problemStatement,
          comp_metric: parsed.data.evaluationMetric,
          comp_format: parsed.data.submissionFormat,
          comp_deadline: new Date(parsed.data.deadline).toISOString(),
          comp_starts_at: parsed.data.startsAt
            ? new Date(parsed.data.startsAt).toISOString()
            : null,
          comp_theme: parsed.data.theme || null,
          comp_background: parsed.data.background || null,
          comp_objectives: parsed.data.objectives || null,
          comp_rules: parsed.data.rules || null,
          comp_dataset_id: form.datasetId || null,
          comp_prize_description: parsed.data.prizeDescription || null,
          comp_participation_type: parsed.data.participationType,
          comp_max_team_size: parsed.data.maxTeamSize,
          comp_prizes: prizes,
        }
      );

      if (createError || !competitionId) {
        setError(
          createError?.message.includes("organiser")
            ? "Your account does not have competition publishing permissions yet."
            : `Could not publish the competition: ${createError?.message ?? "unknown error"}`
        );
        return;
      }

      // The database names the competition; read back the address to visit.
      const { data: created } = await supabase
        .from("competitions")
        .select("slug")
        .eq("id", competitionId)
        .single();

      router.push(`/competitions/${created?.slug ?? competitionId}`);
      router.refresh();
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Competition overview</h2>
        <div className="space-y-1.5">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            placeholder="e.g. Nigerian Food Price Prediction Challenge 2026"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="theme">Theme</Label>
          <Select
            id="theme"
            placeholder="Select a suggested theme or leave blank"
            value={form.theme}
            onChange={(e) => set("theme", e.target.value)}
          >
            {COMPETITION_THEMES.map((theme) => (
              <option key={theme} value={theme}>
                {theme}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="problemStatement">Problem statement</Label>
          <Textarea
            id="problemStatement"
            rows={5}
            placeholder="Describe the problem clearly. What should participants predict or discover, and why does it matter?"
            value={form.problemStatement}
            onChange={(e) => set("problemStatement", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="background">Background (optional)</Label>
          <Textarea
            id="background"
            rows={3}
            placeholder="Context: who faces this problem, what data exists, what has been tried..."
            value={form.background}
            onChange={(e) => set("background", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="objectives">Objectives (optional)</Label>
          <Textarea
            id="objectives"
            rows={3}
            placeholder="What should the winning solutions achieve?"
            value={form.objectives}
            onChange={(e) => set("objectives", e.target.value)}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Evaluation and data</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="evaluationMetric">Evaluation metric</Label>
            <Select
              id="evaluationMetric"
              value={form.evaluationMetric}
              onChange={(e) => set("evaluationMetric", e.target.value)}
            >
              {EVALUATION_METRICS.map((metric) => (
                <option key={metric.key} value={metric.key}>
                  {metric.label} ({metric.direction})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="datasetId">Official dataset (optional)</Label>
            <Select
              id="datasetId"
              placeholder="Attach an approved dataset"
              value={form.datasetId}
              onChange={(e) => set("datasetId", e.target.value)}
            >
              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.title}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="submissionFormat">Submission format</Label>
          <Input
            id="submissionFormat"
            placeholder="e.g. CSV with columns: id, prediction"
            value={form.submissionFormat}
            onChange={(e) => set("submissionFormat", e.target.value)}
            required
          />
          <p className="text-xs text-slate-400">
            After publishing, upload the reference (ground truth) file from the
            competition page to enable automated scoring. Reference files use
            columns: id, target.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rules">Rules (optional)</Label>
          <Textarea
            id="rules"
            rows={4}
            placeholder="Eligibility, team rules, allowed data sources, code of conduct..."
            value={form.rules}
            onChange={(e) => set("rules", e.target.value)}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Schedule, prizes and participation</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="startsAt">Starts at (optional)</Label>
            <Input
              id="startsAt"
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => set("startsAt", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="deadline">Submission deadline</Label>
            <Input
              id="deadline"
              type="datetime-local"
              value={form.deadline}
              onChange={(e) => set("deadline", e.target.value)}
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="prizeAmountNgn">Prize amount (NGN, optional)</Label>
            <div className="flex">
              <span className="flex h-10 items-center rounded-l-md border border-r-0 border-input bg-slate-50 px-3 text-sm text-slate-600">
                &#8358;
              </span>
              <Input
                id="prizeAmountNgn"
                type="number"
                min="0"
                step="1000"
                placeholder="e.g. 500000"
                value={form.prizeAmountNgn}
                onChange={(e) => set("prizeAmountNgn", e.target.value)}
                className="rounded-l-none"
              />
            </div>
            <p className="text-xs text-slate-400">
              Displayed in Nigerian Naira (NGN / &#8358;). Prize payment arrangements
              remain the organiser&apos;s responsibility.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prizeDescription">Prize details (optional)</Label>
            <Textarea
              id="prizeDescription"
              rows={3}
              placeholder="e.g. Cash prizes for top 3, interviews with partner companies..."
              value={form.prizeDescription}
              onChange={(e) => set("prizeDescription", e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="participationType">Participation</Label>
            <Select
              id="participationType"
              value={form.participationType}
              onChange={(e) => set("participationType", e.target.value)}
            >
              {PARTICIPATION_TYPES.map((type) => (
                <option key={type.key} value={type.key}>
                  {type.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="maxTeamSize">Maximum team size</Label>
            <Input
              id="maxTeamSize"
              type="number"
              min="1"
              max="10"
              value={form.maxTeamSize}
              onChange={(e) => set("maxTeamSize", e.target.value)}
            />
          </div>
        </div>
      </section>

      {error ? (
        <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Publishing...
            </>
          ) : (
            "Publish competition"
          )}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push("/competitions")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
