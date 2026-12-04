"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  Check,
  ExternalLink,
  Globe,
  MapPin,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn, getInitials } from "@/lib/utils";
import type { Profile } from "@/lib/types";

export interface ProfileFormValues {
  fullName: string;
  username: string;
  professionalTitle: string;
  bio: string;
  country: string;
  state: string;
  city: string;
  institution: string;
  phone: string;
  website: string;
}

/**
 * The checklist that drives the profile-strength meter. Each entry is
 * weighted equally so the percentage always reflects how much of the
 * profile a visitor can actually read.
 */
export const PROFILE_CHECKLIST: {
  key: keyof ProfileFormValues | "skills" | "interests";
  label: string;
  hint: string;
  icon: typeof UserRound;
}[] = [
  {
    key: "fullName",
    label: "Add your full name",
    hint: "Your name appears on every project, dataset and certificate.",
    icon: UserRound,
  },
  {
    key: "professionalTitle",
    label: "Add a professional headline",
    hint: "Short description of what you do, for example Senior Data Scientist.",
    icon: Sparkles,
  },
  {
    key: "bio",
    label: "Write a short bio",
    hint: "A short paragraph about your work and what you are building.",
    icon: UserRound,
  },
  {
    key: "city",
    label: "Add your city",
    hint: "Helps members find collaborators nearby.",
    icon: MapPin,
  },
  {
    key: "institution",
    label: "Add your institution",
    hint: "Your university, company or organisation.",
    icon: Building2,
  },
  {
    key: "website",
    label: "Link a website or portfolio",
    hint: "Point to your CV, GitHub or a personal site.",
    icon: Globe,
  },
  {
    key: "skills",
    label: "List your skills",
    hint: "Skills power the people directory filters.",
    icon: Sparkles,
  },
  {
    key: "interests",
    label: "Choose your areas of interest",
    hint: "We use these to surface relevant datasets and competitions.",
    icon: Sparkles,
  },
];

/** Is a single checklist entry complete? */
export function isChecklistItemComplete(
  key: keyof ProfileFormValues | "skills" | "interests",
  values: ProfileFormValues,
  skills: string[],
  interests: string[]
): boolean {
  if (key === "skills") return skills.length > 0;
  if (key === "interests") return interests.length > 0;
  return values[key].trim().length > 0;
}

/**
 * Profile-strength meter. Shows the percentage complete and a short list of
 * the two most valuable things still missing, so the member always knows
 * exactly what to do next.
 */
export function ProfileStrength({
  values,
  skills,
  interests,
}: {
  values: ProfileFormValues;
  skills: string[];
  interests: string[];
}) {
  const completed = PROFILE_CHECKLIST.filter((item) =>
    isChecklistItemComplete(item.key, values, skills, interests)
  );
  const missing = PROFILE_CHECKLIST.filter(
    (item) => !isChecklistItemComplete(item.key, values, skills, interests)
  );
  const percentage = Math.round(
    (completed.length / PROFILE_CHECKLIST.length) * 100
  );

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900">Profile strength</h2>
        <span className="text-sm font-semibold tabular-nums text-emerald-700">
          {percentage}%
        </span>
      </div>

      <div className="px-4 pt-4 sm:px-5">
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile completeness"
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {missing.length === 0 ? (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
            <Check className="h-4 w-4" />
            Your profile is complete. Nice work.
          </p>
        ) : (
          <>
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-slate-400">
              Still to do
            </p>
            <ul className="mt-2.5 space-y-2">
              {missing.slice(0, 3).map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key} className="flex items-start gap-2.5">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-5 text-slate-800">
                        {item.label}
                      </p>
                      <p className="text-xs leading-5 text-slate-500">
                        {item.hint}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            {missing.length > 3 ? (
              <p className="mt-3 text-xs text-slate-400">
                and {missing.length - 3} more to fully complete your profile.
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

/**
 * A live preview of the public identity block. Everything shown here is
 * exactly what a visitor sees at the top of the public profile.
 */
export function ProfilePreview({
  profile,
  values,
}: {
  profile: Profile;
  values: ProfileFormValues;
}) {
  const location = [values.city, values.state, values.country]
    .filter((part) => part.trim().length > 0)
    .join(", ");

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900">Profile preview</h2>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">
          How other members will see you.
        </p>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Avatar className="h-14 w-14 shrink-0 rounded-xl border-2 border-white shadow-sm ring-1 ring-slate-200">
            <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
            <AvatarFallback className="rounded-xl text-lg">
              {getInitials(values.fullName || values.username || profile.username)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-900">
                {values.fullName || values.username || profile.username}
              </p>
              {profile.is_verified ? (
                <Badge variant="info" className="shrink-0">
                  Verified
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-600">
              {values.professionalTitle || "Add a professional headline"}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              @{values.username || profile.username}
            </p>
          </div>
        </div>

        <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs">
          <div className="flex items-center gap-2">
            <dt className="w-24 shrink-0 text-slate-400">Location</dt>
            <dd
              className={cn(
                "min-w-0 truncate",
                location ? "text-slate-700" : "text-slate-400"
              )}
            >
              {location || "Not set"}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="w-24 shrink-0 text-slate-400">Institution</dt>
            <dd
              className={cn(
                "min-w-0 truncate",
                values.institution ? "text-slate-700" : "text-slate-400"
              )}
            >
              {values.institution || "Not set"}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="w-24 shrink-0 text-slate-400">Website</dt>
            <dd
              className={cn(
                "min-w-0 truncate",
                values.website ? "text-emerald-700" : "text-slate-400"
              )}
            >
              {values.website || "Not set"}
            </dd>
          </div>
        </dl>

        <Link
          href={`/people/${values.username || profile.username}`}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 transition-colors hover:text-emerald-800 hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          Open public profile
        </Link>
      </div>
    </section>
  );
}
