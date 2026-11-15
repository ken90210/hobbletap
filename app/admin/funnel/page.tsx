import Link from "next/link";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Order funnel" };
export const dynamic = "force-dynamic";

const STEPS: { key: string; label: string }[] = [
  { key: "home", label: "Visited the homepage" },
  { key: "what", label: "Order form: what to order" },
  { key: "qty", label: "How many" },
  { key: "design", label: "Card design (card orders only)" },
  { key: "details", label: "Your details and delivery" },
  { key: "review", label: "Check your order" },
  { key: "placed", label: "Order placed" },
  { key: "to_stripe", label: "Sent to Stripe to pay" },
  { key: "paid", label: "Paid" },
];
const RANGES = [7, 30, 90];

export default async function FunnelPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = RANGES.includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const { supabase } = await getUser();
  const { data, error } = await supabase.rpc("funnel_summary", { p_days: days });
  const counts = new Map<string, number>(((data ?? []) as { event: string; visits: number }[]).map((r) => [r.event, Number(r.visits)]));
  // Visits that skip the homepage (e.g. from a shared order link) still count from the order form on
  const start = Math.max(counts.get("what") ?? 0, counts.get("qty") ?? 0);

  return (
    <div className="stack">
      <div className="row between">
        <h1>Order funnel</h1>
        <nav className="row" aria-label="Date range">
          {RANGES.map((d) => (
            <Link key={d} className={`btn ${d === days ? "" : "quiet"}`} href={`/admin/funnel?days=${d}`}>Last {d} days</Link>
          ))}
        </nav>
      </div>
      <p className="muted">
        How many visits reached each step. Anonymous: each visit gets a random code, with no cookies and nothing personal kept.
        Card design only shows for card orders, so it can be lower than the steps either side.
      </p>
      {error ? <p className="notice error">Couldn&apos;t load the numbers. The funnel table may not be set up yet (migration 0010).</p> : null}
      <table className="funnel">
        <thead>
          <tr><th>Step</th><th>Visits</th><th>Of order-form starts</th><th>Lost since previous step</th></tr>
        </thead>
        <tbody>
          {STEPS.map((s, i) => {
            const n = counts.get(s.key) ?? 0;
            const prevKey = i > 0 ? (STEPS[i - 1].key === "design" ? "qty" : STEPS[i - 1].key) : null;
            const prev = prevKey && s.key !== "design" ? counts.get(prevKey) ?? 0 : null;
            const lost = prev != null && i > 1 && prev > 0 ? Math.max(0, prev - n) : null;
            return (
              <tr key={s.key}>
                <td>{s.label}</td>
                <td><b>{n}</b></td>
                <td>{i === 0 ? "—" : start ? `${Math.round((n / start) * 100)}%` : "—"}</td>
                <td>{lost != null ? `${lost} (${Math.round((lost / prev!) * 100)}%)` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
