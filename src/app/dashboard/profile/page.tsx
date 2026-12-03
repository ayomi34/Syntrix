import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountHeader } from "@/components/dashboard/account-header";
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
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Account"
        title="My profile"
        description="This information appears on your public profile and is used for competitions, certificates and community features."
        actions={
          <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
            <Link href={`/people/${session.profile.username}`}>
              <ExternalLink className="h-4 w-4" />
              View public profile
            </Link>
          </Button>
        }
      />

      <ProfileForm profile={session.profile} phoneInitial={privateData?.phone ?? ""} />
    </div>
  );
}
