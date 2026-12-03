import { NextResponse } from "next/server";
import { lessonSchema } from "@/lib/validation";
import { authoriseLesson, authoriseModule } from "@/lib/learning-server";

export const dynamic = "force-dynamic";

/** POST /api/instructor/lessons — add a lesson to a module. */
export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & {
    moduleId?: string;
  };
  const auth = await authoriseModule(payload.moduleId ?? null);
  if (auth.error) return auth.error;

  const parsed = lessonSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the lesson." },
      { status: 400 }
    );
  }

  let position = parsed.data.position;
  if (position === undefined) {
    const { data: last } = await auth.supabase
      .from("lessons")
      .select("position")
      .eq("module_id", payload.moduleId!)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    position = (last?.position ?? -1) + 1;
  }

  const { data, error } = await auth.supabase
    .from("lessons")
    .insert({
      module_id: payload.moduleId,
      title: parsed.data.title,
      description: parsed.data.description || null,
      lesson_type: parsed.data.lessonType,
      content_md: parsed.data.contentMd || "",
      video_url: parsed.data.videoUrl || null,
      external_url: parsed.data.externalUrl || null,
      duration_minutes: parsed.data.durationMinutes,
      position,
      is_free_preview: parsed.data.isFreePreview ?? false,
    })
    .select("id, title, position")
    .single();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, lesson: data });
}

/** PATCH /api/instructor/lessons — edit lesson content or attach a file. */
export async function PATCH(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as Record<string, unknown> & {
    id?: string;
    filePath?: string | null;
    fileName?: string | null;
    fileSizeBytes?: number | null;
    position?: number;
  };
  const auth = await authoriseLesson(payload.id ?? null);
  if (auth.error) return auth.error;

  const parsed = lessonSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the lesson." },
      { status: 400 }
    );
  }

  const update: Record<string, unknown> = {
    title: parsed.data.title,
    description: parsed.data.description || null,
    lesson_type: parsed.data.lessonType,
    content_md: parsed.data.contentMd || "",
    video_url: parsed.data.videoUrl || null,
    external_url: parsed.data.externalUrl || null,
    duration_minutes: parsed.data.durationMinutes,
    is_free_preview: parsed.data.isFreePreview ?? false,
  };
  if (parsed.data.position !== undefined) update.position = parsed.data.position;
  if (payload.filePath !== undefined) update.file_path = payload.filePath;
  if (payload.fileName !== undefined) update.file_name = payload.fileName;
  if (payload.fileSizeBytes !== undefined) update.file_size_bytes = payload.fileSizeBytes;

  const { error } = await auth.supabase.from("lessons").update(update).eq("id", payload.id);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/instructor/lessons */
export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { id?: string };
  const auth = await authoriseLesson(payload.id ?? null);
  if (auth.error) return auth.error;

  const { error } = await auth.supabase.from("lessons").delete().eq("id", payload.id);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
