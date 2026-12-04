import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About SYNTRIX",
  description:
    "SYNTRIX is Nigeria's data science, AI and research ecosystem, where data meets discovery.",
};

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="About SYNTRIX"
        description="Nigeria's data science, AI and research platform."
      />
      <Container className="py-8">
        <div className="max-w-2xl space-y-8 text-[15px] leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-slate-900">The mission</h2>
            <p className="mt-3">
              Nigerian data and Nigerian talent rarely meet in one place. SYNTRIX
              exists to close that gap: analysts, researchers, students and
              institutions can find attributed data, compete on real problems, learn
              and publish work they can defend.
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
                <strong>Real problems.</strong> Competitions address genuine national
                challenges, from food prices to flood risk and school performance.
              </li>
              <li>
                <strong>Verified trust.</strong> Organisations complete a verification
                workflow before displaying the verified badge. Verification is
                identity review. It is not a partnership or endorsement.
              </li>
              <li>
                <strong>Earned credentials.</strong> Certificates are issued only on
                real completion records and are verifiable by unique codes.
              </li>
              <li>
                <strong>Mobile first access.</strong> Built to work beautifully on
                Android phones, tablets and desktops on affordable data budgets.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">Built for Nigeria, open to the world</h2>
            <p className="mt-3">
              Naira pricing, the +234 phone format, DD/MM/YYYY dates, Africa/Lagos
              time and all 36 states plus the FCT. Members from every country are
              welcome.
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
            </div>
          </section>
        </div>
      </Container>
    </>
  );
}
