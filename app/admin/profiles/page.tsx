import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Profiles · Admin" };

export default async function AdminProfiles() {
  const { supabase } = await getUser();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, company_name, brand, status, slug, created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = data ?? [];
  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-head"><h1>Profiles</h1><p>{rows.length} profiles across all accounts.</p></div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Brand</th><th>Status</th><th>Link</th><th>Created</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.display_name}{p.company_name ? <div className="muted">{p.company_name}</div> : null}</td>
                <td>{p.brand === "beepbop" ? "Beep Bop" : "Hobble Tap"}</td>
                <td><span className={`pill ${p.status}`}>{p.status}</span></td>
                <td>{p.status === "published" ? <a href={`/p/${p.slug}`} target="_blank" rel="noopener">/p/{p.slug}</a> : `/p/${p.slug}`}</td>
                <td>{new Date(p.created_at).toLocaleDateString("en-GB")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
