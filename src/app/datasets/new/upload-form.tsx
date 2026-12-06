"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileUp, Loader2, Save, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import {
  DATASET_CATEGORIES,
  FILE_FORMATS,
  LICENCE_OPTIONS,
  TRUSTED_SOURCES,
} from "@/lib/constants";
import { datasetUploadSchema, validateDatasetFile } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils";
import { parseCsv } from "@/lib/analysis";

export function DatasetUploadForm() {
  const router = useRouter();
  const [form, setForm] = React.useState({
    title: "",
    description: "",
    category: "",
    subcategory: "",
    sourceName: "",
    sourceUrl: "",
    licence: "",
    collectionMethodology: "",
    geographicCoverage: "Nigeria",
    dataQuality: "",
    documentationUrl: "",
    coverageStart: "",
    coverageEnd: "",
    visibility: "public",
  });
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [intent, setIntent] = React.useState<"submit" | "draft">("submit");
  // The intent is also kept in a ref: the button that was pressed is known
  // before the form submits, and a ref cannot be stale the way state can be
  // inside a batched event handler.
  const intentRef = React.useRef<"submit" | "draft">("submit");
  const [createdSlug, setCreatedSlug] = React.useState<string | null>(null);
  const [createdStatus, setCreatedStatus] = React.useState<string>("pending");

  function chooseIntent(next: "submit" | "draft") {
    intentRef.current = next;
    setIntent(next);
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = datasetUploadSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.errors[0].message);
      return;
    }
    if (!file) {
      setError("Select a data file to upload (CSV, JSON, XLSX, GeoJSON or ZIP).");
      return;
    }
    const fileError = validateDatasetFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Your session has expired. Sign in again to upload.");
        return;
      }

      // 1. Upload the file to Supabase Storage (user-owned path).
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${user.id}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("datasets")
        .upload(path, file, { contentType: file.type || "text/plain", upsert: false });
      if (uploadError) {
        setError(`Upload failed: ${uploadError.message}`);
        return;
      }

      const { data: publicUrlData } = supabase.storage.from("datasets").getPublicUrl(path);

      // 2. Inspect the file for real metadata (columns and rows).
      let columnNames: string[] | null = null;
      let rowCount: number | null = null;
      if (file.name.toLowerCase().endsWith(".csv")) {
        try {
          const text =
            file.size <= 10 * 1024 * 1024
              ? await file.text()
              : await file.slice(0, 1024 * 1024).text();
          const parsedCsv = parseCsv(text);
          if (parsedCsv.headers.length > 0) {
            columnNames = parsedCsv.headers.slice(0, 100);
            if (file.size <= 10 * 1024 * 1024) {
              rowCount = parsedCsv.rows.length;
            }
          }
        } catch {
          // Metadata capture is best-effort; the upload itself already succeeded.
        }
      } else if (file.name.toLowerCase().endsWith(".json")) {
        try {
          const text =
            file.size <= 10 * 1024 * 1024
              ? await file.text()
              : await file.slice(0, 1024 * 1024).text();
          const parsedJson = JSON.parse(text);
          const records = Array.isArray(parsedJson) ? parsedJson : [parsedJson];
          const headers = [
            ...new Set(
              records.flatMap((record) =>
                record && typeof record === "object" ? Object.keys(record) : []
              )
            ),
          ];
          if (headers.length > 0) {
            columnNames = headers.slice(0, 100);
            if (file.size <= 10 * 1024 * 1024) {
              rowCount = records.length;
            }
          }
        } catch {
          // Best effort, as above.
        }
      }

      // 3. Create the dataset record. A draft stays private to the uploader;
      //    a submission goes straight into the moderation queue.
      const slug = `${slugify(parsed.data.title)}-${Math.random().toString(36).slice(2, 7)}`;
      const { data: inserted, error: insertError } = await supabase
        .from("datasets")
        .insert({
          title: parsed.data.title,
          slug,
          description: parsed.data.description,
          category: parsed.data.category,
          subcategory: parsed.data.subcategory || null,
          source_name: parsed.data.sourceName,
          source_url: parsed.data.sourceUrl || null,
          licence: parsed.data.licence,
          collection_methodology: parsed.data.collectionMethodology || null,
          geographic_coverage: parsed.data.geographicCoverage,
          data_quality: parsed.data.dataQuality || null,
          documentation_url: parsed.data.documentationUrl || null,
          coverage_start: parsed.data.coverageStart || null,
          coverage_end: parsed.data.coverageEnd || null,
          file_format: file.name.split(".").pop()?.toUpperCase() ?? null,
          file_url: publicUrlData.publicUrl,
          file_path: path,
          file_size: file.size,
          column_names: columnNames,
          row_count: rowCount,
          is_catalogue_entry: false,
          uploaded_by: user.id,
          status: intentRef.current === "draft" ? "draft" : "pending",
          visibility: form.visibility === "private" ? "private" : "public",
        })
        .select("slug, id, status")
        .single();

      if (insertError) {
        setError(`Could not save the dataset record: ${insertError.message}`);
        return;
      }

      setCreatedSlug(inserted.slug);
      setCreatedStatus(inserted.status ?? "pending");
    } catch {
      setError("Upload failed. Check your connection and try again. Mobile networks can be unstable.");
    } finally {
      setUploading(false);
    }
  }

  if (createdSlug) {
    const isDraft = createdStatus === "draft";
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h2 className="mt-3 text-lg font-semibold text-emerald-900">
          {isDraft ? "Draft saved" : "Dataset submitted for review"}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-emerald-800">
          {isDraft
            ? "Your file is stored and only you can see it. Submit it for review whenever you are ready. It will not appear publicly until a moderator approves it."
            : "Your dataset passed file validation and is now awaiting moderator approval. You can view it immediately on your dashboard; it becomes public once approved."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => router.push(`/datasets/${createdSlug}`)}>
            View dataset page
          </Button>
          <Button variant="outline" onClick={() => router.push("/dashboard/datasets")}>
            Go to my datasets
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div className="text-sm leading-6 text-slate-900">
            <strong>Before you upload:</strong> only share data you have the right to
            distribute. Do not upload personal data, examination results of
            identified individuals, or copyrighted material without permission.
            Nigerian data protection law applies to everything you publish here.
          </div>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Dataset information</h2>
        <div className="space-y-1.5">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            placeholder="e.g. Monthly average rice prices across 12 northern states, 2023"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            rows={4}
            placeholder="What does this dataset contain? What can it be used for? What should users know before analysing it?"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="category">Category</Label>
            <Select
              id="category"
              placeholder="Select a category"
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              required
            >
              {DATASET_CATEGORIES.map((category) => (
                <option key={category.key} value={category.key}>
                  {category.letter} · {category.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="subcategory">Subcategory (optional)</Label>
            <Input
              id="subcategory"
              placeholder="e.g. Agricultural prices"
              value={form.subcategory}
              onChange={(e) => set("subcategory", e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Source and licence</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sourceName">Source / publisher</Label>
            <Select
              id="sourceName"
              placeholder="Select or enter below"
              value={TRUSTED_SOURCES.includes(form.sourceName as (typeof TRUSTED_SOURCES)[number]) ? form.sourceName : ""}
              onChange={(e) => set("sourceName", e.target.value)}
            >
              {TRUSTED_SOURCES.map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </Select>
            {!TRUSTED_SOURCES.includes(form.sourceName as (typeof TRUSTED_SOURCES)[number]) ? (
              <Input
                aria-label="Custom source name"
                placeholder="Or type the source name"
                value={form.sourceName}
                onChange={(e) => set("sourceName", e.target.value)}
                className="mt-2"
              />
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sourceUrl">Source URL (optional)</Label>
            <Input
              id="sourceUrl"
              type="url"
              placeholder="https://..."
              value={form.sourceUrl}
              onChange={(e) => set("sourceUrl", e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="licence">Licence / terms of use</Label>
            <Select
              id="licence"
              placeholder="Select licence"
              value={form.licence}
              onChange={(e) => set("licence", e.target.value)}
              required
            >
              {LICENCE_OPTIONS.map((licence) => (
                <option key={licence} value={licence}>
                  {licence}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="geographicCoverage">Geographic coverage</Label>
            <Input
              id="geographicCoverage"
              placeholder="e.g. Nigeria (36 states and FCT)"
              value={form.geographicCoverage}
              onChange={(e) => set("geographicCoverage", e.target.value)}
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="visibility">Visibility</Label>
          <Select
            id="visibility"
            value={form.visibility}
            onChange={(e) => set("visibility", e.target.value)}
          >
            <option value="public">
              Public, listed in the catalogue once approved
            </option>
            <option value="private">
              Private: only you can open it, even after approval
            </option>
          </Select>
          <p className="text-xs text-slate-500">
            A private dataset stays off the public catalogue, out of search and
            out of the developer API.
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Methodology and quality</h2>
        <div className="space-y-1.5">
          <Label htmlFor="collectionMethodology">Collection methodology (optional)</Label>
          <Textarea
            id="collectionMethodology"
            rows={3}
            placeholder="How was the data collected? Sampling design, instruments, frequency..."
            value={form.collectionMethodology}
            onChange={(e) => set("collectionMethodology", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="dataQuality">Data quality notes (optional)</Label>
          <Textarea
            id="dataQuality"
            rows={3}
            placeholder="Known gaps, missing values, corrections, caveats..."
            value={form.dataQuality}
            onChange={(e) => set("dataQuality", e.target.value)}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="documentationUrl">Documentation URL</Label>
            <Input
              id="documentationUrl"
              type="url"
              placeholder="https://..."
              value={form.documentationUrl}
              onChange={(e) => set("documentationUrl", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="coverageStart">Coverage from</Label>
            <Input
              id="coverageStart"
              type="date"
              value={form.coverageStart}
              onChange={(e) => set("coverageStart", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="coverageEnd">Coverage to</Label>
            <Input
              id="coverageEnd"
              type="date"
              value={form.coverageEnd}
              onChange={(e) => set("coverageEnd", e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Data file</h2>
        <label
          htmlFor="file"
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition-colors hover:border-emerald-400 hover:bg-emerald-50"
        >
          <FileUp className="h-8 w-8 text-emerald-600" />
          <span className="mt-3 text-sm font-medium text-slate-700">
            {file ? file.name : "Tap to choose a file"}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            {file
              ? `${(file.size / 1024 / 1024).toFixed(2)} MB`
              : "CSV, JSON, XLSX, GeoJSON, Parquet or ZIP. Maximum 50 MB."}
          </span>
          <input
            id="file"
            type="file"
            className="hidden"
            accept=".csv,.json,.xlsx,.xls,.geojson,.parquet,.zip"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <p className="text-xs text-slate-500">
          Supported formats: {FILE_FORMATS.join(", ")}. Files are scanned by
          moderators after upload; CSV headers and row counts are captured
          automatically for the dataset preview.
        </p>
      </section>

      {error ? (
        <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={uploading}
          onClick={() => chooseIntent("submit")}
        >
          {uploading && intent === "submit" ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Uploading and validating...
            </>
          ) : (
            "Submit dataset for review"
          )}
        </Button>
        <Button
          type="submit"
          variant="outline"
          disabled={uploading}
          onClick={() => chooseIntent("draft")}
        >
          {uploading && intent === "draft" ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving your draft...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save as a private draft
            </>
          )}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/datasets")}>
          Cancel
        </Button>
      </div>
      <p className="text-xs leading-5 text-slate-500">
        A draft is visible only to you. You can submit it for review later from
        your dashboard.
      </p>
    </form>
  );
}
