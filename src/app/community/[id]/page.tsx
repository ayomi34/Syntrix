import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ConfigNotice } from "@/components/shared/config-notice";
import { ReportButton } from "@/components/shared/report-button";
import { VoteButton } from "@/components/community/vote-button";
import { CommentForm } from "@/components/community/comment-form";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { communityCategoryLabel } from "@/lib/constants";
import { getInitials } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import type { Comment, Post, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Community post" };
  const { data } = await supabase
    .from("posts")
    .select("title")
    .eq("id", params.id)
    .single();
  return data ? { title: data.title } : { title: "Community post" };
}

type CommentWithAuthor = Comment & {
  profiles: Pick<Profile, "username" | "full_name" | "avatar_url"> | null;
};

export default async function PostDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  if (!supabase) {
    return (
      <Container className="py-8">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const { data } = await supabase
    .from("posts")
    .select("*, profiles(username, full_name, avatar_url)")
    .eq("id", params.id)
    .single();

  const post = data as
    | (Post & { profiles: Pick<Profile, "username" | "full_name" | "avatar_url"> | null })
    | null;
  if (!post || post.status === "removed") notFound();

  const { data: commentData } = await supabase
    .from("comments")
    .select("*, profiles(username, full_name, avatar_url)")
    .eq("post_id", post.id)
    .eq("status", "published")
    .order("created_at", { ascending: true });
  const comments = (commentData ?? []) as CommentWithAuthor[];

  let myVote = 0;
  if (session) {
    const { data: vote } = await supabase
      .from("post_votes")
      .select("value")
      .eq("post_id", post.id)
      .eq("profile_id", session.profile.id)
      .maybeSingle();
    myVote = vote?.value ?? 0;
  }

  return (
    <Container className="py-8">
      <nav className="mb-6 text-sm text-slate-500" aria-label="Breadcrumb">
        <Link href="/community" className="hover:text-emerald-700">
          Community
        </Link>{" "}
        / {communityCategoryLabel(post.category)}
      </nav>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_260px]">
        <div>
          <article>
            <div className="flex items-start gap-4">
              <VoteButton
                postId={post.id}
                initialVotes={post.vote_count}
                myVote={myVote}
                signedIn={Boolean(session)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="muted">{communityCategoryLabel(post.category)}</Badge>
                  {post.status === "moderated" ? (
                    <Badge variant="warning">Under moderation review</Badge>
                  ) : null}
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                  {post.title}
                </h1>
                <div className="mt-3 flex items-center gap-2.5">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={post.profiles?.avatar_url ?? undefined} alt="" />
                    <AvatarFallback className="text-xs">
                      {getInitials(post.profiles?.full_name ?? post.profiles?.username ?? "SY")}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <Link
                      href={`/people/${post.profiles?.username ?? ""}`}
                      className="text-sm font-medium text-slate-900 hover:text-emerald-700"
                    >
                      {post.profiles?.full_name || post.profiles?.username}
                    </Link>
                    <div className="text-xs text-slate-500">{formatDateTime(post.created_at)}</div>
                  </div>
                </div>

                <div className="mt-5 whitespace-pre-wrap text-[15px] leading-7 text-slate-700">
                  {post.body}
                </div>

                {post.tags.length > 0 ? (
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <Badge key={tag} variant="outline">
                        #{tag}
                      </Badge>
                    ))}
                  </div>
                ) : null}

                <div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-sm text-slate-500">
                    <MessageSquare className="h-4 w-4" />
                    {comments.length} comments
                  </span>
                  <ReportButton entityType="post" entityId={post.id} />
                </div>
              </div>
            </div>
          </article>

          <section className="mt-10">
            <h2 className="text-base font-semibold text-slate-900">
              {comments.length === 0 ? "Be the first to respond" : "Responses"}
            </h2>
            <ul className="mt-4 space-y-4">
              {comments.map((comment) => (
                <li key={comment.id} className="rounded-xl border border-slate-200 bg-white shadow-card p-4">
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-7 w-7">
                      <AvatarImage src={comment.profiles?.avatar_url ?? undefined} alt="" />
                      <AvatarFallback className="text-[10px]">
                        {getInitials(comment.profiles?.full_name ?? comment.profiles?.username ?? "SY")}
                      </AvatarFallback>
                    </Avatar>
                    <Link
                      href={`/people/${comment.profiles?.username ?? ""}`}
                      className="text-sm font-medium text-slate-900 hover:text-emerald-700"
                    >
                      {comment.profiles?.full_name || comment.profiles?.username}
                    </Link>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(comment.created_at)}
                    </span>
                  </div>
                  <p className="mt-2.5 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {comment.body}
                  </p>
                </li>
              ))}
            </ul>

            <div className="mt-6">
              <CommentForm postId={post.id} signedIn={Boolean(session)} />
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
            <h2 className="text-sm font-semibold text-slate-900">About the author</h2>
            <div className="mt-3">
              <Link
                href={`/people/${post.profiles?.username ?? ""}`}
                className="text-sm font-medium text-slate-900 hover:text-emerald-700"
              >
                {post.profiles?.full_name || post.profiles?.username}
              </Link>
            </div>
            <Link
              href={`/people/${post.profiles?.username ?? ""}`}
              className="mt-2 inline-block text-xs font-medium text-emerald-700 hover:underline"
            >
              View full profile
            </Link>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-sm font-semibold text-slate-900">Keep it professional</h2>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Posts are moderated. Do not share personal data, copyrighted material
              or unverified claims. Constructive discussion keeps SYNTRIX valuable
              for everyone.
            </p>
          </div>
        </aside>
      </div>
    </Container>
  );
}
