import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canTeach, getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = ["image/png", "image/jpeg", "image/webp"];
const BUCKET = "project-assets";

/**
 * POST /api/instructor/thumbnail — course cover image.
 *
 * Reuses the existing public `project-assets` bucket rather than creating a
 * second image bucket. The storage policy scopes writes to the caller's own
 * folder (`project-assets/<uid>/…`), so one instructor cannot overwrite
 * another's assets.
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
  if (!canTeach(session.profile)) {
    return NextResponse.json({ ok: false, message: "Instructor access required." }, { status: 403 });
  }

  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, message: "Choose an image to upload." }, { status: 400 });
  }
  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json({ ok: false, message: "Use a PNG, JPEG or WebP image." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, message: "Images must be 2 MB or smaller." }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const path = `${session.user.id}/course-thumbnails/${crypto.randomUUID()}-${safeName}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: "31536000",
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    return NextResponse.json({ ok: false, message: `Upload failed: ${error.message}` }, { status: 400 });
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ ok: true, url: data.publicUrl });
}
