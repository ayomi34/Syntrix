import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getInitials } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import type { Profile } from "@/lib/types";

const ROLE_LABELS: Record<string, string> = {
  user: "Member",
  instructor: "Instructor",
  competition_organiser: "Competition organiser",
  dataset_moderator: "Dataset moderator",
  community_moderator: "Community moderator",
  admin: "Administrator",
  super_admin: "Super administrator",
};

/**
 * Identity card that sits at the top of the account rail. It gives every
 * account page a consistent "who am I, what have I done" anchor.
 *
 * Phones get a slim one-line strip so the page content starts near the top
 * of the screen; from `lg` up it becomes the full card with the identity
 * band, badges and public-profile link.
 */
export function AccountUserCard({
  profile,
  unread,
}: {
  profile: Profile;
  unread?: number;
}) {
  const location = [profile.city, profile.state, profile.country]
    .filter(Boolean)
    .join(", ");
  const roleLabel =
    ROLE_LABELS[profile.role] ?? profile.role.replace(/_/g, " ");

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {/* Identity band — desktop only */}
      <div className="hidden h-16 bg-gradient-to-br from-emerald-500 to-emerald-800 lg:block" />

      {/* Phone: one compact row */}
      <div className="flex items-center gap-3 p-3.5 lg:hidden">
        <Avatar className="h-11 w-11 shrink-0">
          <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
          <AvatarFallback className="text-sm">
            {getInitials(profile.full_name || profile.username)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">
            {profile.full_name || profile.username}
          </p>
          <p className="truncate text-xs text-slate-500">
            {profile.professional_title
              ? `${profile.professional_title}${
                  location ? ` · ${location}` : ""
                }`
              : `@${profile.username}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-xs font-semibold text-emerald-700">
            {formatNumber(profile.points)} pts
          </span>
          {unread && unread > 0 ? (
            <span className="text-[11px] font-medium text-emerald-600">
              {unread} unread
            </span>
          ) : null}
        </div>
      </div>

      {/* Desktop: the full card */}
      <div className="hidden lg:block">
        <div className="-mt-8 px-4 pb-4">
          <Avatar className="h-16 w-16 border-4 border-white">
            <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
            <AvatarFallback className="text-lg">
              {getInitials(profile.full_name || profile.username)}
            </AvatarFallback>
          </Avatar>

          <div className="mt-3">
            <div className="truncate text-base font-semibold text-slate-900">
              {profile.full_name || profile.username}
            </div>
            <div className="truncate text-xs text-slate-500">
              @{profile.username}
            </div>
          </div>

          {profile.professional_title ? (
            <p className="mt-2 text-sm leading-5 text-slate-600">
              {profile.professional_title}
            </p>
          ) : null}
          {location ? (
            <p className="mt-1 truncate text-xs text-slate-400">{location}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Badge variant="solid">{formatNumber(profile.points)} points</Badge>
            <Badge variant="outline">{roleLabel}</Badge>
            {profile.is_verified ? (
              <Badge variant="info">Verified</Badge>
            ) : null}
          </div>

          <Link
            href={`/people/${profile.username}`}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:text-emerald-700"
          >
            Public profile
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>

          {typeof unread === "number" && unread > 0 ? (
            <p className="mt-2 text-center text-xs text-emerald-700">
              {unread} unread notification{unread === 1 ? "" : "s"}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
