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
        description="Verification confirms that an organisation exists and that the submitter is authorised to represent it on SYNTRIX. It does not imply partnership with or endorsement by SYNTRIX."
      />
      <Container className="py-10">
        <div className="max-w-2xl">
          <OrganisationForm />
        </div>
      </Container>
    </>
  );
}
