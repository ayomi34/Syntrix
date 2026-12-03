import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export type SessionContext = {
  user: { id: string; email?: string };
  profile: Profile;
};

/**
 * Fetch the signed-in user and their SYNTRIX profile.
 * Returns null when unauthenticated or when Supabase is not configured.
 */
export async function getSessionContext(): Promise<SessionContext | null> {
  const supabase = createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  if (!profile) return null;

  return {
    user: { id: user.id, email: user.email ?? undefined },
    profile: profile as Profile,
  };
}

/** Server-side gate for authenticated routes. */
export async function requireSession(): Promise<SessionContext> {
  const context = await getSessionContext();
  if (!context) redirect("/login");
  return context;
}

/** Server-side gate for administrative routes. */
export async function requireAdmin(): Promise<SessionContext> {
  const context = await requireSession();
  if (!["admin", "super_admin"].includes(context.profile.role)) {
    redirect("/dashboard");
  }
  return context;
}

export function isAdmin(profile: Pick<Profile, "role"> | null): boolean {
  return profile ? ["admin", "super_admin"].includes(profile.role) : false;
}

export function isModerator(profile: Pick<Profile, "role"> | null): boolean {
  return profile
    ? ["admin", "super_admin", "dataset_moderator", "community_moderator", "competition_organiser"].includes(
        profile.role
      )
    : false;
}

/** Roles that may author and manage courses. */
export function canTeach(profile: Pick<Profile, "role"> | null): boolean {
  return profile ? ["instructor", "admin", "super_admin"].includes(profile.role) : false;
}

/** Server-side gate for the instructor workspace. */
export async function requireInstructor(): Promise<SessionContext> {
  const context = await requireSession();
  if (!canTeach(context.profile)) redirect("/dashboard/learning");
  return context;
}
