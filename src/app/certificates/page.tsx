import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Search } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Certificate verification",
  description: "Verify a SYNTRIX certificate by its unique code. Every certificate is issued from a real, passed assessment.",
};

export const dynamic = "force-dynamic";

export default async function CertificatesIndexPage({
  searchParams,
}: {
  searchParams: { code?: string };
}) {
  const submitted = searchParams.code?.trim().toUpperCase();
  if (submitted) redirect(`/certificates/${encodeURIComponent(submitted)}`);

  const supabase = createClient();
  const session = await getSessionContext();

  let mine: { code: string; title: string; issued_at: string; status: string }[] = [];
  if (supabase && session) {
    const { data } = await supabase
      .from("certificates")
      .select("code, title, issued_at, status")
      .eq("profile_id", session.profile.id)
      .order("issued_at", { ascending: false });
    mine = (data ?? []) as typeof mine;
  }

  return (
    <>
      <PageHeader
        title="Verify a certificate"
        description="Enter the verification code printed on a SYNTRIX certificate, or scan its QR code. The public record shows who earned it, for which course, and whether it is still active."
      />
      <Container className="py-8">
        <div className="grid gap-6 lg:grid-cols-2">
          <form action="/certificates" method="get" className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
            <label htmlFor="code" className="text-sm font-medium text-slate-800">
              Certificate code
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Twelve characters, printed under “Verification code”.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="code"
                  name="code"
                  required
                  placeholder="e.g. 4KD9XQ2M7PLR"
                  className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 font-mono text-sm uppercase outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <Button type="submit">Verify</Button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Award className="h-4 w-4 text-emerald-600" />
              Your certificates
            </h2>
            {!session ? (
              <p className="mt-2 text-sm text-slate-500">
                <Link href="/login" className="font-medium text-emerald-700 hover:underline">
                  Sign in
                </Link>{" "}
                to see the certificates you have earned.
              </p>
            ) : mine.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  icon={Award}
                  title="No certificates yet"
                  description="Pass a course assessment and your certificate will appear here with its verification code."
                  action={
                    <Button asChild variant="outline" size="sm">
                      <Link href="/learning">Browse courses</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="mt-3 space-y-1">
                {mine.map((certificate) => (
                  <li key={certificate.code}>
                    <Link
                      href={`/certificates/${certificate.code}`}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-800">{certificate.title}</span>
                        <span className="block text-xs text-slate-500">
                          {formatDate(certificate.issued_at)} ·{" "}
                          <span className="font-mono">{certificate.code}</span>
                        </span>
                      </span>
                      {certificate.status === "revoked" ? (
                        <span className="shrink-0 text-[11px] font-medium text-rose-700">Revoked</span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Container>
    </>
  );
}
