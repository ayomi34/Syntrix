import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create account",
};

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const supabase = createClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      redirect("/dashboard");
    }
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="text-xl">Create your SYNTRIX account</CardTitle>
        <CardDescription>
          Free access to the core platform. Nigeria is the default. International
          members are welcome.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignupForm />
        <p className="mt-4 text-sm text-slate-500">
          Already have an account?{" "}
          <Link href="/login" className="text-emerald-700 hover:underline">
            Sign in
          </Link>
          . By creating an account you agree to our{" "}
          <Link href="/terms" className="text-emerald-700 hover:underline">
            terms of use
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-emerald-700 hover:underline">
            privacy policy
          </Link>
          . This includes the Nigeria Data Protection Act 2023.
        </p>
      </CardContent>
    </Card>
  );
}
