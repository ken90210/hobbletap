import { NextResponse, type NextRequest } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

/** Every NFC card points here: https://<site>/c/<CODE>. We log the tap and send the visitor on. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), { status: 302 });
  if (!/^[A-Za-z0-9]{6,12}$/.test(code)) return go("/card-not-found");

  const { data } = await createPublicClient().rpc("resolve_card", { p_code: code.toUpperCase() });
  const r = (data ?? { type: "unknown" }) as { type: string; slug?: string; code?: string };

  switch (r.type) {
    case "profile":
      return go(`/p/${r.slug}?src=nfc`);
    case "item":
      return go(`/t/${code.toUpperCase()}`);
    case "place":
      return go(`/explore/${r.slug}?src=nfc`);
    case "unassigned":
    case "unpublished":
      return go(`/card-setup?code=${code.toUpperCase()}`);
    default:
      return go("/card-not-found");
  }
}
