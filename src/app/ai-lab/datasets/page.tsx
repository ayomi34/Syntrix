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
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Datasets</h2>
        <p className="text-sm text-slate-600">
          Everything in the AI Lab runs on these files. They are stored privately and only your account can read them.
        </p>
      </div>
      <DatasetManager repository={repository ?? []} initialRepositoryId={searchParams.import ?? ""} />
    </div>
  );
}
