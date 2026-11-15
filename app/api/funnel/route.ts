import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

const EVENTS = new Set(["home", "what", "qty", "design", "details", "review", "placed", "to_stripe"]);
const SESSION = /^[0-9a-f-]{36}$/;

/** Anonymous order-funnel step counts from the homepage and order form. Always answers 204. */
export async function POST(request: NextRequest) {
  try {
    const body = JSON.parse(await request.text());
    const s = typeof body?.s === "string" ? body.s : "";
    const e = typeof body?.e === "string" ? body.e : "";
    if (SESSION.test(s) && EVENTS.has(e)) {
      await createPublicClient().rpc("log_funnel_event", { p_session: s, p_event: e });
    }
  } catch {
    /* ignore: analytics must never break the site */
  }
  return new NextResponse(null, { status: 204 });
}
