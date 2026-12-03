/**
 * OpenRouter integration with provider abstraction.
 *
 * The SYNTRIX AI Lab talks to models through OpenRouter. Keys stay on the
 * server: browser code only ever calls SYNTRIX API routes. When no key is
 * configured every caller reports that honestly instead of pretending to
 * answer.
 */

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResult =
  | {
      ok: true;
      content: string;
      model: string;
      promptTokens: number;
      completionTokens: number;
      costUsd: number | null;
      latencyMs: number;
      status: number;
    }
  | { ok: false; message: string; status: number };

const SYSTEM_PROMPT = [
  "You are the SYNTRIX assistant, embedded in Nigeria's data science, AI and research platform.",
  "Help users with data analysis, statistics, machine learning, Python, SQL, research methodology and using SYNTRIX features.",
  "Be practical and concise. Use Nigerian context where relevant (NBS/CBN/NPC data sources, NGN, African market constraints).",
  "Never fabricate statistics, datasets, competition results or institutional partnerships. If you do not know, say so.",
  "Encourage ethical data use and compliance with the Nigeria Data Protection Act 2023.",
].join(" ");

/**
 * Models that can be selected in the AI Lab. Availability still depends on the
 * OpenRouter account; the UI surfaces the provider's error when a model is
 * unavailable rather than silently switching.
 */
