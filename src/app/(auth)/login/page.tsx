import type { Metadata } from "next";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string };
}) {
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">Sign in to SYNTRIX</CardTitle>
        <CardDescription>
          Access datasets, competitions, learning and your dashboard.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm nextPath={searchParams.next} />
        <div className="mt-4 flex items-center justify-between text-sm">
          <Link href="/forgot-password" className="text-emerald-700 hover:underline">
            Forgot password?
          </Link>
          <Link href="/signup" className="text-slate-600 hover:text-emerald-700">
            Create an account
          </Link>
        </div>
        {searchParams.error ? (
          <p className="mt-4 rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {decodeURIComponent(searchParams.error)}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
