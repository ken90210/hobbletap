"use server";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { FieldError, email as emailField, httpsUrl, phone as phoneField, text } from "@/lib/profiles";
import { DESIGNS, KINDS, MAX_QTY, PERSON_KEYS, WHO, priceOf, ukPostcode, validPhone, validTown, type Branding, type Kind, type Person, type PersonKey, type Who } from "@/lib/order";
import { createCheckout, stripeReady } from "@/lib/stripe";

export type OrderInput = {
  kind: Kind;
  who: Who;
  quantity: number;
  same_info: boolean;
  branding: Branding;
  people: Person[];
  artwork_paths: string[];
  customer_name: string;
  email: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  postcode: string;
  marketing_consent?: boolean;
};

export type OrderResult =
  | { ok: true; reference: string; total: number; email: string; payUrl: string | null }
  | { ok: false; error: string };

const PATH = /^pending\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|pdf)$/;
const URL_KEYS: PersonKey[] = ["website", "booking", "google_review", "portfolio", "card_url"];
const LONG_KEYS: PersonKey[] = ["bio", "other_social", "other_links", "design_notes", "card_notes", "address"];

function clean(v: unknown, max: number) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function cleanPerson(raw: Person, n: number, kind: Kind): Person {
  const out: Person = {};
  const who = n > 0 ? ` for person ${n}` : "";
  for (const k of PERSON_KEYS) {
    const v = clean(raw?.[k], LONG_KEYS.includes(k) ? (k === "bio" ? 600 : 1000) : 300);
    if (!v) continue;
    if (k.endsWith("_path")) {
      if (PATH.test(v)) out[k] = v;
      continue;
    }
    if (URL_KEYS.includes(k)) {
      out[k] = httpsUrl(v, `${k === "card_url" ? "The card link" : k.replace("_", " ")}${who}`)!;
      continue;
    }
    if (k === "email") {
      out[k] = emailField(v)!;
      continue;
    }
    out[k] = v;
  }
  if (kind !== "card" && !out.first_name) throw new FieldError(`Add a first name${who}.`);
  if (kind === "card" && !out.card_url) throw new FieldError(`Add the web address the card should open${who}.`);
  return out;
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "hobbletap.com";
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export async function placeOrder(input: OrderInput): Promise<OrderResult> {
  try {
    if (!input || !(input.kind in KINDS)) throw new FieldError("Choose what you'd like to order.");
    if (!(input.who in WHO)) throw new FieldError("Choose who you're ordering for.");
    const qty = input.who === "me" ? 1 : Math.floor(Number(input.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > MAX_QTY) throw new FieldError(`Choose between 1 and ${MAX_QTY}. For more, get in touch for a quote.`);
    const same = Boolean(input.same_info);
    const price = priceOf(input.kind, input.who, qty, same);

    const peopleIn = Array.isArray(input.people) ? input.people.slice(0, price.sets) : [];
    if (peopleIn.length !== price.sets) throw new FieldError("Some details are missing. Go back and check each person.");
    const people = peopleIn.map((p, i) => cleanPerson(p, price.sets > 1 ? i + 1 : 0, input.kind));

    const b = input.branding ?? {};
    const branding: Record<string, string> = {};
    if (b.shared === "yes" || b.shared === "no") branding.shared = b.shared;
    for (const k of ["logo_path", "cover_path"] as const) if (b[k] && PATH.test(b[k]!)) branding[k] = b[k]!;
    for (const k of ["brand_colours", "card_colours"] as const) if (clean(b[k], 200)) branding[k] = clean(b[k], 200);
    if (clean(b.design_notes, 1000)) branding.design_notes = clean(b.design_notes, 1000);
    if (b.design_style && b.design_style in DESIGNS) branding.design_style = b.design_style;

    const artwork = (Array.isArray(input.artwork_paths) ? input.artwork_paths : []).filter((p) => typeof p === "string" && PATH.test(p));
    if (artwork.length > 3) throw new FieldError("Upload up to 3 artwork files.");

    const buyerEmail = emailField(input.email);
    if (!buyerEmail) throw new FieldError("Add your email so we can confirm the order.");
    const payload = {
      kind: input.kind,
      who: input.who,
      quantity: String(qty),
      same_info: String(same),
      branding,
      people,
      artwork_paths: artwork,
      customer_name: text(input.customer_name, "Your name", 120, true),
      email: buyerEmail,
      phone: phoneField(input.phone),
      address_line1: price.cards ? text(input.address_line1, "Address", 200, true) : null,
      address_line2: price.cards ? text(input.address_line2, "Address line 2", 200) : null,
      city: price.cards ? text(input.city, "Town or city", 100, true) : null,
      postcode: price.cards ? text(input.postcode, "Postcode", 12, true) : null,
      marketing_consent: input.marketing_consent === true,
    };
    if (price.cards) {
      const pc = ukPostcode(payload.postcode ?? "");
      if (!pc) throw new FieldError("Enter a full UK postcode, like N16 5AA.");
      payload.postcode = pc;
      if (!validTown(payload.city ?? "")) throw new FieldError("Add the town or city, using letters only.");
    }
    if (payload.phone && !validPhone(payload.phone)) throw new FieldError("Check the phone number. UK numbers have 11 digits, like 07700 900123.");

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_order_v3", { p: payload });
    if (error) {
      if (error.code === "P0001") return { ok: false, error: error.message };
      console.error(error);
      return { ok: false, error: "We couldn't place your order just now. Please try again, or email hellopaperlesssociety@gmail.com." };
    }
    const r = data as { reference: string; total: number; cards: number; profiles: number; email: string };

    let payUrl: string | null = null;
    if (stripeReady()) {
      try {
        const s = await createCheckout({ reference: r.reference, email: r.email, cards: r.cards, profiles: r.profiles, origin: await origin() });
        payUrl = s.url;
      } catch {
        payUrl = null; // order is saved; we'll email a payment link
      }
    }
    return { ok: true, reference: r.reference, total: Number(r.total), email: r.email, payUrl };
  } catch (err) {
    if (err instanceof FieldError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

/** Retry payment for an unpaid order (from the thank-you page). */
export async function retryPayment(formData: FormData): Promise<{ url?: string; error?: string }> {
  const ref = String(formData.get("ref") ?? "").slice(0, 20);
  const mail = String(formData.get("email") ?? "").slice(0, 254);
  if (!stripeReady()) return { error: "Online payment isn't switched on yet. We'll email you a secure payment link." };
  const { data } = await createPublicClient().rpc("get_order_for_payment", { p_ref: ref, p_email: mail });
  const o = data as { reference: string; email: string; cards: number; profiles: number; status: string } | null;
  if (!o) return { error: "We couldn't find that order. Check the reference and email." };
  if (o.status !== "awaiting_payment") return { error: "This order has already been paid." };
  try {
    const s = await createCheckout({ reference: o.reference, email: o.email, cards: o.cards, profiles: o.profiles, origin: await origin() });
    return { url: s.url ?? undefined };
  } catch {
    return { error: "Payment couldn't start just now. Please try again in a minute." };
  }
}
