// Minimal Stripe Checkout helpers (server only). No SDK: two REST calls.
// Needs STRIPE_SECRET_KEY in Vercel. Without it, orders are saved and we email a payment link instead.

const API = "https://api.stripe.com/v1";

export const stripeReady = () => Boolean(process.env.STRIPE_SECRET_KEY);

function form(obj: Record<string, string | number>) {
  const b = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) b.append(k, String(v));
  return b;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok) {
    console.error("Stripe error", res.status, body?.error?.message);
    throw new Error("stripe");
  }
  return body as T;
}

export type CheckoutSession = {
  id: string;
  url: string | null;
  payment_status: "paid" | "unpaid" | "no_payment_required";
  status: "open" | "complete" | "expired";
  amount_total: number | null;
  currency: string | null;
  client_reference_id: string | null;
};

/** Creates a Checkout Session for exact quantities. Prices match submit_order_v2(). */
export async function createCheckout(opts: {
  reference: string;
  email: string;
  cards: number;
  profiles: number;
  origin: string;
}) {
  const p: Record<string, string | number> = {
    mode: "payment",
    client_reference_id: opts.reference,
    customer_email: opts.email,
    "metadata[reference]": opts.reference,
    "payment_intent_data[metadata][reference]": opts.reference,
    "payment_intent_data[description]": `Hobble Tap order ${opts.reference}`,
    success_url: `${opts.origin}/order/thanks?ref=${encodeURIComponent(opts.reference)}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${opts.origin}/order/thanks?ref=${encodeURIComponent(opts.reference)}&cancelled=1`,
  };
  let i = 0;
  if (opts.cards > 0) {
    p[`line_items[${i}][price_data][currency]`] = "gbp";
    p[`line_items[${i}][price_data][unit_amount]`] = 3000;
    p[`line_items[${i}][price_data][product_data][name]`] = "Custom-printed NFC smart card";
    p[`line_items[${i}][quantity]`] = opts.cards;
    i++;
  }
  if (opts.profiles > 0) {
    p[`line_items[${i}][price_data][currency]`] = "gbp";
    p[`line_items[${i}][price_data][unit_amount]`] = 8000;
    p[`line_items[${i}][price_data][product_data][name]`] = "Custom digital networking profile";
    p[`line_items[${i}][quantity]`] = opts.profiles;
  }
  return call<CheckoutSession>("/checkout/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form(p),
  });
}

export async function getCheckout(id: string) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) throw new Error("bad id");
  return call<CheckoutSession>(`/checkout/sessions/${id}`);
}
