import type { Metadata } from "next";
import Link from "next/link";
import { FolderOpen } from "lucide-react";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CollectionsManager } from "./collections-manager";

export const metadata: Metadata = { title: "Collections" };

export const dynamic = "force-dynamic";

type CollectionRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  visibility: "private" | "public";
  created_at: string;
};

type ItemRow = { collection_id: string; dataset_id: string };

type DatasetRow = {
  id: string;
  title: string;
  slug: string;
  source_name: string;
  file_format: string | null;
};

export default async function CollectionsPage() {
  await requireSession();
  const supabase = createClient();
  if (!supabase) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <AccountHeader
          eyebrow="Your work"
          title="Collections"
          description="Group the datasets you work with — a thesis, a competition, a research question — and keep them together on your account."
        />
      </div>
    );
  }

  const { data: collectionRows } = await supabase
    .from("dataset_collections")
    .select("id, name, slug, description, visibility, created_at")
    .order("created_at", { ascending: false });

  const collections = (collectionRows ?? []) as CollectionRow[];

  const { data: itemRows } = collections.length
    ? await supabase
        .from("dataset_collection_items")
        .select("collection_id, dataset_id")
        .in(
          "collection_id",
          collections.map((collection) => collection.id)
        )
    : { data: [] as ItemRow[] };

  const items = (itemRows ?? []) as ItemRow[];
  const datasetIds = [...new Set(items.map((item) => item.dataset_id))];

  const { data: datasetRows } = datasetIds.length
    ? await supabase
        .from("datasets")
        .select("id, title, slug, source_name, file_format")
        .in("id", datasetIds)
    : { data: [] as DatasetRow[] };

  const datasets = (datasetRows ?? []) as DatasetRow[];
  const datasetById = new Map(datasets.map((dataset) => [dataset.id, dataset]));

  const shaped = collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    visibility: collection.visibility,
    created_at: collection.created_at,
    count: items.filter((item) => item.collection_id === collection.id).length,
    datasets: items
      .filter((item) => item.collection_id === collection.id)
      .map((item) => datasetById.get(item.dataset_id))
      .filter((dataset): dataset is DatasetRow => dataset !== undefined)
      .map((dataset) => ({
        id: dataset.id,
        title: dataset.title,
        slug: dataset.slug,
        source_name: dataset.source_name,
        file_format: dataset.file_format,
        status: "approved",
      })),
  }));

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="Collections"
        description="Group the datasets you work with — a thesis, a competition, a research question — and keep them together on your account."
        actions={
          <Button asChild size="sm" className="w-full sm:w-auto">
            <Link href="/datasets">Browse datasets</Link>
          </Button>
        }
      />

      <AccountPanel
        title="Your collections"
        description="A collection is private unless you make it public. Add a dataset to one from its page."
        icon={<FolderOpen className="h-4 w-4 text-emerald-600" />}
      >
        <CollectionsManager initialCollections={shaped} />
      </AccountPanel>
    </div>
  );
}
