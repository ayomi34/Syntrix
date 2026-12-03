import { NextResponse } from "next/server";
import { authoriseCourse } from "@/lib/learning-server";
import { validateCourseMaterialFile } from "@/lib/validation";

export const dynamic = "force-dynamic";

const BUCKET = "course-materials";

/**
 * POST /api/instructor/materials — multipart upload of a course resource.
 *
 * Files land in the private `course-materials` bucket under
 * `course-materials/<course-id>/<unique-name>`. The storage policies only let
 * the owning instructor (or an admin) write there, and only let enrolled
 * learners read. Downloads are served through short-lived signed URLs, so the
 * bucket itself never needs to be public.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ ok: false, message: "Send the file as multipart form data." }, { status: 400 });
  }

  const courseId = String(form.get("courseId") ?? "");
  const auth = await authoriseCourse(courseId || null);
  if (auth.error) return auth.error;

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, message: "Choose a file to upload." }, { status: 400 });
  }

  const invalid = validateCourseMaterialFile(file);
  if (invalid) return NextResponse.json({ ok: false, message: invalid }, { status: 400 });

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
  const path = `${courseId}/${crypto.randomUUID()}-${safeName}`;

  const { error } = await auth.supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || undefined,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, message: `Upload failed: ${error.message}` },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    material: {
      path,
      name: file.name,
      size: file.size,
      bucket: BUCKET,
    },
  });
}

/** DELETE /api/instructor/materials — remove a file from storage. */
export async function DELETE(request: Request) {
  const payload = (await request.json().catch(() => ({}))) as { courseId?: string; path?: string };
  const auth = await authoriseCourse(payload.courseId ?? null);
  if (auth.error) return auth.error;

  if (!payload.path || !payload.path.startsWith(`${payload.courseId}/`)) {
    return NextResponse.json({ ok: false, message: "Invalid material path." }, { status: 400 });
  }

  const { error } = await auth.supabase.storage.from(BUCKET).remove([payload.path]);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });

  // Detach the file from any lesson that referenced it.
  await auth.supabase
    .from("lessons")
    .update({ file_path: null, file_name: null, file_size_bytes: null })
    .eq("file_path", payload.path);

  return NextResponse.json({ ok: true });
}
