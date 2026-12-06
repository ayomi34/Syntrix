import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, ExternalLink, MapPin, ShieldCheck, Trophy } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { ConfigNotice } from "@/components/shared/config-notice";
import { ReportButton } from "@/components/shared/report-button";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { organisationCategoryLabel } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import type { Competition, Organisation } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Organisation" };
  const { data } = await supabase
    .from("organisations")
    .select("name, description")
    .eq("slug", params.slug)
    .eq("verification_status", "verified")
    .single();
  return data
    ? { title: data.name, description: data.description?.slice(0, 160) ?? "SYNTRIX organisation" }
    : { title: "Organisation" };
}

export default async function OrganisationDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  if (!supabase) {
    return (
      <Container className="py-8">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const { data } = await supabase
    .from("organisations")
    .select("*")
    .eq("slug", params.slug)
    .single();
  const organisation = data as Organisation | null;
  if (!organisation) notFound();

  const isStaff = ["admin", "super_admin"].includes(session?.profile.role ?? "");
  const isSubmitter = session?.profile.id === organisation.submitted_by;
  const isPublic = organisation.verification_status === "verified";
  if (!isPublic && !isSubmitter && !isStaff) notFound();

  const { data: competitions } = await supabase
    .from("competitions")
    .select("id, title, slug, status, deadline")
    .eq("organisation_id", organisation.id)
    .neq("status", "draft")
    .order("created_at", { ascending: false });

  return (
    <>
      <div className="page-header">
        <Container className="py-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="muted">
                  {organisationCategoryLabel(organisation.category)}
                </Badge>
                {organisation.verification_status === "verified" ? (
                  <Badge variant="info">
                    <ShieldCheck className="h-3 w-3" />
                    Verified organisation
                  </Badge>
                ) : (
                  <Badge variant="warning">
                    {organisation.verification_status === "pending"
                      ? "Verification pending"
                      : organisation.verification_status}
                  </Badge>
                )}
              </div>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                {organisation.name}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  {[organisation.city, organisation.state, organisation.country]
                    .filter(Boolean)
                    .join(", ")}
                </span>
                {organisation.website ? (
                  <a
                    href={organisation.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-emerald-700 hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Website
                  </a>
                ) : null}
                <span>Submitted {formatDate(organisation.created_at)}</span>
              </div>
              {organisation.description ? (
                <p className="mt-5 max-w-2xl text-[15px] leading-7 text-slate-600">
                  {organisation.description}
                </p>
              ) : null}
            </div>
            <div className="flex items-start gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-100">
                <Building2 className="h-6 w-6 text-emerald-700" />
              </div>
              <ReportButton entityType="organisation" entityId={organisation.id} />
            </div>
          </div>
        </Container>
      </div>

      <Container className="py-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.5fr_1fr]">
          <section>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Trophy className="h-5 w-5 text-emerald-600" />
              Competitions and challenges
            </h2>
            {(competitions ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No public competitions from this organisation yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {(competitions ?? []).map((competition: Pick<Competition, "id" | "title" | "slug" | "status" | "deadline">) => (
                  <li key={competition.id}>
                    <Link
                      href={`/competitions/${competition.slug}`}
                      className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-4 py-3 hover:border-emerald-300"
                    >
                      <span className="text-sm font-medium text-slate-900">
                        {competition.title}
                      </span>
                      <Badge variant={competition.status === "open" ? "solid" : "muted"}>
                        {competition.status}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                What verification means
              </h2>
              <p className="mt-2 text-xs leading-5 text-slate-600">
                SYNTRIX verified that this organisation exists and that an authorised
                representative controls this profile. Verification is not a
                partnership, sponsorship or endorsement. If you see an organisation
                misrepresenting its relationship with SYNTRIX, report it.
              </p>
            </div>
            {organisation.verification_status === "pending" ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Verification in progress
                </h2>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  {organisation.verification_note ??
                    "Administrators are reviewing this submission. You will be notified when a decision is made."}
                </p>
              </div>
            ) : null}
          </aside>
        </div>
      </Container>
    </>
  );
}
