import Link from "next/link";
import { ArrowLeft, BarChart3, Database, Trophy, Users } from "lucide-react";
import { Logo } from "@/components/layout/logo";

const HIGHLIGHTS = [
  {
    icon: Database,
    title: "Nigerian dataset repository",
    text: "Curated, attributed datasets from NBS, CBN, NPC, NiMet, World Bank and more.",
  },
  {
    icon: Trophy,
    title: "Real competitions",
    text: "Solve genuine Nigerian problems with automated evaluation and honest leaderboards.",
  },
  {
    icon: BarChart3,
    title: "Structured learning",
    text: "Python, SQL, Power BI, machine learning and research methodology with certificates.",
  },
  {
    icon: Users,
    title: "Professional community",
    text: "Follow researchers and analysts, share projects and find collaborators.",
  },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
      <div className="container grid min-h-[calc(100vh-4rem)] items-center gap-10 py-10 lg:grid-cols-2">
        <div className="hidden lg:block">
          <Logo />
          <h1 className="mt-8 max-w-md text-3xl font-bold leading-tight text-slate-900">
            Where Data Meets Discovery.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-7 text-slate-600">
            Join Nigeria&apos;s data science, AI and research ecosystem. Access data,
            compete, learn, collaborate and demonstrate technical ability — from
            anywhere.
          </p>
          <div className="mt-8 space-y-5">
            {HIGHLIGHTS.map((item) => (
              <div key={item.title} className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-100">
                  <item.icon className="h-4 w-4 text-emerald-700" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                  <div className="text-sm text-slate-500">{item.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-6 lg:hidden">
            <Logo />
          </div>
          {children}
          <div className="mt-6 text-center text-sm text-slate-500">
            <Link href="/" className="inline-flex items-center gap-1.5 hover:text-emerald-700">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to SYNTRIX
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
