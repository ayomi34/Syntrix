"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  CheckCircle2,
  Contact,
  Info,
  Loader2,
  MapPin,
  RotateCcw,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import {
  ProfilePreview,
  ProfileStrength,
  type ProfileFormValues,
} from "@/components/dashboard/profile-fields";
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

const MAX_SKILLS = 25;
const MAX_INTERESTS = 15;

const SECTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "identity", label: "Identity", icon: UserRound },
  { id: "location", label: "Location & contact", icon: MapPin },
  { id: "skills", label: "Skills", icon: Sparkles },
  { id: "interests", label: "Interests", icon: Contact },
];

function snapshotOf(
  values: ProfileFormValues,
  skills: string[],
  interests: string[]
): string {
  return JSON.stringify({ values, skills, interests });
}

/**
 * A titled block in the editor. Each block has an icon, a heading, a short
 * explanation and an optional right-hand counter so the page reads as a
 * sequence of steps rather than a wall of inputs.
 */
function FormSection({
  id,
  icon: Icon,
  title,
  description,
  aside,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card"
    >
      <div className="flex flex-wrap items-start gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-sm leading-6 text-slate-500">{description}</p>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** A single labelled field with optional helper text and counter. */
function Field({
  id,
  label,
  hint,
  counter,
  children,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  counter?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {counter ? (
          <span className="text-xs tabular-nums text-slate-400">{counter}</span>
        ) : null}
      </div>
      {children}
      {hint ? <p className="text-xs leading-5 text-slate-400">{hint}</p> : null}
    </div>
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

  const initialValues = React.useMemo<ProfileFormValues>(
    () => ({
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
    }),
    [profile, phoneInitial]
  );

  const [form, setForm] = React.useState<ProfileFormValues>(initialValues);
  const [skills, setSkills] = React.useState<string[]>(profile.skills ?? []);
  const [interests, setInterests] = React.useState<string[]>(
    profile.interests ?? []
  );
  const [skillInput, setSkillInput] = React.useState("");
  const [interestInput, setInterestInput] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [savedSnapshot, setSavedSnapshot] = React.useState(() =>
    snapshotOf(initialValues, profile.skills ?? [], profile.interests ?? [])
  );

  const dirty =
    snapshotOf(form, skills, interests) !== savedSnapshot;

  function set<K extends keyof ProfileFormValues>(key: K, value: string) {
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
    setSaved(false);
  }

  function addSkill() {
    const value = skillInput.trim();
    if (value && !skills.includes(value) && skills.length < MAX_SKILLS) {
      setSkills([...skills, value]);
    }
    setSkillInput("");
    setSaved(false);
  }

  function addInterest() {
    const value = interestInput.trim();
    if (value && !interests.includes(value) && interests.length < MAX_INTERESTS) {
      setInterests([...interests, value]);
    }
    setInterestInput("");
    setSaved(false);
  }

  function resetForm() {
    setForm(initialValues);
    setSkills(profile.skills ?? []);
    setInterests(profile.interests ?? []);
    setSkillInput("");
    setInterestInput("");
    setError(null);
    setSaved(false);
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

      const nextForm: ProfileFormValues = {
        ...form,
        fullName: parsed.data.fullName,
        username: parsed.data.username,
        professionalTitle: parsed.data.professionalTitle ?? "",
        bio: parsed.data.bio ?? "",
        country: parsed.data.country,
        state: parsed.data.state ?? "",
        city: parsed.data.city ?? "",
        institution: parsed.data.institution ?? "",
        website: parsed.data.website ?? "",
        phone: parsed.data.phone ?? "",
      };
      const nextSkills = parsed.data.skills ?? [];
      const nextInterests = parsed.data.interests ?? [];

      setForm(nextForm);
      setSkills(nextSkills);
      setInterests(nextInterests);
      setSavedSnapshot(snapshotOf(nextForm, nextSkills, nextInterests));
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
      {/* ── Guidance row ─────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProfileStrength values={form} skills={skills} interests={interests} />
        <ProfilePreview profile={profile} values={form} />
      </div>

      {/* ── Section navigation ───────────────────────────────────── */}
      <nav
        aria-label="Profile sections"
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
      >
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
            >
              <Icon className="h-3.5 w-3.5" />
              {section.label}
            </a>
          );
        })}
      </nav>

      {/* ── Identity ─────────────────────────────────────────────── */}
      <FormSection
        id="identity"
        icon={UserRound}
        title="Identity"
        description="Your name, handle and headline. These are the first details other members see."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="fullName" label="Full name">
            <Input
              id="fullName"
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
              required
              autoComplete="name"
            />
          </Field>
          <Field
            id="username"
            label="Username"
            hint={
              <>
                Your public profile lives at{" "}
                <span className="font-medium text-slate-600">
                  /people/{form.username || "username"}
                </span>
              </>
            }
          >
            <Input
              id="username"
              value={form.username}
              onChange={(e) => set("username", e.target.value.toLowerCase())}
              required
              autoComplete="username"
            />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="professionalTitle"
            label="Professional title"
            hint="One line describing what you do."
          >
            <Input
              id="professionalTitle"
              placeholder="e.g. Senior Data Scientist"
              value={form.professionalTitle}
              onChange={(e) => set("professionalTitle", e.target.value)}
            />
          </Field>
          <Field
            id="institution"
            label="Institution or organisation"
            hint="Your university, company or team."
          >
            <Input
              id="institution"
              value={form.institution}
              onChange={(e) => set("institution", e.target.value)}
            />
          </Field>
        </div>
        <Field
          id="bio"
          label="Bio"
          counter={`${form.bio.length}/1000`}
          hint="A short paragraph about your work, research interests and experience."
        >
          <Textarea
            id="bio"
            rows={5}
            placeholder="Tell the community about your work..."
            value={form.bio}
            onChange={(e) => set("bio", e.target.value)}
          />
        </Field>
      </FormSection>

      {/* ── Location and contact ─────────────────────────────────── */}
      <FormSection
        id="location"
        icon={MapPin}
        title="Location and contact"
        description="Where you are and how people reach you. Your phone number is never published."
      >
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
            Where you are
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field id="country" label="Country">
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
            </Field>
            <Field id="state" label="State">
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
            </Field>
            <Field id="city" label="City">
              <Input
                id="city"
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
              />
            </Field>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
            How people reach you
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              id="phone"
              label="Phone"
              hint="Stored privately. Never shown on your public profile."
            >
              <Input
                id="phone"
                type="tel"
                placeholder="+234 803 123 4567"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
                autoComplete="tel"
              />
            </Field>
            <Field
              id="website"
              label="Website / portfolio"
              hint="Link to your CV, GitHub or a personal site."
            >
              <Input
                id="website"
                type="url"
                placeholder="https://..."
                value={form.website}
                onChange={(e) => set("website", e.target.value)}
                autoComplete="url"
              />
            </Field>
          </div>
        </div>
      </FormSection>

      {/* ── Skills ───────────────────────────────────────────────── */}
      <FormSection
        id="skills"
        icon={Sparkles}
        title="Skills"
        description="Up to 25 skills. These power the directory filters and match you to opportunities."
        aside={
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600">
            {skills.length}/{MAX_SKILLS}
          </span>
        }
      >
        {skills.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 py-1 pl-3 pr-1.5 text-xs font-medium text-emerald-800"
              >
                {skill}
                <button
                  type="button"
                  onClick={() => {
                    setSkills(skills.filter((s) => s !== skill));
                    setSaved(false);
                  }}
                  aria-label={`Remove ${skill}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-emerald-700 transition-colors hover:bg-emerald-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
            No skills added yet. Start typing below.
          </p>
        )}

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
            aria-label="Add a skill"
            className="w-full sm:max-w-xs"
          />
          <Button
            type="button"
            variant="outline"
            onClick={addSkill}
            disabled={skills.length >= MAX_SKILLS}
            className="shrink-0"
          >
            Add skill
          </Button>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
            Popular skills
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SKILL_SUGGESTIONS.filter((s) => !skills.includes(s))
              .slice(0, 12)
              .map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => toggleChip(skills, setSkills, suggestion, MAX_SKILLS)}
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-500 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  + {suggestion}
                </button>
              ))}
          </div>
        </div>
      </FormSection>

      {/* ── Interests ────────────────────────────────────────────── */}
      <FormSection
        id="interests"
        icon={Contact}
        title="Areas of interest"
        description="Up to 15 topics. We use these to surface relevant datasets, competitions and discussions."
        aside={
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600">
            {interests.length}/{MAX_INTERESTS}
          </span>
        }
      >
        {interests.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {interests.map((interest) => (
              <span
                key={interest}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 py-1 pl-3 pr-1.5 text-xs font-medium text-emerald-800"
              >
                {interest}
                <button
                  type="button"
                  onClick={() => {
                    setInterests(interests.filter((i) => i !== interest));
                    setSaved(false);
                  }}
                  aria-label={`Remove ${interest}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-emerald-700 transition-colors hover:bg-emerald-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            placeholder="Add an interest and press Enter"
            value={interestInput}
            onChange={(e) => setInterestInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addInterest();
              }
            }}
            aria-label="Add an area of interest"
            className="w-full sm:max-w-xs"
          />
          <Button
            type="button"
            variant="outline"
            onClick={addInterest}
            disabled={interests.length >= MAX_INTERESTS}
            className="shrink-0"
          >
            Add interest
          </Button>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
            Suggested topics
          </p>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_SUGGESTIONS.map((interest) => {
              const selected = interests.includes(interest);
              return (
                <button
                  key={interest}
                  type="button"
                  onClick={() => toggleChip(interests, setInterests, interest, MAX_INTERESTS)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    selected
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  )}
                  aria-pressed={selected}
                >
                  {interest}
                </button>
              );
            })}
          </div>
        </div>
      </FormSection>

      {/* ── Sticky action bar — clears the fixed account tab bar on phones. */}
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
              <p className="flex items-center gap-2 font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Profile saved.
              </p>
            ) : dirty ? (
              <p className="flex items-center gap-2 text-slate-600">
                <Info className="h-4 w-4 text-emerald-600" />
                You have unsaved changes.
              </p>
            ) : (
              <p className="text-slate-500">
                Changes appear on your public profile immediately.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {dirty ? (
              <Button
                type="button"
                variant="ghost"
                onClick={resetForm}
                disabled={loading}
                className="shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
                Discard
              </Button>
            ) : null}
            <Button
              type="submit"
              disabled={loading || !dirty}
              className="w-full shrink-0 sm:w-auto"
            >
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
      </div>
    </form>
  );
}
