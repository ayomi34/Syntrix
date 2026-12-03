import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, isAdmin } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/learning
 *   { type: "course",  id, isPublished?, visibility?, instructorId? }
 *   { type: "certificate", code, status }
 *
 * Administrative LMS controls. Authorisation is checked here and again by RLS
 * (`courses_instructor_write`, `certificates_admin_update`).
 */
export async function PATCH(request: Request) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
  if (!isAdmin(session.profile)) {
    return NextResponse.json({ ok: false, message: "Administrator access required." }, { status: 403 });
  }

  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "Supabase is not configured." }, { status: 503 });
  }

  const payload = (await request.json().catch(() => ({}))) as {
    type?: "course" | "certificate";
    id?: string;
    code?: string;
    isPublished?: boolean;
    visibility?: "public" | "unlisted" | "private";
    instructorId?: string | null;
    status?: "active" | "revoked";
  };

  if (payload.type === "certificate") {
    if (!payload.code || !payload.status) {
      return NextResponse.json({ ok: false, message: "code and status are required." }, { status: 400 });
    }
    const { error } = await supabase
      .from("certificates")
      .update({
        status: payload.status,
        revoked_at: payload.status === "revoked" ? new Date().toISOString() : null,
      })
      .eq("code", payload.code.toUpperCase());

    if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });

    await logAudit(supabase, session.user.id, `certificate.${payload.status}`, "certificate", payload.code);
    return NextResponse.json({ ok: true });
  }

  if (!payload.id) {
    return NextResponse.json({ ok: false, message: "id is required." }, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  if (typeof payload.isPublished === "boolean") update.is_published = payload.isPublished;
  if (payload.visibility) update.visibility = payload.visibility;
  if (payload.instructorId !== undefined) update.instructor_id = payload.instructorId || null;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "Nothing to update." }, { status: 400 });
  }

  const { error } = await supabase.from("courses").update(update).eq("id", payload.id);
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });

  await logAudit(supabase, session.user.id, "admin.course.update", "course", payload.id, update);
  return NextResponse.json({ ok: true });
}
