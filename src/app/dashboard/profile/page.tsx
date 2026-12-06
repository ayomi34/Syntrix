import type { Metadata } from "next";
import Link from "next/link";
import { Award, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { formatDate } from "@/lib/format";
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

  const { data: certificates } = supabase
    ? await supabase
        .from("certificates")
        .select("id, code, title, issued_at, status")
        .eq("profile_id", session.profile.id)
        .order("issued_at", { ascending: false })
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

      <AccountPanel
        title="Certificates"
        description="Every certificate earned on SYNTRIX, with its public verification link."
        icon={<Award className="h-4 w-4 text-emerald-600" />}
      >
        {(certificates ?? []).length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            No certificates yet. Pass a course assessment and it appears here automatically.
          </p>
        ) : (
          <ul className="space-y-2">
            {(certificates ?? []).map((certificate) => (
              <li key={certificate.id}>
                <Link
                  href={`/certificates/${certificate.code}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-800">
                      {certificate.title}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {formatDate(certificate.issued_at)} ·{" "}
                      <span className="font-mono">{certificate.code}</span>
                      {certificate.status === "revoked" ? " · revoked" : ""}
                    </span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AccountPanel>
    </div>
  );
}
