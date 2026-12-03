"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function AnnouncementForm({ actorId }: { actorId: string }) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [message, setMessage] = React.useState<{ type: "ok" | "error"; text: string } | null>(
    null
  );

  if (!isSupabaseConfigured()) return null;

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (title.trim().length < 5 || body.trim().length < 10) {
      setMessage({ type: "error", text: "Add a title and a meaningful body." });
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("announcements").insert({
        title: title.trim(),
        body: body.trim(),
        created_by: actorId,
        published_at: new Date().toISOString(),
      });
      if (error) {
        setMessage({ type: "error", text: error.message });
        return;
      }
      await supabase.from("audit_logs").insert({
        actor_id: actorId,
        action: "admin.announcement_published",
        entity_type: "announcements",
        metadata: { title: title.trim() },
      });
      setTitle("");
      setBody("");
      setMessage({ type: "ok", text: "Announcement published." });
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Something went wrong. Try again." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={publish} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="announcement-title">Title</Label>
        <Input
          id="announcement-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. New competition format launching next month"
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="announcement-body">Body</Label>
        <Textarea
          id="announcement-body"
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write the announcement..."
          required
        />
      </div>
      {message ? (
        <p
          className={`rounded-md px-3 py-2 text-sm ${
            message.type === "ok"
              ? "bg-emerald-50 text-emerald-800"
              : "border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-emerald-900"
          }`}
          role="status"
        >
          {message.text}
        </p>
      ) : null}
      <Button type="submit" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Megaphone className="h-4 w-4" />}
        Publish announcement
      </Button>
    </form>
  );
}
