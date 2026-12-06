"use client";

import * as React from "react";
import { BookOpen, FlaskConical, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiChatPanel } from "./chat";
import { ErrorNote, formatWhen, postJson } from "./use-lab";

type Project = {
  id: string;
  title: string;
  description: string | null;
  research_question: string | null;
  objectives: string[];
  status: "planning" | "active" | "completed" | "archived";
  created_at: string;
};
type Note = {
  id: string;
  title: string;
  body: string;
  kind: string;
  source_url: string | null;
  created_at: string;
};

export function ResearchWorkspace({ models }: { models: { id: string; label: string; isDefault: boolean }[] }) {
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState<Note[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [showForm, setShowForm] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [question, setQuestion] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [noteTitle, setNoteTitle] = React.useState("");
  const [noteBody, setNoteBody] = React.useState("");
  const [noteKind, setNoteKind] = React.useState("note");

  const active = projects.find((project) => project.id === activeId) ?? null;

  const loadProjects = React.useCallback(async () => {
    const response = await fetch("/api/ai/lab/research/projects", { cache: "no-store" });
    const payload = await response.json();
    setLoading(false);
    if (!response.ok || !payload.ok) {
      setError(payload.message ?? "Projects could not be loaded.");
      return;
    }
    setProjects(payload.projects as Project[]);
    setActiveId((current) => current ?? (payload.projects[0]?.id as string | undefined) ?? null);
  }, []);

  React.useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const loadNotes = React.useCallback(async (projectId: string) => {
    const response = await fetch(`/api/ai/lab/research/notes?projectId=${projectId}`, { cache: "no-store" });
    const payload = await response.json();
    if (payload.ok) setNotes(payload.notes as Note[]);
  }, []);

  React.useEffect(() => {
    if (activeId) void loadNotes(activeId);
    else setNotes([]);
  }, [activeId, loadNotes]);

  async function createProject(event: React.FormEvent) {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError("Give the project a title.");
      return;
    }
    setCreating(true);
    setError(null);
    const { ok, data } = await postJson<{ project: Project }>("/api/ai/lab/research/projects", {
      title: title.trim(),
      description: description.trim() || null,
      researchQuestion: question.trim() || null,
      objectives: [],
      status: "planning",
    });
    setCreating(false);
    if (!ok || !data.project) {
      setError(data.message ?? "The project could not be created.");
      return;
    }
    setProjects((current) => [data.project, ...current]);
    setActiveId(data.project.id);
    setShowForm(false);
    setTitle("");
    setQuestion("");
    setDescription("");
  }

  async function addNote(event: React.FormEvent) {
    event.preventDefault();
    if (!active) return;
    if (noteTitle.trim().length < 2 || noteBody.trim().length === 0) {
      setError("A note needs a title and body.");
      return;
    }
    setError(null);
    const { ok, data } = await postJson<{ note: Note }>("/api/ai/lab/research/notes", {
      projectId: active.id,
      title: noteTitle.trim(),
      body: noteBody.trim(),
      kind: noteKind,
    });
    if (!ok || !data.note) {
      setError(data.message ?? "The note could not be saved.");
      return;
    }
    setNotes((current) => [data.note, ...current]);
    setNoteTitle("");
    setNoteBody("");
  }

  async function deleteNote(id: string) {
    await fetch(`/api/ai/lab/research/notes/${id}`, { method: "DELETE" });
    setNotes((current) => current.filter((note) => note.id !== id));
  }

  async function updateStatus(status: Project["status"]) {
    if (!active) return;
    await fetch(`/api/ai/lab/research/projects/${active.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setProjects((current) => current.map((project) => (project.id === active.id ? { ...project, status } : project)));
  }

  return (
    <div className="space-y-4">
      <ErrorNote message={error} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Research projects</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowForm((open) => !open)} title="New project">
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {showForm ? (
            <form onSubmit={createProject} className="space-y-2 rounded-lg border border-slate-200 p-2">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Project title"
                className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
              />
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Research question (optional)"
                className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
              />
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Short description (optional)"
                rows={2}
                className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
              />
              <Button type="submit" size="sm" disabled={creating} className="w-full gap-1">
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Create
              </Button>
            </form>
          ) : null}

          {loading ? (
            <p className="text-xs text-slate-500">Loading…</p>
          ) : projects.length === 0 ? (
            <p className="text-xs text-slate-500">No projects yet. Create one to organise your research notes.</p>
          ) : (
            <ul className="space-y-1">
              {projects.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(project.id)}
                    className={`block w-full rounded-md px-2 py-1.5 text-left text-xs ${
                      activeId === project.id ? "bg-emerald-50 text-emerald-900" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block truncate font-medium">{project.title}</span>
                    <span className="text-[11px] text-slate-500">{project.status}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div className="space-y-4">
          {active ? (
            <>
              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{active.title}</h2>
                    {active.research_question ? (
                      <p className="mt-0.5 text-sm text-slate-700">Question: {active.research_question}</p>
                    ) : (
                      <p className="mt-0.5 text-xs text-slate-500">No research question recorded yet.</p>
                    )}
                    {active.description ? <p className="mt-1 text-xs text-slate-500">{active.description}</p> : null}
                  </div>
                  <select
                    value={active.status}
                    onChange={(event) => void updateStatus(event.target.value as Project["status"])}
                    className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                    aria-label="Project status"
                  >
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <BookOpen className="h-4 w-4 text-emerald-600" /> Notes & materials
                </h3>
                <form onSubmit={addNote} className="mt-2 space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={noteTitle}
                      onChange={(event) => setNoteTitle(event.target.value)}
                      placeholder="Note title"
                      className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                    />
                    <select
                      value={noteKind}
                      onChange={(event) => setNoteKind(event.target.value)}
                      className="rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                      aria-label="Note kind"
                    >
                      <option value="note">Note</option>
                      <option value="question">Question</option>
                      <option value="method">Method</option>
                      <option value="literature">Literature</option>
                      <option value="output">Output</option>
                      <option value="source">Source link</option>
                    </select>
                  </div>
                  <textarea
                    value={noteBody}
                    onChange={(event) => setNoteBody(event.target.value)}
                    placeholder="Write the note, method, or a literature summary with the source you verified."
                    rows={3}
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                  />
                  <Button type="submit" size="sm" variant="outline" className="gap-1">
                    <Plus className="h-3.5 w-3.5" /> Save note
                  </Button>
                </form>

                {notes.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">No notes yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {notes.map((note) => (
                      <li key={note.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-slate-800">
                              {note.title} <span className="font-normal text-slate-400">· {note.kind}</span>
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">{note.body}</p>
                            <p className="mt-1 text-[11px] text-slate-400">{formatWhen(note.created_at)}</p>
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => void deleteNote(note.id)} title="Delete note">
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <AiChatPanel
                key={active.id}
                tool="research"
                projectId={active.id}
                models={models}
                suggestions={[
                  "Help me turn this topic into a researchable question and objectives.",
                  "Suggest a methodology and sampling approach for this study.",
                  "Draft a questionnaire outline for these variables.",
                  "Outline the analysis plan and the statistics I should report.",
                  "Structure the final report and its sections.",
                ]}
                placeholder="Ask about methodology, questionnaires, analysis plans or academic structure…"
                emptyState={
                  <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                    <p className="flex items-center gap-1.5 font-medium text-slate-800">
                      <FlaskConical className="h-3.5 w-3.5 text-emerald-600" /> Grounded research help
                    </p>
                    <p className="mt-1">
                      The assistant will not invent citations or DOIs. Verify every source in Google Scholar, AJOL or the
                      publisher before you cite it.
                    </p>
                  </div>
                }
              />
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-sm text-slate-500">
              Create a research project to save notes and keep the assistant in context.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
