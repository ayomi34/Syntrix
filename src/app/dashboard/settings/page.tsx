import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { requireSession } from "@/lib/auth";
import { formatDate, formatNumber } from "@/lib/format";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Settings" };

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<string, string> = {
  user: "Member",
  instructor: "Instructor",
  competition_organiser: "Competition organiser",
  dataset_moderator: "Dataset moderator",
  community_moderator: "Community moderator",
  admin: "Administrator",
  super_admin: "Super administrator",
};

function SettingRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 py-3.5 last:border-b-0 last:pb-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">{label}</p>
        {hint ? (
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{hint}</p>
        ) : null}
      </div>
      <div className="shrink-0 text-sm text-slate-700 sm:text-right">{children}</div>
    </div>
  );
}

export default async function SettingsPage() {
  const session = await requireSession();
  const profile = session.profile;

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Account"
        title="Settings"
        description="Your account details, password and data controls — all in one place."
      />

      <AccountPanel
        title="Account details"
        description="Read-only details that identify your account on SYNTRIX."
        icon={<UserRound className="h-4 w-4 text-emerald-600" />}
      >
        <SettingRow label="Email" hint="Used to sign in and to receive platform notices.">
          {session.user.email ?? "—"}
        </SettingRow>
        <SettingRow label="Username" hint="Your public handle and profile address.">
          <span className="font-medium text-slate-900">@{profile.username}</span>
        </SettingRow>
        <SettingRow label="Account role" hint="What you are permitted to do on the platform.">
          <Badge variant="default">
            {ROLE_LABELS[profile.role] ?? profile.role.replace(/_/g, " ")}
          </Badge>
        </SettingRow>
        <SettingRow label="Verification" hint="Verified members carry a badge across the platform.">
          {profile.is_verified ? (
            <Badge variant="info">Verified</Badge>
          ) : (
            <span className="text-slate-500">Not verified</span>
          )}
        </SettingRow>
        <SettingRow label="Points" hint="Earned through activity across competitions and the community.">
          <span className="font-semibold text-emerald-700">
            {formatNumber(profile.points)}
          </span>
        </SettingRow>
        <SettingRow label="Member since">
          {formatDate(profile.created_at)}
        </SettingRow>
        <SettingRow
          label="Localisation"
          hint="SYNTRIX defaults to Nigerian conventions for every member."
        >
          {profile.country} · NGN (&#8358;) · DD/MM/YYYY · Africa/Lagos
        </SettingRow>
      </AccountPanel>

      <AccountPanel
        title="Password"
        description="Use at least 8 characters with a mix of letters and numbers."
        icon={<KeyRound className="h-4 w-4 text-emerald-600" />}
      >
        <ChangePasswordForm />
      </AccountPanel>

      <AccountPanel
        title="Data and privacy"
        description="How SYNTRIX handles your personal information under the Nigeria Data Protection Act 2023."
        icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
      >
        <div className="space-y-3 text-sm leading-6 text-slate-600">
          <p>
            Your public profile shows only the fields you set on your profile
            page. Phone numbers and email addresses are stored separately and are
            never published or returned by public endpoints.
          </p>
          <p>
            To request a data export or account deletion, use the contact route in
            the{" "}
            <Link href="/privacy" className="font-medium text-emerald-700 hover:underline">
              privacy policy
            </Link>
            . Deletion is irreversible and removes your submissions from public
            view.
          </p>
        </div>
      </AccountPanel>
    </div>
  );
}
