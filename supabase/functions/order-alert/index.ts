// Paperless Society — email alert to the team for every new order, and when it's paid.
//
// Called only by the database (trigger on public.orders) with the x-alert-secret header,
// which is checked against Vault via order_alert_check_secret (service role only).
//
// Needs the Edge Function secret RESEND_API_KEY (Supabase → Edge Functions → Secrets).
// Optional: ORDER_ALERT_TO (default hellopaperlesssociety@gmail.com) and ORDER_ALERT_FROM
// (default "Paperless Society <onboarding@resend.dev>"; change once a domain is verified in Resend).

import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const TO = Deno.env.get("ORDER_ALERT_TO") ?? "hellopaperlesssociety@gmail.com";
const FROM = Deno.env.get("ORDER_ALERT_FROM") ?? "Paperless Society <onboarding@resend.dev>";
const SITE = "https://www.paperlesssociety.co.uk";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const gbp = (n: unknown) => `£${Number(n ?? 0).toFixed(2).replace(/\.00$/, "")}`;

type Person = Record<string, string>;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const secret = req.headers.get("x-alert-secret") ?? "";
  const { data: ok } = await admin.rpc("order_alert_check_secret", { p_secret: secret });
  if (ok !== true) return json({ error: "Not allowed" }, 401);

  let body: { id?: string; event?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request" }, 400);
  }
  if (!body.id || !UUID.test(body.id)) return json({ error: "Bad order id" }, 400);
  const event = body.event === "paid" ? "paid" : "new";

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) {
    console.error("order-alert: RESEND_API_KEY is not set, so no email was sent");
    return json({ error: "Email not set up" }, 503);
  }

  const { data: o, error } = await admin.from("orders").select("*").eq("id", body.id).maybeSingle();
  if (error || !o) return json({ error: "Order not found" }, 404);

  const people: Person[] = Array.isArray(o.people) ? o.people : [];
  const names = people
    .map((p) => [p.first_name, p.last_name].filter(Boolean).join(" ") || p.card_url || "")
    .filter(Boolean);
  const address = [o.address_line1, o.address_line2, o.city, o.postcode].filter(Boolean).join(", ");
  const what = [o.cards_qty ? `${o.cards_qty} card${o.cards_qty === 1 ? "" : "s"}` : "", o.profiles_qty ? `${o.profiles_qty} profile${o.profiles_qty === 1 ? "" : "s"}` : ""]
    .filter(Boolean)
    .join(" + ") || o.package || o.order_type || "Order";
  const status = event === "paid" ? "Paid" : o.status === "awaiting_payment" ? "Awaiting payment" : esc(o.status);

  const subject =
    event === "paid"
      ? `Paid: order ${o.reference} (${gbp(o.total_gbp)})`
      : `New order ${o.reference}: ${what}, ${gbp(o.total_gbp)}`;

  const row = (label: string, value: string) =>
    value ? `<tr><td style="padding:6px 12px 6px 0;color:#64748b;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:6px 0;color:#0f172a">${value}</td></tr>` : "";

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;max-width:560px">
  <h2 style="margin:0 0 4px;color:#0f172a">${event === "paid" ? "Order paid" : "New order"} · ${esc(o.reference)}</h2>
  <p style="margin:0 0 16px;color:#475569">${event === "paid" ? "Stripe has confirmed payment for this order." : "Someone has just placed an order on paperlesssociety.co.uk."}</p>
  <table style="border-collapse:collapse">
    ${row("Order", esc(what))}
    ${row("Total", `<b>${gbp(o.total_gbp)}</b>`)}
    ${row("Status", status)}
    ${row("Customer", esc(o.customer_name))}
    ${row("Email", o.email ? `<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>` : "")}
    ${row("Phone", o.phone ? `<a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>` : "")}
    ${row(names.length > 1 ? "People" : "For", esc(names.join(", ")))}
    ${row("Deliver to", esc(address))}
    ${row("Artwork", Array.isArray(o.artwork_paths) && o.artwork_paths.length ? `${o.artwork_paths.length} file(s) uploaded` : "")}
  </table>
  <p style="margin:20px 0 0"><a href="${SITE}/admin/orders" style="display:inline-block;background:#188bf6;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">Open in admin</a></p>
</div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [TO], subject, html, reply_to: o.email || undefined }),
  });
  if (!r.ok) {
    const detail = await r.text();
    console.error("order-alert: Resend refused the email", r.status, detail);
    return json({ error: "Email failed", status: r.status }, 502);
  }
  return json({ ok: true });
});
