import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/SubmitButton";
import { PLACE_CATEGORIES } from "@/lib/places";
import { deletePlace } from "../actions";
import { PlaceForm } from "../forms";

export const metadata = { title: "Places · Admin" };

type Place = { id: string; slug: string; name: string; area: string | null; category: string; description: string | null; link_url: string | null; lat: number | null; lng: number | null; is_published: boolean; tap_count: number };

export default async function AdminPlaces() {
  const { supabase } = await getUser();
  const { data } = await supabase.from("places").select("*").order("name");
  const places = (data ?? []) as Place[];
  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-head">
        <h1>Places</h1>
        <p>Public tags around the city (landmarks, stations, parks, benches). Published places appear on <Link href="/explore">Explore</Link>. Make tag codes for a place in Cards.</p>
      </div>
      <section className="panel"><h2>Add a place</h2><PlaceForm /></section>
      {places.map((p) => (
        <article key={p.id} className="panel">
          <div className="row between">
            <div>
              <h3>{p.name} {p.is_published ? <span className="pill published">Live</span> : <span className="pill draft">Hidden</span>}</h3>
              <p className="muted">{PLACE_CATEGORIES[p.category]} · {p.area ?? "No area"} · {p.tap_count} taps · <Link href={`/explore/${p.slug}`}>/explore/{p.slug}</Link></p>
            </div>
          </div>
          <details>
            <summary>Edit</summary>
            <div style={{ marginTop: 12 }}>
              <PlaceForm place={p} />
              <form action={deletePlace} style={{ marginTop: 10 }}>
                <input type="hidden" name="id" value={p.id} />
                <SubmitButton className="linkish" pending="Deleting…">Delete place</SubmitButton>
              </form>
            </div>
          </details>
        </article>
      ))}
    </div>
  );
}
