"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Check,
  Code2,
  Copy,
  Database,
  FlaskConical,
  Loader2,
  MessageSquare,
  PanelLeft,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/shared/markdown";
import type { ChatMessage } from "@/lib/ai/openrouter";
import { cn } from "@/lib/utils";

type TopicId = "all" | "cleaning" | "python" | "sql" | "statistics" | "competitions";

const TOPICS: { id: TopicId; label: string; icon: typeof Sparkles }[] = [
  { id: "all", label: "All topics", icon: Sparkles },
  { id: "cleaning", label: "Data cleaning", icon: Database },
  { id: "python", label: "Python & pandas", icon: Code2 },
  { id: "sql", label: "SQL queries", icon: BarChart3 },
  { id: "statistics", label: "Statistics & research", icon: FlaskConical },
  { id: "competitions", label: "Competitions", icon: Trophy },
];

const STARTER_PROMPTS: {
  topic: Exclude<TopicId, "all">;
  category: string;
  prompt: string;
  icon: typeof Database;
}[] = [
  {
    topic: "cleaning",
    category: "Data cleaning",
    prompt: "How do I handle missing values in a Nigerian household survey dataset?",
    icon: Database,
  },
  {
    topic: "python",
    category: "Python",
    prompt: "Write a pandas pipeline that merges state-level CSVs on state and year.",
    icon: Code2,
  },
  {
    topic: "sql",
    category: "SQL",
    prompt: "Write a SQL query with window functions for month-on-month price changes by state.",
    icon: BarChart3,
  },
  {
    topic: "statistics",
    category: "Research design",
    prompt: "What sampling approach fits an empirical study across three Nigerian states?",
    icon: FlaskConical,
  },
  {
    topic: "statistics",
    category: "Hypothesis testing",
    prompt: "When should I use Welch's t-test, one-way ANOVA or a Chi-square test on survey data?",
    icon: FlaskConical,
  },
  {
    topic: "competitions",
    category: "Competitions",
    prompt: "Explain RMSE vs MAE for a food price prediction competition.",
    icon: Trophy,
  },
];

type SavedThread = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
};

const STORAGE_KEY = "syntrix.ai.threads.v1";

