"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronUp } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function VoteButton({
  postId,
  initialVotes,
  myVote,
  signedIn,
}: {
  postId: string;
  initialVotes: number;
  myVote: number;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [votes, setVotes] = React.useState(initialVotes);
  const [current, setCurrent] = React.useState(myVote);
  const [busy, setBusy] = React.useState(false);

  if (!isSupabaseConfigured()) return null;

  async function vote() {
    if (!signedIn) {
      router.push(`/login?next=/community/${postId}`);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (current === 1) {
        await supabase
          .from("post_votes")
          .delete()
          .eq("post_id", postId)
          .eq("profile_id", user.id);
        setVotes((v) => v - 1);
        setCurrent(0);
      } else {
        // Upsert-like: remove a possible downvote, then insert an upvote.
        await supabase
          .from("post_votes")
          .delete()
          .eq("post_id", postId)
          .eq("profile_id", user.id);
        await supabase.from("post_votes").insert({
          post_id: postId,
          profile_id: user.id,
          value: 1,
        });
        setVotes((v) => v + (current === -1 ? 2 : 1));
        setCurrent(1);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={vote}
      aria-label={current === 1 ? "Remove upvote" : "Upvote this post"}
      className={cn(
        "flex w-12 shrink-0 flex-col items-center rounded-lg border py-2 transition-colors",
        current === 1
          ? "border-emerald-400 bg-emerald-50 text-emerald-700"
          : "border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:text-emerald-700"
      )}
    >
      <ChevronUp className="h-5 w-5" />
      <span className="text-sm font-semibold">{votes}</span>
    </button>
  );
}
