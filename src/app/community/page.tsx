import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { COMMUNITY_CATEGORIES, communityCategoryLabel } from "@/lib/constants";
import { truncate } from "@/lib/utils";
import { formatRelative } from "@/lib/format";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Container } from "@/components/layout/container";
import {
  CommunityShell,
  type CommunityChannel,
  type CommunityMember,
  type CommunityMessage,
} from "@/components/community/community-shell";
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

type MemberRow = Pick<Profile, "username" | "full_name" | "avatar_url" | "points">;

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: { category?: string; sort?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();
  const category = searchParams.category ?? "";

  let posts: PostWithAuthor[] = [];
  let members: MemberRow[] = [];

  if (supabase) {
    let query = supabase
      .from("posts")
      .select("*, profiles(username, full_name, avatar_url)")
      .eq("status", "published")
      .limit(40);
    if (category) query = query.eq("category", category);
    query = query.order("created_at", { ascending: false });

    const [{ data }, { data: memberData }] = await Promise.all([
      query,
      supabase
        .from("profiles")
        .select("username, full_name, avatar_url, points")
        .order("points", { ascending: false })
        .limit(10),
    ]);

    posts = (data ?? []) as PostWithAuthor[];
    members = (memberData ?? []) as MemberRow[];
  }

  /* Counts per channel come from one full fetch so the rail is accurate
     even though the feed itself is filtered. */
  let counts: Record<string, number> = {};
  if (supabase) {
    const { data: allRows } = await supabase
      .from("posts")
      .select("category")
      .eq("status", "published");
    counts = (allRows ?? []).reduce<Record<string, number>>((acc, row) => {
      acc[row.category as string] = (acc[row.category as string] ?? 0) + 1;
      return acc;
    }, {});
  }

  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);

  const channels: CommunityChannel[] = [
    { key: "all", label: "All posts", count: total },
    ...COMMUNITY_CATEGORIES.map((item) => ({
      key: item.key,
      label: item.label,
      count: counts[item.key] ?? 0,
    })),
  ];

  const activeChannel =
    channels.find((channel) => channel.key === category) ?? channels[0];

  const messages: CommunityMessage[] = posts.map((post) => ({
    id: post.id,
    title: post.title,
    excerpt: truncate(post.body, 200),
    category: post.category,
    categoryLabel: communityCategoryLabel(post.category),
    votes: post.vote_count,
    comments: post.comment_count,
    time: formatRelative(post.created_at),
    tags: post.tags ?? [],
    author: {
      name: post.profiles?.full_name || post.profiles?.username || "SYNTRIX member",
      username: post.profiles?.username ?? "",
      avatarUrl: post.profiles?.avatar_url ?? null,
    },
  }));

  const activeMembers: CommunityMember[] = members.map((member) => ({
    username: member.username,
    name: member.full_name || member.username,
    avatarUrl: member.avatar_url ?? null,
  }));

  const newPostHref = session ? "/community/new" : "/login?next=/community/new";

  return (
    <>
      <div className="page-header">
        <Container className="flex flex-wrap items-end justify-between gap-2 py-4 sm:py-6">
          <div>
            <p className="eyebrow">Community</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              Community discussions
            </h1>
            <p className="mt-1 hidden text-sm leading-6 text-slate-600 sm:block">
              Questions, project showcases and research conversations — organised by
              channel.
            </p>
          </div>
          <p className="text-xs text-slate-500">
            {total} post{total === 1 ? "" : "s"} · {activeMembers.length} active members
          </p>
        </Container>
      </div>

      {!supabase ? (
        <Container className="py-8">
          <ConfigNotice service="Supabase database" />
        </Container>
      ) : (
        <CommunityShell
          channels={channels}
          messages={messages}
          activeChannel={activeChannel}
          activeChannelKey={activeChannel.key}
          members={activeMembers}
          signedIn={Boolean(session)}
          newPostHref={newPostHref}
        />
      )}
    </>
  );
}
