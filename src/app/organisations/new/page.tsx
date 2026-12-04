import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { OrganisationForm } from "./organisation-form";

export const metadata: Metadata = { title: "Verify your organisation" };

export const dynamic = "force-dynamic";

export default async function NewOrganisationPage() {
  await requireSession();
  return (
    <>
      <PageHeader
        title="Submit your organisation for verification"
        description="Verification confirms the organisation exists and the submitter represents it. It is not an endorsement."
      />
      <Container className="py-8">
        <div className="max-w-2xl">
          <OrganisationForm />
        </div>
      </Container>
    </>
  );
}
