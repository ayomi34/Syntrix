"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ConfigNotice } from "@/components/shared/config-notice";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { signupSchema } from "@/lib/validation";
import {
  COUNTRIES,
  INTEREST_SUGGESTIONS,
  NIGERIA,
  NIGERIAN_STATES,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SignupForm() {
  const router = useRouter();
  const [form, setForm] = React.useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    professionalTitle: "",
    country: NIGERIA,
    state: "",
    city: "",
    institution: "",
    phone: "",
  });
  const [interests, setInterests] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);

  if (!isSupabaseConfigured()) {
    return (
      <ConfigNotice service="Supabase Authentication">
        <p>
          Account creation requires a Supabase project. Set{" "}
          <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
          in <code className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-800">.env.local</code>, then restart.
        </p>
      </ConfigNotice>
    );
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function toggleInterest(name: string) {
    setInterests((current) =>
      current.includes(name)
        ? current.filter((i) => i !== name)
        : current.length >= 8
          ? current
          : [...current, name]
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = signupSchema.safeParse({ ...form, interests });
    if (!parsed.success) {
      setError(parsed.error.errors[0].message);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
          data: {
            username: parsed.data.username,
            full_name: parsed.data.fullName,
            professional_title: parsed.data.professionalTitle || null,
            country: parsed.data.country,
            state: parsed.data.country === NIGERIA ? parsed.data.state || null : null,
            city: parsed.data.city || null,
            institution: parsed.data.institution || null,
            phone: parsed.data.phone || null,
            interests: parsed.data.interests ?? [],
          },
        },
      });
      if (signUpError) {
        setError(
          signUpError.message.includes("already registered")
            ? "An account with this email already exists. Try signing in instead."
            : signUpError.message
        );
        return;
      }
      if (signUpData.session) {
        router.replace("/dashboard");
        router.refresh();
        return;
      }
      setDone(true);
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h3 className="mt-3 text-lg font-semibold text-emerald-900">
          Check your email
        </h3>
        <p className="mt-2 text-sm leading-6 text-emerald-800">
          We sent a confirmation link to <strong>{form.email}</strong>. Open it to
          activate your account. If it does not arrive within a few minutes, check
          your spam folder.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const showStates = form.country === NIGERIA;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            placeholder="e.g. Chinedu Okafor"
            value={form.fullName}
            onChange={(e) => set("fullName", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="username">Username</Label>
          <Input
            id="username"
            placeholder="e.g. chinedu_okafor"
            value={form.username}
            onChange={(e) => set("username", e.target.value.toLowerCase())}
            required
          />
          <p className="text-xs text-slate-400">
            Lowercase letters, numbers and underscores. Visible on your profile URL.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="professionalTitle">Professional title</Label>
          <Input
            id="professionalTitle"
            placeholder="e.g. Data Analyst"
            value={form.professionalTitle}
            onChange={(e) => set("professionalTitle", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="institution">Institution or organisation</Label>
          <Input
            id="institution"
            placeholder="e.g. University of Lagos"
            value={form.institution}
            onChange={(e) => set("institution", e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="country">Country</Label>
          <Select
            id="country"
            value={form.country}
            onChange={(e) => set("country", e.target.value)}
          >
            {COUNTRIES.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="state">{showStates ? "State" : "Region / state"}</Label>
          {showStates ? (
            <Select
              id="state"
              placeholder="Select state"
              value={form.state}
              onChange={(e) => set("state", e.target.value)}
            >
              {NIGERIAN_STATES.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              id="state"
              placeholder="Region or state"
              value={form.state}
              onChange={(e) => set("state", e.target.value)}
            />
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="city">City</Label>
          <Input
            id="city"
            placeholder="e.g. Lagos"
            value={form.city}
            onChange={(e) => set("city", e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="phone">Phone number</Label>
        <div className="flex gap-2">
          <div className="flex h-10 shrink-0 items-center rounded-md border border-input bg-slate-50 px-3 text-sm text-slate-600">
            +234
          </div>
          <Input
            id="phone"
            type="tel"
            placeholder="803 123 4567"
            value={form.phone}
            onChange={(e) => set("phone", e.target.value)}
            className="flex-1"
          />
        </div>
        <p className="text-xs text-slate-400">
          Nigerian international format (+234). Optional, used for account security only.
        </p>
      </div>

      <div className="space-y-2">
        <Label>Areas of interest (choose up to 8)</Label>
        <div className="flex flex-wrap gap-2">
          {INTEREST_SUGGESTIONS.map((interest) => {
            const selected = interests.includes(interest);
            return (
              <button
                key={interest}
                type="button"
                onClick={() => toggleInterest(interest)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  selected
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                )}
                aria-pressed={selected}
              >
                {interest}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Creating account...
          </>
        ) : (
          "Create account"
        )}
      </Button>
    </form>
  );
}
