import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getInitials } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import type { Profile } from "@/lib/types";

const ROLE_LABELS: Record<string, string> = {
  user: "Member",
  competition_organiser: "Competition organiser",
  dataset_moderator: "Dataset moderator",
  community_moderator: "Community moderator",
  admin: "Administrator",
  super_admin: "Super administrator",
};

/**
 * Identity card that sits at the top of the account rail. It gives every
 * account page a consistent "who am I, what have I done" anchor.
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

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {/* Identity band */}
      <div className="h-16 bg-gradient-to-br from-emerald-500 to-emerald-800" />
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
          <div className="truncate text-xs text-slate-500">@{profile.username}</div>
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
          <Badge variant="outline">
            {ROLE_LABELS[profile.role] ?? profile.role.replace(/_/g, " ")}
          </Badge>
          {profile.is_verified ? <Badge variant="info">Verified</Badge> : null}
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
  );
}
