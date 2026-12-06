import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarRange,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/misc";
import { ConfigNotice } from "@/components/shared/config-notice";
import { ReportButton } from "@/components/shared/report-button";
import { DatasetExportMenu } from "@/components/datasets/dataset-export-menu";
import { DatasetPreviewTable } from "@/components/datasets/dataset-preview-table";
import { DatasetRatings } from "@/components/datasets/dataset-ratings";
import { BookmarkButton } from "@/components/datasets/bookmark-button";
import { CollectionPicker } from "@/components/datasets/collection-picker";
import { ContributorManager } from "@/components/datasets/contributor-manager";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { datasetCategoryLabel } from "@/lib/constants";
import { formatDate, formatFileSize, formatNumber } from "@/lib/format";
import type { Dataset, DatasetReview } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Dataset" };
  const { data } = await supabase
    .from("datasets")
    .select("title, description")
    .eq("slug", params.slug)
    .eq("status", "approved")
    .single();
  return data
    ? { title: data.title, description: data.description.slice(0, 160) }
    : { title: "Dataset" };
}

export default async function DatasetDetailPage({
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
    .from("datasets")
    .select("*")
    .eq("slug", params.slug)
    .single();
  const dataset = data as Dataset | null;

  if (!dataset) notFound();

  const canView =
    dataset.status === "approved" ||
    (session && dataset.uploaded_by === session.profile.id) ||
    ["admin", "super_admin", "dataset_moderator"].includes(session?.profile.role ?? "");
  if (!canView) notFound();

  // Real view counter (best-effort; never blocks rendering).
  supabase.rpc("record_dataset_view", { dataset_id: dataset.id }).then(() => {});

  const { data: related } = await supabase
    .from("datasets")
    .select("id, title, slug, source_name")
    .eq("status", "approved")
    .eq("category", dataset.category)
    .neq("id", dataset.id)
    .limit(3);

  // Real tags for this dataset.
  const { data: tagRows } = await supabase
    .from("dataset_tags")
    .select("tag")
    .eq("dataset_id", dataset.id)
    .order("tag");
  const tags = (tagRows ?? []).map((row) => row.tag);

  // Real rating summary and reviews.
  const { data: ratingSummary } = await supabase.rpc("dataset_rating_summary", {
    target_dataset: dataset.id,
  });
  const averageRating =
    ratingSummary && ratingSummary.length > 0 ? ratingSummary[0].average_rating : null;
  const ratingCount =
    ratingSummary && ratingSummary.length > 0 ? Number(ratingSummary[0].rating_count) : 0;

  const { data: reviewRows } = await supabase
    .from("dataset_reviews")
    .select(
      "id, dataset_id, profile_id, body, status, created_at, updated_at, profiles(username, full_name)"
    )
    .eq("dataset_id", dataset.id)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(20);
  const reviews = ((reviewRows ?? []) as unknown as (DatasetReview & {
    profiles: { username: string; full_name: string | null } | null;
  })[]).map((row) => ({
    id: row.id,
    dataset_id: row.dataset_id,
    profile_id: row.profile_id,
    body: row.body,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: row.profiles ?? undefined,
  }));

  // Has the signed-in member already saved this dataset?
  const { data: bookmarkRows } = session
    ? await supabase
        .from("dataset_bookmarks")
        .select("dataset_id")
        .eq("dataset_id", dataset.id)
        .eq("profile_id", session.profile.id)
        .limit(1)
    : { data: [] as { dataset_id: string }[] };
  const isBookmarked = Boolean(bookmarkRows && bookmarkRows.length > 0);

  // Who is credited on this dataset.
  const { data: contributorRows } = await supabase
    .from("dataset_contributors")
    .select("profile_id, role, credited_name")
    .eq("dataset_id", dataset.id);

  const contributors = (contributorRows ?? []) as {
    profile_id: string;
    role: string;
    credited_name: string | null;
  }[];

  const contributorProfileIds = contributors.map((row) => row.profile_id);
  const { data: contributorProfiles } = contributorProfileIds.length
    ? await supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url")
        .in("id", contributorProfileIds)
    : { data: [] as { id: string; username: string; full_name: string | null; avatar_url: string | null }[] };

  const contributorProfileById = new Map(
    (contributorProfiles ?? []).map((profile) => [profile.id, profile])
  );

  const shapedContributors = contributors.map((row) => {
    const profile = contributorProfileById.get(row.profile_id);
    return {
      profile_id: row.profile_id,
      username: profile?.username ?? null,
      full_name: profile?.full_name ?? null,
      avatar_url: profile?.avatar_url ?? null,
      role: row.role,
      credited_name: row.credited_name,
    };
  });

  const isOwner = Boolean(session && dataset.uploaded_by === session.profile.id);
  const isPrivileged =
    session !== null &&
    ["admin", "super_admin", "dataset_moderator"].includes(session.profile.role);

  // The people who may be credited: anybody the dataset owner can see.
  const { data: memberRows } = isOwner
    ? await supabase
        .from("profiles")
        .select("id, username, full_name")
        .order("username", { ascending: true })
        .limit(200)
    : { data: [] as { id: string; username: string; full_name: string | null }[] };

  const members = (memberRows ?? []) as {
    id: string;
    username: string;
    full_name: string | null;
  }[];

  const metaRows: { label: string; value: React.ReactNode }[] = [
    { label: "Source", value: dataset.source_name },
    {
      label: "Source link",
      value: dataset.source_url ? (
        <a
          href={dataset.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
        >
          {dataset.source_url}
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : (
        "Available from the publisher on request"
      ),
    },
    { label: "Licence / terms", value: dataset.licence },
    { label: "Geographic coverage", value: dataset.geographic_coverage },
    { label: "Category", value: datasetCategoryLabel(dataset.category) },
  ];
  if (dataset.subcategory) metaRows.push({ label: "Subcategory", value: dataset.subcategory });
  if (dataset.file_format) metaRows.push({ label: "File format", value: dataset.file_format });
  if (dataset.file_size) metaRows.push({ label: "File size", value: formatFileSize(dataset.file_size) });
  if (dataset.row_count)
    metaRows.push({ label: "Rows", value: formatNumber(dataset.row_count) });
  metaRows.push({
    label: "Temporal coverage",
    value:
      dataset.coverage_start || dataset.coverage_end
        ? `${formatDate(dataset.coverage_start)} to ${formatDate(dataset.coverage_end)}`
        : "See publisher documentation",
  });
  metaRows.push({ label: "Added to SYNTRIX", value: formatDate(dataset.created_at) });
  if (dataset.publisher)
    metaRows.push({ label: "Publisher", value: dataset.publisher });
  if (dataset.published_at)
    metaRows.push({ label: "Published", value: formatDate(dataset.published_at) });
  metaRows.push({ label: "Version", value: `v${dataset.version}` });
  if (dataset.last_updated_note)
    metaRows.push({ label: "Latest change", value: dataset.last_updated_note });

  return (
    <>
      <div className="page-header">
        <Container className="py-8">
          <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
            <Link href="/datasets" className="hover:text-emerald-700">
              Datasets
            </Link>{" "}
            / {datasetCategoryLabel(dataset.category)}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="muted">{datasetCategoryLabel(dataset.category)}</Badge>
            {dataset.is_catalogue_entry ? (
              <Badge variant="info">Catalogue entry</Badge>
            ) : (
              <Badge>Community upload</Badge>
            )}
            {dataset.status !== "approved" ? (
              <Badge variant="warning">
                {dataset.status === "pending"
                  ? "Awaiting moderator approval"
                  : dataset.status}
              </Badge>
            ) : null}
          </div>
          <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {dataset.title}
          </h1>
          <p className="mt-3 max-w-3xl text-[15px] leading-7 text-slate-600">
            {dataset.description}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <DatasetExportMenu
              datasetId={dataset.id}
              sourceUrl={dataset.source_url}
              hasFile={Boolean(dataset.file_path)}
              isCatalogueEntry={dataset.is_catalogue_entry}
            />
            <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
              <Download className="h-4 w-4" />
              {formatNumber(dataset.download_count)} downloads ·{" "}
              {formatNumber(dataset.view_count)} views
            </span>
            {session ? (
              <BookmarkButton datasetId={dataset.id} initialBookmarked={isBookmarked} />
            ) : null}
            {session ? <CollectionPicker datasetId={dataset.id} /> : null}
            {dataset.file_path && dataset.status === "approved" ? (
              <>
                <Button asChild variant="outline">
                  <Link href={`/playground?dataset=${dataset.id}`}>Open in Playground</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/ai-lab/datasets?import=${dataset.id}`}>Analyse with AI Lab</Link>
                </Button>
              </>
            ) : null}
            <ReportButton entityType="dataset" entityId={dataset.id} />
          </div>
          {tags.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Dataset tags">
              {tags.map((tag) => (
                <li key={tag}>
                  <Link
                    href={`/datasets?tag=${encodeURIComponent(tag)}`}
                    className="inline-block rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
                  >
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </Container>
      </div>

      <Container className="grid grid-cols-1 gap-10 py-8 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">About this dataset</h2>
          <div className="mt-4 space-y-5">
            {dataset.collection_methodology ? (
              <section>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CalendarRange className="h-4 w-4 text-emerald-600" />
                  Collection methodology
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-600">
                  {dataset.collection_methodology}
                </p>
              </section>
            ) : null}
            {dataset.data_quality ? (
              <section>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Data quality
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-600">{dataset.data_quality}</p>
              </section>
            ) : null}
            <section>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileText className="h-4 w-4 text-emerald-600" />
                Documentation and responsible use
              </h3>
              <p className="mt-2 text-sm leading-7 text-slate-600">
                {dataset.documentation_url ? (
                  <>
                    Review the documentation at{" "}
                    <a
                      href={dataset.documentation_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 underline"
                    >
                      the publisher&apos;s documentation
                    </a>{" "}
                    before analysis.
                  </>
                ) : (
                  "Consult the publisher for methodology documentation."
                )}{" "}
                Respect the stated licence and Nigerian data protection law. Never
                publish personal or identifying information derived from this data.
              </p>
            </section>
            {dataset.column_names && dataset.column_names.length > 0 ? (
              <section>
                <h3 className="text-sm font-semibold text-slate-900">Columns</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {dataset.column_names.map((col) => (
                    <code
                      key={col}
                      className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700"
                    >
                      {col}
                    </code>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          {dataset.file_path ? (
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-slate-900">Data preview</h2>
              <p className="mt-1 text-sm text-slate-600">
                The first rows of the published file, with statistics computed
                from the file itself.
              </p>
              <div className="mt-4">
                <DatasetPreviewTable datasetId={dataset.id} />
              </div>
            </section>
          ) : null}

          <section className="mt-10">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Users className="h-4 w-4 text-emerald-600" />
              Credits
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              The people who prepared this dataset. The uploader is recorded as
              its owner.
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <ContributorManager
                datasetId={dataset.id}
                initialContributors={shapedContributors}
                members={members}
                ownerId={dataset.uploaded_by}
                canEdit={isOwner || isPrivileged}
              />
            </div>
          </section>

          <section className="mt-10">
            <h2 className="text-lg font-semibold text-slate-900">Ratings and reviews</h2>
            {dataset.status !== "approved" ? (
              <p className="mt-2 text-sm text-slate-500">
                Feedback opens once this dataset is published.
              </p>
            ) : null}
            <div className="mt-4">
              <DatasetRatings
                datasetId={dataset.id}
                averageRating={averageRating === null ? null : Number(averageRating)}
                ratingCount={ratingCount}
                initialReviews={reviews}
                canRate={Boolean(session) && dataset.status === "approved"}
              />
            </div>
          </section>
        </div>

        <aside>
          <div className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Dataset details</h2>
            <dl className="mt-4 space-y-3">
              {metaRows.map((row) => (
                <div key={row.label}>
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {row.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-sm text-slate-700">{row.value}</dd>
                </div>
              ))}
            </dl>
            <Separator className="my-4" />
            <div className="flex items-start gap-2 text-xs text-slate-500">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                SYNTRIX catalogue entries reference publications from real
                institutions. Listing a dataset does not imply partnership or
                endorsement by the publisher.
              </p>
            </div>
          </div>

          {related && related.length > 0 ? (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-slate-900">Related datasets</h2>
              <ul className="mt-3 space-y-2">
                {related.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/datasets/${item.slug}`}
                      className="block rounded-lg border border-slate-200 bg-white p-3 text-sm transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                    >
                      <div className="font-medium text-slate-900">{item.title}</div>
                      <div className="mt-1 text-xs text-slate-500">{item.source_name}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <h2 className="text-sm font-semibold text-emerald-900">
              Have data to share?
            </h2>
            <p className="mt-1 text-xs leading-5 text-emerald-800">
              Upload datasets you have the right to share. Every submission is
              reviewed by moderators before it appears publicly.
            </p>
            <Button asChild size="sm" className="mt-3">
              <Link href="/datasets/new">Upload a dataset</Link>
            </Button>
          </div>
        </aside>
      </Container>
    </>
  );
}
