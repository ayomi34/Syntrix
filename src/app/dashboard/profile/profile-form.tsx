"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import {
  COUNTRIES,
  INTEREST_SUGGESTIONS,
  NIGERIA,
  NIGERIAN_STATES,
  SKILL_SUGGESTIONS,
} from "@/lib/constants";
import { profileUpdateSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Profile } from "@/lib/types";

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="mt-0.5 text-sm leading-6 text-slate-500">{description}</p>
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function ProfileForm({
  profile,
  phoneInitial,
}: {
  profile: Profile;
  phoneInitial: string;
}) {
  const router = useRouter();
  const [form, setForm] = React.useState({
    fullName: profile.full_name ?? "",
    username: profile.username ?? "",
    professionalTitle: profile.professional_title ?? "",
    bio: profile.bio ?? "",
    country: profile.country ?? NIGERIA,
    state: profile.state ?? "",
    city: profile.city ?? "",
    institution: profile.institution ?? "",
    phone: phoneInitial ?? "",
    website: profile.website ?? "",
  });
  const [skills, setSkills] = React.useState<string[]>(profile.skills ?? []);
  const [interests, setInterests] = React.useState<string[]>(profile.interests ?? []);
  const [skillInput, setSkillInput] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  function toggleChip(
    list: string[],
    setList: (v: string[]) => void,
    value: string,
    max: number
  ) {
    if (list.includes(value)) setList(list.filter((v) => v !== value));
    else if (list.length < max) setList([...list, value]);
  }

  function addSkill() {
    const value = skillInput.trim();
    if (value && !skills.includes(value) && skills.length < 25) {
      setSkills([...skills, value]);
    }
    setSkillInput("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);

    const parsed = profileUpdateSchema.safeParse({ ...form, skills, interests });
    if (!parsed.success) {
      setError(parsed.error.errors[0].message);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          full_name: parsed.data.fullName,
          username: parsed.data.username,
          professional_title: parsed.data.professionalTitle || null,
          bio: parsed.data.bio || null,
          country: parsed.data.country,
          state: parsed.data.state || null,
          city: parsed.data.city || null,
          institution: parsed.data.institution || null,
          website: parsed.data.website || null,
          skills: parsed.data.skills ?? [],
          interests: parsed.data.interests ?? [],
        })
        .eq("id", profile.id);
      if (updateError) {
        setError(
          updateError.message.includes("duplicate")
            ? "That username is already taken. Choose another."
            : updateError.message
        );
        return;
      }

      // Phone numbers live in a private table: visible only to the owner and
      // administrators, never on public profiles or public API responses.
      const { error: privateError } = await supabase
        .from("profile_private")
        .upsert(
          {
            profile_id: profile.id,
            phone: parsed.data.phone || null,
          },
          { onConflict: "profile_id" }
        );
      if (privateError) {
        setError(
          `Profile saved, but the phone number could not be stored: ${privateError.message}`
        );
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Could not save your profile. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormSection
        title="Identity"
        description="Your name, handle and headline — the first thing other members see."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={form.username}
              onChange={(e) => set("username", e.target.value.toLowerCase())}
              required
            />
            <p className="text-xs text-slate-400">
              Your public profile lives at /people/{form.username || "username"}
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="professionalTitle">Professional title</Label>
            <Input
              id="professionalTitle"
              placeholder="e.g. Senior Data Scientist"
              value={form.professionalTitle}
              onChange={(e) => set("professionalTitle", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="institution">Institution or organisation</Label>
            <Input
              id="institution"
              value={form.institution}
              onChange={(e) => set("institution", e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio"
            rows={4}
            placeholder="Tell the community about your work, research interests and experience..."
            value={form.bio}
            onChange={(e) => set("bio", e.target.value)}
          />
          <p className="text-xs text-slate-400">
            {form.bio.length}/1000 characters
          </p>
        </div>
      </FormSection>

      <FormSection
        title="Location and contact"
        description="Where you are and how people reach you. Your phone number is never published."
      >
        <div className="grid gap-4 sm:grid-cols-3">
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
              <Input
                id="state"
                value={form.state}
                onChange={(e) => set("state", e.target.value)}
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="city">City</Label>
            <Input
              id="city"
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+234 803 123 4567"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
            <p className="text-xs text-slate-400">
              Stored privately — never shown on your public profile.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="website">Website / portfolio</Label>
            <Input
              id="website"
              type="url"
              placeholder="https://..."
              value={form.website}
              onChange={(e) => set("website", e.target.value)}
            />
          </div>
        </div>
      </FormSection>

      <FormSection
        title="Skills"
        description="Up to 25 skills. These power the directory filters and match you to opportunities."
      >
        <div className="flex flex-wrap gap-2">
          {skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800"
            >
              {skill}
              <button
                type="button"
                onClick={() => setSkills(skills.filter((s) => s !== skill))}
                aria-label={`Remove ${skill}`}
                className="rounded-full p-0.5 transition-colors hover:bg-emerald-200"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {skills.length === 0 ? (
            <p className="text-sm text-slate-500">
              No skills added yet — start typing below.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Add a skill and press Enter"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSkill();
              }
            }}
            className="w-full sm:max-w-xs"
          />
          <Button
            type="button"
            variant="outline"
            onClick={addSkill}
            className="shrink-0"
          >
            Add
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SKILL_SUGGESTIONS.filter((s) => !skills.includes(s))
            .slice(0, 10)
            .map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => toggleChip(skills, setSkills, suggestion, 25)}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-500 transition-colors hover:border-emerald-300 hover:text-emerald-700"
              >
                + {suggestion}
              </button>
            ))}
        </div>
      </FormSection>

      <FormSection
        title="Areas of interest"
        description="Up to 15 topics. We use these to surface relevant datasets, competitions and discussions."
      >
        <div className="flex flex-wrap gap-2">
          {INTEREST_SUGGESTIONS.map((interest) => {
            const selected = interests.includes(interest);
            return (
              <button
                key={interest}
                type="button"
                onClick={() => toggleChip(interests, setInterests, interest, 15)}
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
      </FormSection>

      {/* Sticky action bar — clears the fixed account tab bar on phones. */}
      <div className="sticky bottom-[72px] z-30 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0 lg:mx-0 lg:rounded-xl lg:border lg:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-h-[20px] text-sm">
            {error ? (
              <p
                className="rounded-md border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-emerald-900"
                role="alert"
              >
                {error}
              </p>
            ) : saved ? (
              <p className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Profile saved.
              </p>
            ) : (
              <p className="text-slate-500">
                Changes appear on your public profile immediately.
              </p>
            )}
          </div>
          <Button type="submit" disabled={loading} className="w-full shrink-0 sm:w-auto">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save profile"
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
