import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, FolderKanban, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { AccountStat } from "@/components/dashboard/account-stat";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatNumber } from "@/lib/format";
import type { Project } from "@/lib/types";

export const metadata: Metadata = { title: "My projects" };

export const dynamic = "force-dynamic";

export default async function MyProjectsPage() {
  const session = await requireSession();
  const supabase = createClient();
  const { data } = await supabase!
    .from("projects")
    .select("*")
    .eq("owner_id", session.profile.id)
    .order("created_at", { ascending: false });
  const projects = (data ?? []) as Project[];

  const published = projects.filter((p) => p.status === "published").length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Your work"
        title="My projects"
        description="Portfolio projects demonstrate your skills to recruiters, collaborators and the wider community."
        actions={
          <Button asChild size="sm" className="w-full sm:w-auto">
            <Link href="/projects/new">
              <Plus className="h-4 w-4" />
              New project
            </Link>
          </Button>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Publish an analysis, model or research project. Projects appear on your public profile and in the community showcase."
          action={
            <Button asChild>
              <Link href="/projects/new">Create your first project</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:gap-3">
            <AccountStat
              label="Projects"
              value={formatNumber(projects.length)}
              icon={FolderKanban}
            />
            <AccountStat
              label="Published"
              value={formatNumber(published)}
              icon={CheckCircle2}
            />
          </div>

          <AccountPanel
            title="Portfolio"
            description={`${projects.length} project${projects.length === 1 ? "" : "s"} on your account.`}
            icon={<FolderKanban className="h-4 w-4 text-emerald-600" />}
          >
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {projects.map((project) => (
                <li key={project.id}>
                  <article className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 transition-all duration-150 hover:border-emerald-300 hover:shadow-card-hover">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={project.status === "published" ? "default" : "muted"}>
                        {project.status === "published" ? "Published" : project.status}
                      </Badge>
                      <Badge variant="outline">
                        {project.visibility === "public" ? "Public" : "Private"}
                      </Badge>
                    </div>
                    <h2 className="mt-3 text-base font-semibold text-slate-900">
                      <Link
                        href={`/projects/${project.slug}`}
                        className="hover:text-emerald-700"
                      >
                        {project.title}
                      </Link>
                    </h2>
                    <p className="mt-1.5 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">
                      {project.summary}
                    </p>
                    {(project.tags ?? []).length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {(project.tags ?? []).slice(0, 4).map((tag: string) => (
                          <Badge key={tag} variant="muted">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span>Created {formatDate(project.created_at)}</span>
                      <Link
                        href={`/projects/${project.slug}`}
                        className="font-medium text-emerald-700 hover:underline"
                      >
                        Manage
                      </Link>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </AccountPanel>
        </>
      )}
    </div>
  );
}
