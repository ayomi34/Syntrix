import type { Metadata } from "next";
import Link from "next/link";
import { Database, Plus } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { DatasetCard } from "@/components/datasets/dataset-card";
import { DatasetFilters } from "@/components/datasets/dataset-filters";
import type { Dataset } from "@/lib/types";

export const metadata: Metadata = {
  title: "Nigerian datasets",
  description:
    "Browse SYNTRIX's Nigerian dataset repository: population, education, agriculture, economy, health, transport, technology and environment datasets with source attribution.",
};

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

export default async function DatasetsPage({
  searchParams,
}: {
  searchParams: {
    q?: string;
    category?: string;
    source?: string;
    sort?: string;
    page?: string;
  };
}) {
  const supabase = createClient();
  const session = await getSessionContext();
  const page = Math.max(1, Number(searchParams.page ?? 1) || 1);

  let datasets: Dataset[] = [];
  let total = 0;
  let sources: string[] = [];

  if (supabase) {
    let query = supabase
      .from("datasets")
      .select("*", { count: "exact" })
      .eq("status", "approved");

    if (searchParams.q) {
      const term = searchParams.q.replace(/[%,()]/g, "").trim();
      if (term) {
        query = query.or(
          `title.ilike.%${term}%,description.ilike.%${term}%,source_name.ilike.%${term}%`
        );
      }
    }
    if (searchParams.category) {
      query = query.eq("category", searchParams.category);
    }
    if (searchParams.source) {
      query = query.eq("source_name", searchParams.source);
    }

    const sortField = searchParams.sort === "downloads" ? "download_count" : "created_at";
    query = query
      .order(sortField, { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

    const { data, count } = await query;
    datasets = (data ?? []) as Dataset[];
    total = count ?? 0;

    const { data: sourceRows } = await supabase
      .from("datasets")
      .select("source_name")
      .eq("status", "approved")
      .order("source_name");
    sources = Array.from(new Set((sourceRows ?? []).map((r) => r.source_name)));
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Nigerian dataset repository"
        description="Discover datasets for analysis, research and competitions. Every entry carries source attribution, licence information and data quality notes. Catalogue entries link to the original publisher — SYNTRIX never fabricates statistics."
        actions={
          session ? (
            <Button asChild>
              <Link href="/datasets/new">
                <Plus className="h-4 w-4" />
                Upload a dataset
              </Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href="/login?next=/datasets/new">Sign in to upload</Link>
            </Button>
          )
        }
      />

      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <>
            <DatasetFilters sources={sources} />
            {datasets.length === 0 ? (
              <EmptyState
                icon={Database}
                title="No datasets match your filters"
                description="Try a different search term or category. Verified members can also upload datasets to grow the repository."
                action={
                  <Button asChild variant="outline">
                    <Link href="/datasets">Clear filters</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <p className="mb-4 text-sm text-slate-500">
                  {total.toLocaleString("en-NG")} dataset{total === 1 ? "" : "s"} found
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {datasets.map((dataset) => (
                    <DatasetCard key={dataset.id} dataset={dataset} />
                  ))}
                </div>
                {totalPages > 1 ? (
                  <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Pagination">
                    {page > 1 ? (
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/datasets?${new URLSearchParams({
                            ...(searchParams.q ? { q: searchParams.q } : {}),
                            ...(searchParams.category ? { category: searchParams.category } : {}),
                            ...(searchParams.source ? { source: searchParams.source } : {}),
                            ...(searchParams.sort ? { sort: searchParams.sort } : {}),
                            page: String(page - 1),
                          })}`}
                        >
                          Previous
                        </Link>
                      </Button>
                    ) : null}
                    <span className="text-sm text-slate-500">
                      Page {page} of {totalPages}
                    </span>
                    {page < totalPages ? (
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/datasets?${new URLSearchParams({
                            ...(searchParams.q ? { q: searchParams.q } : {}),
                            ...(searchParams.category ? { category: searchParams.category } : {}),
                            ...(searchParams.source ? { source: searchParams.source } : {}),
                            ...(searchParams.sort ? { sort: searchParams.sort } : {}),
                            page: String(page + 1),
                          })}`}
                        >
                          Next
                        </Link>
                      </Button>
                    ) : null}
                  </nav>
                ) : null}
              </>
            )}
          </>
        )}
      </Container>
    </>
  );
}
