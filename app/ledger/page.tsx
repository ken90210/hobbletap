import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";

export default async function LedgerIndex() {
  const { supabase } = await getUser();
  const { data } = await supabase.from("ledgers").select("id, name, structure").order("name");
  const ledgers = data ?? [];

  if (ledgers.length === 1) redirect(`/ledger/${ledgers[0].id}`);

  if (ledgers.length === 0) {
    return (
      <div className="stack">
        <div className="page-head">
          <h1>Private area</h1>
          <p>This part of the site is only for the Hobble Tap partners. Your account hasn't been added to a ledger.</p>
        </div>
        <p className="muted">If you think it should have been, ask the site owner to add the email you signed in with.</p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Your ledgers</h1>
      </div>
      <ul className="ledger-picker">
        {ledgers.map((l) => (
          <li key={l.id}>
            <Link href={`/ledger/${l.id}`}>
              <b>{l.name}</b>
              <span className="muted">{l.structure}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
