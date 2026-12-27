import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/SubmitButton";
import { deleteItem, toggleLost } from "./actions";
import { ItemForm } from "./forms";

export const metadata: Metadata = { title: "Family" };

type Item = {
  id: string; name: string; finder_message: string | null; contact_phone: string | null; contact_email: string | null;
  is_lost: boolean; last_seen_at: string | null;
};
type Sighting = { id: number; item_id: string; lat: number | null; lng: number | null; message: string | null; contact: string | null; created_at: string };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function FamilyPage() {
  const { supabase, user } = await getUser();
  const uid = user?.id ?? "";
  const [{ data: itemRows }, { data: cardRows }] = await Promise.all([
    supabase.from("tracked_items").select("*").eq("owner_user_id", uid).order("created_at"),
    supabase.from("cards").select("code, item_id").eq("owner_user_id", uid).not("item_id", "is", null),
  ]);
  const items = (itemRows ?? []) as Item[];
  const ids = items.map((i) => i.id);
  const { data: sightRows } = ids.length
    ? await supabase.from("item_sightings").select("*").in("item_id", ids).order("created_at", { ascending: false }).limit(200)
    : { data: [] };
  const sightings = (sightRows ?? []) as Sighting[];

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="page-head">
        <h1>Protect what matters most</h1>
        <p>Put an NFC tag on keys, bags, wallets, bikes or passports. If someone finds it and taps it, you see when, and where if they choose to share.</p>
      </div>

      <section className="panel">
        <h2>Add an item</h2>
        <ItemForm />
      </section>

      {items.length === 0 ? (
        <p className="muted">No items yet. Add one above, then link a tag to it in <Link href="/dashboard/cards">My stickers</Link>.</p>
      ) : null}

      {items.map((it) => {
        const tags = (cardRows ?? []).filter((c) => c.item_id === it.id);
        const seen = sightings.filter((s) => s.item_id === it.id);
        return (
          <article key={it.id} className={`panel ${it.is_lost ? "lost" : ""}`}>
            <div className="row between">
              <div>
                <h3>{it.name} {it.is_lost ? <span className="pill lost-pill">Lost</span> : null}</h3>
                <p className="muted">
                  {it.last_seen_at ? `Last seen ${when(it.last_seen_at)}` : "Not tapped yet"} · {tags.length ? `Tag ${tags.map((t) => t.code).join(", ")}` : <Link href="/dashboard/cards">Link a tag</Link>}
                </p>
              </div>
              <form action={toggleLost}>
                <input type="hidden" name="id" value={it.id} />
                <input type="hidden" name="lost" value={it.is_lost ? "0" : "1"} />
                <SubmitButton className={it.is_lost ? "btn small" : "btn quiet small"} pending="Saving…">{it.is_lost ? "Found it" : "Mark as lost"}</SubmitButton>
              </form>
            </div>

            {seen.length ? (
              <details>
                <summary>Sightings ({seen.length})</summary>
                <ul className="links" style={{ marginTop: 10 }}>
                  {seen.slice(0, 20).map((s) => (
                    <li key={s.id}>
                      <div>
                        <b>{when(s.created_at)}</b>
                        <div className="u">
                          {s.lat != null && s.lng != null ? (
                            <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noopener">View on map</a>
                          ) : "Tapped (no location shared)"}
                          {s.contact ? ` · Finder: ${s.contact}` : ""}
                        </div>
                        {s.message ? <div className="u">“{s.message}”</div> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            <details>
              <summary>Edit</summary>
              <div style={{ marginTop: 12 }}>
                <ItemForm item={it} />
                <form action={deleteItem} style={{ marginTop: 10 }}>
                  <input type="hidden" name="id" value={it.id} />
                  <SubmitButton className="linkish" pending="Deleting…">Delete this item</SubmitButton>
                </form>
              </div>
            </details>
          </article>
        );
      })}
    </div>
  );
}
