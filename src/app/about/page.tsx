import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About SYNTRIX",
  description:
    "SYNTRIX is Nigeria's data science, AI and research ecosystem — where data meets discovery.",
};

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="About SYNTRIX"
        description="Where Data Meets Discovery."
      />
      <Container className="py-10">
        <div className="max-w-3xl space-y-8 text-[15px] leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-slate-900">The mission</h2>
            <p className="mt-3">
              Nigeria produces enormous amounts of data — official statistics,
              research surveys, administrative records, market prices, sensor
              readings — and enormous amounts of talent. Too often the two never
              meet. SYNTRIX exists to close that gap: a serious platform where
              Nigerian analysts, data scientists, AI developers, students,
              researchers, lecturers, startups and institutions can access data,
              compete on real problems, learn, collaborate and demonstrate what
              they can do.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">What we stand for</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong>Honest data.</strong> Every dataset on SYNTRIX carries source
                attribution, licence and quality notes. We never fabricate
                statistics, competition results or platform metrics.
              </li>
              <li>
                <strong>Real problems.</strong> Competitions address genuine Nigerian
                challenges — food prices, inflation, flood risk, school performance,
                electricity demand and more.
              </li>
              <li>
                <strong>Verified trust.</strong> Organisations complete a verification
                workflow before displaying the verified badge. Verification is
                identity review, never a claimed partnership or endorsement.
              </li>
              <li>
                <strong>Earned credentials.</strong> Certificates are issued only on
                real completion records and are verifiable by unique codes.
              </li>
              <li>
                <strong>Mobile-first access.</strong> Built to work beautifully on
                Android phones, tablets and desktops on affordable data budgets.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">Built for Nigeria, open to the world</h2>
            <p className="mt-3">
              SYNTRIX defaults to Nigerian conventions — Naira pricing, +234 phone
              format, DD/MM/YYYY dates, Africa/Lagos time and all 36 states plus the
              FCT — while welcoming members from every African country and beyond.
              The plan is simple: prove value at home, then carry the model across
              the continent.
            </p>
          </section>

          <section id="data-attribution" className="scroll-mt-24">
            <h2 className="text-lg font-semibold text-slate-900">Data responsibility</h2>
            <p className="mt-3">
              We respect copyright, licensing and the Nigeria Data Protection Act
              2023. Dataset entries link to their original publishers and users must
              honour each publisher&apos;s terms. Personal data is never published
              in datasets or shown publicly on profiles without a clear basis.
            </p>
          </section>

          <section id="contact" className="scroll-mt-24">
            <h2 className="text-lg font-semibold text-slate-900">Get involved</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/signup">Join SYNTRIX free</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/organisations/new">Verify your organisation</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/datasets">Explore the repository</Link>
              </Button>
            </div>
          </section>
        </div>
      </Container>
    </>
  );
}
