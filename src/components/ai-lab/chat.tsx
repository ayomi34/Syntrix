"use client";

import * as React from "react";
import { Loader2, MessageSquarePlus, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorNote } from "./use-lab";

type Message = { id?: string; role: "user" | "assistant"; content: string };
type Conversation = { id: string; title: string; updated_at: string; model: string | null };

export function AiChatPanel({
  tool,
  datasetId,
  projectId,
  models,
  suggestions,
  placeholder,
  emptyState,
}: {
  tool: "assistant" | "analyst" | "python" | "sql" | "research" | "report" | "visualisation" | "statistics";
  datasetId?: string | null;
  projectId?: string | null;
  models: { id: string; label: string; isDefault: boolean }[];
  suggestions: string[];
  placeholder: string;
  emptyState: React.ReactNode;
}) {
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState("");
  const [model, setModel] = React.useState(models.find((option) => option.isDefault)?.id ?? models[0]?.id ?? "");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  const loadHistory = React.useCallback(async () => {
    try {
      const response = await fetch(`/api/ai/lab/conversations?tool=${tool}`, { cache: "no-store" });
      const payload = await response.json();
      if (payload.ok) setConversations(payload.conversations as Conversation[]);
    } catch {
      // History is a convenience; failures are silent.
    }
  }, [tool]);

  React.useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function openConversation(id: string) {
    setHistoryOpen(false);
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/ai/lab/conversations/${id}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        setError(payload.message ?? "That conversation could not be opened.");
        return;
      }
      setConversationId(id);
      setMessages(
        (payload.messages as { role: string; content: string }[])
          .filter((message) => message.role === "user" || message.role === "assistant")
          .map((message) => ({ role: message.role as "user" | "assistant", content: message.content }))
      );
    } catch {
      setError("Network error while opening the conversation.");
    } finally {
      setLoading(false);
    }
  }

  function startNew() {
    setConversationId(null);
    setMessages([]);
    setError(null);
    setHistoryOpen(false);
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;
    setError(null);
    setInput("");
    setMessages((current) => [...current, { role: "user", content }]);
    setLoading(true);

    try {
      const response = await fetch("/api/ai/lab/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          tool,
          datasetId: datasetId ?? null,
          projectId: projectId ?? null,
          model: model || null,
          messages: [{ role: "user", content }],
        }),
      });

      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => ({}));
        setError(payload.message ?? "The assistant could not respond.");
        setMessages((current) => current.slice(0, -1));
        setInput(content);
        setLoading(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistant = "";
      setMessages((current) => [...current, { role: "assistant", content: "" }]);

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const event of events) {
          const line = event.trim();
          if (!line.startsWith("data:")) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim());
            if (payload.type === "start" && payload.conversationId) {
              setConversationId(payload.conversationId as string);
            } else if (payload.type === "delta") {
              assistant += payload.content as string;
              setMessages((current) => {
                const next = [...current];
                next[next.length - 1] = { role: "assistant", content: assistant };
                return next;
              });
            } else if (payload.type === "error") {
              setError(payload.message ?? "The assistant stopped unexpectedly.");
              setMessages((current) => current.slice(0, -1));
            }
          } catch {
            // Ignore malformed frames.
          }
        }
      }
      void loadHistory();
    } catch {
      setError("Network error. Check your connection and try again.");
      setMessages((current) => (current[current.length - 1]?.role === "assistant" ? current.slice(0, -1) : current));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
      <div className="flex min-h-[520px] flex-col rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            {conversationId ? "Saved conversation" : "New conversation"}
          </div>
          <div className="flex items-center gap-1">
            <select
              value={model}
              onChange={(event) => setModel(event.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
              aria-label="Model"
            >
              {models.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button variant="ghost" size="sm" onClick={startNew} title="New conversation">
              <MessageSquarePlus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="space-y-3">
              {emptyState}
              <div className="flex flex-wrap gap-2">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void send(suggestion)}
                    className="rounded-full border border-slate-200 px-3 py-1.5 text-left text-xs text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((message, index) => (
            <div key={index} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  message.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-600 px-4 py-2 text-sm text-white"
                    : "max-w-[90%] rounded-2xl rounded-bl-sm bg-slate-50 px-4 py-2 text-sm text-slate-800"
                }
              >
                <div className="whitespace-pre-wrap break-words leading-6">
                  {message.content || (loading && index === messages.length - 1 ? "…" : "")}
                </div>
              </div>
            </div>
          ))}
          {loading && messages[messages.length - 1]?.role !== "assistant" ? (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
            </p>
          ) : null}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-slate-100 p-3">
          <ErrorNote message={error} />
          <div className="mt-2 flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(input);
                }
              }}
              placeholder={placeholder}
              className="min-h-[44px] resize-none"
              rows={2}
            />
            <Button onClick={() => void send(input)} disabled={loading || !input.trim()} className="h-11 shrink-0">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Responses stream from a real model and are saved to your workspace. Never share credentials or personal data.
          </p>
        </div>
      </div>

      <aside className="rounded-xl border border-slate-200 bg-white p-3">
        <button
          type="button"
          onClick={() => setHistoryOpen((open) => !open)}
          className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          History
          <span className="text-slate-400">{conversations.length}</span>
        </button>
        {historyOpen || conversations.length > 0 ? (
          <ul className="mt-2 space-y-1">
            {conversations.slice(0, 12).map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  onClick={() => void openConversation(conversation.id)}
                  className={`block w-full truncate rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                    conversationId === conversation.id ? "bg-emerald-50 text-emerald-800" : "text-slate-600 hover:bg-slate-50"
                  }`}
                  title={conversation.title}
                >
                  {conversation.title}
                </button>
              </li>
            ))}
            {conversations.length === 0 ? <li className="px-2 py-1 text-xs text-slate-400">No saved conversations yet.</li> : null}
          </ul>
        ) : null}
      </aside>
    </div>
  );
}
