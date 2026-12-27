// Hobble Tap: email the team about every website enquiry, including free sticker requests.
//
// Called only by the database (trigger on public.enquiries) with the x-alert-secret header,
// which is checked against Vault via order_alert_check_secret (service role only).
// Uses the same Edge Function secrets as order-alert: RESEND_API_KEY, and optionally
// ORDER_ALERT_TO (default hellopaperlesssociety@gmail.com) and ENQUIRY_ALERT_FROM.
// Body: { "id": "<enquiry id>" }, or { "test": true } to send a sample without an enquiry.

import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const TO = Deno.env.get("ORDER_ALERT_TO") ?? "hellopaperlesssociety@gmail.com";
const FROM = Deno.env.get("ENQUIRY_ALERT_FROM") ?? "Hobble Tap <onboarding@resend.dev>";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KIND: Record<string, string> = { contact: "Message", paper_audit: "Paper audit request", team_quote: "Quote request" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const line = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

const SAMPLE = {
  kind: "contact", name: "Test request", email: "", phone: "", company: "Example Barber",
  message: "Free sticker request", details: { request: "free sticker", area: "SW10", place: "Door or window", marketing_consent: false },
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const { data: ok } = await admin.rpc("order_alert_check_secret", { p_secret: req.headers.get("x-alert-secret") ?? "" });
  if (ok !== true) return json({ error: "Not allowed" }, 401);

  let body: { id?: string; test?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  const test = body.test === true;
  if (!test && (!body.id || !UUID.test(body.id))) return json({ error: "Bad enquiry id" }, 400);

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) {
    console.error("enquiry-alert: RESEND_API_KEY is not set, so no email was sent");
    return json({ error: "Email not set up" }, 503);
  }

  let e: Record<string, unknown> = SAMPLE;
  if (!test) {
    const { data, error } = await admin.from("enquiries").select("*").eq("id", body.id).maybeSingle();
    if (error || !data) return json({ error: "Enquiry not found" }, 404);
    e = data;
  }

  const d = (e.details ?? {}) as Record<string, unknown>;
  const sticker = d.request === "free sticker";
  const what = sticker ? "Free sticker request" : KIND[String(e.kind)] ?? "Enquiry";
  const subject = `${test ? "TEST: " : ""}${what}: ${line(e.company || e.name)}${sticker && d.area ? `, ${line(d.area)}` : ""}`.slice(0, 180);

  const row = (label: string, value: string) =>
    value ? `<tr><td style="padding:6px 12px 6px 0;color:#46645e;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:6px 0;color:#0b2b26">${value}</td></tr>` : "";
  const known = new Set(["request", "area", "place", "marketing_consent"]);
  const extra = Object.entries(d).filter(([k, v]) => !known.has(k) && v != null && String(v) !== "")
    .map(([k, v]) => row(esc(k.replaceAll("_", " ")), esc(Array.isArray(v) ? v.join(", ") : v))).join("");

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;max-width:560px">
  <h2 style="margin:0 0 12px;color:#01574b">${esc(what)}</h2>
  ${test ? "<p>This is a test of the new alert. Nobody has sent a request.</p>" : ""}
  <table style="border-collapse:collapse">
    ${row("Name", esc(e.name))}
    ${row("Business", esc(e.company))}
    ${row("Email", e.email ? `<a href="mailto:${esc(e.email)}">${esc(e.email)}</a>` : "")}
    ${row("Phone", e.phone ? `<a href="tel:${esc(e.phone)}">${esc(e.phone)}</a>` : "")}
    ${row("Area", esc(d.area))}
    ${row("Sticker goes on", esc(d.place))}
    ${extra}
    ${row("Message", sticker ? "" : esc(e.message))}
    ${row("Wants news and offers", d.marketing_consent === true ? "Yes" : "No")}
  </table>
  <p style="margin:20px 0 0"><a href="https://hobbletap.com/admin/enquiries" style="display:inline-block;background:#01574b;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">Open enquiries</a></p>
</div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [TO], subject, html, reply_to: e.email || undefined }),
  });
  if (!r.ok) {
    console.error("enquiry-alert: Resend refused the email", r.status, await r.text());
    return json({ error: "Email failed", status: r.status }, 502);
  }
  return json({ ok: true });
});
