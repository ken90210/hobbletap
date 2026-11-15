import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/Logo";
import { createPublicClient } from "@/lib/supabase/public";
import { PLACE_CATEGORIES } from "@/lib/places";
import "../explore.css";

export const dynamic = "force-dynamic";

type Place = { slug: string; name: string; area: string | null; category: string; description: string | null; link_url: string | null; lat: number | null; lng: number | null };

async function load(slug: string) {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  const { data } = await createPublicClient()
    .from("places")
    .select("slug, name, area, category, description, link_url, lat, lng")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  return data as Place | null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await load((await params).slug);
  return p ? { title: p.name, description: p.description?.slice(0, 150) } : { title: "Not found" };
}

export default async function PlacePage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await load((await params).slug);
  if (!p) notFound();
  return (
    <>
      <header className="app-header"><div className="wrap"><Logo /><Link href="/explore" className="muted">All places</Link></div></header>
      <section className="ex-hero">
        <div className="wrap">
          <span className="ex-cat" style={{ color: "#ede9fe" }}>{PLACE_CATEGORIES[p.category] ?? p.category}</span>
          <h1>{p.name}</h1>
          {p.area ? <p>{p.area}</p> : null}
        </div>
      </section>
      <main className="wrap ex-detail stack">
        {p.description ? p.description.split(/\n+/).map((para, i) => <p key={i}>{para}</p>) : null}
        <div className="row">
          {p.lat != null && p.lng != null ? (
            <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`} target="_blank" rel="noopener">Directions</a>
          ) : null}
          {p.link_url ? <a className="btn quiet" href={p.link_url} target="_blank" rel="noopener">Find out more</a> : null}
        </div>
        <div className="panel tint">
          <b>Like this?</b>
          <p className="muted">Get your own tap card and digital profile, free to start.</p>
          <div className="row"><Link className="btn small" href="/signup">Create my profile</Link></div>
        </div>
      </main>
    </>
  );
}
