import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { PostForm } from "./post-form";

export const metadata: Metadata = { title: "New post" };

export const dynamic = "force-dynamic";

export default async function NewPostPage() {
  await requireSession();
  return (
    <>
      <PageHeader
        title="Create a post"
        description="Questions with context get better answers. Projects with methods get better feedback."
      />
      <Container className="py-10">
        <div className="max-w-2xl">
          <PostForm />
        </div>
      </Container>
    </>
  );
}
