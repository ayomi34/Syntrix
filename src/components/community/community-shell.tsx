"use client";

import * as React from "react";
import Link from "next/link";
import {
  Compass,
  Hash,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Users,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Container } from "@/components/layout/container";
import { cn, getInitials } from "@/lib/utils";

export type CommunityChannel = {
  key: string;
  label: string;
  count: number;
};

export type CommunityMessage = {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  categoryLabel: string;
  votes: number;
  comments: number;
  time: string;
  tags: string[];
  author: {
    name: string;
    username: string;
    avatarUrl: string | null;
  };
};

export type CommunityMember = {
  username: string;
  name: string;
  avatarUrl: string | null;
};

const CHANNEL_ICONS: Record<string, typeof Hash> = {
  question: Compass,
  discussion: MessageSquare,
  showcase: Sparkles,
  research: Compass,
  collaboration: Users,
  resource: Sparkles,
};

/**
 * Discord-shaped community: a dark channel rail on the left, one live channel
 * in the middle with its messages, and the active members plus house rules on
 * the right. Phones get the same pieces stacked — channel chips, the feed and a
 * composer row — with nothing fixed over the page.
 */
export function CommunityShell({
  channels,
  messages,
  activeChannel,
  activeChannelKey,
  members,
  signedIn,
  newPostHref,
}: {
  channels: CommunityChannel[];
  messages: CommunityMessage[];
  activeChannel: CommunityChannel;
  activeChannelKey: string;
  members: CommunityMember[];
  signedIn: boolean;
  newPostHref: string;
}) {
  const [query, setQuery] = React.useState("");
  const [sort, setSort] = React.useState<"latest" | "top">("latest");

  const visible = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = term
      ? messages.filter((message) =>
          `${message.title} ${message.excerpt} ${message.tags.join(" ")} ${message.author.name}`
            .toLowerCase()
            .includes(term)
        )
      : messages;
    return sort === "top"
      ? [...filtered].sort((a, b) => b.votes - a.votes)
      : filtered;
  }, [messages, query, sort]);

  const ChannelIcon = CHANNEL_ICONS[activeChannelKey] ?? Hash;

  const searchField = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search messages"
        aria-label="Search community messages"
        className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
      />
      {query ? (
        <button
          type="button"
          onClick={() => setQuery("")}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="bg-slate-50/60">
      <Container className="py-3 sm:py-5">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card lg:grid lg:grid-cols-[236px_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)_232px] lg:grid-rows-[minmax(0,1fr)]">
          {/* ── Channel rail (desktop) ─────────────────────────────── */}
          <aside className="hidden bg-emerald-950 bg-green-dots p-2.5 text-white lg:flex lg:flex-col">
            <div className="flex items-center gap-2 rounded-lg px-2 py-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-[13px] font-bold text-emerald-950">
                SX
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight">
                  SYNTRIX Community
                </p>
                <p className="truncate text-[11px] leading-tight text-emerald-300">
                  {channels.reduce((total, channel) => total + channel.count, 0)} posts ·{" "}
                  {members.length} active
                </p>
              </div>
            </div>

            <div className="mt-2 [&_input]:border-emerald-900/70 [&_input]:bg-emerald-900/60 [&_input]:text-white [&_input]:placeholder:text-emerald-300/70">
              {searchField}
            </div>

            <p className="mt-4 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300/90">
              Text channels
            </p>
            <ul className="mt-1 space-y-0.5">
              {channels.map((channel) => {
                const Icon = CHANNEL_ICONS[channel.key] ?? Hash;
                const active = channel.key === activeChannelKey;
                return (
                  <li key={channel.key}>
                    <Link
                      href={
                        channel.key === "all"
                          ? "/community"
                          : `/community?category=${channel.key}`
                      }
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                        active
                          ? "bg-emerald-500/25 font-semibold text-white"
                          : "font-medium text-emerald-100/85 hover:bg-white/10 hover:text-white"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          active ? "text-emerald-300" : "text-emerald-400/70"
                        )}
                      />
                      <span className="flex-1 truncate">{channel.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[10px] font-semibold leading-4",
                          active
                            ? "bg-white/20 text-white"
                            : "bg-emerald-900/80 text-emerald-200"
                        )}
                      >
                        {channel.count}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="mt-auto space-y-2 pt-4">
              <Link
                href={newPostHref}
                className="flex items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-2.5 py-2 text-[13px] font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" /> New post
              </Link>
              <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                <p className="text-[11px] font-semibold text-white">House rules</p>
                <ul className="mt-1 space-y-0.5 text-[10px] leading-4 text-emerald-100/80">
                  <li>Ask specific questions with context.</li>
                  <li>Cite data sources and code.</li>
                  <li>No personal or confidential data.</li>
                  <li>Be constructive, never dismissive.</li>
                </ul>
              </div>
            </div>
          </aside>

          {/* ── Channel ────────────────────────────────────────────── */}
          <div className="flex min-w-0 flex-col">
            {/* Channel header */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2.5 sm:px-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <ChannelIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-semibold leading-tight text-slate-900">
                  {activeChannel.label}
                </h1>
                <p className="hidden truncate text-[11px] leading-tight text-slate-500 sm:block">
                  {activeChannel.count} post{activeChannel.count === 1 ? "" : "s"} ·
                  questions, showcases and research notes from the ecosystem
                </p>
              </div>

              <div className="ml-auto flex items-center gap-1.5">
                <div className="hidden w-40 sm:block lg:hidden xl:block">
                  {searchField}
                </div>
                <div
                  role="group"
                  aria-label="Sort messages"
                  className="flex items-center rounded-md border border-slate-200 p-0.5"
                >
                  {(["latest", "top"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setSort(option)}
                      aria-pressed={sort === option}
                      className={cn(
                        "rounded px-2 py-1 text-[11px] font-semibold transition-colors",
                        sort === option
                          ? "bg-emerald-50 text-emerald-800"
                          : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      {option === "latest" ? "Latest" : "Top"}
                    </button>
                  ))}
                </div>
                <Link
                  href={newPostHref}
                  aria-label="New post"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white transition-colors hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Search (phones — the rail search is desktop-only) */}
            <div className="border-b border-slate-100 px-3 py-2 sm:hidden">
              {searchField}
            </div>

            {/* Channel chips (phones / tablets) */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-slate-100 px-3 py-2 lg:hidden">
              {channels.map((channel) => {
                const active = channel.key === activeChannelKey;
                return (
                  <Link
                    key={channel.key}
                    href={
                      channel.key === "all"
                        ? "/community"
                        : `/community?category=${channel.key}`
                    }
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
                    )}
                  >
                    <Hash className="h-3 w-3 opacity-70" />
                    {channel.label}
                    <span className="text-[10px] text-slate-400">{channel.count}</span>
                  </Link>
                );
              })}
            </div>

            {/* Messages */}
            <div className="min-h-[320px] flex-1 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto">
              {visible.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50">
                    <Hash className="h-5 w-5 text-emerald-600" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    {query
                      ? "No messages match that search"
                      : `#${activeChannel.label} is quiet right now`}
                  </p>
                  <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
                    {query
                      ? "Try a shorter term, or switch channel."
                      : "Be the first to start the conversation here."}
                  </p>
                  <Link
                    href={newPostHref}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> New post
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {visible.map((message) => (
                    <li key={message.id}>
                      <Link
                        href={`/community/${message.id}`}
                        className="group flex gap-3 px-3 py-3 transition-colors hover:bg-slate-50 sm:px-4"
                      >
                        <Avatar className="mt-0.5 h-9 w-9 shrink-0">
                          <AvatarImage src={message.author.avatarUrl ?? undefined} alt="" />
                          <AvatarFallback className="text-[11px]">
                            {getInitials(message.author.name)}
                          </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-[13px] font-semibold text-slate-900">
                              {message.author.name}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {message.time}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-px text-[10px] font-medium text-slate-500">
                              {message.categoryLabel}
                            </span>
                          </div>

                          <p className="mt-0.5 break-words text-[14px] font-semibold leading-snug text-slate-900 group-hover:text-emerald-700">
                            {message.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 break-words text-[13px] leading-5 text-slate-600">
                            {message.excerpt}
                          </p>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <ThumbsUp className="h-3 w-3" />
                              {message.votes} votes
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="h-3 w-3" />
                              {message.comments} replies
                            </span>
                            {message.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-emerald-700">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Composer */}
            <div className="border-t border-slate-200 px-3 py-2.5 sm:px-4">
              <Link
                href={newPostHref}
                className="flex items-center gap-2.5 rounded-lg bg-slate-100 px-3 py-2 text-[13px] text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Plus className="h-3.5 w-3.5" />
                </span>
                {signedIn
                  ? `Message #${activeChannel.label}`
                  : "Sign in to join the conversation"}
              </Link>
            </div>
          </div>

          {/* ── Members rail ───────────────────────────────────────── */}
          <aside className="hidden border-l border-slate-100 bg-slate-50/60 p-3 xl:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Active members — {members.length}
            </p>
            <ul className="mt-2 space-y-0.5">
              {members.slice(0, 8).map((member) => (
                <li key={member.username}>
                  <Link
                    href={`/people/${member.username}`}
                    className="flex items-center gap-2 rounded-md px-1.5 py-1.5 transition-colors hover:bg-white"
                  >
                    <span className="relative">
                      <Avatar className="h-7 w-7">
                        <AvatarImage src={member.avatarUrl ?? undefined} alt="" />
                        <AvatarFallback className="text-[10px]">
                          {getInitials(member.name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-50 bg-emerald-500" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-slate-700">
                        {member.name}
                      </span>
                      <span className="block truncate text-[10px] text-slate-400">
                        @{member.username}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="mt-3 rounded-lg border border-slate-200 bg-white p-2.5">
              <p className="text-[11px] font-semibold text-slate-900">
                Looking for collaborators?
              </p>
              <p className="mt-1 text-[11px] leading-4 text-slate-500">
                Post in the Find Collaborators channel to reach partners by skill or
                research interest.
              </p>
              <Link
                href="/community?category=collaboration"
                className="mt-2 inline-flex text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Open channel →
              </Link>
            </div>

            <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5">
              <p className="text-[11px] font-semibold text-slate-900">People directory</p>
              <Link
                href="/people"
                className="mt-1 inline-flex text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                Browse members →
              </Link>
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}
