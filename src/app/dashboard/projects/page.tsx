import type { Metadata } from "next";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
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

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My projects</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Portfolio projects demonstrate your skills to recruiters and collaborators.
          </p>
        </div>
        <Button asChild>
          <Link href="/projects/new">
            <Plus className="h-4 w-4" />
            New project
          </Link>
        </Button>
      </div>

      <div className="mt-6">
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
          <div className="grid gap-4 sm:grid-cols-2">
            {projects.map((project) => (
              <article
                key={project.id}
                className="rounded-xl border border-slate-200 bg-white shadow-card p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={project.status === "published" ? "default" : "muted"}>
                    {project.status === "published" ? "Published" : project.status}
                  </Badge>
                  <Badge variant="outline">
                    {project.visibility === "public" ? "Public" : "Private"}
                  </Badge>
                </div>
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  <Link href={`/projects/${project.slug}`} className="hover:text-emerald-700">
                    {project.title}
                  </Link>
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">{project.summary}</p>
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span>Created {formatDate(project.created_at)}</span>
                  <Link
                    href={`/projects/${project.slug}`}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    Manage
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
