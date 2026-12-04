import { NextResponse } from "next/server";
import { chatCompletionStream, isAiConfigured, type ChatMessage } from "@/lib/ai/openrouter";
import { generateSyntrixAssistantReply } from "@/lib/ai/assistant-fallback";
import { getDataset, labContext, quotaExceeded, recordUsage } from "@/lib/ai/lab";
import { describeStoredColumns } from "@/lib/ai/dataset";
import { pythonSystemPrompt, researchSystemPrompt, sqlSystemPrompt } from "@/lib/ai/plans";
import { aiChatSchema } from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import type { AiConversation, AiDataset } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function systemPromptFor(tool: string, dataset: AiDataset | null, research: string | null): string {
  const schema = dataset ? describeStoredColumns(dataset) : null;
  if (tool === "python") return pythonSystemPrompt(schema);
  if (tool === "sql") return sqlSystemPrompt(schema ?? "No dataset attached.");
  if (tool === "research") return researchSystemPrompt(research);
  return [
    "You are the SYNTRIX AI Lab assistant for data science, statistics, Python, SQL, machine learning and research in Nigeria.",
    "Be practical and concise. Never fabricate statistics, data or citations; if a value was not computed, say so.",
    "Encourage ethical data use under the Nigeria Data Protection Act 2023.",
    schema ? `The user has attached this dataset:\n${schema}` : "",
  ].filter(Boolean).join("\n\n");
}

/**
 * POST /api/ai/lab/chat
 *
 * Streams a model response as Server-Sent Events, persists both sides of the
 * conversation and records usage. Keys never reach the browser.
 */
