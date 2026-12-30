import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

const KINDS = ["contact", "paper_audit", "team_quote"];

// First line of defence: 5 sends per address every 10 minutes. Each server instance counts for itself,
// so the firm limits are in the database (supabase/migrations/0013_enquiry_limits.sql).
const WINDOW = 10 * 60 * 1000;
const MAX = 5;
const seen = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  if (seen.size > 5000) for (const [k, t] of seen) if (now - t[t.length - 1] > WINDOW) seen.delete(k);
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= MAX) return true;
  seen.set(ip, [...recent, now]);
  return false;
}
const slowDown = () => NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });

/** Website forms (homepage quote, contact, free paper audit) post here. */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const s = (k: string, max: number) => (typeof body[k] === "string" ? (body[k] as string).trim().slice(0, max) : "");
  const kind = s("kind", 20);
  const name = s("name", 120);
  const email = s("email", 254);
  if (!KINDS.includes(kind) || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Add your name and a valid email." }, { status: 400 });
  }
  const details = body.details && typeof body.details === "object" && !Array.isArray(body.details) ? body.details : {};
  // Marketing consent travels with the enquiry, so the CRM sync can see exactly where it was given
  (details as Record<string, unknown>).marketing_consent = body.marketing_consent === true;
  if (JSON.stringify(details).length > 4000) return NextResponse.json({ error: "Too long" }, { status: 400 });

  if (tooMany(request.headers.get("x-real-ip") ?? "unknown")) return slowDown();

  const { error } = await createPublicClient().rpc("submit_enquiry", {
    p: { kind, name, email, phone: s("phone", 30), company: s("company", 120), message: s("message", 2000), details },
  });
  if (error?.message === "too_many_enquiries") return slowDown();
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Couldn't save" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
