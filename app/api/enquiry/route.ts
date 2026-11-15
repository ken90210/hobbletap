import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

const KINDS = ["contact", "paper_audit", "team_quote"];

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

  const { error } = await createPublicClient().rpc("submit_enquiry", {
    p: { kind, name, email, phone: s("phone", 30), company: s("company", 120), message: s("message", 2000), details },
  });
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Couldn't save" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
