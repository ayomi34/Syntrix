"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Check,
  Code2,
  Copy,
  Database,
  FlaskConical,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/shared/markdown";
import type { ChatMessage } from "@/lib/ai/openrouter";
import { cn } from "@/lib/utils";

type TopicId = "all" | "cleaning" | "python" | "sql" | "statistics" | "competitions";

const TOPICS: {
  id: TopicId;
  label: string;
  icon: typeof Sparkles;
}[] = [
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
  title: string;
  prompt: string;
  icon: typeof Database;
}[] = [
  {
    topic: "cleaning",
    category: "Data cleaning",
    title: "Handle survey missing values",
    prompt: "How do I handle missing values in a Nigerian household survey dataset?",
    icon: Database,
  },
  {
    topic: "competitions",
    category: "Competitions & ML",
    title: "RMSE vs MAE for price forecasting",
    prompt: "Explain RMSE vs MAE for a food price prediction competition.",
    icon: Trophy,
  },
  {
    topic: "python",
    category: "Python & pandas",
    title: "Merge state-level CSV files",
    prompt: "Write a Python snippet to merge two CSVs on state and year cleanly.",
    icon: Code2,
  },
  {
    topic: "statistics",
    category: "Research design",
    title: "Multi-state sampling strategy",
    prompt: "What sampling approach fits an empirical study across 3 Nigerian states?",
    icon: FlaskConical,
  },
  {
    topic: "sql",
    category: "SQL analytics",
    title: "Month-on-month state trends",
    prompt: "Write a SQL query using window functions to compute month-on-month price changes by state.",
    icon: BarChart3,
  },
  {
    topic: "statistics",
    category: "Hypothesis testing",
    title: "Choose t-test, ANOVA or Chi-square",
    prompt: "When should I use Welch's t-test, one-way ANOVA or a Chi-square test on survey data?",
    icon: FlaskConical,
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
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  // Hydrate saved local threads on mount.
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as SavedThread[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setThreads(parsed.slice(0, 15));
      }
    } catch {
      // Ignore storage read errors in restricted browsers.
    }
  }, []);

  const persistThreads = React.useCallback((next: SavedThread[]) => {
    setThreads(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 15)));
    } catch {
      // Ignore quota errors.
    }
  }, []);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setError(null);
    setInput("");
  }

  function selectThread(thread: SavedThread) {
    setActiveId(thread.id);
    setMessages(thread.messages);
    setError(null);
  }

  function deleteThread(id: string, event: React.MouseEvent) {
    event.stopPropagation();
    const next = threads.filter((t) => t.id !== id);
    persistThreads(next);
    if (activeId === id) {
      startNewChat();
    }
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
        firstUserPrompt.length > 52
          ? `${firstUserPrompt.slice(0, 52)}…`
          : firstUserPrompt;
      const updatedThread: SavedThread = {
        id: threadId,
        title,
        updatedAt: new Date().toISOString(),
        messages: completed,
      };
      setActiveId(threadId);
      persistThreads([updatedThread, ...threads.filter((t) => t.id !== threadId)]);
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

  const activeTitle =
    threads.find((t) => t.id === activeId)?.title ?? "New analytical session";

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[268px_minmax(0,1fr)] lg:gap-6">
      {/* Left Workspace Rail */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-[4.5rem] lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-card">
          <Button onClick={startNewChat} className="w-full justify-center gap-2">
            <Plus className="h-4 w-4" />
            New conversation
          </Button>

          {/* Saved Conversations */}
          <div className="mt-4">
            <div className="flex items-center justify-between px-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Recent chats
              </p>
              <span className="text-[11px] text-slate-400">{threads.length}</span>
            </div>

            {threads.length === 0 ? (
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-3 text-xs leading-5 text-slate-500">
                Your recent questions in this browser appear here for quick access.
              </p>
            ) : (
              <ul className="mt-2 max-h-52 space-y-1 overflow-y-auto pr-0.5">
                {threads.map((thread) => {
                  const active = thread.id === activeId;
                  return (
                    <li key={thread.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => selectThread(thread)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectThread(thread);
                          }
                        }}
                        className={cn(
                          "group flex cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                          active
                            ? "bg-emerald-50 font-medium text-emerald-800"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">{thread.title}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => deleteThread(thread.id, e)}
                          aria-label="Delete conversation"
                          className="shrink-0 rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-white hover:text-slate-700 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Domain Focus */}
          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Focus area
            </p>
            <ul className="mt-2 space-y-0.5">
              {TOPICS.map((item) => {
                const active = topic === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setTopic(item.id)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors",
                        active
                          ? "bg-emerald-50 text-emerald-800"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      )}
                    >
                      <item.icon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Connected SYNTRIX Tools */}
        <div className="hidden rounded-xl border border-emerald-200 bg-emerald-50 p-4 lg:block">
          <p className="text-xs font-semibold text-emerald-900">Need live computation?</p>
          <p className="mt-1 text-xs leading-5 text-emerald-800">
            Upload CSV or Excel files in the AI Lab to run verified t-tests, ANOVA,
            regressions and charts.
          </p>
          <div className="mt-3 space-y-1.5 text-xs font-medium">
            <Link
              href="/ai-lab"
              className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-emerald-800 shadow-sm transition-colors hover:text-emerald-950"
            >
              <span>Open AI Lab</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/datasets"
              className="flex items-center justify-between rounded-lg bg-white/80 px-3 py-2 text-slate-700 transition-colors hover:bg-white hover:text-emerald-800"
            >
              <span>Browse Datasets</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Chat Studio */}
      <section className="flex min-h-[600px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
        {/* Studio Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-900 bg-green-dots text-white">
              <Sparkles className="h-4 w-4 text-emerald-300" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-900">
                {messages.length > 0 ? activeTitle : "SYNTRIX Research & Data Co-Pilot"}
              </h2>
              <p className="truncate text-xs text-slate-500">
                {signedIn && username
                  ? `Signed in as @${username} · ${usedQuota}/${dailyLimit} used today`
                  : "Python · SQL · Statistics · Nigerian data context"}
              </p>
            </div>
          </div>

          {messages.length > 0 ? (
            <Button variant="outline" size="sm" onClick={startNewChat}>
              Clear chat
            </Button>
          ) : null}
        </div>

        {/* Message Stream */}
        <div
          ref={scrollContainerRef}
          className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6"
        >
          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-4 sm:py-6">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                  Ready to assist
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 sm:text-xl">
                  What are you analysing or building today?
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">
                  Ask for runnable Python or SQL snippets, statistical test selection,
                  survey sampling design, or competition feature-engineering ideas.
                </p>
              </div>

              <div className="mt-5">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Suggested prompts
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {visibleStarters.map((starter) => (
                    <button
                      key={starter.prompt}
                      type="button"
                      onClick={() => void send(starter.prompt)}
                      className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <starter.icon className="h-3 w-3" />
                          {starter.category}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-emerald-600" />
                      </div>
                      <span className="mt-2.5 text-sm font-semibold text-slate-900 group-hover:text-emerald-700">
                        {starter.title}
                      </span>
                      <span className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                        {starter.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((message, index) =>
              message.role === "user" ? (
                <div key={index} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-800 bg-green-dots px-4 py-3 text-sm leading-6 text-white shadow-sm sm:max-w-[75%]">
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  </div>
                </div>
              ) : (
                <div key={index} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-900 bg-green-dots text-white">
                    <Sparkles className="h-4 w-4 text-emerald-300" />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50/70 px-4 py-3.5 sm:px-5">
                    <Markdown
                      content={message.content}
                      className="md-body text-sm leading-6 [&>p:last-child]:mb-0 [&>pre:last-child]:mb-0 [&>ul:last-child]:mb-0 [&>ol:last-child]:mb-0"
                    />
                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/80 pt-2">
                      <span className="text-[11px] font-medium text-slate-400">
                        SYNTRIX AI
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyMessage(message.content, index)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-white hover:text-emerald-700"
                      >
                        {copiedIndex === index ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )
            )
          )}

          {loading ? (
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-900 bg-green-dots text-white">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
              </span>
              <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600">
                Synthesising response…
              </div>
            </div>
          ) : null}
        </div>

        {/* Error banner */}
        {error ? (
          <div className="border-t border-emerald-200 bg-emerald-50 px-5 py-2.5 text-xs font-medium text-emerald-900">
            {error}
          </div>
        ) : null}

        {/* Composer */}
        <form
          className="border-t border-slate-200 bg-slate-50/60 p-3.5 sm:p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500/20">
            <Textarea
              aria-label="Message the SYNTRIX AI assistant"
              rows={2}
              placeholder="Ask about Python, SQL, statistical tests, missing data or research design…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              className="min-h-[44px] flex-1 resize-none border-0 bg-transparent px-2 py-1.5 shadow-none focus-visible:ring-0"
            />
            <Button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-10 shrink-0 px-4"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </>
              )}
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Never share personal data or credentials · Verify critical figures against source datasets
            </span>
            <span className="hidden sm:inline">Enter to send · Shift + Enter for new line</span>
          </div>
        </form>
      </section>
    </div>
  );
}
