import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Settings" };

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await requireSession();

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Account security and platform preferences.
      </p>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white shadow-card p-6">
        <h2 className="text-base font-semibold text-slate-900">Account</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Email</dt>
            <dd className="text-slate-900">{session.user.email ?? "—"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Username</dt>
            <dd className="text-slate-900">@{session.profile.username}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Account role</dt>
            <dd className="text-slate-900">{session.profile.role.replace(/_/g, " ")}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Localisation</dt>
            <dd className="text-slate-900">
              {session.profile.country} · NGN (&#8358;) · DD/MM/YYYY · Africa/Lagos
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white shadow-card p-6">
        <h2 className="text-base font-semibold text-slate-900">Change password</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Use at least 8 characters with a mix of letters and numbers.
        </p>
        <div className="mt-4">
          <ChangePasswordForm />
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white shadow-card p-6">
        <h2 className="text-base font-semibold text-slate-900">Data and privacy</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">
          SYNTRIX processes your data under the Nigeria Data Protection Act 2023
          and applicable law. Your public profile shows only the fields you see on
          your profile page. To request data export or account deletion, use the
          contact route in the privacy policy — deletion is irreversible and removes
          your submissions from public view.
        </p>
      </section>
    </div>
  );
}
