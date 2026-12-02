import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { chatCompletion, getModel, isAiConfigured, type ChatMessage } from "@/lib/ai/openrouter";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";

/**
 * POST /api/ai  { messages: ChatMessage[] }
 *
 * Proxies to OpenRouter on behalf of a signed-in user, enforcing:
 *   * authentication
 *   * an IP-level burst limit
 *   * a per-user daily quota recorded in ai_usage
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`ai:${clientIp(request)}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests. Slow down a moment." },
      { status: 429 }
    );
  }

  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to use the AI assistant." },
      { status: 401 }
    );
  }

  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "The AI assistant is not configured on this deployment. A server administrator must set OPENROUTER_API_KEY to enable it. Every other SYNTRIX feature works without it.",
      },
      { status: 503 }
    );
  }

  // Daily per-user quota.
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const { count: usedToday } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", user.id)
    .gte("created_at", startOfDay.toISOString());
  if ((usedToday ?? 0) >= AI_DAILY_REQUEST_LIMIT) {
    return NextResponse.json(
      {
        ok: false,
        message: `You have used today's AI quota of ${AI_DAILY_REQUEST_LIMIT} requests. It resets at midnight (Africa/Lagos).`,
      },
      { status: 429 }
    );
  }

  let body: { messages?: ChatMessage[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const messages = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
  if (messages.length === 0) {
    return NextResponse.json({ ok: false, message: "No messages provided." }, { status: 400 });
  }
  for (const message of messages) {
    if (!["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
      return NextResponse.json({ ok: false, message: "Invalid message format." }, { status: 400 });
    }
    if (message.content.length > 4000) {
      return NextResponse.json(
        { ok: false, message: "Messages are limited to 4000 characters each." },
        { status: 400 }
      );
    }
  }

  const result = await chatCompletion(messages);
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 502 });
  }

  await supabase.from("ai_usage").insert({
    profile_id: user.id,
    model: result.model,
    prompt_tokens: result.promptTokens,
    completion_tokens: result.completionTokens,
  });

  return NextResponse.json({
    ok: true,
    content: result.content,
    model: result.model,
    quota: { used: (usedToday ?? 0) + 1, limit: AI_DAILY_REQUEST_LIMIT },
  });
}

export async function GET() {
  return NextResponse.json({
    configured: isAiConfigured(),
    model: isAiConfigured() ? getModel() : null,
    dailyLimit: AI_DAILY_REQUEST_LIMIT,
  });
}
