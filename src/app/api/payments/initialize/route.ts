import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  initPayment,
  missingPaymentConfiguration,
  paymentsEnabled,
  type PaymentProvider,
} from "@/lib/payments/providers";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * POST /api/payments/initialize
 * { provider: "paystack" | "flutterwave", amountNgn: number, purpose: string }
 *
 * Creates a pending payment order and returns the provider's authorization URL.
 * Refuses to charge anyone while payments are not activated — see
 * src/lib/payments/providers.ts for the activation checklist.
 */
export async function POST(request: Request) {
  const limit = checkRateLimit(`payments:${clientIp(request)}`, 5, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests." },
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
    return NextResponse.json({ ok: false, message: "Sign in first." }, { status: 401 });
  }

  let body: { provider?: PaymentProvider; amountNgn?: number; purpose?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid request body." }, { status: 400 });
  }

  const provider = body.provider === "flutterwave" ? "flutterwave" : "paystack";
  const amountNgn = Number(body.amountNgn);
  const purpose = (body.purpose ?? "SYNTRIX service").slice(0, 200);

  if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
    return NextResponse.json({ ok: false, message: "Invalid amount." }, { status: 400 });
  }

  if (!paymentsEnabled()) {
    return NextResponse.json(
      {
        ok: false,
        status: "not_activated",
        message: `Payments are not activated on SYNTRIX. Before any charge is possible: create and verify ${provider === "paystack" ? "a Paystack" : "a Flutterwave"} account, configure credentials, complete sandbox testing, and enable payments deliberately. Missing: ${missingPaymentConfiguration().join(", ")}.`,
      },
      { status: 501 }
    );
  }

  const reference = `SYN-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`.toUpperCase();

  // Record the order as pending before contacting the provider.
  const { data: order, error: orderError } = await supabase
    .from("payment_orders")
    .insert({
      profile_id: user.id,
      provider,
      purpose,
      amount_ngn: amountNgn,
      currency: "NGN",
      provider_reference: reference,
      status: "pending",
    })
    .select("id")
    .single();

  if (orderError || !order) {
    return NextResponse.json(
      { ok: false, message: `Could not create the order: ${orderError?.message ?? "unknown error"}` },
      { status: 500 }
    );
  }

  const result = await initPayment({
    provider,
    email: user.email ?? "",
    amountNgn,
    purpose,
    reference,
    callbackUrl: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/dashboard?payment=callback`,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    orderId: order.id,
    reference: result.reference,
    authorizationUrl: result.authorizationUrl,
  });
}
