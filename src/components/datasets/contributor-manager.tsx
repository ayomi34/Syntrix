"use client";

import * as React from "react";
import { Loader2, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

/**
 * Credits on a dataset.
 *
 * The person who uploaded the file owns the dataset and can credit the
 * people who worked on it with them. The credit list is stored in the
 * database and shown on the dataset page.
 */

type Contributor = {
  profile_id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  role: string;
  credited_name: string | null;
};

type Member = {
  id: string;
  username: string;
  full_name: string | null;
};

const ROLE_LABEL: Record<string, string> = {
  owner: "Uploaded by",
  contributor: "Contributor",
  curator: "Curator",
  maintainer: "Maintainer",
};

export function ContributorManager({
  datasetId,
  initialContributors,
  members,
  ownerId,
  canEdit,
}: {
  datasetId: string;
  initialContributors: Contributor[];
  members: Member[];
  /** The uploader. They are credited as the owner already, so they are not
   *  offered again — the platform's credit is not an editable one. */
  ownerId?: string | null;
  canEdit: boolean;
}) {
  const [contributors, setContributors] = React.useState(initialContributors);
  const [profileId, setProfileId] = React.useState("");
  const [role, setRole] = React.useState("contributor");
  const [creditedName, setCreditedName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function refresh() {
    const response = await fetch(`/api/datasets/${datasetId}/contributors`);
    if (!response.ok) return;
    const payload = await response.json();
    setContributors(payload.contributors ?? []);
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!profileId) {
      setError("Choose the person to credit.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/datasets/${datasetId}/contributors`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile_id: profileId,
          role,
          credited_name: creditedName.trim() || undefined,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The credit could not be added.");
      }
      setProfileId("");
      setCreditedName("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The credit could not be added.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/datasets/${datasetId}/contributors`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_id: id }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The credit could not be removed.");
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The credit could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {contributors.length === 0 ? (
        <p className="text-sm text-slate-500">
          No credits recorded yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {contributors.map((contributor) => (
            <li
              key={contributor.profile_id}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {contributor.credited_name ??
                    contributor.full_name ??
                    (contributor.username ? `@${contributor.username}` : "Member")}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {ROLE_LABEL[contributor.role] ?? contributor.role}
                  {contributor.username ? ` · @${contributor.username}` : ""}
                </p>
              </div>
              {canEdit && contributor.role !== "owner" ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Remove credit"
                  disabled={busy}
                  onClick={() => void remove(contributor.profile_id)}
                >
                  <Trash2 className="h-4 w-4 text-slate-400" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canEdit ? (
        <form onSubmit={add} className="space-y-2.5 border-t border-slate-100 pt-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="contributor-member"
                className="block text-xs font-medium text-slate-600"
              >
                Member
              </label>
              <Select
                id="contributor-member"
                placeholder="Choose a member"
                value={profileId}
                onChange={(event) => setProfileId(event.target.value)}
              >
                {members
                  .filter((member) => member.id !== ownerId)
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name ?? member.username}
                      {member.username ? ` (@${member.username})` : ""}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="contributor-role"
                className="block text-xs font-medium text-slate-600"
              >
                Credit
              </label>
              <Select
                id="contributor-role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="contributor">Contributor</option>
                <option value="curator">Curator</option>
                <option value="maintainer">Maintainer</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="contributor-name"
              className="block text-xs font-medium text-slate-600"
            >
              Display name (optional)
            </label>
            <Input
              id="contributor-name"
              value={creditedName}
              maxLength={120}
              placeholder="Leave blank to use their SYNTRIX name"
              onChange={(event) => setCreditedName(event.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="sm" disabled={busy || !profileId}>
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            Add credit
          </Button>
        </form>
      ) : null}
    </div>
  );
}
