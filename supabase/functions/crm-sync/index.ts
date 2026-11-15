// Paperless Society → GoHighLevel CRM, one-way contact sync. Supabase is the master; nothing
// is ever written back. Called only by the database (crm_sync_kick, with the x-crm-secret
// header checked against Vault) when an event is queued, and every 5 minutes for retries.
//
// Edge Function secrets (Supabase → Edge Functions → Secrets):
//   CRM_SYNC_MODE     off (default) | test | live   — nothing is sent while "off"
//   GHL_API_TOKEN     GoHighLevel Private Integration token (contacts + tags only)
//   GHL_LOCATION_ID   optional, defaults to the Paperless Society location
//   CRM_TEST_EMAIL_LIKE  optional, test mode only processes emails matching this
//                        SQL LIKE pattern (default '%+crmtest@%')
//   RESEND_API_KEY / ORDER_ALERT_TO  already set for order alerts; reused for failure alerts
//
// Logs carry event IDs and short error categories only, never names, emails or phone numbers.

import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const MODE = (Deno.env.get("CRM_SYNC_MODE") ?? "off").trim().toLowerCase();
const TOKEN = Deno.env.get("GHL_API_TOKEN") ?? "";
const LOCATION = Deno.env.get("GHL_LOCATION_ID") ?? "oCiCdwRGku39A07fjQtr";
const TEST_LIKE = Deno.env.get("CRM_TEST_EMAIL_LIKE") ?? "%+crmtest@%";
const API = "https://services.leadconnectorhq.com";
const SOURCE_TAG = "pls-website";
const MAX_ATTEMPTS = 5;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type OutboxRow = {
  id: string;
  event_type: "registration" | "order_placed" | "order_paid" | "enquiry";
  source_table: string;
  source_id: string;
  email: string | null;
  attempts: number;
};

type Want = string | number | boolean | string[];
type Contact = {
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  companyName?: string;
  userId?: string;
  consent: { given: boolean; at?: string; source?: string };
  fields: Record<string, Want>;
  tags: string[];
  registration?: boolean;
};

class SyncError extends Error {
  constructor(public category: string, public retry: boolean, public retryAfterMs?: number) {
    super(category);
  }
}

