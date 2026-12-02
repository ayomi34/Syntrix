import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "My profile" };

export const dynamic = "force-dynamic";

export default async function DashboardProfilePage() {
  const session = await requireSession();
  const supabase = createClient();
  const { data: privateData } = supabase
    ? await supabase
        .from("profile_private")
        .select("phone")
        .eq("profile_id", session.profile.id)
        .maybeSingle()
    : { data: null };
  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My profile</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            This information appears on your public profile and is used for
            competitions, certificates and community features.
          </p>
        </div>
        <Link
          href={`/people/${session.profile.username}`}
          className="text-sm font-medium text-emerald-700 hover:underline"
        >
          View public profile
        </Link>
      </div>
      <div className="mt-8">
        <ProfileForm profile={session.profile} phoneInitial={privateData?.phone ?? ""} />
      </div>
    </div>
  );
}
