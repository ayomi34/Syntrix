import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, ShieldCheck } from "lucide-react";
import { Container } from "@/components/layout/container";
import { LogoMark } from "@/components/layout/logo";
import { Badge } from "@/components/ui/badge";
import { ConfigNotice } from "@/components/shared/config-notice";
import { PrintCertificateButton } from "./print-button";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Certificate verification" };

export const dynamic = "force-dynamic";

export default async function CertificatePage({
  params,
}: {
  params: { code: string };
}) {
  const supabase = createClient();
  if (!supabase) {
    return (
      <Container className="py-12">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const { data } = await supabase
    .from("certificates")
    .select("*, profiles(full_name, username), courses(title, level)")
    .eq("code", params.code.toUpperCase())
    .single();

  const certificate = data as
    | {
        code: string;
        title: string;
        issued_at: string;
        profiles: { full_name: string; username: string } | null;
        courses: { title: string; level: string } | null;
      }
    | null;
  if (!certificate) notFound();

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between print:hidden">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Certificate verification
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              This certificate was issued by SYNTRIX after a passing graded
              assessment and can be independently verified by its code.
            </p>
          </div>
          <PrintCertificateButton />
        </div>

        <div className="rounded-xl border-4 border-emerald-600 bg-white p-10 text-center shadow-sm">
          <div className="flex items-center justify-center gap-2.5">
            <LogoMark className="h-10 w-10" />
            <div className="text-left leading-tight">
              <div className="text-lg font-bold text-slate-900">SYNTRIX</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-emerald-700">
                Where Data Meets Discovery
              </div>
            </div>
          </div>

          <div className="mx-auto mt-8 h-px w-24 bg-emerald-200" />

          <p className="mt-8 text-sm uppercase tracking-[0.3em] text-slate-400">
            Certificate of Completion
          </p>
          <p className="mt-4 text-sm text-slate-500">This certifies that</p>
          <h2 className="mt-2 text-3xl font-bold text-slate-900">
            {certificate.profiles?.full_name || certificate.profiles?.username}
          </h2>
          <p className="mt-4 text-sm text-slate-500">has successfully completed</p>
          <h3 className="mt-2 text-xl font-semibold text-emerald-700">
            {certificate.courses?.title ?? certificate.title}
          </h3>
          {certificate.courses?.level ? (
            <Badge variant="muted" className="mt-3">
              {certificate.courses.level.charAt(0).toUpperCase() +
                certificate.courses.level.slice(1)}{" "}
              level
            </Badge>
          ) : null}

          <div className="mx-auto mt-10 grid max-w-md grid-cols-2 gap-6 text-left">
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-400">
                Issued
              </div>
              <div className="mt-1 text-sm font-medium text-slate-900">
                {formatDate(certificate.issued_at)}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-400">
                Verification code
              </div>
              <div className="mt-1 font-mono text-sm font-medium text-slate-900">
                {certificate.code}
              </div>
            </div>
          </div>

          <div className="mx-auto mt-10 flex max-w-md items-start gap-2 rounded-lg bg-emerald-50 p-4 text-left">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p className="text-xs leading-5 text-emerald-800">
              Validate this certificate at{" "}
              <span className="font-mono">
                /certificates/{certificate.code}
              </span>
              . Certificates are issued only after every lesson is complete and a
              graded final assessment is passed. SYNTRIX certificates are not
              academic degrees and confer no accreditation beyond the platform.
            </p>
          </div>
        </div>

        <div className="mt-6 text-center print:hidden">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-emerald-700 hover:underline">
            <Award className="h-4 w-4" />
            Issued by SYNTRIX — Where Data Meets Discovery
          </Link>
        </div>
      </div>
    </Container>
  );
}
