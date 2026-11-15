import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createPublicClient } from "@/lib/supabase/public";
import { PLACE_CATEGORIES } from "@/lib/places";
import "./explore.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explore", description: "Tap Hobble Tap tags around the city to discover what's around you." };

type Place = { slug: string; name: string; area: string | null; category: string; description: string | null };

export default async function Explore({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  let q = createPublicClient().from("places").select("slug, name, area, category, description").eq("is_published", true).order("name");
  if (c && c in PLACE_CATEGORIES) q = q.eq("category", c);
  const { data } = await q;
  const places = (data ?? []) as Place[];
  return (
    <>
      <header className="app-header"><div className="wrap"><Logo /><Link href="/signup" className="muted">Get your own profile</Link></div></header>
      <section className="ex-hero">
        <div className="wrap">
          <h1>Explore the city</h1>
          <p>Hobble Tap tags at landmarks, stations, parks and benches. Tap one with your phone, or browse them all here.</p>
        </div>
      </section>
      <main className="wrap">
        <nav className="ex-filters" aria-label="Categories">
          <Link href="/explore" aria-current={!c ? "page" : undefined}>All</Link>
          {Object.entries(PLACE_CATEGORIES).map(([k, label]) => (
            <Link key={k} href={`/explore?c=${k}`} aria-current={c === k ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        {places.length === 0 ? (
          <p className="muted" style={{ marginTop: 20 }}>No places here yet. New tags are being placed around London.</p>
        ) : (
          <div className="ex-grid">
            {places.map((p) => (
              <Link key={p.slug} href={`/explore/${p.slug}`} className="ex-card">
                <span className="ex-cat">{PLACE_CATEGORIES[p.category] ?? p.category}</span>
                <h2>{p.name}</h2>
                {p.area ? <span className="muted">{p.area}</span> : null}
                {p.description ? <p className="muted">{p.description.slice(0, 120)}{p.description.length > 120 ? "…" : ""}</p> : null}
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
