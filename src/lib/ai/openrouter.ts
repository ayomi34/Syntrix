/**
 * OpenRouter integration with provider abstraction.
 *
 * The SYNTRIX AI assistant talks to a model through OpenRouter. The model is
 * configurable via OPENROUTER_MODEL so providers can be swapped without code
 * changes. When no API key is configured the assistant reports that honestly
 * instead of pretending to answer.
 */

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResult =
  | { ok: true; content: string; model: string; promptTokens: number; completionTokens: number }
  | { ok: false; message: string };

const SYSTEM_PROMPT = [
  "You are the SYNTRIX assistant, embedded in Nigeria's data science, AI and research platform.",
  "Help users with data analysis, statistics, machine learning, Python, SQL, research methodology and using SYNTRIX features.",
  "Be practical and concise. Use Nigerian context where relevant (NBS/CBN/NPC data sources, NGN, African market constraints).",
  "Never fabricate statistics, datasets, competition results or institutional partnerships. If you do not know, say so.",
  "Encourage ethical data use and compliance with the Nigeria Data Protection Act 2023.",
].join(" ");

export function isAiConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export function getModel(): string {
  return process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.1-70b-instruct";
}

export async function chatCompletion(messages: ChatMessage[]): Promise<ChatResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      message:
        "The AI assistant is not configured. Set OPENROUTER_API_KEY (and optionally OPENROUTER_MODEL) in the server environment to enable it.",
    };
  }

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL ?? "https://syntrix.app",
        "X-Title": "SYNTRIX",
      },
      body: JSON.stringify({
        model: getModel(),
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages].slice(-12),
        max_tokens: 700,
        temperature: 0.4,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return {
        ok: false,
        message: `AI provider returned an error (${response.status}). ${detail.slice(0, 200)}`,
      };
    }

    const data = await response.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    if (!content) {
      return { ok: false, message: "The AI provider returned an empty response." };
    }
    return {
      ok: true,
      content,
      model: data?.model ?? getModel(),
      promptTokens: data?.usage?.prompt_tokens ?? 0,
      completionTokens: data?.usage?.completion_tokens ?? 0,
    };
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return {
      ok: false,
      message: timedOut
        ? "The AI provider timed out. Try again with a shorter question."
        : "Could not reach the AI provider. Check the server's internet connection.",
    };
  }
}
