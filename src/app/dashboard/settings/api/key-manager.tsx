"use client";

import * as React from "react";
import { Check, Copy, KeyRound, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";

export type ApiKeyRow = {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

export type ApiUsageRow = {
  key_id: string;
  key_name: string;
  requests: number;
  last_used_at: string | null;
  errors: number;
  avg_duration_ms: number;
};

/**
 * API key management.
 *
 * The plaintext key is returned once by the server and never stored, so the
 * interface shows it in a one-time panel with a copy button and then forgets
 * it. Revoking a key is immediate and permanent.
 */
export function ApiKeyManager({
  initialKeys,
  initialUsage,
}: {
  initialKeys: ApiKeyRow[];
  initialUsage: ApiUsageRow[];
}) {
  const supabase = React.useMemo(() => createClient(), []);
  const [keys, setKeys] = React.useState(initialKeys);
  const [usage, setUsage] = React.useState(initialUsage);
  const [name, setName] = React.useState("");
  const [plaintext, setPlaintext] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function refresh() {
    const { data } = await supabase.rpc("api_key_usage");
    if (data) {
      const rows = data as unknown as {
        key_id: string;
        key_name: string;
        requests: number;
        last_used_at: string | null;
        errors: number;
        avg_duration_ms: number;
      }[];
      setUsage(rows);
    }
  }

  async function createKey(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPlaintext(null);
    if (name.trim().length < 3) {
      setError("Give the key a name of at least three characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        setError(payload.message ?? "The key could not be created.");
        return;
      }
      setPlaintext(payload.key as string);
      setName("");
      const { data } = await supabase
        .from("api_keys")
        .select("id, name, key_prefix, scopes, created_at, last_used_at, revoked_at")
        .order("created_at", { ascending: false });
      setKeys((data ?? []) as ApiKeyRow[]);
      await refresh();
    } catch {
      setError("The key could not be created. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(id: string) {
    setError(null);
    setBusy(true);
    try {
      const { error: rpcError } = await supabase.rpc("revoke_api_key", {
        target: id,
      });
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      setKeys((current) =>
        current.map((key) =>
          key.id === id ? { ...key, revoked_at: new Date().toISOString() } : key
        )
      );
      await refresh();
    } catch {
      setError("The key could not be revoked.");
    } finally {
      setBusy(false);
    }
  }

  async function copyKey() {
    if (!plaintext) return;
    try {
      await navigator.clipboard.writeText(plaintext);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copying failed. Select the key and copy it manually.");
    }
  }

  const usageFor = (id: string) => usage.find((row) => row.key_id === id);

  return (
    <div className="space-y-5">
      <form onSubmit={createKey} className="space-y-3">
        <label htmlFor="api-key-name" className="text-sm font-medium text-slate-900">
          New API key
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="api-key-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Analytics pipeline (read only)"
            maxLength={80}
          />
          <Button type="submit" disabled={busy} className="shrink-0">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Create key
          </Button>
        </div>
        <p className="text-xs leading-5 text-slate-500">
          A key can read the dataset catalogue and download published files. It
          cannot read anything about your account, post content, or anything
          that is not published.
        </p>
      </form>

      {plaintext ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-900">
            Copy this key now. It will not be shown again.
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 overflow-x-auto rounded bg-white px-3 py-2 font-mono text-xs text-slate-800">
              {plaintext}
            </code>
            <Button type="button" size="sm" variant="outline" onClick={copyKey}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-medium text-rose-600">
          {error}
        </p>
      ) : null}

      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {keys.length === 0 ? (
          <li className="py-4 text-sm text-slate-500">
            You have no API keys yet.
          </li>
        ) : (
          keys.map((key) => {
            const stats = usageFor(key.id);
            const revoked = Boolean(key.revoked_at);
            return (
              <li key={key.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    {key.name}
                    {revoked ? <Badge variant="muted">Revoked</Badge> : null}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {key.key_prefix}…
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {stats
                      ? `${stats.requests} request${stats.requests === 1 ? "" : "s"} · ${stats.errors} error${stats.errors === 1 ? "" : "s"}`
                      : "No requests yet"}
                    {stats?.avg_duration_ms ? ` · ${stats.avg_duration_ms} ms average` : ""}
                  </p>
                </div>
                {!revoked ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void revokeKey(key.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Revoke
                  </Button>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
