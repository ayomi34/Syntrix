import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { AlertTriangle, Award, ShieldCheck } from "lucide-react";
import { Container } from "@/components/layout/container";
import { LogoMark } from "@/components/layout/logo";
import { Badge } from "@/components/ui/badge";
import { ConfigNotice } from "@/components/shared/config-notice";
import { CertificateActions } from "./certificate-actions";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { absoluteUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { code: string };
}): Promise<Metadata> {
  return { title: `Certificate ${params.code.toUpperCase()}` };
}

type CertificateRow = {
  code: string;
  title: string;
  issued_at: string;
  status: "active" | "revoked";
  revoked_at: string | null;
  profiles: { full_name: string; username: string } | null;
  courses: {
    title: string;
    level: string;
    profiles: { full_name: string; professional_title: string | null } | null;
  } | null;
};

export default async function CertificatePage({ params }: { params: { code: string } }) {
  const supabase = createClient();
  if (!supabase) {
    return (
      <Container className="py-12">
        <ConfigNotice service="Supabase database" />
      </Container>
    );
  }

  const code = params.code.toUpperCase();
  const { data } = await supabase
    .from("certificates")
    .select("*, profiles(full_name, username), courses(title, level, profiles:instructor_id(full_name, professional_title))")
    .eq("code", code)
    .maybeSingle();

  const certificate = data as CertificateRow | null;
  if (!certificate) notFound();

  // Prefer the request origin so a QR code printed from production points at
  // production, even if NEXT_PUBLIC_SITE_URL is not set on the deployment.
  const requestHeaders = headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto") ?? "https";
  const verificationUrl =
    host && !host.startsWith("localhost") && !host.startsWith("127.0.0.1")
      ? `${proto}://${host}/certificates/${certificate.code}`
      : absoluteUrl(`/certificates/${certificate.code}`);
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    margin: 1,
    width: 320,
    color: { dark: "#065f46", light: "#ffffff" },
  }).catch(() => null);

  const studentName = certificate.profiles?.full_name || certificate.profiles?.username || "SYNTRIX learner";
  const courseTitle = certificate.courses?.title ?? certificate.title;
  const instructorName = certificate.courses?.profiles?.full_name ?? null;
  const revoked = certificate.status === "revoked";

  return (
    <Container className="py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Certificate verification</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Issued by SYNTRIX after a passing graded assessment and every lesson complete. Anyone can
              verify it by code or QR.
            </p>
          </div>
          <CertificateActions
            code={certificate.code}
            studentName={studentName}
            courseTitle={courseTitle}
            instructorName={instructorName}
            issuedAt={formatDate(certificate.issued_at)}
            verificationUrl={verificationUrl}
            qrDataUrl={qrDataUrl}
          />
        </div>

        {revoked ? (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 print:hidden">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <p className="text-sm text-rose-900">
              This certificate was revoked{certificate.revoked_at ? ` on ${formatDate(certificate.revoked_at)}` : ""} by
              SYNTRIX administration and is no longer valid.
            </p>
          </div>
        ) : null}

        <div className="rounded-xl border-4 border-emerald-600 bg-white p-6 text-center shadow-sm sm:p-10">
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

          <p className="mt-8 text-sm uppercase tracking-[0.3em] text-slate-400">Certificate of Completion</p>
          <p className="mt-4 text-sm text-slate-500">This certifies that</p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{studentName}</h2>
          <p className="mt-4 text-sm text-slate-500">has successfully completed</p>
          <h3 className="mt-2 text-lg font-semibold text-emerald-700 sm:text-xl">{courseTitle}</h3>
          {certificate.courses?.level ? (
            <Badge variant="muted" className="mt-3">
              {certificate.courses.level.charAt(0).toUpperCase() + certificate.courses.level.slice(1)} level
            </Badge>
          ) : null}

          <div className="mx-auto mt-8 flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <div className="grid flex-1 grid-cols-2 gap-4 text-left">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-400">Issued</div>
                <div className="mt-1 text-sm font-medium text-slate-900">{formatDate(certificate.issued_at)}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-400">Verification code</div>
                <div className="mt-1 font-mono text-sm font-medium text-slate-900">{certificate.code}</div>
              </div>
              <div className="col-span-2">
                <div className="text-xs uppercase tracking-wide text-slate-400">Instructor</div>
                <div className="mt-1 text-sm font-medium text-slate-900">
                  {instructorName ?? "SYNTRIX faculty"}
                  {certificate.courses?.profiles?.professional_title
                    ? ` · ${certificate.courses.profiles.professional_title}`
                    : ""}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-xs uppercase tracking-wide text-slate-400">Status</div>
                <div className="mt-1">
                  {revoked ? (
                    <Badge variant="warning">Revoked</Badge>
                  ) : (
                    <Badge variant="default">Active</Badge>
                  )}
                </div>
              </div>
            </div>

            {qrDataUrl ? (
              <div className="shrink-0 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt="QR code linking to this certificate" className="h-32 w-32" />
                <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">Scan to verify</p>
              </div>
            ) : null}
          </div>

          <div className="mx-auto mt-8 flex max-w-md items-start gap-2 rounded-lg bg-emerald-50 p-4 text-left">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p className="text-xs leading-5 text-emerald-800">
              Validate this certificate at{" "}
              <span className="break-all font-mono">{verificationUrl}</span>. Certificates are issued only
              after every lesson is complete and a graded final assessment is passed. SYNTRIX certificates
              are not academic degrees and confer no accreditation beyond the platform.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center gap-2 text-center print:hidden">
          <Link href="/certificates" className="text-sm font-medium text-emerald-700 hover:underline">
            Verify another certificate
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Award className="h-3.5 w-3.5" /> Issued by SYNTRIX — Where Data Meets Discovery
          </span>
        </div>
      </div>
    </Container>
  );
}
