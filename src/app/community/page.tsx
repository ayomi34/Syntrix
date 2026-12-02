import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare, Plus } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { COMMUNITY_CATEGORIES, communityCategoryLabel } from "@/lib/constants";
import { getInitials, truncate } from "@/lib/utils";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Post, Profile } from "@/lib/types";

export const metadata: Metadata = {
  title: "Community",
  description:
    "Ask technical questions, share projects, discuss research and find collaborators in the SYNTRIX community.",
};

export const dynamic = "force-dynamic";

type PostWithAuthor = Post & {
  profiles: Pick<Profile, "username" | "full_name" | "avatar_url"> | null;
};

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: { category?: string; sort?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();
  const category = searchParams.category ?? "";
  const sort = searchParams.sort ?? "latest";

  let posts: PostWithAuthor[] = [];
  if (supabase) {
    let query = supabase
      .from("posts")
      .select("*, profiles(username, full_name, avatar_url)", { count: "exact" })
      .eq("status", "published")
      .limit(30);
    if (category) query = query.eq("category", category);
    query =
      sort === "top"
        ? query.order("vote_count", { ascending: false })
        : query.order("created_at", { ascending: false });
    const { data } = await query;
    posts = (data ?? []) as PostWithAuthor[];
  }

  return (
    <>
      <PageHeader
        title="SYNTRIX community"
        description="Technical questions, project showcases, research discussions and collaboration requests. Be specific, be constructive, and cite sources."
        actions={
          <Button asChild>
            <Link href={session ? "/community/new" : "/login?next=/community/new"}>
              <Plus className="h-4 w-4" />
              New post
            </Link>
          </Button>
        }
      />
      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_260px]">
            <div>
              <div className="mb-5 flex flex-wrap items-center gap-2">
                <Link
                  href="/community"
                  className={cn(
                    "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    !category
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  )}
                >
                  All
                </Link>
                {COMMUNITY_CATEGORIES.map((item) => (
                  <Link
                    key={item.key}
                    href={`/community?category=${item.key}`}
                    className={cn(
                      "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                      category === item.key
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              {posts.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No posts in this category yet"
                  description="Start the conversation — ask a question, share a project or propose a collaboration."
                  action={
                    <Button asChild>
                      <Link href="/community/new">Create the first post</Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                  {posts.map((post) => (
                    <li key={post.id} className="p-5">
                      <div className="flex items-start gap-3">
                        <div className="flex w-10 shrink-0 flex-col items-center rounded-md bg-slate-50 py-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {post.vote_count}
                          </span>
                          <span className="text-[10px] uppercase text-slate-400">votes</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="muted">
                              {communityCategoryLabel(post.category)}
                            </Badge>
                            <span className="text-xs text-slate-400">
                              {formatRelative(post.created_at)}
                            </span>
                          </div>
                          <h2 className="mt-1.5 text-[15px] font-semibold leading-snug text-slate-900">
                            <Link href={`/community/${post.id}`} className="hover:text-emerald-700">
                              {post.title}
                            </Link>
                          </h2>
                          <p className="mt-1 text-sm leading-6 text-slate-600">
                            {truncate(post.body, 180)}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                              <Avatar className="h-5 w-5">
                                <AvatarImage src={post.profiles?.avatar_url ?? undefined} alt="" />
                                <AvatarFallback className="text-[9px]">
                                  {getInitials(post.profiles?.full_name ?? post.profiles?.username ?? "SY")}
                                </AvatarFallback>
                              </Avatar>
                              {post.profiles?.full_name || post.profiles?.username}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="h-3.5 w-3.5" />
                              {post.comment_count} comments
                            </span>
                            {post.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-slate-400">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <aside className="space-y-6">
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">Sort</h2>
                <div className="mt-3 flex flex-col gap-1.5">
                  <Link
                    href={category ? `/community?category=${category}&sort=latest` : "/community?sort=latest"}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-sm",
                      sort === "latest"
                        ? "bg-emerald-50 font-medium text-emerald-800"
                        : "text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    Latest
                  </Link>
                  <Link
                    href={category ? `/community?category=${category}&sort=top` : "/community?sort=top"}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-sm",
                      sort === "top"
                        ? "bg-emerald-50 font-medium text-emerald-800"
                        : "text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    Most upvoted
                  </Link>
                </div>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5">
                <h2 className="text-sm font-semibold text-emerald-900">
                  Community guidelines
                </h2>
                <ul className="mt-2 space-y-1.5 text-xs leading-5 text-emerald-800">
                  <li>Ask specific questions with context.</li>
                  <li>Cite data sources and code you share.</li>
                  <li>Never post personal or confidential data.</li>
                  <li>Give constructive feedback, not just answers.</li>
                  <li>Report content that breaks the rules.</li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">Looking for collaborators?</h2>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  Use the Collaboration category to find project partners by skill,
                  location or research interest.
                </p>
                <Button asChild size="sm" className="mt-3">
                  <Link href="/community/new">Post a collaboration request</Link>
                </Button>
              </div>
            </aside>
          </div>
        )}
      </Container>
    </>
  );
}