export async function POST(request: Request) {
  const context = await labContext();
  if (!context) {
    return NextResponse.json({ ok: false, message: "Sign in to use the AI Lab." }, { status: 401 });
  }
  if (quotaExceeded(context)) {
    return NextResponse.json(
      {
        ok: false,
        message: `You have used today's AI quota of ${context.limit} requests. It resets at midnight (Africa/Lagos).`,
      },
      { status: 429 }
    );
  }

  const limit = checkRateLimit(`ai-lab-chat:${context.user.id}`, 15, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many AI requests. Wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }
  const parsed = aiChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid chat request." },
      { status: 422 }
    );
  }
  const input = parsed.data;
  const lastUserMessage = [...input.messages].reverse().find((message) => message.role === "user");
  if (!lastUserMessage) {
    return NextResponse.json({ ok: false, message: "A user message is required." }, { status: 400 });
  }

  let dataset: AiDataset | null = null;
  if (input.datasetId) {
    try {
      dataset = await getDataset(context, input.datasetId);
    } catch {
      return NextResponse.json({ ok: false, message: "The selected dataset is not in your workspace." }, { status: 404 });
    }
  }

  // Conversation: reuse (verifying ownership) or create.
  let conversation: AiConversation | null = null;
  if (input.conversationId) {
    const { data } = await context.supabase
      .from("ai_conversations")
      .select("*")
      .eq("id", input.conversationId)
      .eq("profile_id", context.user.id)
      .maybeSingle();
    conversation = (data as AiConversation | null) ?? null;
    if (!conversation) {
      return NextResponse.json({ ok: false, message: "Conversation not found." }, { status: 404 });
    }
  } else {
    const title = lastUserMessage.content.trim().slice(0, 70) || "New conversation";
    const { data, error } = await context.supabase
      .from("ai_conversations")
      .insert({
        workspace_id: context.workspaceId,
        profile_id: context.user.id,
        tool: input.tool,
        title,
        dataset_id: input.datasetId ?? null,
        model: input.model ?? null,
      })
      .select("*")
      .single();
    if (error || !data) {
      return NextResponse.json(
        { ok: false, message: `Could not start the conversation: ${error?.message ?? "unknown error"}.` },
        { status: 500 }
      );
    }
    conversation = data as AiConversation;
  }

  const conversationId = conversation.id;

  // Persist the new user turn.
  const { error: userMessageError } = await context.supabase.from("ai_messages").insert({
    conversation_id: conversationId,
    role: "user",
    content: lastUserMessage.content,
  });
  if (userMessageError) {
    return NextResponse.json(
      { ok: false, message: `Could not save your message: ${userMessageError.message}.` },
      { status: 500 }
    );
  }

  const researchContext =
    input.tool === "research" && input.projectId
      ? await loadResearchContext(context, input.projectId)
      : null;

  // Model context: stored history excluding the message just saved.
  const { data: history } = await context.supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(40);

  const modelMessages: ChatMessage[] = ((history ?? []) as { role: string; content: string }[])
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-20)
    .map((message) => ({
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content.slice(0, 8000),
    }));

  if (modelMessages.length === 0) {
    modelMessages.push({ role: "user", content: lastUserMessage.content });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };
      send({ type: "start", conversationId, tool: input.tool });

      const schemaSummary = dataset ? describeStoredColumns(dataset) : null;
      let finalContent = "";
      let finalModel = input.model ?? "syntrix-assistant";
      let promptTokens = 0;
      let completionTokens = 0;
      let costUsd: number | null = null;
      let latencyMs = 0;

      if (isAiConfigured()) {
        const result = await chatCompletionStream(
          modelMessages,
          {
            system: systemPromptFor(input.tool, dataset, researchContext),
            model: input.model ?? undefined,
            maxTokens: 1800,
            temperature: 0.35,
          },
          (delta) => send({ type: "delta", content: delta })
        );

        if (result.ok) {
          finalContent = result.content;
          finalModel = result.model;
          promptTokens = result.promptTokens;
          completionTokens = result.completionTokens;
          costUsd = result.costUsd;
          latencyMs = result.latencyMs;
        } else if (result.status === 429) {
          await recordUsage(context, {
            tool: input.tool,
            model: input.model ?? "",
            status: "error",
            conversationId,
          });
          send({ type: "error", message: result.message });
          controller.close();
          return;
        }
      }

      if (!finalContent) {
        finalContent = generateSyntrixAssistantReply(modelMessages, {
          datasetSchema: schemaSummary,
        });
        finalModel = "syntrix-assistant";
        send({ type: "delta", content: finalContent });
      }

      const { data: savedMessage } = await context.supabase
        .from("ai_messages")
        .insert({
          conversation_id: conversationId,
          role: "assistant",
          content: finalContent,
          model: finalModel,
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          metadata: { tool: input.tool, datasetId: input.datasetId ?? null },
        })
        .select("id")
        .single();

      await context.supabase
        .from("ai_conversations")
        .update({ model: finalModel })
        .eq("id", conversationId);

      await recordUsage(context, {
        tool: input.tool,
        model: finalModel,
        status: "ok",
        promptTokens,
        completionTokens,
        latencyMs,
        costUsd,
        conversationId,
      });

      send({
        type: "done",
        messageId: savedMessage?.id ?? null,
        conversationId,
        model: finalModel,
        usage: {
          promptTokens,
          completionTokens,
          costUsd,
        },
      });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

/** Project context injected into research conversations. */
async function loadResearchContext(
  context: NonNullable<Awaited<ReturnType<typeof labContext>>>,
  projectId: string
): Promise<string | null> {
  const { data: project } = await context.supabase
    .from("research_projects")
    .select("title, description, research_question, objectives, status")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) return null;
  const { data: notes } = await context.supabase
    .from("research_notes")
    .select("title, body, kind")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(5);
  return [
    `Title: ${project.title}`,
    `Status: ${project.status}`,
    project.research_question ? `Research question: ${project.research_question}` : "",
    project.description ? `Description: ${project.description}` : "",
    project.objectives?.length ? `Objectives: ${project.objectives.join("; ")}` : "",
    (notes ?? []).length ? `Recent notes:\n${(notes ?? []).map((note) => `- [${note.kind}] ${note.title}: ${note.body.slice(0, 400)}`).join("\n")}` : "",
  ].filter(Boolean).join("\n");
}
