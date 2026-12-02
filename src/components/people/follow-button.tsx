"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function FollowButton({
  profileId,
  initialFollowers,
}: {
  profileId: string;
  initialFollowers: number;
}) {
  const router = useRouter();
  const [following, setFollowing] = React.useState(false);
  const [followers, setFollowers] = React.useState(initialFollowers);
  const [loading, setLoading] = React.useState(false);
  const [checked, setChecked] = React.useState(false);

  React.useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) {
        setChecked(true);
        return;
      }
      const { data } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id)
        .eq("following_id", profileId)
        .maybeSingle();
      if (!cancelled) {
        setFollowing(Boolean(data));
        setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  if (!isSupabaseConfigured()) return null;

  async function toggle() {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push(`/login?next=/people`);
        return;
      }
      if (following) {
        await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", profileId);
        setFollowing(false);
        setFollowers((f) => Math.max(0, f - 1));
      } else {
        await supabase
          .from("follows")
          .insert({ follower_id: user.id, following_id: profileId });
        setFollowing(true);
        setFollowers((f) => f + 1);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button onClick={toggle} disabled={loading || !checked} variant={following ? "outline" : "default"}>
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : following ? (
        <UserCheck className="h-4 w-4" />
      ) : (
        <UserPlus className="h-4 w-4" />
      )}
      {following ? "Following" : "Follow"}
      <span className="ml-1 text-xs opacity-70">{followers}</span>
    </Button>
  );
}
