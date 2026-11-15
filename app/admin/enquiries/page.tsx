import { getUser } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/SubmitButton";
import { setEnquiryStatus } from "../actions";

export const metadata = { title: "Enquiries · Admin" };

type Enquiry = { id: string; kind: string; name: string; email: string; phone: string | null; company: string | null; message: string | null; details: Record<string, unknown>; status: string; created_at: string };

const KIND: Record<string, string> = { contact: "Contact", paper_audit: "Paper audit", team_quote: "Quote" };

export default async function AdminEnquiries() {
  const { supabase } = await getUser();
  const { data } = await supabase.from("enquiries").select("*").order("created_at", { ascending: false }).limit(200);
  const rows = (data ?? []) as Enquiry[];
  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-head"><h1>Enquiries</h1><p>Quotes from the homepage, contact messages and free paper audit requests.</p></div>
      {rows.length === 0 ? <p className="muted">No enquiries yet.</p> : null}
      {rows.map((e) => (
        <article key={e.id} className="panel">
          <div className="row between">
            <div>
              <h3>{e.name} <span className="pill">{KIND[e.kind] ?? e.kind}</span></h3>
              <p className="muted">
                {new Date(e.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·{" "}
                <a href={`mailto:${e.email}`}>{e.email}</a>{e.phone ? ` · ${e.phone}` : ""}{e.company ? ` · ${e.company}` : ""}
              </p>
            </div>
            <form action={setEnquiryStatus} className="row" style={{ gap: 6 }}>
              <input type="hidden" name="id" value={e.id} />
              <select name="status" defaultValue={e.status} aria-label="Status">
                <option value="new">New</option><option value="in_progress">In progress</option><option value="done">Done</option>
              </select>
              <SubmitButton className="btn small" pending="…">Update</SubmitButton>
            </form>
          </div>
          {e.message ? <p>{e.message}</p> : null}
          {Object.keys(e.details ?? {}).length ? (
            <p className="muted">
              {Object.entries(e.details).map(([k, v]) => `${k.replace("_", " ")}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join(" · ")}
            </p>
          ) : null}
        </article>
      ))}
    </div>
  );
}
