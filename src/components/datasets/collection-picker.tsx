"use client";

import * as React from "react";
import { Check, FolderPlus, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Add a dataset to one of the member's collections.
 *
 * The list comes from the member's own collections, and adding or removing
 * goes through `/api/account/collections`, which is where the ownership and
 * visibility rules are applied.
 */

type Collection = {
  id: string;
  name: string;
  description: string | null;
  visibility: "private" | "public";
  count: number;
  datasets: { id: string }[];
};

export function CollectionPicker({ datasetId }: { datasetId: string }) {
  const [collections, setCollections] = React.useState<Collection[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/account/collections");
      if (!response.ok) throw new Error("Your collections could not be loaded.");
      const payload = await response.json();
      setCollections(payload.collections ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your collections could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  async function toggle(collection: Collection) {
    const already = collection.datasets.some((item) => item.id === datasetId);
    setBusy(collection.id);
    setError(null);
    try {
      const response = await fetch(`/api/account/collections/${collection.id}/items`, {
        method: already ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataset_id: datasetId }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The collection could not be updated.");
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The collection could not be updated.");
    } finally {
      setBusy(null);
    }
  }

  async function createAndAdd() {
    const name = newName.trim();
    if (!name) return;
    setBusy("create");
    setError(null);
    try {
      const response = await fetch("/api/account/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.collection?.id) {
        throw new Error(payload?.message ?? "The collection could not be created.");
      }
      const collectionId = payload.collection.id as string;
      const addResponse = await fetch(`/api/account/collections/${collectionId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataset_id: datasetId }),
      });
      if (!addResponse.ok) {
        const addPayload = await addResponse.json().catch(() => null);
        throw new Error(addPayload?.message ?? "The dataset could not be added.");
      }
      setNewName("");
      setCreating(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The collection could not be created.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FolderPlus className="h-4 w-4" />
            )}
            Add to collection
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>Your collections</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {collections && collections.length > 0 ? (
            collections.map((collection) => {
              const already = collection.datasets.some((item) => item.id === datasetId);
              return (
                <DropdownMenuItem
                  key={collection.id}
                  onSelect={(event) => {
                    event.preventDefault();
                    void toggle(collection);
                  }}
                  className="cursor-pointer"
                >
                  <span className="flex-1 truncate">
                    {collection.name}
                    <span className="ml-1 text-xs text-slate-400">
                      ({collection.count})
                    </span>
                  </span>
                  {already ? <Check className="h-4 w-4 text-emerald-600" /> : null}
                </DropdownMenuItem>
              );
            })
          ) : (
            <p className="px-3 py-2 text-xs leading-5 text-slate-500">
              {loading
                ? "Loading your collections…"
                : "You have no collections yet. Create one below."}
            </p>
          )}
          <DropdownMenuSeparator />
          {creating ? (
            <div className="px-3 py-2">
              <label
                htmlFor="new-collection-name"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                New collection name
              </label>
              <Input
                id="new-collection-name"
                value={newName}
                maxLength={80}
                autoFocus
                placeholder="e.g. Nigeria health indicators"
                onChange={(event) => setNewName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void createAndAdd();
                  }
                }}
              />
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  disabled={busy === "create" || !newName.trim()}
                  onClick={() => void createAndAdd()}
                >
                  {busy === "create" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Create and add
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                setCreating(true);
              }}
              className="cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New collection
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? (
        <span role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </span>
      ) : null}
    </span>
  );
}
