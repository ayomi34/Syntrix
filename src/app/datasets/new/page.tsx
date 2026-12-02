import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { DatasetUploadForm } from "./upload-form";

export const metadata: Metadata = {
  title: "Upload a dataset",
};

export const dynamic = "force-dynamic";

export default async function NewDatasetPage() {
  await requireSession();
  return (
    <>
      <PageHeader
        title="Upload a dataset"
        description="Share data you have the right to distribute. Provide honest attribution, licence and quality information — moderators review every upload before it appears publicly."
      />
      <Container className="py-10">
        <div className="max-w-3xl">
          <DatasetUploadForm />
        </div>
      </Container>
    </>
  );
}
