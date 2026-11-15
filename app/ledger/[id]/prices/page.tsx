import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { fmtDate, money } from "@/lib/ledger";
import { AddFindForm, RemoveFind, RunCheckButton } from "./PriceForms";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Find = {
  id: string;
  product: string;
  supplier: string;
  url: string | null;
  price_pence: number;
  quantity: number;
  delivery_pence: number;
  includes_vat: boolean;
  found_on: string;
  note: string | null;
  created_by: string;
  created_at: string;
};
type Review = { id: string; kind: string; summary: string; find_count: number; created_at: string };

const unitCost = (f: Find) => (f.price_pence + f.delivery_pence) / f.quantity;

/** Today and the Sunday that started this week, both as YYYY-MM-DD in London time. */
function londonWeek() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const d = new Date(today + "T12:00:00Z");
  const sunday = new Date(d.getTime() - d.getUTCDay() * 864e5).toISOString().slice(0, 10);
  return { today, sunday, weekday: d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }) };
}

/** Renders the AI's "## heading" / "- bullet" text as plain elements (no HTML from the AI). */
function Summary({ text }: { text: string }) {
  const blocks: { h?: string; items: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("## ")) blocks.push({ h: line.slice(3), items: [] });
    else {
      if (!blocks.length) blocks.push({ items: [] });
      blocks[blocks.length - 1].items.push(line.replace(/^[-•*]\s*/, "").replace(/\*\*/g, ""));
    }
  }
  return (
    <div className="ai-summary">
      {blocks.map((b, i) => (
        <div key={i}>
          {b.h ? <h3>{b.h}</h3> : null}
          <ul>
            {b.items.map((it, j) => (
              <li key={j}>{it}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default async function PricesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, user } = await getUser();
  const me = user!.id;

  const [{ data: ledger }, { data: memberRows }, { data: findRows }, { data: reviewRows }] = await Promise.all([
    supabase.from("ledgers").select("id, name").eq("id", id).maybeSingle(),
    supabase.from("ledger_members").select("user_id, label").eq("ledger_id", id),
    supabase
      .from("ledger_price_finds")
      .select("id, product, supplier, url, price_pence, quantity, delivery_pence, includes_vat, found_on, note, created_by, created_at")
      .eq("ledger_id", id)
      .is("archived_at", null)
      .order("found_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("ledger_price_reviews")
      .select("id, kind, summary, find_count, created_at")
      .eq("ledger_id", id)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);
  if (!ledger) notFound();

  const finds = (findRows ?? []) as Find[];
  const reviews = (reviewRows ?? []) as Review[];
  const latest = reviews[0];
  const label = (uid: string) => (memberRows ?? []).find((m) => m.user_id === uid)?.label ?? "A partner";
  const { today, sunday, weekday } = londonWeek();

  // This week so far (Sunday → today)
  const thisWeek = finds.filter((f) => f.created_at.slice(0, 10) >= sunday);
  const byPerson = new Map<string, number>();
  for (const f of thisWeek) byPerson.set(f.created_by, (byPerson.get(f.created_by) ?? 0) + 1);
  const weekProducts = [...new Set(thisWeek.map((f) => f.product))];

  // Group by product (case-insensitive), cheapest per unit first
  const groups = new Map<string, Find[]>();
  for (const f of finds) {
    const key = f.product.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const products = [...groups.values()]
    .map((list) => list.sort((a, b) => unitCost(a) - unitCost(b)))
    .sort((a, b) => a[0].product.localeCompare(b[0].product));

  return (
    <div className="stack" style={{ gap: 26 }}>
      <div className="page-head">
        <Link href={`/ledger/${id}`} className="muted">← {ledger.name} ledger</Link>
        <h1>Price finds</h1>
        <p>Prices you've spotted, kept apart from the accounts. The AI compares them and tells you where to buy.</p>
      </div>

      {/* This week so far */}
      <section className="panel tint" aria-labelledby="wk-h">
        <span className="eyebrow" id="wk-h">This week so far · Sunday {fmtDate(sunday)} to {weekday}</span>
        <p className="verdict" style={{ fontSize: "1.3rem" }}>
          {thisWeek.length} {thisWeek.length === 1 ? "price" : "prices"} logged
        </p>
        {thisWeek.length ? (
          <>
            <p className="muted small">
              {[...byPerson.entries()].map(([uid, n]) => `${label(uid)} ${n}`).join(" · ")}
            </p>
            <p className="small">
              <b>Products:</b> {weekProducts.join(", ")}
            </p>
          </>
        ) : (
          <p className="muted small">Nothing yet this week.</p>
        )}
      </section>

      {/* AI check */}
      <section className="panel" aria-labelledby="ai-h">
        <span className="eyebrow" id="ai-h">AI price check</span>
        {latest ? (
          <>
            <p className="muted small">
              Last checked {fmtDate(latest.created_at)} ({latest.kind === "weekly" ? "weekly" : "run by hand"}),
              using {latest.find_count} {latest.find_count === 1 ? "price" : "prices"}. Weekly checks run every Monday
              morning; run one now to include this week's finds.
            </p>
            <Summary text={latest.summary} />
          </>
        ) : (
          <p className="muted small">
            No check yet. Run the first one when you've logged a few prices. After that it runs every Monday morning, and
            you can run one any time mid-week.
          </p>
        )}
        <RunCheckButton ledgerId={id} first={!latest} />
        {reviews.length > 1 ? (
          <details>
            <summary className="small">Earlier checks</summary>
            {reviews.slice(1).map((r) => (
              <div key={r.id} style={{ marginTop: 14 }}>
                <p className="muted small">{fmtDate(r.created_at)}</p>
                <Summary text={r.summary} />
              </div>
            ))}
          </details>
        ) : null}
      </section>

      {/* Add */}
      <section className="panel" aria-labelledby="add-h">
        <h2 id="add-h" style={{ fontSize: "1.15rem" }}>Log a price</h2>
        <AddFindForm ledgerId={id} today={today} products={products.map((g) => g[0].product)} />
      </section>

      {/* All finds */}
      <section className="stack" aria-labelledby="all-h">
        <h2 id="all-h" style={{ fontSize: "1.15rem" }}>All prices</h2>
        {products.length === 0 ? <p className="muted">No prices logged yet.</p> : null}
        {products.map((list) => (
          <div className="entries" key={list[0].product}>
            <div className="price-head">
              <b>{list[0].product}</b>
              <span className="muted small">
                {list.length} {list.length === 1 ? "price" : "prices"} · best {money(Math.round(unitCost(list[0])))} each
              </span>
            </div>
            {list.map((f, i) => (
              <div className={`price-row${i === 0 && list.length > 1 ? " best" : ""}`} key={f.id}>
                <div className="t">
                  {f.url ? (
                    <a href={f.url} target="_blank" rel="noopener noreferrer nofollow">{f.supplier}</a>
                  ) : (
                    f.supplier
                  )}
                  {i === 0 && list.length > 1 ? <span className="chip best-chip">Cheapest</span> : null}
                </div>
                <div className="a">{money(Math.round(unitCost(f)))} each</div>
                <div className="meta">
                  {money(f.price_pence)} for {f.quantity}
                  {f.delivery_pence ? ` + ${money(f.delivery_pence)} delivery` : " · free delivery"}
                  {f.includes_vat ? "" : " · before VAT"} · {fmtDate(f.found_on)} · {label(f.created_by)}
                  {f.note ? <span> · {f.note}</span> : null}
                </div>
                <div className="pill">{f.created_by === me ? <RemoveFind ledgerId={id} findId={f.id} /> : null}</div>
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
