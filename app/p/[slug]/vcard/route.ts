import { NextResponse, type NextRequest } from "next/server";
import { getPublicProfile } from "@/lib/publicProfile";
import { buildVCard } from "@/lib/profiles";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const profile = await getPublicProfile(slug);
  if (!profile) return new NextResponse("Profile not found", { status: 404 });
  await createPublicClient()
    .rpc("log_profile_event", { p_slug: profile.slug, p_kind: "save" })
    .then(() => undefined, () => undefined);
  const url = new URL(`/p/${profile.slug}`, request.url).toString();
  return new NextResponse(buildVCard(profile, url), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${profile.slug}.vcf"`,
      "Cache-Control": "no-store",
    },
  });
}
