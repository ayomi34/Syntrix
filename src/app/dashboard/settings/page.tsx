import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { requireSession } from "@/lib/auth";
import { formatDate, formatNumber } from "@/lib/format";
import { getInitials } from "@/lib/utils";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Settings" };

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<string, string> = {
  user: "Member",
  instructor: "Instructor",
  competition_organiser: "Organiser",
  dataset_moderator: "Moderator",
  community_moderator: "Moderator",
  admin: "Admin",
  super_admin: "Super admin",
};

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
        <span className="text-emerald-600">{icon}</span>
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.1em] text-slate-500">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5">
      <dt className="shrink-0 text-[13px] text-slate-500">{label}</dt>
      <dd className="min-w-0 truncate text-right text-[13px] font-medium text-slate-900">
        {children}
      </dd>
    </div>
  );
}

export default async function SettingsPage() {
  const session = await requireSession();
  const profile = session.profile;
  const roleLabel = ROLE_LABELS[profile.role] ?? profile.role.replace(/_/g, " ");

  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
      {/* Identity */}
      <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <Avatar className="h-12 w-12 shrink-0">
          <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
          <AvatarFallback className="text-sm">
            {getInitials(profile.full_name || profile.username)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[15px] font-semibold text-slate-900">
              {profile.full_name || profile.username}
            </p>
            {profile.is_verified ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Verified" />
            ) : null}
          </div>
          <p className="truncate text-xs text-slate-500">@{profile.username}</p>
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 sm:inline-flex">
          <Sparkles className="h-3 w-3" />
          {formatNumber(profile.points)} pts
        </span>
      </div>

      {/* Account */}
      <Section title="Account" icon={<ShieldCheck className="h-4 w-4" />}>
        <dl className="divide-y divide-slate-100">
          <Row label="Email">{session.user.email ?? "—"}</Row>
          <Row label="Username">@{profile.username}</Row>
          <Row label="Role">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              {roleLabel}
            </span>
          </Row>
          <Row label="Member since">{formatDate(profile.created_at)}</Row>
          <Row label="Region">
            {profile.country} · NGN (&#8358;) · Africa/Lagos
          </Row>
        </dl>
        <Link
          href="/dashboard/profile"
          className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-[13px] font-medium text-emerald-700 transition-colors hover:bg-emerald-50/50 sm:px-5"
        >
          Edit public profile
          <ChevronRight className="h-4 w-4" />
        </Link>
      </Section>

      {/* Password */}
      <Section title="Password" icon={<KeyRound className="h-4 w-4" />}>
        <div className="p-4 sm:p-5">
          <ChangePasswordForm />
        </div>
      </Section>

      {/* Privacy */}
      <Section title="Privacy" icon={<ShieldCheck className="h-4 w-4" />}>
        <Link
          href="/privacy"
          className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:px-5"
        >
          Privacy policy · NDPA 2023
          <ArrowUpRight className="h-4 w-4 text-slate-400" />
        </Link>
        <Link
          href="/privacy"
          className="flex items-center justify-between px-4 py-3.5 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:px-5"
        >
          Request data export or deletion
          <ArrowUpRight className="h-4 w-4 text-slate-400" />
        </Link>
      </Section>
    </div>
  );
}
