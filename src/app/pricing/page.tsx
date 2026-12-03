import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Plans and pricing",
  description:
    "SYNTRIX core access is free. See planned premium offerings for organisations — prices in Nigerian Naira (NGN).",
};

const FREE_FEATURES = [
  "Nigerian dataset repository access",
  "Competition participation and leaderboards",
  "Learning centre courses and knowledge checks",
  "Community: questions, discussions and collaboration",
  "Projects and public portfolio profile",
  "Verified certificates on course completion",
  "AI assistant (fair-use daily quota)",
];

const PLANNED = [
  {
    name: "Sponsored competitions",
    price: "From ₦250,000",
    description:
      "Organisations publish challenges with dedicated support, promotion and evaluation infrastructure.",
  },
  {
    name: "Institution subscription",
    price: "Custom pricing",
    description:
      "Universities, polytechnics and research institutes: cohort management, private competitions and reporting.",
  },
  {
    name: "Recruitment access",
    price: "From ₦150,000",
    description:
      "Search verified skill profiles, review competition performance and reach candidates ethically.",
  },
  {
    name: "Premium training",
    price: "From ₦75,000",
    description:
      "Instructor-led cohorts, corporate training and bespoke data science programmes.",
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        title="Plans and pricing"
        description="SYNTRIX starts free for individuals. All prices are in Nigerian Naira (NGN / ₦)."
      />
      <Container className="py-10">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="rounded-xl border-2 border-emerald-500 bg-white p-8">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Individual membership</h2>
              <Badge variant="solid">Free</Badge>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Core platform access is free, permanently. We believe Nigerian talent
              should never be paywalled out of opportunity.
            </p>
            <ul className="mt-6 space-y-2.5">
              {FREE_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  {feature}
                </li>
              ))}
            </ul>
            <Button asChild size="lg" className="mt-8 w-full">
              <Link href="/signup">Create your free account</Link>
            </Button>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900">For organisations</h2>
              <Badge variant="warning">
                <Clock className="h-3 w-3" />
                Planned
              </Badge>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Institutional offerings are in preparation. <strong>Payments are not
              yet activated</strong> — no card is charged today. When billing goes
              live it will run through Nigerian payment providers (Paystack or
              Flutterwave) in Naira, after proper account verification and testing.
            </p>
            <div className="mt-6 space-y-4">
              {PLANNED.map((item) => (
                <div key={item.name} className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-900">{item.name}</h3>
                    <span className="shrink-0 text-sm font-medium text-emerald-700">
                      {item.price}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-slate-600">{item.description}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs leading-5 text-slate-600">
              Planned prices are indicative and not an offer. Final terms will be
              published with proper billing infrastructure. For partnership
              enquiries in the meantime, contact the team through the community or
              your account dashboard.
            </div>
          </div>
        </div>
      </Container>
    </>
  );
}
