import { NextResponse } from "next/server";
import { datasetDownloadUrl, getDataset, labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to open datasets." }, { status: 401 });
  }
  try {
    const dataset = await getDataset(context, params.id);
    const downloadUrl = await datasetDownloadUrl(context, dataset);
    return NextResponse.json({ ok: true, dataset, downloadUrl });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 500;
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Dataset unavailable." },
      { status }
    );
  }
}

/** DELETE /api/ai/lab/datasets/:id — removes the row and its stored file. */
export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete datasets." }, { status: 401 });
  }

  const dataset = await getDataset(context, params.id);
  const { error } = await context.supabase
    .from("ai_datasets")
    .delete()
    .eq("id", dataset.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  if (dataset.storage_path) {
    await context.supabase.storage.from("ai-datasets").remove([dataset.storage_path]);
  }
  return NextResponse.json({ ok: true });
}
