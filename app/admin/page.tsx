import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { ORDER_STATUS_LABEL, PACKAGE_LABEL } from "@/lib/orderStatus";

type Stats = Record<string, number>;

export default async function AdminHome() {
  const { supabase } = await getUser();
  const [{ data: stats }, { data: orders }, { data: enquiries }] = await Promise.all([
    supabase.rpc("admin_stats"),
    supabase.from("orders").select("reference, customer_name, package, card_count, total_gbp, status, created_at").order("created_at", { ascending: false }).limit(8),
    supabase.from("enquiries").select("id, kind, name, email, created_at").eq("status", "new").order("created_at", { ascending: false }).limit(8),
  ]);
  const s = (stats ?? {}) as Stats;
  const tiles: [string, string | number][] = [
    ["Accounts", s.accounts ?? 0],
    ["Profiles (live)", `${s.profiles ?? 0} (${s.live_profiles ?? 0})`],
    ["Orders", s.orders ?? 0],
    ["Paid orders", s.paid_orders ?? 0],
    ["Revenue", `£${Number(s.revenue_gbp ?? 0).toFixed(2)}`],
    ["Cards", s.cards ?? 0],
    ["Card taps (30 days)", s.taps_30d ?? 0],
    ["New enquiries", s.new_enquiries ?? 0],
  ];
  return (
    <div className="stack" style={{ gap: 26 }}>
      <div className="page-head"><h1>Hobble Tap admin</h1></div>
      <div className="stats">
        {tiles.map(([label, n]) => (
          <div className="stat" key={label}><b>{n}</b><span>{label}</span></div>
        ))}
      </div>

      <section className="panel">
        <div className="row between"><h2>Latest orders</h2><Link href="/admin/orders">All orders →</Link></div>
        {orders?.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ref</th><th>Customer</th><th>Package</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.reference}>
                    <td><code>{o.reference}</code></td>
                    <td>{o.customer_name}</td>
                    <td>{PACKAGE_LABEL[o.package] ?? o.package} × {o.card_count}</td>
                    <td>{o.total_gbp != null ? `£${Number(o.total_gbp).toFixed(2)}` : "Quote"}</td>
                    <td><span className={`pill status-${o.status}`}>{ORDER_STATUS_LABEL[o.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">No orders yet.</p>}
      </section>

      <section className="panel">
        <div className="row between"><h2>New enquiries</h2><Link href="/admin/enquiries">All enquiries →</Link></div>
        {enquiries?.length ? (
          <ul className="links">
            {enquiries.map((e) => (
              <li key={e.id}>
                <div><b>{e.name}</b> <span className="muted">· {e.kind.replace("_", " ")}</span><div className="u">{e.email}</div></div>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nothing new.</p>}
      </section>
    </div>
  );
}