// ── GoHighLevel API ──
async function ghl(method: string, path: string, body?: unknown) {
  let res: Response;
  try {
    res = await fetch(API + path, {
      method,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        Version: "2021-07-28",
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new SyncError("crm_network", true);
  }
  if (res.ok) return res.status === 204 ? {} : await res.json().catch(() => ({}));
  const ra = Number(res.headers.get("retry-after"));
  if (res.status === 429 || res.status >= 500) {
    throw new SyncError(`crm_${res.status}`, true, Number.isFinite(ra) && ra > 0 ? ra * 1000 : undefined);
  }
  throw new SyncError(`crm_${res.status}`, false); // 400/401/403/404/422: fix first, don't retry
}

// Custom fields, looked up by name once per run (IDs are never hard-coded)
type Field = { id: string; name: string; dataType: string; picklistOptions?: unknown[] };
let fieldCache: Map<string, Field> | null = null;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
async function fields() {
  if (fieldCache) return fieldCache;
  const r = await ghl("GET", `/locations/${LOCATION}/customFields?model=contact`);
  fieldCache = new Map();
  for (const f of (r.customFields ?? []) as Field[]) fieldCache.set(norm(f.name), f);
  return fieldCache;
}

// Our names for each value → the CRM field names it may have been created under
const FIELD_NAMES: Record<string, string[]> = {
  supabase_user_id: ["Supabase User ID"],
  marketing_consent: ["Marketing Consent"],
  consent_date: ["Consent Date", "Marketing Consent Date"],
  consent_source: ["Consent Source", "Marketing Consent Source"],
  registration_date: ["Registration Date"],
  nfc_status: ["NFC Card Order Status", "NFC Order Status"],
  nfc_date: ["NFC Order Date", "NFC Card Order Date"],
  nfc_qty: ["NFC Quantity", "NFC Card Quantity", "NFC Cards Ordered"],
  audit_status: ["Paper Audit Status"],
  monthly_paper_spend: ["Monthly Paper Spend"],
  staff: ["Number of Staff", "Staff Count", "Team Size"],
};

/** Turns a wanted value into what the CRM field accepts, or undefined to leave it alone. */
function coerce(f: Field, want: Want): unknown {
  const options = (f.picklistOptions ?? []).map((o) => (typeof o === "string" ? o : String((o as { label?: string })?.label ?? "")));
  const candidates = (Array.isArray(want) ? want : [want]).map(String);
  const pick = () => {
    for (const c of candidates) {
      const hit = options.find((o) => norm(o) === norm(c));
      if (hit) return hit;
    }
    return undefined;
  };
  switch (f.dataType) {
    case "NUMERICAL":
    case "MONETORY": {
      const n = Number(candidates[0]);
      return Number.isFinite(n) ? n : undefined;
    }
    case "DATE":
      return /^\d{4}-\d{2}-\d{2}/.test(candidates[0]) ? candidates[0].slice(0, 10) : undefined;
    case "SINGLE_OPTIONS":
    case "RADIO":
      return pick();
    case "CHECKBOX":
    case "MULTIPLE_OPTIONS": {
      const p = pick();
      return p ? [p] : undefined;
    }
    case "TEXT":
    case "LARGE_TEXT":
    case "TEXTBOX_LIST":
      return candidates[0] || undefined;
    default:
      return undefined; // file uploads etc. — never written by the sync
  }
}

async function customFieldPayload(want: Record<string, Want>) {
  const map = await fields();
  const out: { id: string; field_value: unknown }[] = [];
  for (const [key, value] of Object.entries(want)) {
    const f = (FIELD_NAMES[key] ?? []).map((n) => map.get(norm(n))).find(Boolean);
    if (!f) continue;
    const v = coerce(f, value);
    if (v !== undefined && v !== "") out.push({ id: f.id, field_value: v });
  }
  return out;
}

// ── Cleaning ──
function ukPhone(raw?: string | null) {
  const p = String(raw ?? "").replace(/[^\d+]/g, "");
  if (/^\+44\d{10}$/.test(p)) return p;
  if (/^0044\d{10}$/.test(p)) return "+" + p.slice(2);
  if (/^44\d{10}$/.test(p)) return "+" + p;
  if (/^0\d{10}$/.test(p)) return "+44" + p.slice(1);
  if (/^\+[1-9]\d{7,14}$/.test(p)) return p;
  return undefined; // never guess a number
}
function splitName(name?: string | null) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return {};
  return { firstName: parts[0].slice(0, 60), lastName: parts.slice(1).join(" ").slice(0, 80) || undefined };
}
const clean = (v: unknown, max = 120) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : undefined;
};
const validEmail = (e?: string | null) => !!e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// ── Build the contact for each event from the current source row ──
async function load(ev: OutboxRow): Promise<Contact | null> {
  if (ev.event_type === "registration") {
    const { data, error } = await admin.auth.admin.getUserById(ev.source_id);
    if (error || !data?.user) return null;
    const u = data.user;
    const m = (u.user_metadata ?? {}) as Record<string, unknown>;
    return {
      email: String(u.email ?? "").toLowerCase(),
      userId: u.id,
      consent: { given: m.marketing_consent === true, at: clean(m.consent_at, 40), source: "Website sign-up" },
      fields: { supabase_user_id: u.id, registration_date: String(u.email_confirmed_at ?? u.created_at ?? "") },
      tags: ["free-profile"],
      registration: true,
    };
  }

  if (ev.source_table === "orders") {
    const { data: o } = await admin.from("orders")
      .select("id, user_id, customer_name, email, phone, print_company, people, status, cards_qty, profiles_qty, created_at, paid_at, marketing_consent, consent_at")
      .eq("id", ev.source_id).maybeSingle();
    if (!o) return null;
    const first = Array.isArray(o.people) && o.people[0] ? o.people[0] as Record<string, string> : {};
    const paid = ev.event_type === "order_paid";
    const cards = Number(o.cards_qty ?? 0);
    const tags = paid
      ? ["active-customer", ...(cards > 0 ? ["nfc-order"] : []), ...(Number(o.profiles_qty ?? 0) > 0 ? ["profile-order"] : [])]
      : ["order-started"];
    const f: Record<string, Want> = {};
    if (o.user_id) f.supabase_user_id = o.user_id;
    if (cards > 0) {
      f.nfc_status = paid ? ["Paid", "Ordered", "Order Placed", "Confirmed"] : ["Awaiting Payment", "Pending", "Order Started"];
      f.nfc_date = String((paid ? o.paid_at : o.created_at) ?? "");
      f.nfc_qty = cards;
    }
    return {
      email: String(o.email ?? "").toLowerCase(),
      ...splitName(o.customer_name),
      phone: ukPhone(o.phone),
      companyName: clean(o.print_company ?? first.company),
      userId: o.user_id ?? undefined,
      consent: { given: o.marketing_consent === true, at: o.consent_at ?? undefined, source: "Website checkout" },
      fields: f,
      tags,
    };
  }

  if (ev.source_table === "enquiries") {
    const { data: q } = await admin.from("enquiries")
      .select("id, kind, name, email, phone, company, details, created_at").eq("id", ev.source_id).maybeSingle();
    if (!q) return null;
    const d = (q.details ?? {}) as Record<string, unknown>;
    const audit = q.kind === "paper_audit";
    const f: Record<string, Want> = {};
    if (audit) {
      f.audit_status = ["Requested", "Pending", "Not Started"];
      if (typeof d.monthly_spend === "string" && d.monthly_spend !== "Not sure") f.monthly_paper_spend = d.monthly_spend;
      if (typeof d.team_size === "string") f.staff = d.team_size;
    }
    const source = audit ? "Website paper audit form" : q.kind === "team_quote" ? "Website team quote form" : "Website contact form";
    return {
      email: String(q.email ?? "").toLowerCase(),
      ...splitName(q.name),
      phone: ukPhone(q.phone),
      companyName: clean(q.company),
      consent: { given: d.marketing_consent === true, at: q.created_at, source },
      fields: f,
      tags: audit ? ["paper-audit-requested"] : q.kind === "team_quote" ? ["business-enquiry", "team-quote"] : ["business-enquiry"],
    };
  }
  return null;
}

