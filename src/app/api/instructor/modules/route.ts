import { NextResponse } from "next/server";
import { moduleSchema } from "@/lib/validation";
import { authoriseCourse, authoriseModule } from "@/lib/learning-server";

export const dynamic = "force-dynamic";

/** POST /api/instructor/modules — add a module to the end of a course. */
export async function POST(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { courseId?: string; title?: string; summary?: string };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  const parsed = moduleSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the module." },
      { status: 400 }
    );
  }

  let position = parsed.data.position;
  if (position === undefined) {
    const { data: last } = await auth.supabase
      .from("modules")
      .select("position")
      .eq("course_id", payload.courseId!)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    position = (last?.position ?? -1) + 1;
  }

  const { data, error } = await auth.supabase
    .from("modules")
    .insert({
      course_id: payload.courseId,
      title: parsed.data.title,
      summary: parsed.data.summary || null,
      position,
    })
    .select("id, title, position")
    .single();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, module: data });
}

/** PATCH /api/instructor/modules — rename, reorder or re-summarise. */
export async function PATCH(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as {
    id?: string;
    title?: string;
    summary?: string;
    position?: number;
  };
  const auth = await authoriseModule(payload.id ?? null);
  if (auth.error) return auth.error;

  const parsed = moduleSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Check the module." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase
    .from("modules")
    .update({
      title: parsed.data.title,
      summary: parsed.data.summary || null,
      ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}),
    })
    .eq("id", payload.id);

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

/** DELETE /api/instructor/modules — removes the module and its lessons. */
export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { id?: string };
  const auth = await authoriseModule(payload.id ?? null);
  if (auth.error) return auth.error;

  const { error } = await auth.supabase.from("modules").delete().eq("id", payload.id);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