function createThreadId() {
  return `thread-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

export function AiChat({
  signedIn,
  username,
  initialUsed,
  dailyLimit,
}: {
  signedIn: boolean;
  username: string | null;
  initialUsed: number;
  dailyLimit: number;
}) {
  const [threads, setThreads] = React.useState<SavedThread[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [topic, setTopic] = React.useState<TopicId>("all");
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [usedQuota, setUsedQuota] = React.useState(initialUsed);
  const [copiedIndex, setCopiedIndex] = React.useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedThread[];
      if (Array.isArray(parsed) && parsed.length > 0) setThreads(parsed.slice(0, 20));
    } catch {
      // Ignore storage read errors in restricted browsers.
    }
  }, []);

  const persistThreads = React.useCallback((next: SavedThread[]) => {
    setThreads(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 20)));
    } catch {
      // Ignore quota errors.
    }
  }, []);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  // Grow the composer with the text, up to a comfortable ceiling.
  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setError(null);
    setInput("");
    setSidebarOpen(false);
    textareaRef.current?.focus();
  }

  function selectThread(thread: SavedThread) {
    setActiveId(thread.id);
    setMessages(thread.messages);
    setError(null);
    setSidebarOpen(false);
  }

  function deleteThread(id: string, event: React.MouseEvent) {
    event.stopPropagation();
    const next = threads.filter((t) => t.id !== id);
    persistThreads(next);
    if (activeId === id) startNewChat();
  }

  async function copyMessage(content: string, index: number) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(index);
      window.setTimeout(() => {
        setCopiedIndex((current) => (current === index ? null : current));
      }, 1800);
    } catch {
      // Clipboard unavailable.
    }
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;

    setError(null);
    setInput("");
    const previousMessages = messages;
    const nextMessages: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(nextMessages);
    setLoading(true);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages.slice(-10) }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        setError(payload.message ?? "Unable to process your request right now.");
        setMessages(previousMessages);
        setInput(content);
        return;
      }

      const completed: ChatMessage[] = [
        ...nextMessages,
        { role: "assistant", content: payload.content as string },
      ];
      setMessages(completed);

      if (payload.quota && typeof payload.quota.used === "number") {
        setUsedQuota(payload.quota.used);
      }

      const threadId = activeId ?? createThreadId();
      const firstUserPrompt =
        completed.find((m) => m.role === "user")?.content ?? "Conversation";
      const title =
        firstUserPrompt.length > 60 ? `${firstUserPrompt.slice(0, 60)}…` : firstUserPrompt;
      persistThreads([
        { id: threadId, title, updatedAt: new Date().toISOString(), messages: completed },
        ...threads.filter((t) => t.id !== threadId),
      ]);
      setActiveId(threadId);
    } catch {
      setError("Network error. Check your connection and try again.");
      setMessages(previousMessages);
      setInput(content);
    } finally {
      setLoading(false);
    }
  }

  const visibleStarters =
    topic === "all"
      ? STARTER_PROMPTS.slice(0, 4)
      : STARTER_PROMPTS.filter((item) => item.topic === topic);

  const remaining = Math.max(dailyLimit - usedQuota, 0);
  const firstName = username ? username.replace(/[._-]+/g, " ") : "";

  const threadList = (
    <>
      <button
        type="button"
        onClick={startNewChat}
        className="flex w-full items-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-[13px] font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
      >
        <Plus className="h-4 w-4" /> New chat
      </button>

      <p className="mt-4 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
        Recent
      </p>
      {threads.length === 0 ? (
        <p className="mt-1.5 px-1 text-[11px] leading-5 text-emerald-100/60">
          Your questions in this browser will appear here.
        </p>
      ) : (
        <ul className="mt-1.5 max-h-[42vh] space-y-0.5 overflow-y-auto pr-0.5">
          {threads.map((thread) => {
            const active = thread.id === activeId;
            return (
              <li key={thread.id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => selectThread(thread)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectThread(thread);
                    }
                  }}
                  className={cn(
                    "group flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] transition-colors",
                    active
                      ? "bg-white/15 font-medium text-white"
                      : "text-emerald-50/80 hover:bg-white/10 hover:text-white"
                  )}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  <span className="min-w-0 flex-1 truncate">{thread.title}</span>
                  <span className="shrink-0 text-[10px] text-emerald-200/50 group-hover:hidden">
                    {relativeTime(thread.updatedAt)}
                  </span>
                  <button
                    type="button"
                    onClick={(event) => deleteThread(thread.id, event)}
                    aria-label="Delete conversation"
                    className="hidden shrink-0 rounded p-0.5 text-emerald-200/70 hover:bg-white/15 hover:text-white group-hover:block"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300/80">
        Focus
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1">
        {TOPICS.map((item) => {
          const active = topic === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setTopic(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "border-emerald-400 bg-emerald-500/25 text-white"
                    : "border-white/15 text-emerald-100/80 hover:border-white/30 hover:text-white"
                )}
              >
                <item.icon className="h-3 w-3" />
                {item.label}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  return (
    <div className="flex h-[calc(100svh-3.5rem)] overflow-hidden bg-white">
      {/* ── Chats rail (desktop) ─────────────────────────────────────── */}
      <aside className="hidden w-[252px] shrink-0 flex-col bg-emerald-950 bg-green-dots p-2.5 text-white md:flex">
        <div className="flex items-center gap-2 px-1.5 py-1.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-emerald-950">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight">SYNTRIX AI</p>
            <p className="truncate text-[10px] text-emerald-300">Data & research co-pilot</p>
          </div>
        </div>

        <div className="mt-3 flex-1 overflow-hidden">{threadList}</div>

        <div className="mt-2 rounded-lg border border-white/10 bg-white/5 p-2.5">
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span>Daily quota</span>
            <span className="text-emerald-300">
              {usedQuota}/{dailyLimit}
            </span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
              style={{ width: `${Math.min((usedQuota / Math.max(dailyLimit, 1)) * 100, 100)}%` }}
            />
          </div>
          <Link
            href="/ai-lab"
            className="mt-2 flex items-center justify-between rounded-md bg-white/10 px-2 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-white/20"
          >
            Open AI Lab <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </aside>

      {/* ── chats drawer (phones) ────────────────────────────────────── */}
      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close chats"
            className="absolute inset-0 bg-emerald-950/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative flex h-full w-[78%] max-w-[300px] flex-col bg-emerald-950 bg-green-dots p-3 text-white shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[13px] font-semibold">Chats</p>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close"
                className="rounded-md p-1 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{threadList}</div>
          </aside>
        </div>
      ) : null}

      {/* ── Conversation ─────────────────────────────────────────────── */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 md:px-5">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open chats"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[13px] font-semibold text-slate-900">SYNTRIX AI</h1>
            <p className="truncate text-[11px] text-slate-500">
              {signedIn && username
                ? `@${username} · ${remaining} of ${dailyLimit} left today`
                : "Python · SQL · statistics · Nigerian data"}
            </p>
          </div>
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={startNewChat}
              className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[12px] font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> New chat
            </button>
          ) : null}
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            /* ── Empty state: greeting + composer + prompts, centred ── */
            <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-6 pt-8 sm:pt-14">
              <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
                {firstName ? `Hi ${firstName.split(" ")[0]}, ` : ""}what are we working on?
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-center text-sm leading-6 text-slate-500">
                Runnable Python and SQL, statistical test selection, survey sampling or
                competition feature engineering — grounded in Nigerian data practice.
              </p>

              <div className="mt-6">
                <Composer
                  input={input}
                  setInput={setInput}
                  loading={loading}
                  textareaRef={textareaRef}
                  onSubmit={() => void send(input)}
                  placeholder="Ask anything about your data…"
                />
              </div>

              <div className="mt-5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {TOPICS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTopic(item.id)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        topic === item.id
                          ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 text-slate-500 hover:border-emerald-300 hover:text-emerald-700"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {visibleStarters.map((starter) => (
                    <button
                      key={starter.prompt}
                      type="button"
                      onClick={() => void send(starter.prompt)}
                      className="group flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                        <starter.icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          {starter.category}
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-5 text-slate-700 group-hover:text-emerald-800">
                          {starter.prompt}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {!signedIn ? (
                <p className="mt-4 text-center text-xs text-slate-500">
                  <Link href="/login?next=/ai" className="font-semibold text-emerald-700 hover:underline">
                    Sign in
                  </Link>{" "}
                  to sync your quota across devices.
                </p>
              ) : null}
            </div>
          ) : (
            /* ── Message stream ──────────────────────────────────────── */
            <div className="mx-auto w-full max-w-3xl px-4 py-5">
              <div className="space-y-6">
                {messages.map((message, index) =>
                  message.role === "user" ? (
                    <div key={index} className="flex justify-end">
                      <div className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-emerald-50 px-4 py-2.5 text-[14px] leading-6 text-slate-900">
                        {message.content}
                      </div>
                    </div>
                  ) : (
                    <div key={index} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Sparkles className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <Markdown
                          content={message.content}
                          className="md-body text-[14px] leading-7 [&>p:last-child]:mb-0 [&>pre:last-child]:mb-0 [&>ul:last-child]:mb-0 [&>ol:last-child]:mb-0"
                        />
                        <div className="mt-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void copyMessage(message.content, index)}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                          >
                            {copiedIndex === index ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                )}

                {loading ? (
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    </span>
                    <span className="text-[13px] text-slate-500">Thinking…</span>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {error ? (
          <div className="border-t border-emerald-200 bg-emerald-50 px-4 py-2 text-[12px] font-medium text-emerald-900">
            {error}
          </div>
        ) : null}

        {/* Composer sticks to the bottom once a conversation is under way */}
        {messages.length > 0 ? (
          <div className="border-t border-slate-200 bg-white px-3 pb-2 pt-2.5 sm:px-4">
            <div className="mx-auto w-full max-w-3xl">
              <Composer
                input={input}
                setInput={setInput}
                loading={loading}
                textareaRef={textareaRef}
                onSubmit={() => void send(input)}
                placeholder="Message SYNTRIX AI…"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[10.5px] text-slate-400">
                <span className="inline-flex min-w-0 items-center gap-1 truncate">
                  <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-600" />
                  <span className="truncate">
                    Never share personal data · verify figures against source datasets
                  </span>
                </span>
                <span className="hidden shrink-0 sm:inline">{remaining} left today</span>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

/** Gemini-style composer: one rounded field with an inline send button. */
function Composer({
  input,
  setInput,
  loading,
  textareaRef,
  onSubmit,
  placeholder,
}: {
  input: string;
  setInput: (value: string) => void;
  loading: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement>;
  onSubmit: () => void;
  placeholder: string;
}) {
  const canSend = Boolean(input.trim()) && !loading;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="rounded-2xl border border-slate-300 bg-white p-2 shadow-sm transition-colors focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500/15"
    >
      <textarea
        ref={textareaRef}
        rows={1}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSubmit();
          }
        }}
        aria-label="Message the SYNTRIX AI assistant"
        placeholder={placeholder}
        className="max-h-[200px] w-full resize-none bg-transparent px-2 py-1.5 text-[15px] leading-6 text-slate-900 placeholder:text-slate-400 focus:outline-none"
      />
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="hidden text-[11px] text-slate-400 sm:inline">
          Enter to send · Shift + Enter for a new line
        </span>
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className={cn(
            "ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors",
            canSend
              ? "bg-emerald-600 text-white hover:bg-emerald-700"
              : "bg-slate-200 text-slate-400"
          )}
        >
          {loading ? <Square className="h-3 w-3" /> : <ArrowUp className="h-4 w-4" />}
        </button>
      </div>
    </form>
  );
}