// ── Process one event ──
async function processEvent(ev: OutboxRow) {
  const c = await load(ev);
  if (!c) throw new SyncError("source_missing", false);
  if (!validEmail(c.email)) throw new SyncError("no_valid_email", false);

  const { data: link } = await admin.from("crm_contacts").select("*").eq("email", c.email).maybeSingle();
  if (link?.erased_at) return { skipped: true };
  if (link?.user_id && c.userId && link.user_id !== c.userId) throw new SyncError("identity_conflict", false);

  // Consent only ever goes from "no" to "yes" here. Withdrawal is handled in the CRM (unsubscribe/DND).
  const consentNow = Boolean(link?.marketing_consent) || c.consent.given;
  const newlyGiven = c.consent.given && !link?.marketing_consent;
  const want: Record<string, Want> = { ...c.fields };
  if (consentNow) {
    want.marketing_consent = ["Yes", "True", "Opted In"];
    if (newlyGiven) {
      if (c.consent.at) want.consent_date = c.consent.at;
      if (c.consent.source) want.consent_source = c.consent.source;
    }
  } else if (!link?.crm_contact_id) {
    want.marketing_consent = ["No", "False"];
  }

  const base = {
    email: c.email,
    ...(c.firstName ? { firstName: c.firstName } : {}),
    ...(c.lastName ? { lastName: c.lastName } : {}),
    ...(c.phone ? { phone: c.phone } : {}),
    ...(c.companyName ? { companyName: c.companyName } : {}),
  };
  const customFields = await customFieldPayload(want);

  let contactId: string = link?.crm_contact_id ?? "";
  if (contactId) {
    // Known contact: update that exact record. No tags here (tags are added separately).
    await ghl("PUT", `/contacts/${contactId}`, { ...base, customFields });
  } else {
    const r = await ghl("POST", "/contacts/upsert", { locationId: LOCATION, ...base, source: "Paperless Society website", customFields });
    contactId = r?.contact?.id;
    if (!contactId) throw new SyncError("crm_no_contact_id", true);
  }

  // Save the link straight away, so a retry updates this contact instead of creating another
  const now = new Date().toISOString();
  const row: Record<string, unknown> = {
    email: c.email,
    crm_contact_id: contactId,
    last_synced_at: now,
    first_synced_at: link?.first_synced_at ?? now,
  };
  if (c.userId && !link?.user_id) row.user_id = c.userId;
  if (newlyGiven) Object.assign(row, { marketing_consent: true, consent_at: c.consent.at ?? now, consent_source: c.consent.source });
  const { error: saveErr } = await admin.from("crm_contacts").upsert(row, { onConflict: "email" });
  if (saveErr) {
    // e.g. user_id already linked to another email: keep going without it, never duplicate the contact
    delete row.user_id;
    const { error: again } = await admin.from("crm_contacts").upsert(row, { onConflict: "email" });
    if (again) throw new SyncError("link_save_failed", true);
  }

  // Tags are additive (never replace what's already on the contact)
  const tags = [SOURCE_TAG, ...c.tags];
  const firstRegistration = c.registration && !link?.registration_tagged_at;
  if (firstRegistration) tags.push("new-registration");
  await ghl("POST", `/contacts/${contactId}/tags`, { tags });
  if (firstRegistration) {
    await admin.from("crm_contacts").update({ registration_tagged_at: now }).eq("email", c.email);
  }
  return { contactId };
}

