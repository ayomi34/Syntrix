import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Github } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Markdown } from "@/components/shared/markdown";
import { ReportButton } from "@/components/shared/report-button";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { getInitials } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import type { Profile, Project } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Project" };
  const { data } = await supabase
    .from("projects")
    .select("title, summary")
    .eq("slug", params.slug)
    .single();
  return data ? { title: data.title, description: data.summary } : { title: "Project" };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: { slug: string };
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
    .from("projects")
    .select("*, profiles(username, full_name, avatar_url, professional_title)")
    .eq("slug", params.slug)
    .single();

  const project = data as
    | (Project & { profiles: Pick<Profile, "username" | "full_name" | "avatar_url" | "professional_title"> | null })
    | null;
  if (!project) notFound();

  const isOwner = session?.profile.id === project.owner_id;
  const canView =
    (project.visibility === "public" && project.status === "published") ||
    isOwner ||
    ["admin", "super_admin"].includes(session?.profile.role ?? "");
  if (!canView) notFound();

  return (
    <>
      <div className="page-header">
        <Container className="py-8">
          <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
            <Link href="/projects" className="hover:text-emerald-700">
              Projects
            </Link>{" "}
            / {project.title}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={project.status === "published" ? "default" : "muted"}>
              {project.status === "published" ? "Published" : project.status}
            </Badge>
            {project.visibility === "private" ? (
              <Badge variant="outline">Private</Badge>
            ) : null}
            {project.tags.map((tag) => (
              <Link key={tag} href={`/projects?tag=${encodeURIComponent(tag)}`}>
                <Badge variant="muted">{tag}</Badge>
              </Link>
            ))}
          </div>
          <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {project.title}
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-7 text-slate-600">
            {project.summary}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <Avatar className="h-9 w-9">
                <AvatarImage src={project.profiles?.avatar_url ?? undefined} alt="" />
                <AvatarFallback>
                  {getInitials(project.profiles?.full_name ?? project.profiles?.username ?? "SY")}
                </AvatarFallback>
              </Avatar>
              <div>
                <Link
                  href={`/people/${project.profiles?.username ?? ""}`}
                  className="text-sm font-medium text-slate-900 hover:text-emerald-700"
                >
                  {project.profiles?.full_name || project.profiles?.username}
                </Link>
                <div className="text-xs text-slate-500">
                  {project.profiles?.professional_title ?? "SYNTRIX member"} ·{" "}
                  {formatDate(project.created_at)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {project.repo_url ? (
                <a
                  href={project.repo_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Github className="h-4 w-4" />
                  Code
                </a>
              ) : null}
              {project.demo_url ? (
                <a
                  href={project.demo_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-secondary"
                >
                  <ExternalLink className="h-4 w-4" />
                  Live demo
                </a>
              ) : null}
              <ReportButton entityType="project" entityId={project.id} />
            </div>
          </div>
        </Container>
      </div>

      <Container className="py-8">
        <div className="max-w-3xl">
          {project.description ? (
            <Markdown content={project.description} className="md-body" />
          ) : (
            <p className="text-sm text-slate-500">
              The author has not added a long description yet.
            </p>
          )}
          {isOwner ? (
            <div className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              This is your project. Manage visibility and details from{" "}
              <Link href="/dashboard/projects" className="font-medium text-emerald-700 hover:underline">
                your dashboard
              </Link>
              .
            </div>
          ) : null}
        </div>
      </Container>
    </>
  );
}
