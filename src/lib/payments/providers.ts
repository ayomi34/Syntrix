/**
 * Payment provider abstraction for Paystack and Flutterwave.
 *
 * IMPORTANT: Payments are NOT ACTIVATED. Live charging stays disabled until:
 *   1. Provider accounts are created and business-verified,
 *   2. Test/sandbox credentials are configured and verified end-to-end,
 *   3. A responsible party explicitly enables payments with
 *      NEXT_PUBLIC_PAYMENTS_ENABLED=true.
 *
 * This module prepares the architecture — order records, provider adapters and
 * Naira-denominated pricing — without ever initiating a charge by accident.
 */

export type PaymentProvider = "paystack" | "flutterwave";

export type InitPaymentInput = {
  provider: PaymentProvider;
  email: string;
  amountNgn: number;
  purpose: string;
  reference: string;
  callbackUrl: string;
};

export type InitPaymentResult =
  | { ok: true; authorizationUrl: string; reference: string }
  | { ok: false; message: string };

export function paymentsEnabled(): boolean {
  return (
    process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true" &&
    Boolean(process.env.PAYSTACK_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY)
  );
}

export function missingPaymentConfiguration(): string[] {
  const missing: string[] = [];
  if (!process.env.PAYSTACK_SECRET_KEY && !process.env.FLUTTERWAVE_SECRET_KEY) {
    missing.push("PAYSTACK_SECRET_KEY or FLUTTERWAVE_SECRET_KEY");
  }
  if (process.env.NEXT_PUBLIC_PAYMENTS_ENABLED !== "true") {
    missing.push("NEXT_PUBLIC_PAYMENTS_ENABLED=true (explicit activation switch)");
  }
  return missing;
}

/**
 * Initialise a payment with the chosen provider.
 * Refuses to run while payments are disabled — by design.
 */
export async function initPayment(input: InitPaymentInput): Promise<InitPaymentResult> {
  if (!paymentsEnabled()) {
    return {
      ok: false,
      message: `Payments are not activated. Missing configuration: ${missingPaymentConfiguration().join(", ")}. Complete provider onboarding and testing before enabling live charges.`,
    };
  }

  if (input.amountNgn <= 0) {
    return { ok: false, message: "Amount must be greater than zero." };
  }

  if (input.provider === "paystack") {
    return initPaystack(input);
  }
  return initFlutterwave(input);
}

async function initPaystack(input: InitPaymentInput): Promise<InitPaymentResult> {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    return { ok: false, message: "PAYSTACK_SECRET_KEY is not configured." };
  }
  try {
    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email,
        amount: Math.round(input.amountNgn * 100), // kobo
        currency: "NGN",
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: { purpose: input.purpose, platform: "SYNTRIX" },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json();
    if (!response.ok || !data?.data?.authorization_url) {
      return {
        ok: false,
        message: `Paystack rejected the transaction: ${data?.message ?? response.status}`,
      };
    }
    return {
      ok: true,
      authorizationUrl: data.data.authorization_url,
      reference: input.reference,
    };
  } catch {
    return { ok: false, message: "Could not reach Paystack. Try again later." };
  }
}

async function initFlutterwave(input: InitPaymentInput): Promise<InitPaymentResult> {
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secretKey) {
    return { ok: false, message: "FLUTTERWAVE_SECRET_KEY is not configured." };
  }
  try {
    const response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tx_ref: input.reference,
        amount: input.amountNgn,
        currency: "NGN",
        redirect_url: input.callbackUrl,
        customer: { email: input.email },
        customizations: {
          title: "SYNTRIX",
          description: input.purpose,
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json();
    if (!response.ok || data?.status !== "success" || !data?.data?.link) {
      return {
        ok: false,
        message: `Flutterwave rejected the transaction: ${data?.message ?? response.status}`,
      };
    }
    return { ok: true, authorizationUrl: data.data.link, reference: input.reference };
  } catch {
    return { ok: false, message: "Could not reach Flutterwave. Try again later." };
  }
}
