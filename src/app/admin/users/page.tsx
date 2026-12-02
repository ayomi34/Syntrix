import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth";
import { RoleSelect } from "@/components/admin/actions";
import { getInitials } from "@/lib/utils";
import { formatDate, formatNumber } from "@/lib/format";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Admin · Users" };

export const dynamic = "force-dynamic";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  const supabase = createClient()!;
  const session = await getSessionContext();
  const isSuperAdmin = session?.profile.role === "super_admin";

  let query = supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (searchParams.q) {
    const term = searchParams.q.replace(/[%,()]/g, "").trim();
    if (term) {
      query = query.or(`full_name.ilike.%${term}%,username.ilike.%${term}%`);
    }
  }
  const { data } = await query;
  const profiles = (data ?? []) as Profile[];

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Users</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage roles and permissions. Role changes take effect immediately and
            are audit-logged.
          </p>
        </div>
        <form className="flex gap-2">
          <input
            type="search"
            name="q"
            placeholder="Search users..."
            defaultValue={searchParams.q ?? ""}
            className="h-9 rounded-md border border-input bg-white px-3 text-sm"
          />
          <button
            type="submit"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Search
          </button>
        </form>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">Points</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((profile) => (
              <TableRow key={profile.id}>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={profile.avatar_url ?? undefined} alt="" />
                      <AvatarFallback className="text-[10px]">
                        {getInitials(profile.full_name || profile.username)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <Link
                        href={`/people/${profile.username}`}
                        className="text-sm font-medium text-slate-900 hover:text-emerald-700"
                      >
                        {profile.full_name || profile.username}
                      </Link>
                      <div className="text-xs text-slate-400">@{profile.username}</div>
                    </div>
                    {profile.is_verified ? <Badge variant="info">Verified</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-slate-600">
                  {[profile.state, profile.country].filter(Boolean).join(", ")}
                </TableCell>
                <TableCell className="text-right text-sm text-slate-600">
                  {formatNumber(profile.points)}
                </TableCell>
                <TableCell className="text-sm text-slate-500">
                  {formatDate(profile.created_at)}
                </TableCell>
                <TableCell>
                  <RoleSelect
                    profileId={profile.id}
                    currentRole={profile.role}
                    isSuperAdmin={Boolean(isSuperAdmin)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
