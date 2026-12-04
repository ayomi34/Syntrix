import { NextResponse } from "next/server";
import { labContext } from "@/lib/ai/lab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ownedConversation(id: string) {
  const context = await labContext();
  if (!context) return { context: null, conversation: null } as const;
  const { data } = await context.supabase
    .from("ai_conversations")
    .select("*")
    .eq("id", id)
    .eq("profile_id", context.user.id)
    .maybeSingle();
  return { context, conversation: data } as const;
}

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { context, conversation } = await ownedConversation(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to open conversations." }, { status: 401 });
  }
  if (!conversation) {
    return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  }
  const { data: messages, error } = await context.supabase
    .from("ai_messages")
    .select("id, role, content, model, metadata, created_at")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: true });
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, conversation, messages: messages ?? [] });
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { context, conversation } = await ownedConversation(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to edit conversations." }, { status: 401 });
  }
  if (!conversation) {
    return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  }

  let body: { title?: string; isArchived?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  if (typeof body.title === "string") {
    const title = body.title.trim();
    if (title.length < 1 || title.length > 120) {
      return NextResponse.json({ ok: false, message: "Titles are 1 to 120 characters." }, { status: 422 });
    }
    update.title = title;
  }
  if (typeof body.isArchived === "boolean") update.is_archived = body.isArchived;
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "Nothing to update." }, { status: 400 });
  }

  const { error } = await context.supabase
    .from("ai_conversations")
    .update(update)
    .eq("id", conversation.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { context, conversation } = await ownedConversation(params.id);
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to delete conversations." }, { status: 401 });
  }
  if (!conversation) {
    return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
  }
  const { error } = await context.supabase
    .from("ai_conversations")
    .delete()
    .eq("id", conversation.id)
    .eq("profile_id", context.user.id);
  if (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
