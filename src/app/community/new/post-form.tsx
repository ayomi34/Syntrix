"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { COMMUNITY_CATEGORIES } from "@/lib/constants";
import { postSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";

export function PostForm() {
  const router = useRouter();
  const [form, setForm] = React.useState({
    category: "question",
    title: "",
    body: "",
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
    if (value && !tags.includes(value) && tags.length < 8) setTags([...tags, value]);
    setTagInput("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = postSchema.safeParse({ ...form, tags });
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
      const { data: created, error: insertError } = await supabase
        .from("posts")
        .insert({
          author_id: user.id,
          category: parsed.data.category,
          title: parsed.data.title,
          body: parsed.data.body,
          tags: parsed.data.tags ?? [],
        })
        .select("id")
        .single();
      if (insertError || !created) {
        setError(`Could not create the post: ${insertError?.message ?? "unknown error"}`);
        return;
      }
      router.push(`/community/${created.id}`);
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
        <Label htmlFor="category">Category</Label>
        <Select
          id="category"
          value={form.category}
          onChange={(e) => set("category", e.target.value)}
        >
          {COMMUNITY_CATEGORIES.map((category) => (
            <option key={category.key} value={category.key}>
              {category.label}
            </option>
          ))}
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          placeholder="e.g. How do you handle missing state-level values in NBS datasets?"
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="body">Body</Label>
        <Textarea
          id="body"
          rows={10}
          placeholder="Include what you tried, what you expected and what happened. For showcases, describe the method and data sources."
          value={form.body}
          onChange={(e) => set("body", e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label>Tags (optional)</Label>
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
            placeholder="Add a tag"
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
              Posting...
            </>
          ) : (
            "Publish post"
          )}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push("/community")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
