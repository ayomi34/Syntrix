import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { createClient } from "@/lib/supabase/server";
import { Playground } from "./playground";

export const metadata: Metadata = {
  title: "Dataset Playground",
  description:
    "Open a SYNTRIX dataset, profile its columns, clean it, chart it and take the result away as a spreadsheet.",
};

export const dynamic = "force-dynamic";

/**
 * The Dataset Playground.
 *
 * Everything on this page is computed from the real file behind the dataset:
 * the column profile, the statistics, the charts and the exported workbook.
 */
export default async function PlaygroundPage({
  searchParams,
}: {
  searchParams: { dataset?: string };
}) {
  const supabase = createClient();

  const { data } = supabase
    ? await supabase
        .from("datasets")
        .select("id, title, slug, source_name, file_format, row_count, file_path, status, visibility")
        .eq("status", "approved")
        .eq("visibility", "public")
        .not("file_path", "is", null)
        .order("published_at", { ascending: false, nullsFirst: false })
        .limit(60)
    : { data: [] as never[] };

  const datasets = (data ?? []) as unknown as {
    id: string;
    title: string;
    slug: string;
    source_name: string;
    file_format: string | null;
    row_count: number | null;
    file_path: string | null;
  }[];

  // A dataset that is not in the list (a private one, or one published after
  // this page was rendered) is fetched on its own.
  const requestedId = searchParams.dataset ?? "";
  let initialId = datasets[0]?.id ?? "";
  if (requestedId && !datasets.some((dataset) => dataset.id === requestedId)) {
    const { data: requested } = await supabase!
      .from("datasets")
      .select("id, title, slug, source_name, file_format, row_count, file_path")
      .eq("id", requestedId)
      .maybeSingle();
    if (requested) {
      const extra = requested as unknown as (typeof datasets)[number];
      datasets.unshift(extra);
      initialId = extra.id;
    }
  } else if (requestedId) {
    initialId = requestedId;
  }

  return (
    <>
      <PageHeader
        title="Dataset Playground"
        description="Open a dataset, see exactly what is in it, clean it and chart it. Every statistic on this page is computed from the file itself."
      />
      <Container className="py-8">
        <Playground datasets={datasets} initialDatasetId={initialId} />
        <p className="mt-8 max-w-3xl text-sm leading-6 text-slate-500">
          Looking for something to analyse?{" "}
          <Link href="/datasets" className="font-medium text-emerald-700 hover:underline">
            Browse the dataset catalogue
          </Link>{" "}
          — every published dataset on SYNTRIX can be opened here.
        </p>
      </Container>
    </>
  );
}
