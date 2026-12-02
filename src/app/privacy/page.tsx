import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How SYNTRIX collects, uses and protects personal data under the Nigeria Data Protection Act 2023.",
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        title="Privacy policy"
        description="Last updated: 02/12/2026. This policy explains how SYNTRIX handles personal data, with reference to the Nigeria Data Protection Act (NDPA) 2023 and applicable law."
      />
      <Container className="py-10">
        <div className="max-w-3xl space-y-8 text-[15px] leading-7 text-slate-700">
          <section>
            <h2 className="text-lg font-semibold text-slate-900">1. Who we are</h2>
            <p className="mt-3">
              SYNTRIX is an independent technology platform for data science, AI and
              research. For data protection purposes, SYNTRIX acts as the data
              controller for personal data processed on the platform.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">2. Data we collect</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong>Account data:</strong> name, username, email address,
                password (stored in hashed form by our authentication provider).
              </li>
              <li>
                <strong>Profile data you provide:</strong> professional title,
                institution, country, state, city, phone number, skills, interests,
                bio and website.
              </li>
              <li>
                <strong>Platform activity:</strong> datasets uploaded, competition
                participation and submissions, course progress, posts and comments.
              </li>
              <li>
                <strong>Technical data:</strong> request logs used for security, rate
                limiting and abuse prevention.
              </li>
            </ul>
            <p className="mt-3">
              Phone numbers and email addresses are never shown on public profiles.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">3. Why we process it</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>To provide the service you signed up for (contract basis).</li>
              <li>To run competitions fairly, including scoring and leaderboards.</li>
              <li>To verify organisations and moderate content (legitimate interest).</li>
              <li>To keep the platform secure and prevent abuse (legitimate interest).</li>
              <li>To send service notifications about your account and activity.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">4. Datasets and personal data</h2>
            <p className="mt-3">
              Uploaders must not publish personal data in datasets without a lawful
              basis. Examination results of identified individuals, contact lists and
              similar personal records are prohibited. Reports of personal data in
              datasets are reviewed by moderators with priority under the NDPA.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">5. Sharing and processors</h2>
            <p className="mt-3">
              Platform infrastructure runs on established providers (for example
              Supabase for database and authentication, Vercel for hosting, and
              OpenRouter for optional AI features). These providers process data only
              to deliver the service. We do not sell personal data.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">6. Your rights</h2>
            <p className="mt-3">
              Under the NDPA 2023 you may request access to your personal data,
              correction, deletion, portability, and object to or restrict certain
              processing. You may also withdraw consent where processing is
              consent-based. To exercise these rights, use the contact route below or
              the settings page of your account. You may also lodge a complaint with
              the Nigeria Data Protection Commission (NDPC).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">7. Retention and security</h2>
            <p className="mt-3">
              We keep account data while your account is active and for a reasonable
              period afterwards where required for security, dispute resolution or
              legal obligations. Security measures include row-level database
              authorisation, encrypted transport, protected service credentials and
              audit logging of privileged actions. No system is perfectly secure; we
              act promptly on reported vulnerabilities.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">8. Cookies</h2>
            <p className="mt-3">
              SYNTRIX uses only the session cookies required for sign-in and core
              functionality. We do not run third-party advertising trackers.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">9. Children</h2>
            <p className="mt-3">
              The platform is designed for students and professionals. Where learners
              under 18 use SYNTRIX through an institution, the institution is
              responsible for obtaining appropriate consent.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-900">10. Changes and contact</h2>
            <p className="mt-3">
              We will publish material changes to this policy on this page with a
              revised date. Questions about privacy can be raised through your
              account dashboard or the community channels listed on the platform.
            </p>
          </section>
        </div>
      </Container>
    </>
  );
}
