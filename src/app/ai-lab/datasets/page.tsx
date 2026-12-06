import type { Metadata } from "next";
import { DatasetManager } from "@/components/ai-lab/dataset-manager";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Datasets" };
export const dynamic = "force-dynamic";

export default async function AiLabDatasetsPage({
  searchParams,
}: {
  searchParams: { import?: string };
}) {
  await requireSession();
  const supabase = createClient();

  // Repository datasets the caller may read and that have a stored file.
  const { data: repository } = supabase
    ? await supabase
        .from("datasets")
        .select("id, title, file_format, row_count, category")
        .not("file_path", "is", null)
        .order("created_at", { ascending: false })
        .limit(60)
    : { data: null };

  return (
    <div className="space-y-4">
      <DatasetManager repository={repository ?? []} initialRepositoryId={searchParams.import ?? ""} />
    </div>
  );
}
