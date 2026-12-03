"use client";

import * as React from "react";
import Link from "next/link";
import {
  FolderOpen,
  Globe,
  Loader2,
  Lock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

type CollectionDataset = {
  id: string;
  title: string;
  slug: string;
  source_name: string;
  file_format: string | null;
  status: string;
};

type Collection = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  visibility: "private" | "public";
  created_at: string;
  count: number;
  datasets: CollectionDataset[];
};

export function CollectionsManager({
  initialCollections,
}: {
  initialCollections: Collection[];
}) {
  const [collections, setCollections] = React.useState(initialCollections);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [visibility, setVisibility] = React.useState<"private" | "public">("private");
  const [creating, setCreating] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function reload() {
    const response = await fetch("/api/account/collections");
    if (!response.ok) return;
    const payload = await response.json();
    setCollections(payload.collections ?? []);
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Give the collection a name.");
      return;
    }
    setBusy("create");
    setError(null);
    try {
      const response = await fetch("/api/account/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, visibility }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The collection could not be created.");
      }
      setName("");
      setDescription("");
      setVisibility("private");
      setCreating(false);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The collection could not be created.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    setBusy(id);
    setError(null);
    try {
      const response = await fetch(`/api/account/collections/${id}`, { method: "DELETE" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The collection could not be deleted.");
      }
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The collection could not be deleted.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleVisibility(collection: Collection) {
    setBusy(collection.id);
    setError(null);
    try {
      const response = await fetch(`/api/account/collections/${collection.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visibility: collection.visibility === "public" ? "private" : "public",
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The collection could not be updated.");
      }
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The collection could not be updated.");
    } finally {
      setBusy(null);
    }
  }

  async function removeDataset(collectionId: string, datasetId: string) {
    setBusy(collectionId);
    setError(null);
    try {
      const response = await fetch(`/api/account/collections/${collectionId}/items`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataset_id: datasetId }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The dataset could not be removed.");
      }
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The dataset could not be removed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {creating ? (
        <form
          onSubmit={create}
          className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="collection-name" className="block text-sm font-medium text-slate-700">
              Name
            </label>
            <Input
              id="collection-name"
              value={name}
              maxLength={80}
              placeholder="e.g. Nigeria health indicators"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="collection-description" className="block text-sm font-medium text-slate-700">
              Description (optional)
            </label>
            <Textarea
              id="collection-description"
              rows={2}
              maxLength={400}
              placeholder="What this group of datasets is for."
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="collection-visibility" className="block text-sm font-medium text-slate-700">
              Visibility
            </label>
            <select
              id="collection-visibility"
              value={visibility}
              onChange={(event) => setVisibility(event.target.value as "private" | "public")}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-slate-900 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 md:h-10 md:text-sm"
            >
              <option value="private">Private — only you can see it</option>
              <option value="public">Public — anyone can view it</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy === "create"}>
              {busy === "create" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Create collection
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="h-3.5 w-3.5" />
          New collection
        </Button>
      )}

      {error ? (
        <p role="alert" className="rounded-md border-l-4 border-rose-500 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      ) : null}

      {collections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
          <FolderOpen className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm text-slate-600">
            You have no collections yet. Group the datasets you use into a collection
            and they will be waiting here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {collections.map((collection) => (
            <li
              key={collection.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900">{collection.name}</h3>
                  {collection.description ? (
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">
                      {collection.description}
                    </p>
                  ) : null}
                  <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <Badge variant={collection.visibility === "public" ? "info" : "muted"}>
                      {collection.visibility === "public" ? (
                        <Globe className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      {collection.visibility === "public" ? "Public" : "Private"}
                    </Badge>
                    <span>
                      {collection.count} dataset{collection.count === 1 ? "" : "s"}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === collection.id}
                    onClick={() => void toggleVisibility(collection)}
                  >
                    {collection.visibility === "public" ? "Make private" : "Make public"}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${collection.name}`}
                    disabled={busy === collection.id}
                    onClick={() => void remove(collection.id)}
                  >
                    <Trash2 className="h-4 w-4 text-slate-400" />
                  </Button>
                </div>
              </div>

              {collection.datasets.length > 0 ? (
                <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
                  {collection.datasets.map((dataset) => (
                    <li
                      key={dataset.id}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <Link
                        href={`/datasets/${dataset.slug}`}
                        className="min-w-0 truncate text-sm text-slate-700 hover:text-emerald-700"
                      >
                        {dataset.title}
                        <span className="ml-2 text-xs text-slate-400">
                          {dataset.source_name}
                        </span>
                      </Link>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ${dataset.title} from ${collection.name}`}
                        disabled={busy === collection.id}
                        onClick={() => void removeDataset(collection.id, dataset.id)}
                      >
                        <X className="h-4 w-4 text-slate-400" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
