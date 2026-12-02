import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectForm } from "./project-form";

export const metadata: Metadata = { title: "Publish a project" };

export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  await requireSession();
  return (
    <>
      <PageHeader
        title="Publish a project"
        description="Show the community what you can build. Honest descriptions only — recruiters and collaborators value accuracy over hype."
      />
      <Container className="py-10">
        <div className="max-w-2xl">
          <ProjectForm />
        </div>
      </Container>
    </>
  );
}
