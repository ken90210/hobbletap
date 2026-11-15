import type { Metadata } from "next";
import { getUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";
import { CopyLink } from "@/components/CopyLink";
import { SubmitButton } from "@/components/SubmitButton";
import { assignCard, releaseCard } from "./actions";
import { ClaimForm, CreateForm } from "./forms";

export const metadata: Metadata = { title: "My cards" };

type Card = { code: string; label: string | null; profile_id: string | null; item_id: string | null; tap_count: number; last_tap_at: string | null };

export default async function CardsPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const { supabase, user } = await getUser();
  const origin = await siteOrigin();
  const uid = user?.id ?? "";
  const [{ data: cardRows }, { data: profiles }, { data: items }] = await Promise.all([
    supabase.from("cards").select("code, label, profile_id, item_id, tap_count, last_tap_at").eq("owner_user_id", uid).order("created_at"),
    supabase.from("profiles").select("id, display_name, brand, status").eq("owner_user_id", uid).neq("status", "archived").order("created_at"),
    supabase.from("tracked_items").select("id, name").eq("owner_user_id", uid).order("created_at"),
  ]);
  const cards = (cardRows ?? []) as Card[];

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="page-head">
        <h1>My cards</h1>
        <p>Every NFC card, sticker or key tag you own. Point each one at a profile or a family item, and change it any time without reprinting.</p>
      </div>

      <section className="panel">
        <h2>Got a Hobble Tap card?</h2>
        <ClaimForm initialCode={code} />
      </section>

      <section className="panel">
        <h2>Using your own blank NFC card or sticker?</h2>
        <p className="muted">
          Make a card link, then write it onto the chip with a free app like <b>NFC Tools</b> (Write → Add a record → URL). NTAG215 and NTAG213 both work.
        </p>
        <CreateForm />
      </section>

      <section className="stack">
        <h2>Your cards ({cards.length})</h2>
        {cards.length === 0 ? <p className="muted">No cards yet.</p> : null}
        {cards.map((c) => {
          const link = `${origin}/c/${c.code}`;
          const current = c.profile_id ? `profile:${c.profile_id}` : c.item_id ? `item:${c.item_id}` : "";
          return (
            <article className="panel" key={c.code}>
              <div className="row between">
                <div>
                  <b>{c.label || "Card"}</b> <code>{c.code}</code>
                  <p className="muted">
                    {c.tap_count} taps{c.last_tap_at ? ` · last ${new Date(c.last_tap_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
                  </p>
                </div>
                <CopyLink url={link} />
              </div>
              <p className="muted" style={{ overflowWrap: "anywhere" }}>Chip link: {link.replace(/^https?:\/\//, "")}</p>
              <form action={assignCard} className="inline-form">
                <input type="hidden" name="code" value={c.code} />
                <label>
                  Opens
                  <select name="target" defaultValue={current}>
                    <option value="">Nothing yet</option>
                    <optgroup label="Profiles">
                      {(profiles ?? []).map((p) => (
                        <option key={p.id} value={`profile:${p.id}`}>
                          {p.display_name} ({p.brand === "beepbop" ? "Beep Bop" : "Business"}{p.status !== "published" ? ", draft" : ""})
                        </option>
                      ))}
                    </optgroup>
                    {items?.length ? (
                      <optgroup label="Family items">
                        {items.map((i) => (
                          <option key={i.id} value={`item:${i.id}`}>{i.name}</option>
                        ))}
                      </optgroup>
                    ) : null}
                  </select>
                </label>
                <label>
                  Name
                  <input name="label" defaultValue={c.label ?? ""} maxLength={60} />
                </label>
                <SubmitButton className="btn small" pending="Saving…">Save</SubmitButton>
              </form>
              <form action={releaseCard}>
                <input type="hidden" name="code" value={c.code} />
                <SubmitButton className="linkish" pending="Removing…">Remove this card from my account</SubmitButton>
              </form>
            </article>
          );
        })}
      </section>
    </div>
  );
}
