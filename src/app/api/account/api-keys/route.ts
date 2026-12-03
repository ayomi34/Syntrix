import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateApiKey } from "@/lib/api-keys";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST   /api/account/api-keys   { name }  → creates a key, returns it once
 * DELETE /api/account/api-keys   { id }    → revokes a key
 *
 * The member-facing counterpart to the developer API. It authenticates with
 * the member's session cookie, generates the secret on the server, stores
 * only its hash, and returns the plaintext exactly once.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`api-key-create:${clientIp(request)}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many keys created. Try again later." },
      { status: 429 }
    );
  }

  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to create an API key." },
      { status: 401 }
    );
  }

  let body: { name?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  if (name.length < 3 || name.length > 80) {
    return NextResponse.json(
      { ok: false, message: "Give the key a name between 3 and 80 characters." },
      { status: 400 }
    );
  }

  const generated = generateApiKey();

  const { data: id, error } = await supabase.rpc("create_api_key", {
    key_name: name,
    key_prefix: generated.prefix,
    key_hash: generated.hash,
    key_scopes: ["datasets:read", "datasets:download"],
  });

  if (error || !id) {
    return NextResponse.json(
      { ok: false, message: error?.message ?? "The key could not be created." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    id,
    key: generated.plaintext,
    prefix: generated.prefix,
    message: "Copy this key now. It will not be shown again.",
  });
}

export async function DELETE(request: Request) {
  const supabase = createClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sign in to revoke an API key." },
      { status: 401 }
    );
  }

  let body: { id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  if (!body.id) {
    return NextResponse.json({ ok: false, message: "A key id is required." }, { status: 400 });
  }

  const { error } = await supabase.rpc("revoke_api_key", { target: body.id });
  if (error) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: error.message.includes("does not exist") ? 404 : 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
