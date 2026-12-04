import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { chatCompletion, getModel, isAiConfigured, type ChatMessage } from "@/lib/ai/openrouter";
import {
  generateSyntrixAssistantReply,
  type PlatformContextSummary,
} from "@/lib/ai/assistant-fallback";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";

/**
 * POST /api/ai  { messages: ChatMessage[] }
 *
 * Serves the SYNTRIX AI Assistant with IP burst limiting and per-member daily
 * quota tracking. Uses the configured model gateway when active and seamlessly
 * falls back to the built-in SYNTRIX Data Science Assistant so members never
 * encounter unconfigured-provider errors.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`ai:${clientIp(request)}`, 12, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests. Slow down a moment." },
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

  const supabase = createClient();
  let userId: string | null = null;
  let usedToday = 0;
  const platformContext: PlatformContextSummary = {};

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;

    if (userId) {
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);
      const { count } = await supabase
        .from("ai_usage")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", userId)
        .gte("created_at", startOfDay.toISOString());
      usedToday = count ?? 0;

      if (usedToday >= AI_DAILY_REQUEST_LIMIT) {
        return NextResponse.json(
          {
            ok: false,
            message: `You have used today's AI quota of ${AI_DAILY_REQUEST_LIMIT} requests. It resets at midnight (Africa/Lagos).`,
          },
          { status: 429 }
        );
      }
    }

    // Load lightweight public platform items when the prompt references SYNTRIX content.
    const lastText = messages[messages.length - 1]?.content.toLowerCase() ?? "";
    if (
      lastText.includes("dataset") ||
      lastText.includes("competition") ||
      lastText.includes("syntrix")
    ) {
      const [{ data: ds }, { data: comps }] = await Promise.all([
        supabase
          .from("datasets")
          .select("title, slug, source_name, category")
          .eq("status", "approved")
          .order("download_count", { ascending: false })
          .limit(4),
        supabase
          .from("competitions")
          .select("title, slug, evaluation_metric")
          .eq("status", "open")
          .limit(3),
      ]);
      platformContext.datasets = ds ?? [];
      platformContext.competitions = comps ?? [];
    }
  }

  if (isAiConfigured() && userId) {
    const result = await chatCompletion(messages);
    if (result.ok) {
      if (supabase) {
        await supabase.from("ai_usage").insert({
          profile_id: userId,
          model: result.model,
          prompt_tokens: result.promptTokens,
          completion_tokens: result.completionTokens,
        });
      }
      return NextResponse.json({
        ok: true,
        content: result.content,
        model: result.model,
        quota: { used: usedToday + 1, limit: AI_DAILY_REQUEST_LIMIT },
      });
    }
    // For rate-limit errors surface a polite message; for gateway config/credit
    // issues fall back cleanly to the built-in SYNTRIX assistant.
    if (result.status === 429) {
      return NextResponse.json({ ok: false, message: result.message }, { status: 429 });
    }
  }

  const content = generateSyntrixAssistantReply(messages, platformContext);
  if (supabase && userId) {
    await supabase.from("ai_usage").insert({
      profile_id: userId,
      model: "syntrix-assistant",
      prompt_tokens: 0,
      completion_tokens: 0,
    });
  }

  return NextResponse.json({
    ok: true,
    content,
    model: "syntrix-assistant",
    quota: userId ? { used: usedToday + 1, limit: AI_DAILY_REQUEST_LIMIT } : null,
  });
}

export async function GET() {
  return NextResponse.json({
    available: true,
    model: isAiConfigured() ? getModel() : "syntrix-assistant",
    dailyLimit: AI_DAILY_REQUEST_LIMIT,
  });
}
