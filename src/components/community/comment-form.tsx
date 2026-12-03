"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";

export function CommentForm({
  postId,
  signedIn,
}: {
  postId: string;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [body, setBody] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!signedIn) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        <Link href={`/login?next=/community/${postId}`} className="font-medium text-emerald-700 hover:underline">
          Sign in
        </Link>{" "}
        to join the discussion.
      </div>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (body.trim().length < 2) return;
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
      const { error: insertError } = await supabase.from("comments").insert({
        post_id: postId,
        author_id: user.id,
        body: body.trim(),
      });
      if (insertError) {
        setError(`Could not post the comment: ${insertError.message}`);
        return;
      }
      setBody("");
      router.refresh();
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Textarea
        aria-label="Write a response"
        rows={4}
        placeholder="Write a constructive response..."
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      {error ? (
        <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{error}</p>
      ) : null}
      <Button type="submit" disabled={loading || body.trim().length < 2}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Post response
      </Button>
    </form>
  );
}
