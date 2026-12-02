import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { HeaderNav } from "./header-nav";

export async function SiteHeader() {
  const supabase = createClient();
  let profile: Pick<
    Profile,
    "id" | "username" | "full_name" | "avatar_url" | "role" | "points"
  > | null = null;
  let signedIn = false;
  let notificationCount = 0;

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      signedIn = true;
      const { data } = await supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url, role, points")
        .eq("id", user.id)
        .single();
      profile = data ?? null;
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", user.id)
        .eq("is_read", false);
      notificationCount = count ?? 0;
    }
  }

  return (
    <HeaderNav
      profile={profile}
      signedIn={signedIn}
      notificationCount={notificationCount}
    />
  );
}
