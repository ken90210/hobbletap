import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/public";
import { whatsappLink } from "@/lib/publicProfile";
import { FinderForm } from "./FinderForm";
import "../../p/[slug]/profile.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Found something?", robots: { index: false } };

type Item = { name: string; is_lost: boolean; finder_message: string | null; contact_phone: string | null; contact_email: string | null };

export default async function ItemTag({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{6,12}$/.test(code)) notFound();
  const { data } = await createPublicClient().rpc("get_item_public", { p_code: code.toUpperCase() });
  const item = data as Item | null;
  if (!item) notFound();

  return (
    <div className="pp pp-ps">
      <main className="pp-card">
        <div className="pp-band" aria-hidden="true" style={{ background: "linear-gradient(135deg,#f97316,#f59e0b)" }} />
        <div className="pp-body">
          <div className="pp-avatar" aria-hidden="true" style={{ background: "#f97316" }}>⌖</div>
          <h1>{item.is_lost ? `Lost: ${item.name}` : item.name}</h1>
          <p className="pp-bio">
            {item.finder_message ?? "This item is protected by Hobble Tap. If you've found it, please let the owner know."}
          </p>
          <div className="pp-actions">
            {item.contact_phone ? <a href={`tel:${item.contact_phone.replace(/\s/g, "")}`}>Call owner</a> : null}
            {item.contact_phone ? <a href={whatsappLink(item.contact_phone)} target="_blank" rel="noopener">WhatsApp</a> : null}
            {item.contact_email ? <a href={`mailto:${item.contact_email}?subject=${encodeURIComponent(`I found your ${item.name}`)}`}>Email owner</a> : null}
          </div>
          <FinderForm code={code.toUpperCase()} />
        </div>
      </main>
      <footer className="pp-foot">
        <Link href="/" className="pp-powered">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-mark-v2.png" alt="" width={26} height={26} />
          <span>Protected by Hobble Tap</span>
        </Link>
      </footer>
    </div>
  );
}
