import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { AccountHeader } from "@/components/dashboard/account-header";
import { AccountPanel } from "@/components/dashboard/account-panel";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ApiKeyManager, type ApiKeyRow, type ApiUsageRow } from "./key-manager";

export const metadata: Metadata = { title: "API keys" };

export const dynamic = "force-dynamic";

export default async function ApiKeysPage() {
  await requireSession();
  const supabase = createClient();
  if (!supabase) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <AccountHeader
          eyebrow="Account"
          title="API keys"
          description="Programmatic access to the SYNTRIX dataset catalogue for your own applications and analyses."
        />
      </div>
    );
  }

  const { data: keyRows } = await supabase
    .from("api_keys")
    .select("id, name, key_prefix, scopes, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false });

  const { data: usageRows } = await supabase.rpc("api_key_usage");

  const keys = (keyRows ?? []) as ApiKeyRow[];
  const usage = (usageRows ?? []) as unknown as ApiUsageRow[];

  return (
    <div className="space-y-5 sm:space-y-6">
      <AccountHeader
        eyebrow="Account"
        title="API keys"
        description="Programmatic access to the SYNTRIX dataset catalogue for your own applications and analyses."
      />

      <AccountPanel
        title="Your keys"
        description="A key is shown once, at creation. SYNTRIX stores only a hash of it, so a lost key cannot be recovered — create another one."
        icon={<KeyRound className="h-4 w-4 text-emerald-600" />}
      >
        <ApiKeyManager initialKeys={keys} initialUsage={usage} />
      </AccountPanel>

      <AccountPanel
        title="Using the API"
        description="Send the key as a bearer token. Every endpoint is documented."
        icon={<KeyRound className="h-4 w-4 text-emerald-600" />}
      >
        <div className="space-y-3 text-sm leading-6 text-slate-600">
          <pre className="overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 font-mono text-xs text-emerald-200">
{`curl https://syntrix-beta.vercel.app/api/v1/datasets \\
  -H "Authorization: Bearer sk_live_..." \\
  -H "Accept: application/json"`}
          </pre>
          <p>
            Read the{" "}
            <Link href="/docs/api" className="font-medium text-emerald-700 hover:underline">
              API documentation
            </Link>{" "}
            for the full endpoint list, the rate limits and the error shape.
          </p>
        </div>
      </AccountPanel>
    </div>
  );
}
