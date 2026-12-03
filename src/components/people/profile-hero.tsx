import Link from "next/link";
import {
  Building2,
  CalendarDays,
  ExternalLink,
  MapPin,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FollowButton } from "@/components/people/follow-button";
import { ShareProfileButton } from "@/components/people/share-profile-button";
import { getInitials } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import type { Profile } from "@/lib/types";

const ROLE_LABELS: Record<Profile["role"], string> = {
  user: "Member",
  instructor: "Instructor",
  competition_organiser: "Competition organiser",
  dataset_moderator: "Dataset moderator",
  community_moderator: "Community moderator",
  admin: "Administrator",
  super_admin: "Administrator",
};

/**
 * The identity band at the top of a public profile: cover, avatar, name,
 * headline, quick facts and the primary actions. Facts are rendered as a
 * single wrapping row so the layout never breaks on narrow phones.
 */
export function ProfileHero({
  profile,
  isSelf,
  followerCount,
}: {
  profile: Profile;
  isSelf: boolean;
  followerCount: number;
}) {
  const location = [profile.city, profile.state, profile.country]
    .filter(Boolean)
    .join(", ");

  const facts: { icon: typeof MapPin; label: string; href?: string }[] = [];

  if (profile.institution) {
    facts.push({ icon: Building2, label: profile.institution });
  }
  if (location) {
    facts.push({ icon: MapPin, label: location });
  }
  facts.push({
    icon: CalendarDays,
    label: `Member since ${formatDate(profile.created_at)}`,
  });
  if (profile.website) {
    facts.push({
      icon: ExternalLink,
      label: "Website",
      // Older records may store a bare domain — keep the link absolute.
      href: /^https?:\/\//i.test(profile.website)
        ? profile.website
        : `https://${profile.website}`,
    });
  }

  return (
    <header className="relative">
      {/* Cover */}
      <div className="relative isolate overflow-hidden border-b border-emerald-900/20">
        <div className="h-28 w-full bg-gradient-to-br from-emerald-400 via-emerald-600 to-emerald-900 sm:h-36 lg:h-44" />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_85%_0%,rgba(255,255,255,0.28),transparent_55%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.16] [background-image:radial-gradient(rgba(255,255,255,0.95)_1px,transparent_1px)] [background-size:18px_18px]"
        />
      </div>

      <Container>
        <div>
          {/* Avatar + identity */}
          <div className="-mt-12 flex flex-col gap-5 sm:-mt-14 md:flex-row md:items-end md:justify-between md:gap-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <Avatar className="h-24 w-24 shrink-0 rounded-2xl border-4 border-white bg-white shadow-lg sm:h-28 sm:w-28 lg:h-32 lg:w-32">
                <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="rounded-2xl text-xl sm:text-2xl">
                  {getInitials(profile.full_name || profile.username)}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {profile.full_name || profile.username}
                  </h1>
                  {profile.is_verified ? (
                    <Badge variant="info" className="gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      Verified
                    </Badge>
                  ) : null}
                  {profile.role !== "user" ? (
                    <Badge variant="outline">{ROLE_LABELS[profile.role]}</Badge>
                  ) : null}
                </div>

                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-slate-600 sm:text-[15px]">
                  {profile.professional_title ? (
                    <span className="font-medium text-slate-700">
                      {profile.professional_title}
                    </span>
                  ) : (
                    <span className="text-slate-500">SYNTRIX member</span>
                  )}
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500">@{profile.username}</span>
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex w-full shrink-0 flex-wrap items-center gap-2 pb-1 md:w-auto md:justify-end">
              {isSelf ? (
                <>
                  <Button asChild variant="outline" className="flex-1 md:flex-none">
                    <Link href="/dashboard/profile">
                      <Pencil className="h-4 w-4" />
                      Edit profile
                    </Link>
                  </Button>
                  <ShareProfileButton username={profile.username} />
                </>
              ) : (
                <>
                  <FollowButton
                    profileId={profile.id}
                    initialFollowers={followerCount}
                  />
                  <ShareProfileButton username={profile.username} />
                </>
              )}
            </div>
          </div>

          {/* Facts */}
          <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            {facts.map((fact) => {
              const Icon = fact.icon;
              const content = (
                <>
                  <Icon className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">{fact.label}</span>
                </>
              );
              return (
                <li key={fact.label} className="min-w-0">
                  {fact.href ? (
                    <a
                      href={fact.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 text-emerald-700 transition-colors hover:text-emerald-800 hover:underline"
                    >
                      {content}
                    </a>
                  ) : (
                    <span className="inline-flex max-w-full items-center gap-1.5">
                      {content}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Bio */}
          {profile.bio ? (
            <div className="mt-5 max-w-3xl border-l-2 border-emerald-200 pl-4">
              <p className="whitespace-pre-line text-[15px] leading-7 text-slate-700">
                {profile.bio}
              </p>
            </div>
          ) : null}
        </div>
      </Container>
    </header>
  );
}
