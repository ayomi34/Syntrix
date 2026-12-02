import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms governing use of the SYNTRIX platform.",
};

export default function TermsPage() {
  return (
    <>
      <PageHeader
        title="Terms of use"
        description="Last updated: 02/12/2026. By using SYNTRIX you agree to these terms."
      />
      <Container className="py-10">
        <div className="max-w-3xl space-y-8 text-[15px] leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-slate-900">1. The service</h2>
            <p className="mt-3">
              SYNTRIX provides a data science, AI and research platform: a dataset
              repository, competitions, learning resources, community features,
              project portfolios and organisational tools. Core access for
              individuals is free. Features marked as planned or not activated are
              not currently offered.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">2. Your account</h2>
            <p className="mt-3">
              You are responsible for your account credentials and for activity under
              your account. Provide accurate registration information — especially
              for organisation verification, where misrepresentation may lead to
              suspension. You must be at least 16, or use SYNTRIX through an
              institution with appropriate consent.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">3. Acceptable use</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>Do not upload data you have no right to share.</li>
              <li>
                Do not publish personal, confidential or identifying information,
                including individual examination results.
              </li>
              <li>
                Do not fabricate datasets, results, credentials or institutional
                affiliations.
              </li>
              <li>
                Do not attempt to game competitions (multiple accounts, collusion
                beyond team rules, or unauthorised access to reference data).
              </li>
              <li>Do not abuse the platform, its members or its infrastructure.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">4. Your content</h2>
            <p className="mt-3">
              You keep ownership of content you upload. By publishing it on SYNTRIX
              you grant the platform a licence to host, display and distribute it to
              provide the service. Datasets must carry accurate licence and source
              information; readers must honour the stated licence. SYNTRIX may remove
              content that violates these terms or the law.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">5. Competitions</h2>
            <p className="mt-3">
              Competition rules are set by organisers and published on each
              competition page. Scores are computed by the automated evaluation
              engine against hidden reference data; the engine&apos;s validated
              output is final for leaderboards unless an organiser announces
              otherwise within the published rules. Prizes, if any, are the
              organiser&apos;s responsibility as stated on the competition page.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">6. Certificates and credentials</h2>
            <p className="mt-3">
              SYNTRIX certificates verify course completion on this platform. They
              are not academic degrees, professional licences or accreditation from
              any examining body. Certificate verification codes confirm issuance
              records only.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">7. Organisations and verification</h2>
            <p className="mt-3">
              The verified badge confirms identity review of an organisation and its
              authorised representative. It does not indicate partnership,
              sponsorship or endorsement by SYNTRIX. Organisations are responsible
              for their competitions, datasets and communications.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">8. Disclaimers and liability</h2>
            <p className="mt-3">
              The platform is provided &quot;as is&quot;. Dataset entries link to
              third-party publishers whose data we do not control; always verify
              important figures against the original source. To the extent permitted
              by law, SYNTRIX is not liable for indirect losses arising from use of
              the platform or third-party data.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">9. Suspension and termination</h2>
            <p className="mt-3">
              We may restrict or close accounts that break these terms, harm other
              members or expose the platform to legal risk. Where appropriate we
              will give notice and a chance to respond.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">10. Governing law</h2>
            <p className="mt-3">
              These terms are governed by the laws of the Federal Republic of
              Nigeria, including the Nigeria Data Protection Act 2023. Disputes will
              first be addressed through good-faith discussion.
            </p>
          </section>
        </div>
      </Container>
    </>
  );
}
