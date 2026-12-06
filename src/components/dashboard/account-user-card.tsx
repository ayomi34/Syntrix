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
  competition_organiser: "Organiser",
  dataset_moderator: "Moderator",
  community_moderator: "Moderator",
  admin: "Admin",
  super_admin: "Super admin",
};

/**
 * Compact identity card anchoring the dashboard sidebar.
 */
export function AccountUserCard({
  profile,
  unread,
}: {
  profile: Profile;
  unread?: number;
}) {
  const location = [profile.state, profile.country].filter(Boolean).join(", ");
  const roleLabel =
    ROLE_LABELS[profile.role] ?? profile.role.replace(/_/g, " ");

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      {/* Dark-green dotted identity band — desktop */}
      <div className="relative hidden h-12 bg-emerald-950 bg-green-dots lg:block" />

      {/* Mobile: one quiet meta line. The page heading already greets the
          member by name, so this strip only carries points and unread mail. */}
      <div className="flex items-center justify-between gap-3 px-3.5 py-2 lg:hidden">
        <p className="truncate text-xs text-slate-500">
          {location ? `${location} · ` : ""}@{profile.username}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="default">{formatNumber(profile.points)} pts</Badge>
          {unread && unread > 0 ? (
            <Link
              href="/notifications"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white"
            >
              {unread} new
            </Link>
          ) : null}
        </div>
      </div>

      {/* Desktop: clean, compact card */}
      <div className="hidden lg:block">
        <div className="-mt-6 px-3.5 pb-3.5">
          <div className="flex items-end justify-between gap-2">
            <Avatar className="h-12 w-12 border-2 border-white shadow-sm">
              <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
              <AvatarFallback className="text-sm">
                {getInitials(profile.full_name || profile.username)}
              </AvatarFallback>
            </Avatar>
            <Link
              href={`/people/${profile.username}`}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
            >
              Profile
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="mt-2.5">
            <p className="truncate text-sm font-semibold text-slate-900">
              {profile.full_name || profile.username}
            </p>
            <p className="truncate text-xs text-slate-500">@{profile.username}</p>
          </div>

          {profile.professional_title ? (
            <p className="mt-1.5 line-clamp-1 text-xs text-slate-600">
              {profile.professional_title}
            </p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <Badge variant="default">{formatNumber(profile.points)} pts</Badge>
            <Badge variant="outline">{roleLabel}</Badge>
            {profile.is_verified ? <Badge variant="info">Verified</Badge> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
