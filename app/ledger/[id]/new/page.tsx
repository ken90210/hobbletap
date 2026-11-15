import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { EntryForm } from "./EntryForm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, user } = await getUser();
  const [{ data: ledger }, { data: members }] = await Promise.all([
    supabase.from("ledgers").select("id, name").eq("id", id).maybeSingle(),
    supabase.from("ledger_members").select("user_id, label").eq("ledger_id", id).order("joined_at"),
  ]);
  if (!ledger) notFound();

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div className="page-head">
        <Link href={`/ledger/${id}`} className="muted">← {ledger.name} ledger</Link>
        <h1>Add an entry</h1>
        <p>Record it once, with who paid. The other partner approves it before it counts.</p>
      </div>
      <EntryForm
        ledgerId={id}
        me={user!.id}
        today={today}
        members={(members ?? []).map((m) => ({ id: m.user_id as string, label: m.label as string }))}
      />
    </div>
  );
}
