import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CompetitionForm } from "./competition-form";
import { RequestRoleButton } from "./request-role-button";
import type { Dataset } from "@/lib/types";

export const metadata: Metadata = { title: "Host a competition" };

export const dynamic = "force-dynamic";

export default async function NewCompetitionPage() {
  const session = await requireSession();
  const supabase = createClient();
  const canPublish = ["competition_organiser", "admin", "super_admin"].includes(
    session.profile.role
  );

  let datasets: Pick<Dataset, "id" | "title" | "source_name">[] = [];
  if (supabase && canPublish) {
    const { data } = await supabase
      .from("datasets")
      .select("id, title, source_name")
      .eq("status", "approved")
      .order("title");
    datasets = data ?? [];
  }

  return (
    <>
      <PageHeader
        title="Host a competition"
        description="Publish a challenge with lawful data, a clear metric and a real Nigerian or African problem."
      />
      <Container className="py-8">
        <div className="max-w-3xl">
          {!canPublish ? (
            <div className="rounded-xl border border-slate-200 bg-white shadow-card p-8">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100">
                  <ShieldCheck className="h-5 w-5 text-emerald-700" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Publishing needs organiser permission
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    Publishing is limited to the{" "}
                    <Badge variant="muted">Competition Organiser</Badge> role and above.
                    Verified organisations receive it once approved. Request the role
                    here; an administrator reviews it in the admin console.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <RequestRoleButton />
                    <Button asChild variant="outline">
                      <Link href="/organisations/new">Verify your organisation</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <CompetitionForm datasets={datasets} />
          )}
        </div>
      </Container>
    </>
  );
}
