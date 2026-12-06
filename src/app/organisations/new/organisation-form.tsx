"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { COUNTRIES, NIGERIA, NIGERIAN_STATES, ORGANISATION_CATEGORIES } from "@/lib/constants";
import { organisationSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";
import { slugify } from "@/lib/utils";

export function OrganisationForm() {
  const router = useRouter();
  const [form, setForm] = React.useState({
    name: "",
    category: "",
    description: "",
    country: NIGERIA,
    state: "",
    city: "",
    address: "",
    website: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = organisationSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.errors[0].message);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Your session has expired. Sign in again.");
        return;
      }
      const slug = `${slugify(parsed.data.name)}-${Math.random().toString(36).slice(2, 7)}`;
      const { error: insertError } = await supabase.from("organisations").insert({
        name: parsed.data.name,
        slug,
        category: parsed.data.category,
        description: parsed.data.description || null,
        country: parsed.data.country,
        state: parsed.data.state || null,
        city: parsed.data.city || null,
        address: parsed.data.address || null,
        website: parsed.data.website || null,
        submitted_by: user.id,
        verification_status: "pending",
      });
      if (insertError) {
        setError(`Could not submit the organisation: ${insertError.message}`);
        return;
      }
      await supabase.from("organisation_members").insert({
        organisation_id: (await supabase.from("organisations").select("id").eq("slug", slug).single()).data?.id,
        profile_id: user.id,
        role: "owner",
      });
      setSubmitted(true);
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h2 className="mt-3 text-lg font-semibold text-emerald-900">
          Submitted for verification
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-emerald-800">
          Our administrators will review the submission. You will be notified when a
          decision is made. Until then the organisation page shows a pending status
          visible only to you and the review team.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => router.push("/dashboard")}>Go to dashboard</Button>
          <Button variant="outline" onClick={() => router.push("/organisations")}>
            Browse organisations
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-1.5">
        <Label htmlFor="name">Organisation name</Label>
        <Input
          id="name"
          placeholder="e.g. University of Nigeria, Nsukka"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          required
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <Select
            id="category"
            placeholder="Select category"
            value={form.category}
            onChange={(e) => set("category", e.target.value)}
            required
          >
            {ORGANISATION_CATEGORIES.map((category) => (
              <option key={category.key} value={category.key}>
                {category.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="website">Website (optional)</Label>
          <Input
            id="website"
            type="url"
            placeholder="https://..."
            value={form.website}
            onChange={(e) => set("website", e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea
          id="description"
          rows={4}
          placeholder="What does the organisation do? How does it plan to use SYNTRIX?"
          value={form.description}
          onChange={(e) => set("description", e.target.value)}
        />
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
          <Label htmlFor="state">State</Label>
          {form.country === NIGERIA ? (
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
            <Input id="state" value={form.state} onChange={(e) => set("state", e.target.value)} />
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="city">City</Label>
          <Input id="city" value={form.city} onChange={(e) => set("city", e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="address">Address (optional)</Label>
        <Input
          id="address"
          placeholder="Street address, campus or office location"
          value={form.address}
          onChange={(e) => set("address", e.target.value)}
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
        By submitting, you confirm that you are authorised to represent this
        organisation on SYNTRIX and that the information provided is accurate.
        Verification reviews identity and authority only. It does not create a
        partnership, sponsorship or endorsement.
      </div>

      {error ? (
        <p className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting...
            </>
          ) : (
            "Submit for verification"
          )}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push("/organisations")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
