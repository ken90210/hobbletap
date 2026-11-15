import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { ORDER_STATUS_LABEL, PACKAGE_LABEL } from "@/lib/orderStatus";
import { SubmitButton } from "@/components/SubmitButton";
import { setOrderStatus } from "../actions";
import { OrderDetails } from "./OrderDetails";
import type { Person } from "@/lib/order";

export const metadata = { title: "Orders · Admin" };

type Order = {
  reference: string; created_at: string; customer_name: string; email: string; phone: string | null;
  package: string; card_count: string; audience: string; total_gbp: number | null; order_type: string;
  design: string; print_name: string | null; print_company: string | null; design_notes: string | null;
  address_line1: string; address_line2: string | null; city: string; postcode: string; status: string;
  artwork_paths: string[] | null;
  pricing_version: number; cards_qty: number | null; profiles_qty: number | null; same_info: boolean | null;
  branding: Record<string, string> | null; people: Person[] | null; paid_at: string | null;
};

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { supabase } = await getUser();
  let q = supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
  if (status && status in ORDER_STATUS_LABEL) q = q.eq("status", status);
  const { data } = await q;
  const orders = (data ?? []) as Order[];

  // Customer artwork is private: short-lived download links, made per page load
  const paths = orders.flatMap((o) => o.artwork_paths ?? []);
  const signed: Record<string, string> = {};
  if (paths.length) {
    const { data: links } = await supabase.storage.from("order-artwork").createSignedUrls(paths, 60 * 60, { download: true });
    for (const l of links ?? []) if (l.path && l.signedUrl) signed[l.path] = l.signedUrl;
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-head"><h1>Orders</h1></div>
      <nav className="row" aria-label="Filter">
        <Link className={`pill ${!status ? "on" : ""}`} href="/admin/orders">All</Link>
        {Object.entries(ORDER_STATUS_LABEL).map(([k, l]) => (
          <Link key={k} className={`pill ${status === k ? "on" : ""}`} href={`/admin/orders?status=${k}`}>{l}</Link>
        ))}
      </nav>
      {orders.length === 0 ? <p className="muted">No orders.</p> : null}
      {orders.map((o) => (
        <article key={o.reference} className="panel">
          <div className="row between">
            <div>
              <h3><code>{o.reference}</code> · {o.customer_name}</h3>
              <p className="muted">
                {new Date(o.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·{" "}
                {o.pricing_version === 2
                  ? `${o.cards_qty ?? 0} card${o.cards_qty === 1 ? "" : "s"} · ${o.profiles_qty ?? 0} profile${o.profiles_qty === 1 ? "" : "s"}`
                  : `${PACKAGE_LABEL[o.package]} × ${o.card_count} · for ${o.audience}`}
                {" · "}{o.total_gbp != null ? `£${Number(o.total_gbp).toFixed(2)}` : "Quote"}
                {o.paid_at ? ` · paid ${new Date(o.paid_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}
              </p>
            </div>
            <form action={setOrderStatus} className="row" style={{ gap: 6 }}>
              <input type="hidden" name="reference" value={o.reference} />
              <select name="status" defaultValue={o.status} aria-label="Order status">
                {Object.entries(ORDER_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <SubmitButton className="btn small" pending="…">Update</SubmitButton>
            </form>
          </div>
          {o.pricing_version === 2 ? (
            <div className="grid-2">
              <OrderDetails who={o.audience} sameInfo={o.same_info} branding={o.branding ?? {}} people={o.people ?? []} artwork={o.artwork_paths ?? []} signed={signed} />
              <div className="small-print">
                {o.cards_qty ? (<><b>Deliver to</b><p>{[o.address_line1, o.address_line2, o.city, o.postcode].filter(Boolean).join(", ")}</p></>) : <p><b>No cards to post</b></p>}
                <p className="muted"><b>{o.customer_name}</b> · <a href={`mailto:${o.email}`}>{o.email}</a>{o.phone ? ` · ${o.phone}` : ""}</p>
              </div>
            </div>
          ) : (
          <div className="grid-2 small-print">
            <div>
              <b>Card design</b>
              <p>{o.design}{o.print_name ? ` · “${o.print_name}”` : ""}{o.print_company ? ` · ${o.print_company}` : ""}</p>
              {o.design_notes ? <p className="muted">{o.design_notes}</p> : null}
              {o.artwork_paths?.length ? (
                <p className="row" style={{ gap: 8 }}>
                  <b>Artwork:</b>
                  {o.artwork_paths.map((p, i) =>
                    signed[p] ? (
                      <a key={p} className="btn small quiet" href={signed[p]}>
                        Download file {i + 1} ({p.split(".").pop()!.toUpperCase()})
                      </a>
                    ) : (
                      <span key={p} className="muted">File {i + 1} unavailable</span>
                    )
                  )}
                </p>
              ) : (
                <p className="muted">No artwork uploaded</p>
              )}
            </div>
            <div>
              <b>Deliver to</b>
              <p>{[o.address_line1, o.address_line2, o.city, o.postcode].filter(Boolean).join(", ")}</p>
              <p className="muted"><a href={`mailto:${o.email}`}>{o.email}</a>{o.phone ? ` · ${o.phone}` : ""}</p>
            </div>
          </div>
          )}
        </article>
      ))}
    </div>
  );
}
