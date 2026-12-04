/**
 * SYNTRIX — AI Lab server helpers.
 *
 * Everything in this module runs on the server: it resolves the signed-in
 * user, provisions the workspace, enforces the daily quota, records usage,
 * and loads a dataset's rows from private storage for computation.
 */

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { parseDatasetFile, describeTableForPrompt, profileDataset } from "@/lib/ai/dataset";
import type { DataTable } from "@/lib/analysis";
import { AI_LAB_DAILY_REQUEST_LIMIT } from "@/lib/constants";
import type { AiDataset } from "@/lib/types";

export type LabContext = {
  supabase: SupabaseClient;
  user: User;
  workspaceId: string;
  used: number;
  limit: number;
};

export class LabError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Resolve Supabase + user + workspace, or return null when unauthenticated. */
export async function labContext(): Promise<LabContext | null> {
  const supabase = createClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceId, error } = await supabase.rpc("ensure_ai_workspace");
  if (error || !workspaceId) return null;

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", user.id)
    .gte("created_at", startOfDay.toISOString());

  return {
    supabase,
    user,
    workspaceId: workspaceId as string,
    used: count ?? 0,
    limit: AI_LAB_DAILY_REQUEST_LIMIT,
  };
}

export function quotaExceeded(context: LabContext): boolean {
  return context.used >= context.limit;
}

export type UsageEntry = {
  tool: string;
  model: string;
  status: "ok" | "error" | "rate_limited";
  promptTokens?: number;
  completionTokens?: number;
  latencyMs?: number | null;
  costUsd?: number | null;
  conversationId?: string | null;
};

export async function recordUsage(context: LabContext, entry: UsageEntry): Promise<void> {
  await context.supabase.from("ai_usage").insert({
    profile_id: context.user.id,
    tool: entry.tool,
    model: entry.model || "unknown",
    status: entry.status,
    prompt_tokens: entry.promptTokens ?? 0,
    completion_tokens: entry.completionTokens ?? 0,
    latency_ms: entry.latencyMs ?? null,
    cost_usd: entry.costUsd ?? null,
    conversation_id: entry.conversationId ?? null,
  });
}

export async function getDataset(
  context: LabContext,
  datasetId: string
): Promise<AiDataset> {
  const { data, error } = await context.supabase
    .from("ai_datasets")
    .select("*")
    .eq("id", datasetId)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  if (error) throw new LabError(error.message, 500);
  if (!data) throw new LabError("Dataset not found in your workspace.", 404);
  return data as AiDataset;
}

export type LoadedDataset = {
  dataset: AiDataset;
  table: DataTable;
  truncated: boolean;
  schemaDescription: string;
};

/** Download and parse the stored file for computation. */
export async function loadDataset(context: LabContext, datasetId: string): Promise<LoadedDataset> {
  const dataset = await getDataset(context, datasetId);
  if (!dataset.storage_path) {
    throw new LabError("This dataset has no stored file. Upload it again or import it again.", 422);
  }
  const { data: file, error } = await context.supabase.storage
    .from("ai-datasets")
    .download(dataset.storage_path);
  if (error || !file) {
    throw new LabError(
      `Could not read the stored dataset file: ${error?.message ?? "unknown storage error"}.`,
      500
    );
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const parsed = await parseDatasetFile(buffer, dataset.file_name ?? dataset.name);
  return {
    dataset,
    table: parsed.table,
    truncated: parsed.truncated || dataset.row_count > parsed.table.rows.length,
    schemaDescription: describeTableForPrompt(parsed.table, {
      name: dataset.name,
      rowCount: dataset.row_count,
      truncated: parsed.truncated,
    }),
  };
}

/** Store an uploaded/imported file and create its dataset record. */
export async function storeDataset(
  context: LabContext,
  options: {
    buffer: Buffer;
    fileName: string;
    name: string;
    description?: string | null;
    source: "upload" | "repository";
    repositoryDatasetId?: string | null;
    checksum: string;
  }
): Promise<AiDataset> {
  const { data: existing } = await context.supabase
    .from("ai_datasets")
    .select("*")
    .eq("profile_id", context.user.id)
    .eq("checksum", options.checksum)
    .maybeSingle();
  if (existing) return existing as AiDataset;

  const parsed = await parseDatasetFile(options.buffer, options.fileName);
  const profile = profileDataset(parsed.table);

  const datasetId = crypto.randomUUID();
  const safeName = options.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const storagePath = `${context.user.id}/${datasetId}/${safeName}`;

  const { error: uploadError } = await context.supabase.storage
    .from("ai-datasets")
    .upload(storagePath, options.buffer, {
      contentType: options.fileName.toLowerCase().endsWith(".xlsx")
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : options.fileName.toLowerCase().endsWith(".xls")
          ? "application/vnd.ms-excel"
          : options.fileName.toLowerCase().endsWith(".tsv")
            ? "text/tab-separated-values"
            : "text/csv",
      upsert: false,
    });
  if (uploadError) throw new LabError(`Upload failed: ${uploadError.message}`, 500);

  const { data, error } = await context.supabase
    .from("ai_datasets")
    .insert({
      id: datasetId,
      workspace_id: context.workspaceId,
      profile_id: context.user.id,
      name: options.name,
      description: options.description ?? null,
      source: options.source,
      repository_dataset_id: options.repositoryDatasetId ?? null,
      storage_path: storagePath,
      file_name: options.fileName,
      file_size: options.buffer.byteLength,
      row_count: profile.rowCount,
      column_count: profile.columnCount,
      columns: profile.columns,
      preview: profile.preview,
      checksum: options.checksum,
    })
    .select("*")
    .single();

  if (error || !data) {
    await context.supabase.storage.from("ai-datasets").remove([storagePath]);
    throw new LabError(`Could not save the dataset record: ${error?.message ?? "unknown error"}`, 500);
  }
  return data as AiDataset;
}

/** Signed download URL for a stored dataset (short-lived). */
export async function datasetDownloadUrl(context: LabContext, dataset: AiDataset): Promise<string | null> {
  if (!dataset.storage_path) return null;
  const { data } = await context.supabase.storage
    .from("ai-datasets")
    .createSignedUrl(dataset.storage_path, 60 * 10);
  return data?.signedUrl ?? null;
}