export const AI_MODEL_OPTIONS: { id: string; label: string }[] = [
  { id: "meta-llama/llama-3.1-70b-instruct", label: "Llama 3.1 70B" },
  { id: "meta-llama/llama-3.3-70b-instruct", label: "Llama 3.3 70B" },
  { id: "openai/gpt-4o-mini", label: "GPT-4o mini" },
  { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
  { id: "google/gemini-flash-1.5", label: "Gemini 1.5 Flash" },
  { id: "deepseek/deepseek-chat", label: "DeepSeek Chat" },
  { id: "qwen/qwen-2.5-72b-instruct", label: "Qwen 2.5 72B" },
];

export type ChatOptions = {
  /** Overrides the default SYNTRIX system prompt. */
  system?: string;
  /** Model id; falls back to OPENROUTER_MODEL when unset or unknown. */
  model?: string;
  maxTokens?: number;
  temperature?: number;
  /** Ask the provider for a JSON object response. */
  json?: boolean;
  timeoutMs?: number;
};

export function isAiConfigured(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export function getModel(): string {
  const configured = process.env.OPENROUTER_MODEL;
  if (configured) return configured;
  // With an allowlist the first permitted model is the safe default.
  return allowedModelIds()[0] ?? AI_MODEL_OPTIONS[0].id;
}

/**
 * Optional deployment-level allowlist (`OPENROUTER_ALLOWED_MODELS`, comma
 * separated). Empty means every model in AI_MODEL_OPTIONS is selectable.
 */
function allowedModelIds(): string[] {
  return (process.env.OPENROUTER_ALLOWED_MODELS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export function resolveModel(requested?: string | null): string {
  if (!requested) return getModel();
  const allowed = allowedModelIds();
  const available = allowed.length
    ? allowed.includes(requested)
    : AI_MODEL_OPTIONS.some((option) => option.id === requested);
  return available ? requested : getModel();
}

export function modelsForClient(): { id: string; label: string; isDefault: boolean }[] {
  const current = getModel();
  const allowed = allowedModelIds();
  const base = allowed.length
    ? allowed.map(
        (id) => AI_MODEL_OPTIONS.find((option) => option.id === id) ?? { id, label: id },
      )
    : AI_MODEL_OPTIONS;
  const options = base.some((option) => option.id === current)
    ? base
    : [{ id: current, label: current }, ...base];
  return options.map((option) => ({ ...option, isDefault: option.id === current }));
}

function buildPayload(messages: ChatMessage[], options: ChatOptions, stream: boolean) {
  return {
    model: resolveModel(options.model),
    messages: [{ role: "system", content: options.system ?? SYSTEM_PROMPT }, ...messages].slice(-24),
    max_tokens: options.maxTokens ?? 1200,
    temperature: options.temperature ?? 0.3,
    ...(options.json ? { response_format: { type: "json_object" } } : {}),
    usage: { include: true },
    ...(stream ? { stream: true } : {}),
  };
}

function headers(): Record<string, string> | null {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL ?? "https://syntrix.app",
    "X-Title": "SYNTRIX AI Lab",
  };
}

function failureFor(status: number, detail: string): ChatResult {
  let message: string;
  if (status === 401 || status === 403) {
    message = "The AI provider rejected the configured API key. An administrator must update OPENROUTER_API_KEY.";
  } else if (status === 402) {
    message = "The AI provider account has no remaining credit. Add credit in the OpenRouter dashboard.";
  } else if (status === 404 || status === 400) {
    message = `The selected model is unavailable on this account. Choose another model in the AI Lab. (${detail.slice(0, 160)})`;
  } else if (status === 429) {
    message = "The AI provider is rate limiting requests right now. Try again in a moment.";
  } else {
    message = `The AI provider returned an error (${status}). ${detail.slice(0, 200)}`;
  }
  return { ok: false, message, status };
}

function usageFrom(data: unknown): { promptTokens: number; completionTokens: number; costUsd: number | null } {
  const usage = (data as { usage?: Record<string, unknown> } | null)?.usage ?? {};
  const promptTokens = Number(usage.prompt_tokens ?? 0);
  const completionTokens = Number(usage.completion_tokens ?? 0);
  const rawCost = usage.total_cost ?? usage.cost;
  const costUsd = typeof rawCost === "number" && Number.isFinite(rawCost) ? rawCost : null;
  return {
    promptTokens: Number.isFinite(promptTokens) ? promptTokens : 0,
    completionTokens: Number.isFinite(completionTokens) ? completionTokens : 0,
    costUsd,
  };
}

async function providerFetch(payload: unknown, timeoutMs: number) {
  const requestHeaders = headers();
  if (!requestHeaders) throw new Error("AI_NOT_CONFIGURED");
  return fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: requestHeaders,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** Single non-streaming completion with one retry for transient provider errors. */
export async function chatCompletion(messages: ChatMessage[], options: ChatOptions = {}): Promise<ChatResult> {
  if (!isAiConfigured()) {
    return {
      ok: false,
      status: 503,
      message:
        "The AI service is not configured. Set OPENROUTER_API_KEY (and optionally OPENROUTER_MODEL) in the server environment to enable it.",
    };
  }

  const started = Date.now();
  const payload = buildPayload(messages, options, false);
  let lastError: ChatResult | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await providerFetch(payload, options.timeoutMs ?? 60_000);
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        lastError = failureFor(response.status, detail);
        const retryable = response.status === 429 || response.status >= 500;
        if (retryable && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          continue;
        }
        return lastError;
      }
      const data = await response.json();
      const content: string = data?.choices?.[0]?.message?.content ?? "";
      if (!content.trim()) {
        return { ok: false, status: 502, message: "The AI provider returned an empty response." };
      }
      const usage = usageFrom(data);
      return {
        ok: true,
        content,
        model: data?.model ?? resolveModel(options.model),
        ...usage,
        latencyMs: Date.now() - started,
        status: 200,
      };
    } catch (error) {
      if (error instanceof Error && error.message === "AI_NOT_CONFIGURED") {
        return { ok: false, status: 503, message: "The AI service is not configured." };
      }
      const timedOut = error instanceof DOMException && error.name === "TimeoutError";
      lastError = {
        ok: false,
        status: timedOut ? 504 : 502,
        message: timedOut
          ? "The AI provider timed out. Try a shorter question or a faster model."
          : "Could not reach the AI provider. Check the server's internet connection.",
      };
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
      return lastError;
    }
  }

  return lastError ?? { ok: false, status: 502, message: "The AI provider could not be reached." };
}

/**
 * Streaming completion. `onDelta` receives text fragments as they arrive; the
 * resolved result carries the complete text plus usage so callers can persist
 * the message after the stream ends.
 */
export async function chatCompletionStream(
  messages: ChatMessage[],
  options: ChatOptions,
  onDelta: (chunk: string) => void
): Promise<ChatResult> {
  if (!isAiConfigured()) {
    return {
      ok: false,
      status: 503,
      message: "The AI service is not configured. Set OPENROUTER_API_KEY to enable it.",
    };
  }

  const started = Date.now();
  let response: Response;
  try {
    response = await providerFetch(buildPayload(messages, options, true), options.timeoutMs ?? 90_000);
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      message: timedOut ? "The AI provider timed out." : "Could not reach the AI provider.",
    };
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return failureFor(response.status, detail);
  }
  if (!response.body) {
    return { ok: false, status: 502, message: "The AI provider returned no stream." };
  }

  let content = "";
  let model = resolveModel(options.model);
  let usage = { promptTokens: 0, completionTokens: 0, costUsd: null as number | null };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const event = JSON.parse(data);
          if (event.model) model = event.model;
          if (event.usage) usage = usageFrom(event);
          const delta: string = event?.choices?.[0]?.delta?.content ?? "";
          if (delta) {
            content += delta;
            onDelta(delta);
          }
        } catch {
          // Ignore keep-alive or malformed frames; the stream continues.
        }
      }
    }
  } catch {
    if (!content) {
      return { ok: false, status: 502, message: "The AI stream was interrupted before any content arrived." };
    }
  } finally {
    reader.releaseLock();
  }

  if (!content.trim()) {
    return { ok: false, status: 502, message: "The AI provider returned an empty response." };
  }

  return {
    ok: true,
    content,
    model,
    ...usage,
    latencyMs: Date.now() - started,
    status: 200,
  };
}

/**
 * Extract a JSON object from a model response, tolerating markdown fences and
 * leading prose. Returns null instead of throwing so callers can retry.
 */
export function parseJsonObject<T = unknown>(content: string): T | null {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
