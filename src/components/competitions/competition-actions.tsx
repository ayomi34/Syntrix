"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileUp, Loader2, Lock, Trophy, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { hasPassed } from "@/lib/format";
import { slugify } from "@/lib/utils";

type CompetitionBrief = {
  id: string;
  slug: string;
  title: string;
  status: string;
  deadline: string | null;
  participationType: string;
  maxTeamSize: number;
  hasGroundTruth: boolean;
};

export function CompetitionActions({
  competition,
  signedIn,
  registered,
  team,
  mySubmissions,
  isOrganiser,
}: {
  competition: CompetitionBrief;
  signedIn: boolean;
  registered: boolean;
  team: { id: string; name: string } | null;
  mySubmissions: number;
  isOrganiser: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [teamName, setTeamName] = React.useState("");
  const [showTeamForm, setShowTeamForm] = React.useState(false);
  const [truthFile, setTruthFile] = React.useState<File | null>(null);
  const [truthMessage, setTruthMessage] = React.useState<string | null>(null);

  const deadlinePassed = hasPassed(competition.deadline);
  const acceptingSubmissions =
    competition.status === "open" && !deadlinePassed;
  const allowsTeam = ["team", "both"].includes(competition.participationType);

  async function joinIndividual() {
    setBusy("join");
    setMessage(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push(`/login?next=/competitions/${competition.slug}`);
        return;
      }
      const { error } = await supabase.from("competition_participants").insert({
        competition_id: competition.id,
        profile_id: user.id,
      });
      if (error) {
        setMessage({ type: "error", text: `Could not register: ${error.message}` });
        return;
      }
      setMessage({ type: "ok", text: "You are registered for this competition." });
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function createTeam() {
    if (teamName.trim().length < 3) return;
    setBusy("team");
    setMessage(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push(`/login?next=/competitions/${competition.slug}`);
        return;
      }
      const teamSlug = `${slugify(teamName)}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: created, error: teamError } = await supabase
        .from("teams")
        .insert({
          competition_id: competition.id,
          name: teamName.trim(),
          slug: teamSlug,
          leader_id: user.id,
        })
        .select("id")
        .single();
      if (teamError || !created) {
        setMessage({ type: "error", text: `Could not create the team: ${teamError?.message ?? "unknown error"}` });
        return;
      }
      const { error: memberError } = await supabase.from("team_members").insert({
        team_id: created.id,
        profile_id: user.id,
        role: "leader",
      });
      if (memberError) {
        setMessage({ type: "error", text: `Could not add you to the team: ${memberError.message}` });
        return;
      }
      const { error: participantError } = await supabase
        .from("competition_participants")
        .insert({ competition_id: competition.id, team_id: created.id });
      if (participantError) {
        setMessage({ type: "error", text: `Team created but registration failed: ${participantError.message}` });
        return;
      }
      setMessage({ type: "ok", text: `Team "${teamName.trim()}" created and registered.` });
      setShowTeamForm(false);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function uploadGroundTruth() {
    if (!truthFile) return;
    setBusy("truth");
    setTruthMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", truthFile);
      const response = await fetch(`/api/competitions/${competition.id}/ground-truth`, {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      setTruthMessage(result.message ?? (response.ok ? "Uploaded." : "Upload failed."));
      if (response.ok) router.refresh();
    } catch {
      setTruthMessage("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(status: string) {
    setBusy(`status-${status}`);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("competitions")
        .update({ status })
        .eq("id", competition.id);
      if (error) setMessage({ type: "error", text: error.message });
      else {
        setMessage({ type: "ok", text: `Competition marked as ${status}.` });
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-card p-5">
      <h2 className="text-sm font-semibold text-slate-900">Participate</h2>

      {message ? (
        <p
          className={`mt-3 rounded-md px-3 py-2 text-sm ${
            message.type === "ok"
              ? "bg-emerald-50 text-emerald-800"
              : "border-l-4 border-emerald-600 bg-emerald-50 px-3 py-2 text-emerald-900"
          }`}
          role="status"
        >
          {message.text}
        </p>
      ) : null}

      <div className="mt-4 space-y-3">
        {!signedIn ? (
          <>
            <p className="text-sm text-slate-600">
              Sign in to register and submit solutions.
            </p>
            <Button asChild className="w-full">
              <Link href={`/login?next=/competitions/${competition.slug}`}>Sign in to participate</Link>
            </Button>
          </>
        ) : registered ? (
          <>
            <div className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {team ? (
                <span>
                  Registered with team <strong>{team.name}</strong>
                </span>
              ) : (
                <span>Registered as an individual</span>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Your submissions: {mySubmissions}</span>
              <Link
                href={`/competitions/${competition.slug}/leaderboard`}
                className="font-medium text-emerald-700 hover:underline"
              >
                Leaderboard
              </Link>
            </div>
            {acceptingSubmissions ? (
              <Button asChild className="w-full">
                <Link href={`/competitions/${competition.slug}/submit`}>
                  <Trophy className="h-4 w-4" />
                  Submit a solution
                </Link>
              </Button>
            ) : (
              <Button disabled className="w-full">
                <Lock className="h-4 w-4" />
                {deadlinePassed ? "Submissions are closed" : "Submissions not yet open"}
              </Button>
            )}
          </>
        ) : (
          <>
            {competition.participationType !== "team" ? (
              <Button
                onClick={joinIndividual}
                disabled={busy !== null || deadlinePassed}
                className="w-full"
              >
                {busy === "join" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                Register as an individual
              </Button>
            ) : null}
            {allowsTeam ? (
              showTeamForm ? (
                <div className="space-y-2 rounded-md border border-slate-200 p-3">
                  <Label htmlFor="team-name">Team name</Label>
                  <Input
                    id="team-name"
                    placeholder="e.g. Lagos Data Collective"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                  />
                  <p className="text-xs text-slate-400">
                    Maximum team size: {competition.maxTeamSize}. You will be the team
                    leader.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={createTeam}
                      disabled={busy !== null || teamName.trim().length < 3}
                    >
                      {busy === "team" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Users className="h-3.5 w-3.5" />
                      )}
                      Create team
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setShowTeamForm(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => setShowTeamForm(true)}
                  disabled={deadlinePassed}
                  className="w-full"
                >
                  <Users className="h-4 w-4" />
                  Register with a team
                </Button>
              )
            ) : null}
            <p className="text-xs text-slate-400">
              Registration is free. By registering you accept the competition rules.
            </p>
          </>
        )}
      </div>

      {isOrganiser ? (
        <>
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Organiser tools</h2>
              <Badge variant="info">Organiser</Badge>
            </div>
            <div className="mt-3 space-y-3">
              <div>
                <Label htmlFor="ground-truth" className="text-xs">
                  Ground truth file (CSV: id, target)
                </Label>
                <div className="mt-1.5 flex items-center gap-2">
                  <label
                    htmlFor="ground-truth"
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    {truthFile ? truthFile.name : "Choose file"}
                    <input
                      id="ground-truth"
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => setTruthFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  <Button
                    size="sm"
                    onClick={uploadGroundTruth}
                    disabled={!truthFile || busy !== null}
                  >
                    {busy === "truth" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    Upload
                  </Button>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  {competition.hasGroundTruth
                    ? "Ground truth is configured. Submissions are scored automatically."
                    : "No ground truth yet — submissions will wait for manual scoring."}
                </p>
                {truthMessage ? (
                  <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    {truthMessage}
                  </p>
                ) : null}
              </div>
              <div>
                <Label className="text-xs">Competition status</Label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {["open", "closed", "judging", "completed"].map((statusOption) => (
                    <Button
                      key={statusOption}
                      size="sm"
                      variant={competition.status === statusOption ? "default" : "outline"}
                      onClick={() => setStatus(statusOption)}
                      disabled={busy !== null || competition.status === statusOption}
                    >
                      {statusOption.charAt(0).toUpperCase() + statusOption.slice(1)}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
