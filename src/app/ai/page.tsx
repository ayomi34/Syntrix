import type { Metadata } from "next";
import { getSessionContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AI_DAILY_REQUEST_LIMIT } from "@/lib/constants";
import { AiChat } from "./ai-chat";

export const metadata: Metadata = {
  title: "SYNTRIX AI Assistant",
  description:
    "SYNTRIX AI assistant: practical guidance on data cleaning, Python, SQL, statistics, machine learning and Nigerian research methodology.",
};

export const dynamic = "force-dynamic";

export default async function AiPage() {
  const session = await getSessionContext();
  const supabase = createClient();

  let usedToday = 0;
  if (supabase && session) {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const { count } = await supabase
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", session.user.id)
      .gte("created_at", startOfDay.toISOString());
    usedToday = count ?? 0;
  }

  // The assistant is a full-height workspace: its own chats rail and composer
  // replace the page banner, so nothing competes with the conversation.
  return (
    <AiChat
      signedIn={Boolean(session)}
      username={session?.profile.username ?? null}
      initialUsed={usedToday}
      dailyLimit={AI_DAILY_REQUEST_LIMIT}
    />
  );
}
