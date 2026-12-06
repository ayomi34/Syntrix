"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { projectSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils";

export function ProjectForm() {
  const router = useRouter();
  const [form, setForm] = React.useState({
    title: "",
    summary: "",
    description: "",
    repoUrl: "",
    demoUrl: "",
    visibility: "public",
  });
  const [tags, setTags] = React.useState<string[]>([]);
  const [tagInput, setTagInput] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function addTag() {
    const value = tagInput.trim().toLowerCase();
    if (value && !tags.includes(value) && tags.length < 10) {
      setTags([...tags, value]);
    }
    setTagInput("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = projectSchema.safeParse({ ...form, tags });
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
      const slug = `${slugify(parsed.data.title)}-${Math.random().toString(36).slice(2, 7)}`;
      const { error: insertError } = await supabase.from("projects").insert({
        title: parsed.data.title,
        slug,
        summary: parsed.data.summary,
        description: parsed.data.description || null,
        repo_url: parsed.data.repoUrl || null,
        demo_url: parsed.data.demoUrl || null,
        tags: parsed.data.tags ?? [],
        visibility: parsed.data.visibility,
        owner_id: user.id,
        status: "published",
      });
      if (insertError) {
        setError(`Could not publish the project: ${insertError.message}`);
        return;
      }
      router.push(`/projects/${slug}`);
      router.refresh();
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor="title">Project title</Label>
        <Input
          id="title"
          placeholder="e.g. Mapping food price volatility across Nigerian markets"
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="summary">Short summary</Label>
        <Input
          id="summary"
          placeholder="What does the project do or discover?"
          value={form.summary}
          onChange={(e) => set("summary", e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea
          id="description"
          rows={7}
          placeholder="Method, data sources, findings, limitations, what you learned..."
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="repoUrl">Code repository URL (optional)</Label>
          <Input
            id="repoUrl"
            type="url"
            placeholder="https://github.com/..."
            value={form.repoUrl}
            onChange={(e) => set("repoUrl", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="demoUrl">Live demo URL (optional)</Label>
          <Input
            id="demoUrl"
            type="url"
            placeholder="https://..."
            value={form.demoUrl}
            onChange={(e) => set("demoUrl", e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Tags</Label>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800"
            >
              {tag}
              <button type="button" onClick={() => setTags(tags.filter((t) => t !== tag))} aria-label={`Remove ${tag}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="Add a tag, e.g. python"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            className="max-w-xs"
          />
          <Button type="button" variant="outline" onClick={addTag}>
            Add
          </Button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="visibility">Visibility</Label>
        <Select
          id="visibility"
          value={form.visibility}
          onChange={(e) => set("visibility", e.target.value)}
        >
          <option value="public">Public: visible to everyone</option>
          <option value="private">Private: visible only to you</option>
        </Select>
      </div>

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
            "Publish project"
          )}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push("/projects")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
