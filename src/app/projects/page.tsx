import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfigNotice } from "@/components/shared/config-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { getInitials, truncate } from "@/lib/utils";
import type { Project, Profile } from "@/lib/types";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Data science, AI and research projects published by the SYNTRIX community.",
};

export const dynamic = "force-dynamic";

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: { tag?: string };
}) {
  const supabase = createClient();
  const session = await getSessionContext();

  let projects: (Project & { profiles: Pick<Profile, "username" | "full_name" | "avatar_url"> | null })[] = [];
  if (supabase) {
    let query = supabase
      .from("projects")
      .select("*, profiles(username, full_name, avatar_url)", { count: "exact" })
      .eq("status", "published")
      .eq("visibility", "public")
      .order("created_at", { ascending: false })
      .limit(24);
    if (searchParams.tag) query = query.contains("tags", [searchParams.tag]);
    const { data } = await query;
    projects = (data ?? []) as typeof projects;
  }

  return (
    <>
      <PageHeader
        title="Community projects"
        description="Analysis projects, models and research from the SYNTRIX community. Publish your work to build a portfolio that stands out to recruiters and collaborators."
        actions={
          <Button asChild>
            <Link href={session ? "/projects/new" : "/login?next=/projects/new"}>
              <Plus className="h-4 w-4" />
              Publish a project
            </Link>
          </Button>
        }
      />
      <Container className="py-8">
        {!supabase ? (
          <ConfigNotice service="Supabase database" />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No published projects yet"
            description="Be the first to publish. Projects can include analysis notebooks, dashboards, models or research write-ups with links to code and demos."
            action={
              <Button asChild>
                <Link href="/projects/new">Publish a project</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <article
                key={project.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-card p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-card-hover"
              >
                <h3 className="text-[15px] font-semibold text-slate-900">
                  <Link href={`/projects/${project.slug}`} className="hover:text-emerald-700">
                    {project.title}
                  </Link>
                </h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">
                  {truncate(project.summary, 130)}
                </p>
                {project.tags.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {project.tags.slice(0, 4).map((tag) => (
                      <Link key={tag} href={`/projects?tag=${encodeURIComponent(tag)}`}>
                        <Badge variant="muted">{tag}</Badge>
                      </Link>
                    ))}
                  </div>
                ) : null}
                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <Avatar className="h-7 w-7">
                    <AvatarImage src={project.profiles?.avatar_url ?? undefined} alt="" />
                    <AvatarFallback className="text-[10px]">
                      {getInitials(project.profiles?.full_name ?? project.profiles?.username ?? "SY")}
                    </AvatarFallback>
                  </Avatar>
                  <Link
                    href={`/people/${project.profiles?.username ?? ""}`}
                    className="text-xs text-slate-600 hover:text-emerald-700"
                  >
                    {project.profiles?.full_name || project.profiles?.username}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </Container>
    </>
  );
}
