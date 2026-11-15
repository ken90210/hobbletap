import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicProfile, whatsappLink } from "@/lib/publicProfile";
import { BUTTON_KINDS, PLATFORMS, initials } from "@/lib/profiles";
import { createPublicClient } from "@/lib/supabase/public";
import { LeadForm } from "./LeadForm";
import "./profile.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams?: Promise<{ src?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPublicProfile(slug);
  if (!p) return { title: "Profile not found", robots: { index: false } };
  const subtitle = [p.job_title, p.company_name].filter(Boolean).join(" · ");
  const title = p.brand === "beepbop" ? `${p.display_name} · Beep Bop` : `${p.display_name} · Hobble Tap`;
  const description = subtitle || p.biography || undefined;
  return {
    title: { absolute: title },
    description,
    // A shared profile previews as the person, not the Hobble Tap banner
    openGraph: { title, description, type: "profile" },
    twitter: { card: "summary", title, description },
    robots: { index: false },
  };
}

export default async function PublicProfilePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const src = (await searchParams)?.src;
  const p = await getPublicProfile(slug);
  if (!p) notFound();

  // Count the visit (card taps are already counted on the way in)
  if (src !== "nfc") {
    await createPublicClient()
      .rpc("log_profile_event", { p_slug: p.slug, p_kind: src === "qr" ? "qr" : "view" })
      .then(() => undefined, () => undefined);
  }

  const bb = p.brand === "beepbop";
  const subtitle = [p.job_title, p.company_name].filter(Boolean).join(" · ");

  return (
    <div className={`pp ${bb ? "pp-bb" : "pp-ps"}`}>
      <main className="pp-card">
        <div className="pp-band" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.logo_url && bb ? <img src={p.logo_url} alt="" /> : null}
        </div>
        <div className="pp-body">
          {p.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="pp-avatar pp-photo" src={p.avatar_url} alt={p.display_name} width={96} height={96} />
          ) : (
            <div className="pp-avatar" aria-hidden="true">{initials(p.display_name)}</div>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.logo_url && !bb ? <img className="pp-logo" src={p.logo_url} alt={p.company_name ? `${p.company_name} logo` : "Logo"} /> : null}
          <h1>{p.display_name}</h1>
          {subtitle ? <p className="pp-sub">{subtitle}</p> : null}
          {p.biography ? <p className="pp-bio">{p.biography}</p> : null}

          {p.buttons?.length ? (
            <ul className="pp-buttons">
              {p.buttons.map((b) => (
                <li key={b.url + b.label}>
                  <a href={b.url} target="_blank" rel="noopener" className={`pp-btn pp-btn-${b.kind}`}>
                    <span aria-hidden="true">{BUTTON_KINDS[b.kind]?.icon ?? "→"}</span>
                    <span>{b.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}

          <a className="pp-save" href={`/p/${p.slug}/vcard`}>Save contact</a>

          <div className="pp-actions">
            {p.phone ? <a href={`tel:${p.phone.replace(/\s/g, "")}`}>Call</a> : null}
            {p.phone ? <a href={whatsappLink(p.phone)} target="_blank" rel="noopener">WhatsApp</a> : null}
            {p.email ? <a href={`mailto:${p.email}`}>Email</a> : null}
            {p.website ? <a href={p.website} target="_blank" rel="noopener">Website</a> : null}
          </div>

          {p.social_links.length ? (
            <ul className="pp-links">
              {p.social_links.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener">
                    <span>{PLATFORMS[s.platform]?.label ?? "Link"}</span>
                    <span aria-hidden="true">→</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}

          {(p.email || p.phone || p.work_address) ? (
            <dl className="pp-details">
              {p.phone ? (<><dt>Phone</dt><dd>{p.phone}</dd></>) : null}
              {p.email ? (<><dt>Email</dt><dd>{p.email}</dd></>) : null}
              {p.work_address ? (<><dt>Address</dt><dd>{p.work_address}</dd></>) : null}
            </dl>
          ) : null}

          <LeadForm slug={p.slug} name={p.display_name} />
        </div>
      </main>

      <footer className="pp-foot">
        {bb ? (
          <a href="https://plsbeepbop.com" className="pp-powered">
            <span>Powered by</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/beep-bop.png" alt="Beep Bop" width={46} height={36} />
          </a>
        ) : (
          <Link href="/" className="pp-powered">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark-v2.png" alt="" width={26} height={26} />
            <span>Get your own at Hobble Tap</span>
          </Link>
        )}
      </footer>
    </div>
  );
}
