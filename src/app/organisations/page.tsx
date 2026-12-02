import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus, ShieldCheck } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { ORGANISATION_CATEGORIES, organisationCategoryLabel } from "@/lib/constants";
import { truncate } from "@/lib/utils";
import { cn } from "@/lib/utils";
import type { Organisation } from "@/lib/types";

export const metadata: Metadata = {
  title: "Organisations",
  description:
    "Verified Nigerian universities, polytechnics, research institutes, startups, agencies and businesses on SYNTRIX.",
};

export const dynamic = "force-dynamic";

export default async function OrganisationsPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();
  const category = searchParams.category ?? "";

  let organisations: Organisation[] = [];
  if (supabase) {
    let query = supabase
      .from("organisations")
      .select("*")
      .eq("verification_status", "verified")
      .order("name", { ascending: true })
      .limit(60);
    if (category) query = query.eq("category", category);
    const { data } = await query;
    organisations = (data ?? []) as Organisation[];
  }

  return (
    <>
      <PageHeader
        title="Organisations on SYNTRIX"
        description="Universities, polytechnics, colleges of education, research institutes, technology companies, startups, government agencies, NGOs and businesses. Only verified organisations display the verified badge — verification means identity review, not endorsement."
        actions={
          <Button asChild>
            <Link href={session ? "/organisations/new" : "/login?next=/organisations/new"}>
              <Plus className="h-4 w-4" />
              Add your organisation
            </Link>
          </Button>
        }
      />
      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <>
            <nav className="mb-6 flex flex-wrap gap-2" aria-label="Filter by category">
              <Link
                href="/organisations"
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  !category
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                )}
              >
                All
              </Link>
              {ORGANISATION_CATEGORIES.map((item) => (
                <Link
                  key={item.key}
                  href={`/organisations?category=${item.key}`}
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    category === item.key
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {organisations.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No verified organisations in this view"
                description="Verification takes place through an administrative review. If your institution or company should be here, submit it for verification."
                action={
                  <Button asChild>
                    <Link href="/organisations/new">Submit your organisation</Link>
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {organisations.map((organisation) => (
                  <Link
                    key={organisation.id}
                    href={`/organisations/${organisation.slug}`}
                    className="rounded-xl border border-slate-200 bg-white shadow-card p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100">
                        <Building2 className="h-5 w-5 text-emerald-700" />
                      </div>
                      <Badge variant="info">
                        <ShieldCheck className="h-3 w-3" />
                        Verified
                      </Badge>
                    </div>
                    <h2 className="mt-3 text-[15px] font-semibold text-slate-900">
                      {organisation.name}
                    </h2>
                    <div className="mt-1 text-xs text-slate-500">
                      {organisationCategoryLabel(organisation.category)}
                    </div>
                    {organisation.description ? (
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {truncate(organisation.description, 120)}
                      </p>
                    ) : null}
                    <div className="mt-3 text-xs text-slate-500">
                      {[organisation.state, organisation.country].filter(Boolean).join(", ")}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </Container>
    </>
  );
}
