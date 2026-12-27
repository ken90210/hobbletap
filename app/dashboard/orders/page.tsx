import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { ORDER_STATUS_LABEL, ORDER_STEPS, PACKAGE_LABEL } from "@/lib/orderStatus";

export const metadata: Metadata = { title: "My orders" };

type Order = { reference: string; package: string; card_count: string; total_gbp: number | null; status: string; created_at: string; design: string; pricing_version: number; cards_qty: number | null; profiles_qty: number | null };

export default async function OrdersPage() {
  const { supabase, user } = await getUser();
  const { data } = await supabase
    .from("orders")
    .select("reference, package, card_count, total_gbp, status, created_at, design, pricing_version, cards_qty, profiles_qty")
    .or(`user_id.eq.${user?.id},email.eq."${(user?.email ?? "").toLowerCase().replace(/"/g, "")}"`)
    .order("created_at", { ascending: false });
  const orders = (data ?? []) as Order[];

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="page-head">
        <h1>My orders</h1>
        <p>Track your cards from order to doorstep.</p>
      </div>
      {orders.length === 0 ? (
        <div className="panel tint">
          <p>No orders yet.</p>
          <div className="row"><Link className="btn" href="/#sticker">Get your free sticker</Link></div>
        </div>
      ) : null}
      {orders.map((o) => {
        const step = ORDER_STEPS.indexOf(o.status as (typeof ORDER_STEPS)[number]);
        return (
          <article key={o.reference} className="panel">
            <div className="row between">
              <div>
                <h3>{o.pricing_version === 2 ? [o.cards_qty ? `${o.cards_qty} NFC card${o.cards_qty > 1 ? "s" : ""}` : "", o.profiles_qty ? `${o.profiles_qty} digital profile${o.profiles_qty > 1 ? "s" : ""}` : ""].filter(Boolean).join(" + ") : `${PACKAGE_LABEL[o.package] ?? o.package} × ${o.card_count}`}</h3>
                <p className="muted">
                  {o.reference} · {new Date(o.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  {o.total_gbp != null ? ` · £${Number(o.total_gbp).toFixed(2)}` : " · Quote"}
                </p>
              </div>
              <span className={`pill status-${o.status}`}>{ORDER_STATUS_LABEL[o.status] ?? o.status}</span>
            </div>
            {o.status !== "cancelled" && step >= 0 ? (
              <ol className="steps" aria-label="Order progress">
                {ORDER_STEPS.filter((s) => s !== "submitted").map((s) => {
                  const i = ORDER_STEPS.indexOf(s);
                  return (
                    <li key={s} className={i <= step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
                      {ORDER_STATUS_LABEL[s]}
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
