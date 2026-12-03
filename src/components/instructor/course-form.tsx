"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COURSE_VISIBILITIES, LEARNING_CATEGORIES, LEARNING_LEVELS } from "@/lib/constants";
import { slugify } from "@/lib/validation";
import type { Course } from "@/lib/types";

type FormState = {
  title: string;
  slug: string;
  description: string;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  durationHours: string;
  estimatedMinutes: string;
  thumbnailUrl: string;
  objectives: string;
  tags: string;
  visibility: "public" | "unlisted" | "private";
  isPublished: boolean;
};

function initialState(course?: Course | null): FormState {
  return {
    title: course?.title ?? "",
    slug: course?.slug ?? "",
    description: course?.description ?? "",
    category: course?.category ?? LEARNING_CATEGORIES[0],
    level: course?.level ?? "beginner",
    durationHours: String(course?.duration_hours ?? 0),
    estimatedMinutes: String(course?.estimated_minutes ?? 0),
    thumbnailUrl: course?.thumbnail_url ?? "",
    objectives: (course?.learning_objectives ?? []).join("\n"),
    tags: (course?.tags ?? []).join(", "),
    visibility: course?.visibility ?? "public",
    isPublished: course?.is_published ?? false,
  };
}

const fieldClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";

export function CourseForm({ course }: { course?: Course | null }) {
  const router = useRouter();
  const [form, setForm] = React.useState<FormState>(() => initialState(course));
  const [slugTouched, setSlugTouched] = React.useState(Boolean(course?.slug));
  const [busy, setBusy] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function uploadThumbnail(file: File) {
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/instructor/thumbnail", { method: "POST", body });
      const data = (await response.json()) as { ok?: boolean; message?: string; url?: string };
      if (!response.ok || !data.ok || !data.url) {
        setError(data.message ?? "The image could not be uploaded.");
        return;
      }
      set("thumbnailUrl", data.url);
    } catch {
      setError("The image could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    const payload = {
      id: course?.id,
      title: form.title,
      slug: form.slug || slugify(form.title),
      description: form.description,
      category: form.category,
      level: form.level,
      durationHours: Number(form.durationHours) || 0,
      estimatedMinutes: Number(form.estimatedMinutes) || 0,
      thumbnailUrl: form.thumbnailUrl,
      learningObjectives: form.objectives
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      tags: form.tags
        .split(",")
        .map((tag) => tag.trim().replace(/^#/, ""))
        .filter(Boolean),
      visibility: form.visibility,
      isPublished: form.isPublished,
    };

    try {
      const response = await fetch("/api/instructor/courses", {
        method: course ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        course?: { id: string; slug: string };
      };
      if (!response.ok || !data.ok) {
        setError(data.message ?? "The course could not be saved.");
        return;
      }
      if (!course) {
        router.push(`/instructor/courses/${data.course?.id}`);
        return;
      }
      setNotice(form.isPublished ? "Course saved and published." : "Course saved as a draft.");
      router.refresh();
    } catch {
      setError("The course could not be saved. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900">Course details</h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="title" className="text-xs font-medium text-slate-600">
              Title
            </label>
            <input
              id="title"
              required
              value={form.title}
              onChange={(event) => {
                set("title", event.target.value);
                if (!slugTouched) set("slug", slugify(event.target.value));
              }}
              className={fieldClass}
              placeholder="e.g. Practical Data Cleaning with pandas"
            />
          </div>

          <div>
            <label htmlFor="slug" className="text-xs font-medium text-slate-600">
              URL slug
            </label>
            <input
              id="slug"
              required
              value={form.slug}
              onChange={(event) => {
                setSlugTouched(true);
                set("slug", slugify(event.target.value));
              }}
              className={fieldClass}
              placeholder="practical-data-cleaning-with-pandas"
            />
            <p className="mt-1 text-[11px] text-slate-400">/learning/{form.slug || "your-course"}</p>
          </div>

          <div>
            <label htmlFor="category" className="text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              id="category"
              value={form.category}
              onChange={(event) => set("category", event.target.value)}
              className={fieldClass}
            >
              {LEARNING_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="description" className="text-xs font-medium text-slate-600">
              Description
            </label>
            <textarea
              id="description"
              required
              rows={4}
              value={form.description}
              onChange={(event) => set("description", event.target.value)}
              className={fieldClass}
              placeholder="What will learners walk away able to do?"
            />
            <p className="mt-1 text-[11px] text-slate-400">{form.description.trim().length}/60 characters minimum</p>
          </div>

          <div>
            <label htmlFor="level" className="text-xs font-medium text-slate-600">
              Difficulty
            </label>
            <select
              id="level"
              value={form.level}
              onChange={(event) => set("level", event.target.value as FormState["level"])}
              className={fieldClass}
            >
              {LEARNING_LEVELS.map((level) => (
                <option key={level.key} value={level.key}>
                  {level.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="visibility" className="text-xs font-medium text-slate-600">
              Visibility
            </label>
            <select
              id="visibility"
              value={form.visibility}
              onChange={(event) => set("visibility", event.target.value as FormState["visibility"])}
              className={fieldClass}
            >
              {COURSE_VISIBILITIES.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label} — {option.hint}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="duration" className="text-xs font-medium text-slate-600">
              Duration (hours)
            </label>
            <input
              id="duration"
              type="number"
              min={0}
              step={0.5}
              value={form.durationHours}
              onChange={(event) => set("durationHours", event.target.value)}
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="estimated" className="text-xs font-medium text-slate-600">
              Estimated completion (minutes)
            </label>
            <input
              id="estimated"
              type="number"
              min={0}
              value={form.estimatedMinutes}
              onChange={(event) => set("estimatedMinutes", event.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="thumbnail" className="text-xs font-medium text-slate-600">
              Thumbnail URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="thumbnail"
                value={form.thumbnailUrl}
                onChange={(event) => set("thumbnailUrl", event.target.value)}
                className={fieldClass}
                placeholder="https://…"
              />
              <label className="mt-1 inline-flex h-[38px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                Upload image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadThumbnail(file);
                  }}
                />
              </label>
            </div>
            {form.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.thumbnailUrl} alt="" className="mt-2 h-24 rounded-lg object-cover" />
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="objectives" className="text-xs font-medium text-slate-600">
              Learning objectives (one per line)
            </label>
            <textarea
              id="objectives"
              rows={4}
              value={form.objectives}
              onChange={(event) => set("objectives", event.target.value)}
              className={fieldClass}
              placeholder={"Clean messy CSV data reliably\nBuild reproducible pandas pipelines"}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="tags" className="text-xs font-medium text-slate-600">
              Tags (comma separated)
            </label>
            <input
              id="tags"
              value={form.tags}
              onChange={(event) => set("tags", event.target.value)}
              className={fieldClass}
              placeholder="pandas, data cleaning, python"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={form.isPublished}
            onChange={(event) => set("isPublished", event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-emerald-600"
          />
          <span>
            <span className="block text-sm font-medium text-slate-900">Publish this course</span>
            <span className="block text-xs leading-5 text-slate-500">
              Published courses appear in the catalogue (unless private). Keep it as a draft while you
              build the curriculum.
            </span>
          </span>
        </label>
      </div>

      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {course ? "Save changes" : "Create course"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.push("/instructor")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
