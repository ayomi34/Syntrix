import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/layout/container";
import { createClient } from "@/lib/supabase/server";
import type { AiReport } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const supabase = createClient();
  if (!supabase) return { title: "Shared report" };
  const { data } = await supabase
    .from("ai_reports")
    .select("title")
    .eq("share_token", params.token)
    .eq("is_public", true)
    .maybeSingle();
  return { title: data?.title ?? "Shared report" };
}

export default async function SharedReportPage({ params }: { params: { token: string } }) {
  const supabase = createClient();
  if (!supabase) notFound();

  // RLS exposes only reports whose owner published them with this token.
  const { data } = await supabase
    .from("ai_reports")
    .select("*")
    .eq("share_token", params.token)
    .eq("is_public", true)
    .maybeSingle();

  if (!data) notFound();
  const report = data as AiReport;

  return (
    <Container className="py-10">
      <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">SYNTRIX AI Lab · shared report</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{report.title}</h1>
        <p className="mt-1 text-xs text-slate-500">
          Version {report.version} · updated {new Date(report.updated_at).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}
        </p>

        {report.summary ? (
          <section className="mt-6 rounded-xl bg-emerald-50/70 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Summary</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{report.summary}</p>
          </section>
        ) : null}

        <div className="mt-6 space-y-6">
          {report.sections.map((section, index) => (
            <section key={`${section.heading}-${index}`}>
              <h2 className="text-base font-semibold text-slate-900">{section.heading}</h2>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-slate-700">{section.body}</p>
            </section>
          ))}
        </div>

        <footer className="mt-8 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <p>
            Generated from computed analysis in SYNTRIX AI Lab. Figures come from the author&apos;s dataset; verify before
            citing.{" "}
            <Link href="/ai-lab" className="font-medium text-emerald-700 hover:underline">
              Open the AI Lab
            </Link>
            .
          </p>
        </footer>
      </article>
    </Container>
  );
}