async function alertDeadLetter(ev: OutboxRow, category: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return;
  const to = Deno.env.get("ORDER_ALERT_TO") ?? "hellopaperlesssociety@gmail.com";
  const from = Deno.env.get("ORDER_ALERT_FROM") ?? "Paperless Society <onboarding@resend.dev>";
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to,
      subject: `CRM sync needs a look (${category})`,
      text: `One CRM sync event couldn't be sent to GoHighLevel and has stopped retrying.\n\nEvent: ${ev.id}\nType: ${ev.event_type}\nReason: ${category}\n\nNo customer details are included in this email. Look it up in Supabase → crm_outbox.`,
    }),
  }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const { data: ok } = await admin.rpc("crm_sync_check_secret", { p_secret: req.headers.get("x-crm-secret") ?? "" });
  if (ok !== true) return json({ error: "Not allowed" }, 401);

  if (MODE !== "test" && MODE !== "live") return json({ mode: "off", processed: 0 });
  if (!TOKEN) {
    console.error("crm-sync: GHL_API_TOKEN is not set");
    return json({ error: "CRM token not set" }, 503);
  }

  const { data: events, error } = await admin.rpc("crm_claim_events", {
    p_limit: 20,
    p_email_like: MODE === "test" ? TEST_LIKE : null,
  });
  if (error) {
    console.error("crm-sync: claim failed", error.code);
    return json({ error: "claim failed" }, 500);
  }

  const results: Record<string, number> = {};
  for (const ev of (events ?? []) as OutboxRow[]) {
    let status = "succeeded";
    const patch: Record<string, unknown> = { locked_until: null, processed_at: new Date().toISOString(), error_category: null };
    try {
      const r = await processEvent(ev);
      if ("skipped" in r) status = "skipped";
      else patch.crm_contact_id = r.contactId;
    } catch (e) {
      const err = e instanceof SyncError ? e : new SyncError("unexpected", true);
      patch.error_category = err.category;
      if (err.retry && ev.attempts < MAX_ATTEMPTS) {
        status = "retry_scheduled";
        const backoff = err.retryAfterMs ?? Math.min(60, 2 ** ev.attempts) * 60_000;
        patch.next_attempt_at = new Date(Date.now() + backoff + Math.random() * 30_000).toISOString();
        patch.processed_at = null;
      } else {
        status = "dead_letter";
        await alertDeadLetter(ev, err.category);
      }
      console.error(`crm-sync: event ${ev.id} (${ev.event_type}) → ${status}: ${err.category}`);
    }
    await admin.from("crm_outbox").update({ ...patch, status }).eq("id", ev.id);
    results[status] = (results[status] ?? 0) + 1;
  }
  return json({ mode: MODE, results });
});
