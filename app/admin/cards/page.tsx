import { getUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";
import { SubmitButton } from "@/components/SubmitButton";
import { toggleCard } from "../actions";
import { MakeCardsForm } from "../forms";

export const metadata = { title: "Cards · Admin" };

type Card = { code: string; owner_user_id: string | null; profile_id: string | null; item_id: string | null; place_id: string | null; label: string | null; is_active: boolean; tap_count: number; created_at: string };

export default async function AdminCards() {
  const { supabase } = await getUser();
  const origin = await siteOrigin();
  const [{ data }, { data: places }] = await Promise.all([
    supabase.from("cards").select("*").order("created_at", { ascending: false }).limit(300),
    supabase.from("places").select("id, name").order("name"),
  ]);
  const cards = (data ?? []) as Card[];
  const placeName = new Map((places ?? []).map((p) => [p.id, p.name]));
  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-head">
        <h1>Cards</h1>
        <p>Make codes for a print run. Each chip is programmed with <code>{origin.replace(/^https?:\/\//, "")}/c/CODE</code>. Customers claim theirs by typing the code in My cards, or simply by tapping it.</p>
      </div>
      <section className="panel"><h2>Make card codes</h2><MakeCardsForm origin={origin} places={places ?? []} /></section>
      <section className="panel">
        <h2>Latest cards</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Code</th><th>State</th><th>Points to</th><th>Taps</th><th></th></tr></thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c.code}>
                  <td><code>{c.code}</code>{c.label ? <div className="muted">{c.label}</div> : null}</td>
                  <td>{!c.is_active ? "Switched off" : c.owner_user_id ? "Claimed" : c.place_id ? "Public tag" : "Unclaimed"}</td>
                  <td>{c.profile_id ? "Profile" : c.item_id ? "Family item" : c.place_id ? placeName.get(c.place_id) ?? "Place" : "—"}</td>
                  <td>{c.tap_count}</td>
                  <td>
                    <form action={toggleCard}>
                      <input type="hidden" name="code" value={c.code} />
                      <input type="hidden" name="active" value={c.is_active ? "0" : "1"} />
                      <SubmitButton className="linkish" pending="…">{c.is_active ? "Switch off" : "Switch on"}</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
